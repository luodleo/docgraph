import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { graphPaths } from './config.js';
import { openDb, setMeta, getMeta, type Db } from './db.js';
import { acquireLock, releaseLock } from './lock.js';
import { classifyDoc, type Classified } from './parser/classify.js';
import { parsePage } from './parser/page.js';
import { parseController } from './parser/controller.js';
import { parseFlow } from './parser/flow.js';
import { parseSqlDoc } from './parser/sql-doc.js';
import { parseOverview } from './parser/overview.js';
import { parseTemp } from './parser/temp.js';
import type { EntityOut, ParsedDoc, ParseCtx } from './parser/types.js';
import { exportOverview } from './export-overview.js';
import { VERSION, PARSER_VERSION } from './version.js';

export interface ScannedDoc { rel: string; abs: string; hash: string; mtime: number; cls: Classified; }
export interface SyncReport {
  total: number; added: number; updated: number; removed: number;
  degraded: string[]; errors: string[]; lastSync: string;
}
export interface StatusReport {
  indexed: boolean; lastSync: string | null;
  counts: Record<string, number>; degraded: string[]; gitignoreOk: boolean;
  indexVersion: string | null; parserVersion: string | null;
}

const DOC_KINDS = ['page', 'controller', 'flow', 'sql', 'overview', 'task', 'bug', 'progress'];

export function scanDocs(root: string): ScannedDoc[] {
  const { docsDir } = graphPaths(root);
  const rels: string[] = [];
  const rec = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) { rec(abs); continue; }
      if (!/\.(md|sql)$/.test(ent.name)) continue;
      rels.push(path.relative(docsDir, abs).split(path.sep).join('/'));
    }
  };
  rec(docsDir);
  return rels
    .map(rel => {
      const abs = path.join(docsDir, ...rel.split('/'));
      const buf = fs.readFileSync(abs);
      return {
        rel, abs,
        hash: crypto.createHash('sha1').update(buf).digest('hex'),
        mtime: fs.statSync(abs).mtimeMs,
        cls: classifyDoc(rel)!,
      };
    })
    .filter(d => d.cls);
}

function parseOne(doc: ScannedDoc, src: string, ctx: ParseCtx): ParsedDoc {
  switch (doc.cls.kind) {
    case 'page': return parsePage(doc.rel, src, ctx);
    case 'controller': return parseController(doc.rel, src, ctx);
    case 'flow': return parseFlow(doc.rel, src, ctx);
    case 'sql': return parseSqlDoc(doc.rel, src, ctx);
    case 'overview': return parseOverview(doc.rel, src, ctx);
    default: return parseTemp(doc.rel, src, doc.cls as { kind: 'task' | 'bug' | 'progress' }, ctx);
  }
}

/** 清除某文档及其“拥有”的实体节点与相关边（实体以首个写入者的 path 为归属） */
function clearDoc(db: Db, docId: string, rel: string): void {
  db.prepare('DELETE FROM edges WHERE from_id = ? OR to_id = ?').run(docId, docId);
  db.prepare("DELETE FROM nodes WHERE id = ? OR (path = ? AND kind IN ('api','table','mq'))").run(docId, rel);
}

function upsertDocNode(db: Db, doc: ScannedDoc, parsed: ParsedDoc, degraded: boolean, domain: string | null): void {
  db.prepare(`INSERT INTO nodes (id, kind, name, path, scope, domain, temp, ticket_id, status, degraded, hash, mtime, desc)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, scope=excluded.scope, domain=excluded.domain,
      temp=excluded.temp, ticket_id=excluded.ticket_id, status=excluded.status,
      degraded=excluded.degraded, hash=excluded.hash, mtime=excluded.mtime, desc=excluded.desc`)
    .run(`doc:${doc.rel}`, doc.cls.kind, parsed.name, doc.rel, doc.cls.scope, domain,
      doc.cls.temp ? 1 : 0, doc.cls.ticketId, parsed.status ?? null, degraded ? 1 : 0,
      doc.hash, Math.round(doc.mtime), parsed.desc);
}

function upsertEntityNode(db: Db, ent: EntityOut, rel: string, domain: string | null): void {
  db.prepare(`INSERT INTO nodes (id, kind, name, path, domain, degraded)
    VALUES (?, ?, ?, ?, ?, 0)
    ON CONFLICT(id) DO UPDATE SET name = excluded.name`)
    .run(ent.id, ent.kind, ent.name, rel, domain);
}

