import type { DocKind } from './types.js';

export interface Classified {
  kind: DocKind;
  temp: boolean;
  ticketId: string | null;
  scope: string | null;
}

function scopeOf(rel: string): string | null {
  const parts = rel.split('/');
  return parts.length > 2 ? parts[1] : null;
}

/** 相对 .luodleo/ 的路径 → 分类；返回 null 表示不索引 */
export function classifyDoc(rel: string): Classified | null {
  if (/^tickets\//.test(rel)) return null;
  if (rel === '.active-docs.md' || rel === '.active-ticket') return null;
  if (rel === 'flows/project-path.md') return null;
  const base = rel.split('/').pop()!;
  const mTemp = base.match(/(\d{8}-[a-z0-9-]+)(?:\.[a-z0-9-]+)*\.(task|bug|progress)\.md$/);
  if (mTemp) {
    return { kind: mTemp[2] as DocKind, temp: true, ticketId: mTemp[1], scope: scopeOf(rel) };
  }
  if (rel === 'overview.md') return { kind: 'overview', temp: false, ticketId: null, scope: null };
  const dir: [RegExp, DocKind][] = [
    [/^pages\//, 'page'],
    [/^controllers\//, 'controller'],
    [/^flows\//, 'flow'],
  ];
  for (const [re, kind] of dir) {
    if (re.test(rel) && rel.endsWith('.md'))
      return { kind, temp: false, ticketId: null, scope: scopeOf(rel) };
  }
  if (/^sql\//.test(rel) && rel.endsWith('.sql'))
    return { kind: 'sql', temp: false, ticketId: null, scope: scopeOf(rel) };
  return null;
}
