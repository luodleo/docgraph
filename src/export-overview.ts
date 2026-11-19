import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { openDb, type Db } from './db.js';
import { graphPaths } from './config.js';

interface SectionSpec {
  key: string;
  heading: string;
  render: (db: Db, existingBody: string) => string;
}

const openMark = (key: string) => `<!-- docgraph:${key} -->`;
const closeMark = `<!-- /docgraph -->`;

export function exportOverview(root: string): string {
  const gp = graphPaths(root);
  if (!fs.existsSync(gp.dbPath)) return 'skipped：无索引';
  const overviewPath = path.join(gp.docsDir, 'overview.md');
  const db = openDb(gp.dbPath, { readonly: true });
  let changed = false;
  try {
    let out = fs.existsSync(overviewPath)
      ? fs.readFileSync(overviewPath, 'utf8')
      : '# 项目概览\n';
    for (const spec of sections()) {
      const open = openMark(spec.key);
      const start = out.indexOf(open);
      if (start >= 0) {
        const end = out.indexOf(closeMark, start);
        if (end >= 0) {
          const existingBody = out.slice(start + open.length, end);
          // 表格行与 closeMark 之间必须空一行：markdown-it 会把紧跟表格的
          // <!-- /docgraph --> 吞进表格当数据行，进而被 parseOverview 索引成毒表节点
          const body = `${open}\n${spec.render(db, existingBody)}\n\n${closeMark}`;
          const next = out.slice(0, start) + body + out.slice(end + closeMark.length);
          if (next !== out) changed = true;
          out = next;
          continue;
        }
      }
      // 缺标记：追加（节标题已存在则不重复）
      const heading = out.includes(spec.heading) ? '' : `${spec.heading}\n`;
      out = `${out.replace(/\s*$/, '\n')}${heading}${open}\n${spec.render(db, '')}\n${closeMark}\n`;
      changed = true;
    }
    if (changed) {
      fs.writeFileSync(overviewPath, out);
      // 回写 overview.md 后同步其 doc 节点 hash/mtime，避免下次 sync 因导出自身改动而误判变更
      const wdb = openDb(gp.dbPath);
      try {
        wdb.prepare("UPDATE nodes SET hash = ?, mtime = ? WHERE id = 'doc:overview.md'")
          .run(crypto.createHash('sha1').update(out, 'utf8').digest('hex'),
            Math.round(fs.statSync(overviewPath).mtimeMs));
      } finally { wdb.close(); }
    }
    return changed ? 'overview 三表已更新' : 'overview 无变化';
  } finally { db.close(); }
}

function sections(): SectionSpec[] {
  return [
    { key: 'docs-index', heading: '## 业务域与文档索引', render: renderDocsIndex },
    { key: 'flows-index', heading: '## 跨端 Flow 总览', render: renderFlowsIndex },
    { key: 'tables-index', heading: '## 数据表关系', render: renderTablesIndex },
  ];
}

/**
 * 业务域与文档索引：可见表按业务域聚合（一行一域），避免随文档数线性膨胀；
 * path→业务域 映射放进 docgraph:domains 注释块（markdown 不渲染），sync 仍据此富化各文档业务域。
 * 全量文档清单由 `docgraph docs` 查询承担。
 */
function renderDocsIndex(db: Db): string {
  const rows = db.prepare(`SELECT name, kind, domain, path FROM nodes
    WHERE kind IN ('page','controller','flow','sql') AND temp = 0 ORDER BY name`).all() as any[];
  const byDomain = new Map<string, any[]>();
  for (const r of rows) {
    const dom = (r.domain ?? '').trim() || '未标注业务域';
    if (!byDomain.has(dom)) byDomain.set(dom, []);
    byDomain.get(dom)!.push(r);
  }
  const domains = [...byDomain.keys()].sort((a, b) =>
    a === '未标注业务域' ? 1 : b === '未标注业务域' ? -1 : a.localeCompare(b, 'zh'));
  const lines = [
    '| 业务域 | 文档数 | Page | Controller | Flow | SQL | 入口文档 |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const dom of domains) {
    const docs = byDomain.get(dom)!;
    const c = (k: string) => docs.filter(d => d.kind === k).length;
    const pages = docs.filter(d => d.kind === 'page').map(d => d.name);
    const entry = pages.slice(0, 3).join('、') + (pages.length > 3 ? ` 等 ${pages.length} 页` : '');
    lines.push(`| ${dom} | ${docs.length} | ${c('page')} | ${c('controller')} | ${c('flow')} | ${c('sql')} | ${entry} |`);
  }
  const dm = rows.filter(r => (r.domain ?? '').trim()).map(r => `${r.path}=${r.domain}`).sort();
  return `${lines.join('\n')}\n\n<!-- docgraph:domains\n${dm.join('\n')}\n-->`;
}

function renderFlowsIndex(db: Db): string {
  const flows = db.prepare(`SELECT id, name, desc, path FROM nodes
    WHERE kind = 'flow' AND temp = 0 ORDER BY name`).all() as any[];
  const lines = [
    '| Flow | 涉及端/服务 | 一句话链路摘要 | 文档链接 |',
    '| --- | --- | --- | --- |',
  ];
  for (const f of flows) {
    const ends = (db.prepare(`SELECT DISTINCT n.scope AS s FROM edges e
        JOIN nodes n ON n.id = e.to_id
        WHERE e.from_id = ? AND e.kind = 'multi_end' AND n.scope IS NOT NULL`).all(f.id) as any[])
      .map(r => r.s).filter(Boolean).join('/');
    const linkRow = db.prepare(`SELECT to_id FROM edges WHERE from_id = ? AND kind = 'overview_index' LIMIT 1`)
      .get(f.id) as { to_id: string } | undefined;
    lines.push(`| ${f.name} | ${ends} | ${f.desc ?? ''} | ${(linkRow?.to_id ?? f.path ?? '').replace(/^doc:/, '')} |`);
  }
  return lines.join('\n');
}

/** 按表名合并：标记区内已存在的行原样保留（保留手工填写的用途/字段），新表追加空行 */
function renderTablesIndex(db: Db, existingBody: string): string {
  const tables = db.prepare(`SELECT DISTINCT name FROM nodes WHERE kind = 'table' ORDER BY name`).all() as any[];
  const known = new Map<string, string>();
  for (const line of existingBody.split(/\r?\n/)) {
    const m = line.match(/^\|\s*([A-Za-z0-9_][A-Za-z0-9_/.-]*)\s*\|/);
    if (m) known.set(m[1], line);
  }
  const lines = [
    '| 表名 | 用途 | 关键字段 | 关联关系（关联表.字段，关系类型） |',
    '| --- | --- | --- | --- |',
  ];
  for (const t of tables) {
    lines.push(known.get(t.name) ?? `| ${t.name} |  |  |  |`);
  }
  return lines.join('\n');
}
