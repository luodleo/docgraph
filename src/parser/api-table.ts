import { extractTables } from './markdown.js';

export interface ApiRow { method: string; apiPath: string; name: string; caller: string; }

/** 抽取含「方法」「路径」列的表格中的接口行（路径须以 / 开头） */
export function apiRows(src: string): ApiRow[] {
  const out: ApiRow[] = [];
  for (const t of extractTables(src)) {
    const iMethod = t.header.findIndex(c => c.includes('方法'));
    const iPath = t.header.findIndex(c => c.includes('路径'));
    if (iMethod < 0 || iPath < 0) continue;
    const iName = t.header.findIndex(c => c.includes('接口'));
    const iCaller = t.header.findIndex(c => c.includes('调用方'));
    for (const r of t.rows) {
      const method = r[iMethod], apiPath = r[iPath];
      if (!method || !apiPath || !apiPath.startsWith('/')) continue;
      out.push({
        method, apiPath,
        name: iName >= 0 && r[iName] ? r[iName] : `${method} ${apiPath}`,
        caller: iCaller >= 0 ? r[iCaller] : '',
      });
    }
  }
  return out;
}
