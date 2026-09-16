import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export type Db = Database.Database;

export function openDb(dbPath: string, opts: { readonly?: boolean } = {}): Db {
  if (!opts.readonly) fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  try {
    const db = new Database(dbPath, opts.readonly ? { readonly: true, fileMustExist: true } : {});
    // 探针查询：readonly 模式不在此处 migrate，借 sqlite_master 触发头部校验，让损坏检测统一收口
    db.prepare('SELECT 1 FROM sqlite_master LIMIT 1').get();
    if (!opts.readonly) {
      db.pragma('journal_mode = WAL');
      migrate(db);
    }
    return db;
  } catch (e: any) {
    if (e?.code === 'SQLITE_NOTADB' || /file is not a database/i.test(String(e?.message ?? ''))) {
      throw new Error(`数据库损坏，请执行 docgraph init --force 重建索引（${dbPath}）`);
    }
    throw e;
  }
}

export function migrate(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS nodes (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL,
      path TEXT, scope TEXT, domain TEXT, temp INTEGER DEFAULT 0,
      ticket_id TEXT, status TEXT, degraded INTEGER DEFAULT 0,
      hash TEXT, mtime INTEGER, desc TEXT DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS edges (
      from_id TEXT NOT NULL, to_id TEXT NOT NULL, kind TEXT NOT NULL,
      context TEXT DEFAULT '',
      PRIMARY KEY (from_id, to_id, kind, context)
    );
    CREATE INDEX IF NOT EXISTS idx_edges_from ON edges(from_id);
    CREATE INDEX IF NOT EXISTS idx_edges_to ON edges(to_id);
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
  `);
}

export function setMeta(db: Db, key: string, value: string): void {
  db.prepare('INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, value);
}
export function getMeta(db: Db, key: string): string | null {
  const row = db.prepare('SELECT value FROM meta WHERE key=?').get(key) as { value: string } | undefined;
  return row?.value ?? null;
}
