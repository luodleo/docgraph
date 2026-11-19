import type { StatusReport, SyncReport } from './indexer.js';
import { readFederation } from './query/federation.js';
import { staleReason } from './indexer.js';
import { VERSION, PARSER_VERSION } from './version.js';

export function formatSyncReport(r: SyncReport): string {
  const lines = [`新增 ${r.added}，更新 ${r.updated}，删除 ${r.removed}（处理 ${r.total}）`];
  if (r.degraded.length) lines.push(`⚠️ 解析异常：${r.degraded.join('、')}`);
  if (r.errors.length) lines.push(`错误：${r.errors.join('；')}`);
  return lines.join('\n');
}

export function formatStatus(root: string, s: StatusReport): string {
  if (!s.indexed) return '无索引：请先执行 docgraph init';
  const counts = Object.entries(s.counts).map(([k, v]) => `${k}: ${v}`).join('，');
  const fed = readFederation(root);
  const endNames = fed.ends.map(e => e.name).join('、');
  const missing = fed.missing.length ? `；缺索引：${fed.missing.map(m => m.name).join('、')}` : '';
  const stale = staleReason(s.indexVersion, s.parserVersion);
  return [
    `已索引，最后同步：${s.lastSync}`,
    stale
      ? `索引版本：${s.indexVersion ?? '未知'}（解析器 ${s.parserVersion ?? '未知'}，当前 docgraph ${VERSION}/解析器 ${PARSER_VERSION}）⚠️ 索引过期：${stale}，请执行 docgraph sync`
      : `索引版本：${VERSION}（解析器 ${PARSER_VERSION}）`,
    `节点：${counts}`,
    `解析异常：${s.degraded.length ? s.degraded.join('、') : '无'}`,
    `.gitignore：${s.gitignoreOk ? '已含 .docgraph' : '⚠️ 缺少 .docgraph 条目'}`,
    `联邦端：${endNames}${missing}`,
  ].join('\n');
}
