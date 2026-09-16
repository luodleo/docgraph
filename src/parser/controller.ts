import { h1Name, sectionText, firstLine } from './markdown.js';
import { apiRows } from './api-table.js';
import { extractMq, extractTablesMentioned } from './mq.js';
import type { ParsedDoc, ParseCtx, DocRef, EntityOut, EdgeOut } from './types.js';

export function parseController(rel: string, src: string, _ctx: ParseCtx = {}): ParsedDoc {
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
    entities.push({ id, kind: 'api', name: row.name, method: row.method, apiPath: row.apiPath, defines: true });
    edges.push({ from: docId, to: id, kind: 'defines', context: '' });
    for (const cm of row.caller.matchAll(/(pages|controllers|flows)\/([A-Za-z0-9_./-]+\.md)/g)) {
      docRefs.push({ toPath: `${cm[1]}/${cm[2]}`, kind: 'multi_end', context: row.name });
    }
  }
  const extSec = sectionText(src, '外部依赖的业务语义');
  for (const mq of extractMq(extSec)) {
    const id = `mq:${mq.name}`;
    entities.push({ id, kind: 'mq', name: mq.name, defines: false });
    edges.push({ from: docId, to: id, kind: mq.action, context: '' });
  }
  for (const t of extractTablesMentioned(extSec)) {
    const id = `table:${t}`;
    entities.push({ id, kind: 'table', name: t, defines: false });
    edges.push({ from: docId, to: id, kind: 'mentions', context: '' });
  }
  return {
    name: h1Name(src) ?? rel.split('/').pop()!.replace(/\.md$/, ''),
    desc: firstLine(sectionText(src, '概述')),
    docRefs, entities, edges,
  };
}
