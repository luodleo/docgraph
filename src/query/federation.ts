import fs from 'node:fs';
import path from 'node:path';
import { openDb, type Db } from '../db.js';
import { graphPaths } from '../config.js';
import { findStaleDocs } from '../stale.js';

export interface EndRepo { name: string; root: string; dbPath: string; }

export interface Federation {
  self: EndRepo;
  ends: EndRepo[];              // 仅 DB 就绪的端（含 self，若本端已建索引）
  missing: { name: string; root: string }[];  // 已登记但无索引；self 无索引时以「本端」列入
}

export function readFederation(root: string): Federation {
  const self: EndRepo = { name: path.basename(root), root, dbPath: graphPaths(root).dbPath };
  const pp = path.join(root, '.luodleo', 'flows', 'project-path.md');
  const ends: EndRepo[] = [];
  const missing: { name: string; root: string }[] = [];
  if (fs.existsSync(pp)) {
    const src = fs.readFileSync(pp, 'utf8');
    for (const m of src.matchAll(/^-\s*端\s+([^：:]+?)[：:]\s*(.+?)\s*(?:（[^）]*）\s*)?$/gm)) {
      const name = m[1].trim();
      // 路径行尾可带（现行 | 历史-弃用）标记，解析时剥离
      const eroot = m[2].trim();
      const dbPath = graphPaths(eroot).dbPath;
      if (fs.existsSync(dbPath)) ends.push({ name, root: eroot, dbPath });
      else missing.push({ name, root: eroot });
    }
  }
  const dedup = ends.filter(e => path.resolve(e.root) !== path.resolve(root));
  if (fs.existsSync(self.dbPath)) return { self, ends: [self, ...dedup], missing };
  return { self, ends: dedup, missing: [{ name: '本端', root }, ...missing] };
}

/** 对每个 DB 就绪的端执行 fn；多端时各段加 ### [端名] 前缀；missing 端输出提示 */
export function federatedText(root: string, fn: (db: Db, label: string) => string): string {
  const fed = readFederation(root);
  if (!fed.ends.length) return '> ⚠️ 本端与其他端均无索引，请先运行 docgraph init';
  const parts: string[] = [];
  for (const e of fed.ends) {
    const db = openDb(e.dbPath, { readonly: true });
    try {
      let out = fn(db, e.name);
      // 答案新鲜度：列出索引后被修改的文档，提示先 sync（对齐 codegraph answer-freshness）
      const stale = findStaleDocs(db, graphPaths(e.root).docsDir);
      if (stale.length) {
        const shown = stale.slice(0, 10).join('、');
        out += `\n\n> ⚠️ 以下 ${stale.length} 篇文档自上次索引后有改动，答案可能过期：${shown}${stale.length > 10 ? ' 等' : ''}（在项目内执行 docgraph sync 刷新）`;
      }
      parts.push(fed.ends.length > 1 ? `### [${e.name}]\n\n${out}` : out);
    } finally { db.close(); }
  }
  for (const m of fed.missing) {
    parts.push(`> ⚠️ 端 ${m.name} 无索引（${m.root}），已跳过；在该端执行 docgraph init 后可查`);
  }
  return parts.join('\n\n');
}
