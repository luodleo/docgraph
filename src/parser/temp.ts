import { h1Name, sectionText, firstLine } from './markdown.js';
import type { ParsedDoc, ParseCtx } from './types.js';

export function parseTemp(
  rel: string, src: string, cls: { kind: 'task' | 'bug' | 'progress' }, _ctx: ParseCtx = {},
): ParsedDoc {
  const descSec = cls.kind === 'task' ? '需求摘要' : cls.kind === 'bug' ? '现象' : '';
  return {
    name: h1Name(src) ?? rel.split('/').pop()!.replace(/\.md$/, ''),
    desc: descSec ? firstLine(sectionText(src, descSec)) : '',
    status: firstLine(sectionText(src, '状态')) || undefined,
    docRefs: [], entities: [], edges: [],
  };
}
