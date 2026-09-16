import type { Db } from '../db.js';

export interface NodeHit {
  id: string; kind: string; name: string;
  path: string | null; domain: string | null; desc: string; degraded: number;
}
export interface Neighbor { edgeKind: string; toId: string; toName: string; }
export interface ChainStep { from: string; to: string; edgeKind: string; depth: number; }

const SEL = 'SELECT id, kind, name, path, domain, desc, degraded FROM nodes';

export function findNodes(db: Db, kw: string, limit = 20): NodeHit[] {
  const like = `%${kw}%`;
  return db.prepare(`${SEL}
    WHERE LOWER(id) LIKE LOWER(?) OR LOWER(name) LIKE LOWER(?)
       OR LOWER(COALESCE(path,'')) LIKE LOWER(?) OR LOWER(COALESCE(desc,'')) LIKE LOWER(?)
    ORDER BY CASE WHEN kind IN ('page','controller','flow','sql','overview') THEN 0 ELSE 1 END, name
    LIMIT ?`).all(like, like, like, like, limit) as NodeHit[];
}

export function nodeById(db: Db, id: string): NodeHit | null {
  return db.prepare(`${SEL} WHERE id = ?`).get(id) as NodeHit | null;
}

export function neighbors(db: Db, id: string, limit = 8): Neighbor[] {
  return db.prepare(`SELECT e.kind AS edgeKind, e.to_id AS toId, n.name AS toName
      FROM edges e JOIN nodes n ON n.id = e.to_id WHERE e.from_id = ?
      UNION
      SELECT e.kind AS edgeKind, e.from_id AS toId, n.name AS toName
      FROM edges e JOIN nodes n ON n.id = e.from_id WHERE e.to_id = ?
      LIMIT ?`).all(id, id, limit) as Neighbor[];
}

/** 目标解析：id 精确 → api:<target> 精确 → 名称精确（忽略大小写）→ 模糊匹配 */
export function resolveTarget(db: Db, target: string): NodeHit | null {
  // 最小修补：原稿的「as X | undefined) ?? null ?? (…」链会被 TS2871 判为 always nullish
  // （?? 左结合使行尾 null 成为下一个 ?? 的左操作数）；抽取单条查询 helper，语义不变。
  const one = (sql: string, ...args: string[]): NodeHit | null =>
    (db.prepare(sql).get(...args) as NodeHit | undefined) ?? null;
  return one(`${SEL} WHERE id = ?`, target)
    ?? one(`${SEL} WHERE id = ?`, `api:${target}`)
    ?? one(`${SEL} WHERE LOWER(name) = LOWER(?) LIMIT 1`, target)
    ?? one(`${SEL} WHERE LOWER(id) LIKE LOWER(?) OR LOWER(name) LIKE LOWER(?) LIMIT 1`, `%${target}%`, `%${target}%`);
}

function bothDirections(db: Db, id: string): { id: string }[] {
  return db.prepare(`SELECT to_id AS id FROM edges WHERE from_id = ?
    UNION SELECT from_id AS id FROM edges WHERE to_id = ?`).all(id, id) as { id: string }[];
}

/** BFS 双向，返回 id→深度（含起点 0） */
export function impactDocs(db: Db, startId: string, maxDepth = 3): Map<string, number> {
  const seen = new Map<string, number>([[startId, 0]]);
  let frontier = [startId];
  for (let depth = 1; depth <= maxDepth; depth++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const r of bothDirections(db, id)) {
        if (!seen.has(r.id)) { seen.set(r.id, depth); next.push(r.id); }
      }
    }
    frontier = next;
    if (!frontier.length) break;
  }
  return seen;
}

/** BFS 双向带边 kind，用于链路展开 */
export function chainWalk(db: Db, startId: string, maxDepth = 4): ChainStep[] {
  const steps: ChainStep[] = [];
  const visited = new Set<string>([startId]);
  let frontier = [startId];
  for (let depth = 1; depth <= maxDepth; depth++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const r of db.prepare(`SELECT to_id AS id, kind FROM edges WHERE from_id = ? LIMIT 20`).all(id) as { id: string; kind: string }[]) {
        steps.push({ from: id, to: r.id, edgeKind: r.kind, depth });
        if (!visited.has(r.id)) { visited.add(r.id); next.push(r.id); }
      }
      for (const r of db.prepare(`SELECT from_id AS id, kind FROM edges WHERE to_id = ? LIMIT 20`).all(id) as { id: string; kind: string }[]) {
        steps.push({ from: id, to: r.id, edgeKind: r.kind, depth });
        if (!visited.has(r.id)) { visited.add(r.id); next.push(r.id); }
      }
    }
    frontier = next;
    if (!frontier.length) break;
  }
  return steps;
}
