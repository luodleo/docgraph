import { h1Name, sectionText, firstLine } from './markdown.js';
import { apiRows } from './api-table.js';
import type { ParsedDoc, ParseCtx, DocRef, EntityOut, EdgeOut } from './types.js';

export function parsePage(rel: string, src: string, _ctx: ParseCtx = {}): ParsedDoc {
  const docId = `doc:${rel}`;
  const docRefs: DocRef[] = [];
  const entities: EntityOut[] = [];
  const edges: EdgeOut[] = [];

  // 最小修补：夹具中「相关 Flow」是概述节下的列表项而非独立节区标题，故扫描全文
  for (const m of src.matchAll(/flows\/([A-Za-z0-9_-]+\.md)/g)) {
    docRefs.push({ toPath: `flows/${m[1]}`, kind: 'related_flow', context: '' });
  }
  for (const row of apiRows(src)) {
    const id = `api:${row.method} ${row.apiPath}`;
    entities.push({ id, kind: 'api', name: row.name, method: row.method, apiPath: row.apiPath, defines: false });
    edges.push({ from: docId, to: id, kind: 'calls', context: '' });
  }
  return {
    name: h1Name(src) ?? rel.split('/').pop()!.replace(/\.md$/, ''),
    desc: firstLine(sectionText(src, '概述')),
    docRefs, entities, edges,
  };
}
