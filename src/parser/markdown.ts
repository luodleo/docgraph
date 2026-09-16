import MarkdownIt from 'markdown-it';

const md = new MarkdownIt();

export interface MdTable { header: string[]; rows: string[][]; }

/** 去掉单元格内的反引号与 markdown 链接语法，保留纯文本 */
export function cellText(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`/g, '')
    .trim();
}

export function extractTables(src: string): MdTable[] {
  const tokens = md.parse(src, {});
  const tables: MdTable[] = [];
  let i = 0;
  while (i < tokens.length) {
    if (tokens[i].type !== 'table_open') { i++; continue; }
    const header: string[] = [];
    const rows: string[][] = [];
    let j = i + 1;
    let inTbody = false;
    while (tokens[j].type !== 'table_close') {
      const t = tokens[j];
      if (t.type === 'thead_open') inTbody = false;
      else if (t.type === 'tbody_open') inTbody = true;
      if (t.type === 'th_open') header.push(cellText(tokens[j + 1]?.content ?? ''));
      else if (t.type === 'tr_open' && inTbody) rows.push([]);
      else if (t.type === 'td_open') rows[rows.length - 1].push(cellText(tokens[j + 1]?.content ?? ''));
      j++;
    }
    tables.push({ header, rows });
    i = j + 1;
  }
  return tables;
}

/** 取二级标题（## xxx）节区文本；标题按"包含"匹配 */
export function sectionText(src: string, title: string): string {
  const lines = src.split(/\r?\n/);
  let on = false;
  const out: string[] = [];
  for (const line of lines) {
    if (/^##\s/.test(line)) { on = line.replace(/^##\s*/, '').includes(title); continue; }
    if (on) out.push(line);
  }
  return out.join('\n');
}

/** H1 整行；有冒号（中英文）取冒号后，无 H1 返回 null */
export function h1Name(src: string): string | null {
  const m = src.match(/^#\s+(.+)$/m);
  if (!m) return null;
  const line = m[1].trim();
  const idx = line.search(/[::：]/);
  return idx >= 0 ? line.slice(idx + 1).trim() : line;
}

/** 节区第一行非空文本，去列表符与 `- **xxx**：` 前缀，截 80 字 */
export function firstLine(sec: string): string {
  for (const raw of sec.split(/\r?\n/)) {
    const line = raw.replace(/^\s*[-*]\s*/, '').replace(/^\*\*[^*]+\*\*\s*[::：]\s*/, '').trim();
    if (line) return line.slice(0, 80);
  }
  return '';
}
