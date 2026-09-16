import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initIndex, syncIndex } from '../src/indexer.js';

let root: string, overviewPath: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'docgraph-exp-'));
  fs.cpSync('tests/fixtures/repo-a/.luodleo', path.join(root, '.luodleo'), { recursive: true });
  overviewPath = path.join(root, '.luodleo/overview.md');
});

describe('export overview', () => {
  it('init 后生成标记区间与索引行，手写区保留', () => {
    initIndex(root);
    const src = fs.readFileSync(overviewPath, 'utf8');
    expect(src).toContain('<!-- docgraph:docs-index -->');
    expect(src).toContain('| order | Page | 交易 |');
    expect(src).toContain('## 项目简介');
    expect(src).toContain('Spring Boot + Vue');
  });
  it('tables-index 按表名合并：手工填写保留，新表追加', () => {
    initIndex(root);
    let src = fs.readFileSync(overviewPath, 'utf8');
    src = src.replace('| orders |  |  |  |', '| orders | 订单主表 | id | - |');
    fs.writeFileSync(overviewPath, src);
    fs.writeFileSync(path.join(root, '.luodleo/sql/trade/002-pay.sql'), 'CREATE TABLE pay_log (id BIGINT);\n');
    syncIndex(root);
    src = fs.readFileSync(overviewPath, 'utf8');
    expect(src).toContain('| orders | 订单主表 | id | - |');
    expect(src).toContain('| pay_log |  |  |  |');
  });
});