function runSync(db: Db, root: string): SyncReport {
  const report: SyncReport = {
    total: 0, added: 0, updated: 0, removed: 0,
    degraded: [], errors: [], lastSync: new Date().toISOString(),
  };
  const docs = scanDocs(root);
  const prevHashes = new Map<string, string>();
  for (const r of db.prepare(
    `SELECT id, hash FROM nodes WHERE kind IN (${DOC_KINDS.map(k => `'${k}'`).join(',')})`,
  ).all() as { id: string; hash: string }[]) {
    prevHashes.set(r.id.slice(4), r.hash);
  }
  const currentRels = new Set(docs.map(d => d.rel));

  // overview 先行解析，建立 path→domain 富化表
  const domainMap = new Map<string, string>();
  for (const d of docs.filter(x => x.cls.kind === 'overview')) {
    try {
      const parsed = parseOverview(d.rel, fs.readFileSync(d.abs, 'utf8'), {});
      for (const r of parsed.indexRows ?? []) if (r.domain) domainMap.set(r.toPath, r.domain);
    } catch (e: any) { report.errors.push(`${d.rel}: ${e.message}`); }
  }

  const tx = db.transaction(() => {
    for (const d of docs) {
      const prev = prevHashes.get(d.rel);
      if (prev !== undefined && prev === d.hash) continue;
      report.total++;
      const docId = `doc:${d.rel}`;
      let degraded = false;
      let parsed: ParsedDoc;
      try {
        parsed = parseOne(d, fs.readFileSync(d.abs, 'utf8'), { domain: domainMap.get(d.rel) });
      } catch (e: any) {
        degraded = true;
        parsed = { name: d.rel, desc: '', docRefs: [], entities: [], edges: [] };
        report.errors.push(`${d.rel}: ${e.message}`);
      }
      if (degraded) report.degraded.push(d.rel);
      const domain = domainMap.get(d.rel) ?? null;
      clearDoc(db, docId, d.rel);
      upsertDocNode(db, d, parsed, degraded, domain);
      for (const ent of parsed.entities) upsertEntityNode(db, ent, d.rel, domain);
      const edgeStmt = db.prepare('INSERT OR IGNORE INTO edges (from_id, to_id, kind, context) VALUES (?, ?, ?, ?)');
      for (const ref of parsed.docRefs) edgeStmt.run(docId, `doc:${ref.toPath}`, ref.kind, ref.context);
      for (const e of parsed.edges) edgeStmt.run(e.from, e.to, e.kind, e.context);
      if (prev === undefined) report.added++; else report.updated++;
    }
    for (const [rel] of prevHashes) {
      if (!currentRels.has(rel)) { clearDoc(db, `doc:${rel}`, rel); report.removed++; }
    }
    setMeta(db, 'last_sync', report.lastSync);
    setMeta(db, 'docgraph_version', VERSION);
    setMeta(db, 'parser_version', PARSER_VERSION);
  });
  tx();

  // overview 生成段若被重写，exportOverview 内部已回写 doc 节点 hash/mtime 自校准，无需二次收敛
  try { exportOverview(root); } catch (e: any) { report.errors.push(`export: ${e.message}`); }
  return report;
}

export function initIndex(root: string): SyncReport {
  const gp = graphPaths(root);
  acquireLock(root);
  try {
    for (const suffix of ['', '-wal', '-shm']) fs.rmSync(gp.dbPath + suffix, { force: true });
    const db = openDb(gp.dbPath);
    const report = runSync(db, root);
    db.close();
    return report;
  } finally { releaseLock(root); }
}

export function syncIndex(root: string): SyncReport {
  const gp = graphPaths(root);
  if (!fs.existsSync(gp.dbPath)) return initIndex(root);
  acquireLock(root);
  try {
    const db = openDb(gp.dbPath);
    const report = runSync(db, root);
    db.close();
    return report;
  } finally { releaseLock(root); }
}

function checkGitignore(root: string): boolean {
  const gi = path.join(root, '.gitignore');
  if (!fs.existsSync(gi)) return false;
  return fs.readFileSync(gi, 'utf8').split(/\r?\n/)
    .some(l => ['.docgraph/', '.docgraph'].includes(l.trim()));
}

export function statusIndex(root: string): StatusReport {
  const gp = graphPaths(root);
  const gitignoreOk = checkGitignore(root);
  if (!fs.existsSync(gp.dbPath)) {
    return { indexed: false, lastSync: null, counts: {}, degraded: [], gitignoreOk, indexVersion: null, parserVersion: null };
  }
  const db = openDb(gp.dbPath, { readonly: true });
  const counts: Record<string, number> = {};
  for (const r of db.prepare('SELECT kind, COUNT(*) c FROM nodes GROUP BY kind').all() as { kind: string; c: number }[]) {
    counts[r.kind] = r.c;
  }
  const degraded = (db.prepare('SELECT id FROM nodes WHERE degraded = 1').all() as { id: string }[])
    .map(r => r.id.slice(4));
  const lastSync = getMeta(db, 'last_sync');
  const indexVersion = getMeta(db, 'docgraph_version');
  const parserVersion = getMeta(db, 'parser_version');
  db.close();
  return { indexed: true, lastSync, counts, degraded, gitignoreOk, indexVersion, parserVersion };
}

/** 索引版本与当前运行版本的差异说明；null 表示一致（对齐 codegraph index-version-warning 的判定） */
export function staleReason(indexVersion: string | null, parserVersion: string | null): string | null {
  const parts: string[] = [];
  if (indexVersion !== VERSION) parts.push(`索引版本 ${indexVersion ?? '未知（早期索引）'} ≠ 当前 ${VERSION}`);
  if (parserVersion !== PARSER_VERSION) parts.push(`解析器版本 ${parserVersion ?? '未知'} ≠ 当前 ${PARSER_VERSION}`);
  return parts.length ? parts.join('；') : null;
}

/** 读索引记录的构建版本；无索引返回 null（MCP 一次性过期提醒用） */
export function buildInfo(root: string): { version: string | null; parser: string | null } | null {
  const gp = graphPaths(root);
  if (!fs.existsSync(gp.dbPath)) return null;
  const db = openDb(gp.dbPath, { readonly: true });
  try {
    return { version: getMeta(db, 'docgraph_version'), parser: getMeta(db, 'parser_version') };
  } finally { db.close(); }
}
