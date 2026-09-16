import type { Db } from '../db.js';
import { chainWalk, findNodes, impactDocs, neighbors, nodeById, resolveTarget, type NodeHit } from './graph.js';
import { formatChain, formatDocs, formatExplore, formatImpact } from './format.js';
import { federatedText } from './federation.js';

function exploreDb(db: Db, kw: string): string {
  return formatExplore(findNodes(db, kw).map(h => ({ hit: h, neighbors: neighbors(db, h.id) })));
}

function impactDb(db: Db, target: string): string {
  const start = resolveTarget(db, target);
  if (!start) return `未找到目标：${target}（可用接口路径、文档名、表名等）`;
  const seen = impactDocs(db, start.id);
  const docs = [...seen.entries()]
    .filter(([id]) => id.startsWith('doc:'))
    .map(([id, depth]) => ({ node: nodeById(db, id), depth }))
    .filter((d): d is { node: NodeHit; depth: number } => !!d.node);
  return formatImpact(start, docs);
}

function chainDb(db: Db, target: string): string {
  const start = resolveTarget(db, target);
  if (!start) return `未找到目标：${target}`;
  return formatChain(start, chainWalk(db, start.id), id => nodeById(db, id)?.name ?? id);
}

function docsDb(db: Db, opts: { type?: string; domain?: string }): string {
  const cond: string[] = ["kind IN ('page','controller','flow','sql','overview')"];
  const args: string[] = [];
  if (opts.type) { cond.push('kind = ?'); args.push(opts.type); }
  if (opts.domain) { cond.push('domain = ?'); args.push(opts.domain); }
  const rows = db.prepare(`SELECT id, kind, name, path, domain, desc, degraded FROM nodes
    WHERE ${cond.join(' AND ')} ORDER BY kind, name`).all(...args) as NodeHit[];
  return formatDocs(rows);
}

export function runExplore(root: string, kw: string): string {
  return federatedText(root, db => exploreDb(db, kw));
}
export function runImpact(root: string, target: string): string {
  return federatedText(root, db => impactDb(db, target));
}
export function runChain(root: string, target: string): string {
  return federatedText(root, db => chainDb(db, target));
}
export function runDocs(root: string, opts: { type?: string; domain?: string }): string {
  return federatedText(root, db => docsDb(db, opts));
}
