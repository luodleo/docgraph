import type { ChainStep, Neighbor, NodeHit } from './graph.js';

const KIND_CN: Record<string, string> = {
  page: '页面', controller: '控制器', flow: '流程', sql: 'SQL',
  task: '任务文档', bug: 'Bug 文档', progress: '进度', api: '接口', table: '表', mq: '消息',
};

export function kindCn(kind: string): string { return KIND_CN[kind] ?? kind; }

export function formatExplore(items: { hit: NodeHit; neighbors: Neighbor[] }[]): string {
  if (!items.length) return '未命中任何文档或实体。';
  const lines = ['## 命中'];
  for (const { hit, neighbors } of items) {
    const flag = hit.degraded ? ' ⚠️解析异常' : '';
    const where = hit.path ? ` — ${hit.id}` : '';
    const domain = hit.domain ? `（${hit.domain}）` : '';
    lines.push(`- [${kindCn(hit.kind)}] ${hit.name}${where}${domain} ${hit.desc}${flag}`);
    for (const n of neighbors) lines.push(`  - ${n.edgeKind} → ${n.toName}（${n.toId}）`);
  }
  return lines.join('\n');
}

export function formatImpact(start: NodeHit, docs: { node: NodeHit; depth: number }[]): string {
  const lines = [`## 影响面：${start.name}（${start.id}）`, '', '| 深度 | 类型 | 名称 | 路径 |', '| --- | --- | --- | --- |'];
  for (const d of docs.sort((a, b) => a.depth - b.depth)) {
    lines.push(`| ${d.depth} | ${kindCn(d.node.kind)} | ${d.node.name} | ${d.node.path ?? d.node.id} |`);
  }
  if (docs.length <= 1) lines.push('| - | - | 未发现关联文档 | - |');
  return lines.join('\n');
}

export function formatChain(start: NodeHit, steps: ChainStep[], nameOf: (id: string) => string): string {
  if (!steps.length) return `## 链路：${start.name}\n\n未发现关联边。`;
  const lines = [`## 链路：${start.name}（${start.id}）`];
  for (const s of steps) {
    lines.push(`${'  '.repeat(s.depth)}- ${s.edgeKind} → ${nameOf(s.to)}（${s.to}）`);
  }
  return lines.join('\n');
}

export function formatDocs(rows: (NodeHit & { ends?: string })[]): string {
  if (!rows.length) return '无匹配文档。';
  const lines = ['| 类型 | 名称 | 业务域 | 路径 | 描述 |', '| --- | --- | --- | --- | --- |'];
  for (const r of rows) {
    const ends = r.ends ? `｜涉及端：${r.ends}` : '';
    lines.push(`| ${kindCn(r.kind)} | ${r.name} | ${r.domain ?? ''} | ${r.path ?? r.id} | ${r.desc}${ends} |`);
  }
  return lines.join('\n');
}
