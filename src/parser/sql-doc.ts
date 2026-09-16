import type { ParsedDoc, ParseCtx, EntityOut, EdgeOut } from './types.js';

export function parseSqlDoc(rel: string, src: string, _ctx: ParseCtx = {}): ParsedDoc {
  const docId = `doc:${rel}`;
  const entities: EntityOut[] = [];
  const edges: EdgeOut[] = [];
  const names = new Set<string>();
  const re = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?`?([A-Za-z0-9_]+)`?/gi;
  const reAlter = /ALTER\s+TABLE\s+`?([A-Za-z0-9_]+)`?/gi;
  for (const m of src.matchAll(re)) names.add(m[1]);
  for (const m of src.matchAll(reAlter)) names.add(m[1]);
  for (const name of names) {
    entities.push({ id: `table:${name}`, kind: 'table', name, defines: true });
    edges.push({ from: docId, to: `table:${name}`, kind: 'defines', context: '' });
  }
  return {
    name: rel.split('/').pop()!.replace(/\.sql$/, ''),
    desc: '',
    docRefs: [], entities, edges,
  };
}
