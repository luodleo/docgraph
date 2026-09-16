import { openDb, type Db } from '../db.js';
import { graphPaths } from '../config.js';
import { chainWalk, findNodes, impactDocs, neighbors, nodeById, resolveTarget } from './graph.js';
import { formatChain, formatDocs, formatExplore, formatImpact } from './format.js';

function withDb<T>(root: string, fn: (db: Db) => T): T {
  const db = openDb(graphPaths(root).dbPath, { readonly: true });
  try { return fn(db); } finally { db.close(); }
}

export function runExplore(root: string, kw: string): string {
  return withDb(root, db =>
    formatExplore(findNodes(db, kw).map(h => ({ hit: h, neighbors: neighbors(db, h.id) }))));
}

export function runImpact(root: string, target: string): string {
  return withDb(root, db => {
    const start = resolveTarget(db, target);
    if (!start) return `未找到目标：${target}（可用接口路径、文档名、表名等）`;
    const seen = impactDocs(db, start.id);
    const docs = [...seen.entries()]
      .filter(([id]) => id.startsWith('doc:'))
      .map(([id, depth]) => ({ node: nodeById(db, id), depth }))
      .filter((d): d is { node: NonNullable<ReturnType<typeof nodeById>>; depth: number } => !!d.node);
    return formatImpact(start, docs);
  });
}

export function runChain(root: string, target: string): string {
  return withDb(root, db => {
    const start = resolveTarget(db, target);
    if (!start) return `未找到目标：${target}`;
    const steps = chainWalk(db, start.id);
    return formatChain(start, steps, id => nodeById(db, id)?.name ?? id);
  });
}

export function runDocs(root: string, opts: { type?: string; domain?: string }): string {
  return withDb(root, db => {
    const cond: string[] = ["kind IN ('page','controller','flow','sql','overview')"];
    const args: string[] = [];
    if (opts.type) { cond.push('kind = ?'); args.push(opts.type); }
    if (opts.domain) { cond.push('domain = ?'); args.push(opts.domain); }
    const rows = db.prepare(`SELECT id, kind, name, path, domain, desc, degraded FROM nodes
      WHERE ${cond.join(' AND ')} ORDER BY kind, name`).all(...args) as any[];
    return formatDocs(rows);
  });
}
