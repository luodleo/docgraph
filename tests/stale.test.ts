import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initIndex, syncIndex } from '../src/indexer.js';
import { findStaleDocs } from '../src/stale.js';
import { openDb } from '../src/db.js';
import { runExplore } from '../src/query/run.js';

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'docgraph-stale-'));
  fs.cpSync(path.resolve('tests/fixtures/repo-a/.luodleo'), path.join(root, '.luodleo'), { recursive: true });
  initIndex(root);
});

describe('答案新鲜度', () => {
  it('索引后未改动：无过期文档', () => {
    const db = openDb(path.join(root, '.docgraph', 'graph.sqlite'), { readonly: true });
    expect(findStaleDocs(db, path.join(root, '.luodleo'))).toEqual([]);
    db.close();
  });
  it('改动文档后列入过期清单（mtime + hash 双确认）', () => {
    fs.appendFileSync(path.join(root, '.luodleo/pages/order.md'), '\n追加一行\n');
    const db = openDb(path.join(root, '.docgraph', 'graph.sqlite'), { readonly: true });
    expect(findStaleDocs(db, path.join(root, '.luodleo'))).toContain('pages/order.md');
    db.close();
  });
  it('内容改动后列入过期，sync 后消除', () => {
    fs.appendFileSync(path.join(root, '.luodleo/pages/order.md'), '\n追加一行\n');
    expect(runExplore(root, 'order')).toContain('答案可能过期');
    syncIndex(root);
    expect(runExplore(root, 'order')).not.toContain('答案可能过期');
  });
  it('仅回拨 mtime 内容未变时不误报（复制目录/检出不刷新索引的场景）', () => {
    const past = new Date(Date.now() - 60 * 1000);
    fs.utimesSync(path.join(root, '.luodleo/pages/order.md'), past, past);
    expect(runExplore(root, 'order')).not.toContain('答案可能过期');
  });
});
