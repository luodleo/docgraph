import { h1Name, sectionText, firstLine, extractTables } from './markdown.js';
import { apiRows } from './api-table.js';
import { extractMq, extractTablesMentioned } from './mq.js';
import type { ParsedDoc, ParseCtx, DocRef, EntityOut, EdgeOut } from './types.js';

const DOC_LINK = /(pages|controllers|flows)\/([A-Za-z0-9_./-]+\.md)/;

export function parseFlow(rel: string, src: string, _ctx: ParseCtx = {}): ParsedDoc {
  const docId = `doc:${rel}`;
  const docRefs: DocRef[] = [];
  const entities: EntityOut[] = [];
  const edges: EdgeOut[] = [];

  // 多端关联表
  for (const t of extractTables(src)) {
    if (!t.header.some(h => h.includes('文档链接'))) continue;
    const iRole = t.header.findIndex(h => h.includes('角色'));
    const iLink = t.header.findIndex(h => h.includes('文档链接'));
    for (const r of t.rows) {
      const m = r[iLink]?.match(DOC_LINK);
      if (m) docRefs.push({ toPath: `${m[1]}/${m[2]}`, kind: 'multi_end', context: iRole >= 0 ? r[iRole] : '' });
    }
  }
  // 接口契约快照
  for (const row of apiRows(src)) {
    const id = `api:${row.method} ${row.apiPath}`;
    entities.push({ id, kind: 'api', name: row.name, method: row.method, apiPath: row.apiPath, defines: false });
    edges.push({ from: docId, to: id, kind: 'contains', context: '' });
    const cm = row.caller.match(DOC_LINK);
    if (cm) docRefs.push({ toPath: `${cm[1]}/${cm[2]}`, kind: 'multi_end', context: row.name });
  }
  // 消息与外部依赖
  const depSec = sectionText(src, '消息与外部依赖的业务语义');
  for (const mq of extractMq(depSec)) {
    const id = `mq:${mq.name}`;
    entities.push({ id, kind: 'mq', name: mq.name, defines: false });
    edges.push({ from: docId, to: id, kind: mq.action, context: '' });
  }
  for (const tbl of extractTablesMentioned(depSec)) {
    const id = `table:${tbl}`;
    entities.push({ id, kind: 'table', name: tbl, defines: false });
    edges.push({ from: docId, to: id, kind: 'mentions', context: '' });
  }
  return {
    name: h1Name(src) ?? rel.split('/').pop()!.replace(/\.md$/, ''),
    desc: firstLine(sectionText(src, '概述')),
    docRefs, entities, edges,
  };
}
