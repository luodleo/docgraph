import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { openDb, type Db } from './db.js';
import { graphPaths } from './config.js';

interface SectionSpec {
  key: string;
  heading: string;
  render: (db: Db, existingBody: string) => string;
}

const openMark = (key: string) => `<!-- docgraph:${key} -->`;
const closeMark = `<!-- /docgraph -->`;

export function exportOverview(root: string): string {
  const gp = graphPaths(root);
  if (!fs.existsSync(gp.dbPath)) return 'skipped：无索引';
  const overviewPath = path.join(gp.docsDir, 'overview.md');
  const db = openDb(gp.dbPath, { readonly: true });
  let changed = false;
  try {
    let out = fs.existsSync(overviewPath)
      ? fs.readFileSync(overviewPath, 'utf8')
      : '# 项目概览\n';
    for (const spec of sections()) {
      const open = openMark(spec.key);
      const start = out.indexOf(open);
      if (start >= 0) {
        const end = out.indexOf(closeMark, start);
        if (end >= 0) {
          const existingBody = out.slice(start + open.length, end);
          // 表格行与 closeMark 之间必须空一行：markdown-it 会把紧跟表格的
          // <!-- /docgraph --> 吞进表格当数据行，进而被 parseOverview 索引成毒表节点
          const body = `${open}\n${spec.render(db, existingBody)}\n\n${closeMark}`;
          const next = out.slice(0, start) + body + out.slice(end + closeMark.length);
          if (next !== out) changed = true;
          out = next;
          continue;
        }
      }
      // 缺标记：追加（节标题已存在则不重复）
      const heading = out.includes(spec.heading) ? '' : `${spec.heading}\n`;
      out = `${out.replace(/\s*$/, '\n')}${heading}${open}\n${spec.render(db, '')}\n${closeMark}\n`;
      changed = true;
    }
    if (changed) {
      fs.writeFileSync(overviewPath, out);
      // 回写 overview.md 后同步其 doc 节点 hash/mtime，避免下次 sync 因导出自身改动而误判变更
      const wdb = openDb(gp.dbPath);
      try {
        wdb.prepare("UPDATE nodes SET hash = ?, mtime = ? WHERE id = 'doc:overview.md'")
          .run(crypto.createHash('sha1').update(out, 'utf8').digest('hex'),
            Math.round(fs.statSync(overviewPath).mtimeMs));
      } finally { wdb.close(); }
    }
    return changed ? 'overview 三表已更新' : 'overview 无变化';
  } finally { db.close(); }
}

function sections(): SectionSpec[] {
  return [
    { key: 'docs-index', heading: '## 业务域与文档索引', render: renderDocsIndex },
    { key: 'flows-index', heading: '## 跨端 Flow 总览', render: renderFlowsIndex },
    { key: 'tables-index', heading: '## 数据表关系', render: renderTablesIndex },
  ];
}

const TYPE_CN: Record<string, string> = { page: 'Page', controller: 'Controller', flow: 'Flow', sql: 'SQL' };

function renderDocsIndex(db: Db): string {
  const rows = db.prepare(`SELECT name, kind, domain, desc, path FROM nodes
    WHERE kind IN ('page','controller','flow','sql') AND temp = 0 ORDER BY kind, name`).all() as any[];
  const lines = [
    '| 名称 | 类型 | 业务域 | 一句话描述 | 标签 | 相关文档 | 状态（正常） |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const r of rows) {
    lines.push(`| ${r.name} | ${TYPE_CN[r.kind]} | ${r.domain ?? ''} | ${r.desc ?? ''} | ${r.domain ?? ''} | ${r.path} | 正常 |`);
  }
  return lines.join('\n');
}

function renderFlowsIndex(db: Db): string {
  const flows = db.prepare(`SELECT id, name, desc, path FROM nodes
    WHERE kind = 'flow' AND temp = 0 ORDER BY name`).all() as any[];
  const lines = [
    '| Flow | 涉及端/服务 | 一句话链路摘要 | 文档链接 |',
    '| --- | --- | --- | --- |',
  ];
  for (const f of flows) {
    const ends = (db.prepare(`SELECT DISTINCT n.scope AS s FROM edges e
        JOIN nodes n ON n.id = e.to_id
        WHERE e.from_id = ? AND e.kind = 'multi_end' AND n.scope IS NOT NULL`).all(f.id) as any[])
      .map(r => r.s).filter(Boolean).join('/');
    const linkRow = db.prepare(`SELECT to_id FROM edges WHERE from_id = ? AND kind = 'overview_index' LIMIT 1`)
      .get(f.id) as { to_id: string } | undefined;
    lines.push(`| ${f.name} | ${ends} | ${f.desc ?? ''} | ${(linkRow?.to_id ?? f.path ?? '').replace(/^doc:/, '')} |`);
  }
  return lines.join('\n');
}

/** 按表名合并：标记区内已存在的行原样保留（保留手工填写的用途/字段），新表追加空行 */
function renderTablesIndex(db: Db, existingBody: string): string {
  const tables = db.prepare(`SELECT DISTINCT name FROM nodes WHERE kind = 'table' ORDER BY name`).all() as any[];
  const known = new Map<string, string>();
  for (const line of existingBody.split(/\r?\n/)) {
    const m = line.match(/^\|\s*([A-Za-z0-9_][A-Za-z0-9_/.-]*)\s*\|/);
    if (m) known.set(m[1], line);
  }
  const lines = [
    '| 表名 | 用途 | 关键字段 | 关联关系（关联表.字段，关系类型） |',
    '| --- | --- | --- | --- |',
  ];
  for (const t of tables) {
    lines.push(known.get(t.name) ?? `| ${t.name} |  |  |  |`);
  }
  return lines.join('\n');
}
