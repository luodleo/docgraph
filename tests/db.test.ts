import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb, setMeta, getMeta } from '../src/db.js';

function tmpRoot() { return fs.mkdtempSync(path.join(os.tmpdir(), 'docgraph-')); }

describe('db', () => {
  it('migrate 建表并可写入', () => {
    const db = openDb(path.join(tmpRoot(), 'g.sqlite'));
    db.prepare("INSERT INTO nodes(id,kind,name) VALUES('doc:pages/a.md','page','a')").run();
    const row = db.prepare("SELECT name FROM nodes WHERE id='doc:pages/a.md'").get() as any;
    expect(row.name).toBe('a');
    setMeta(db, 'last_sync', 'x');
    expect(getMeta(db, 'last_sync')).toBe('x');
    db.close();
  });
  it('readonly 打开不存在的库抛错', () => {
    expect(() => openDb(path.join(tmpRoot(), 'none.sqlite'), { readonly: true })).toThrow();
  });
});
