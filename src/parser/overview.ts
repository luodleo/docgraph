import { h1Name, sectionText, firstLine, extractTables } from './markdown.js';
import type { ParsedDoc, ParseCtx, DocRef, EntityOut, EdgeOut, IndexRow } from './types.js';

export function parseOverview(rel: string, src: string, _ctx: ParseCtx = {}): ParsedDoc {
  const docId = `doc:${rel}`;
  const docRefs: DocRef[] = [];
  const entities: EntityOut[] = [];
  const edges: EdgeOut[] = [];
  const indexRows: IndexRow[] = [];

  for (const t of extractTables(src)) {
    const h = t.header;
    // 业务域与文档索引
    if (h.some(c => c.includes('相关文档'))) {
      const iPath = h.findIndex(c => c.includes('相关文档'));
      const iDomain = h.findIndex(c => c.includes('业务域'));
      const iStatus = h.findIndex(c => c.includes('状态'));
      for (const r of t.rows) {
        if (!r[iPath]) continue;
        indexRows.push({
          toPath: r[iPath],
          domain: iDomain >= 0 ? r[iDomain] : undefined,
          status: iStatus >= 0 ? r[iStatus] : undefined,
        });
      }
      continue;
    }
    // 跨端 Flow 总览
    if (h[0] && h[0].includes('Flow')) {
      const iLink = h.findIndex(c => c.includes('文档链接'));
      for (const r of t.rows) {
        const m = r[iLink]?.match(/(flows)\/([A-Za-z0-9_.-]+\.md)/);
        if (m) docRefs.push({ toPath: `${m[1]}/${m[2]}`, kind: 'overview_index', context: '' });
      }
      continue;
    }
    // 数据表关系
    if (h[0] && h[0].includes('表名')) {
      for (const r of t.rows) {
        // 表名只能是库表标识符（允许 account_head/account_item 这类合并名）；
        // markdown-it 会把紧跟表格的 <!-- /docgraph --> 注释行吞进表格当一行，
        // 不过滤就会自维持生成毒行 | <!-- /docgraph --> |  |  |  |
        if (!r[0] || !/^[\w][\w/.-]*$/.test(r[0])) continue;
        entities.push({ id: `table:${r[0]}`, kind: 'table', name: r[0], defines: false });
        edges.push({ from: docId, to: `table:${r[0]}`, kind: 'mentions', context: '' });
      }
    }
  }
  return {
    name: h1Name(src) ?? 'overview',
    desc: firstLine(sectionText(src, '项目简介')),
    docRefs, entities, edges,
    indexRows,
  };
}
