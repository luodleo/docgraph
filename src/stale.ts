import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Db } from './db.js';

const DOC_KINDS = ['page', 'controller', 'flow', 'sql', 'overview', 'task', 'bug', 'progress'];

/**
 * 自上次索引后内容有变化的文档清单（对齐 codegraph answer-freshness 的思路）：
 * mtime 不一致时再以 hash 确认，避免回拨 mtime/复制目录等造成的误报；
 * 文件已删除的不列入（归 sync 清出）。
 */
export function findStaleDocs(db: Db, docsDir: string): string[] {
  const rows = db.prepare(
    `SELECT path, hash, mtime FROM nodes WHERE kind IN (${DOC_KINDS.map(k => `'${k}'`).join(',')}) AND path IS NOT NULL`,
  ).all() as { path: string; hash: string | null; mtime: number | null }[];
  const stale: string[] = [];
  for (const r of rows) {
    try {
      const abs = path.join(docsDir, ...r.path.split('/'));
      const buf = fs.readFileSync(abs);
      const curMtime = Math.round(fs.statSync(abs).mtimeMs);
      const changed = r.mtime === null || curMtime !== r.mtime;
      if (changed) {
        if (r.hash && crypto.createHash('sha1').update(buf).digest('hex') === r.hash) continue;
        stale.push(r.path);
      }
    } catch { /* 文件缺失交 sync 处理 */ }
  }
  return stale.sort();
}
