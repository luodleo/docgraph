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
  it('init 后生成标记区间：docs-index 按业务域聚合、domains 注释块承载映射，手写区保留', () => {
    initIndex(root);
    const src = fs.readFileSync(overviewPath, 'utf8');
    expect(src).toContain('<!-- docgraph:docs-index -->');
    // 聚合行：一域一行（域、文档数、各类型计数、入口文档）
    expect(src).toMatch(/\| 交易 \| 3 \| 1 \| 1 \| 1 \| 0 \| order \|/);
    expect(src).toMatch(/\| 未标注业务域 \| 1 \| 0 \| 0 \| 0 \| 1 \|  \|/);
    // path→业务域 映射在注释块（markdown 不渲染），供 sync 富化业务域
    expect(src).toContain('<!-- docgraph:domains');
    expect(src).toContain('pages/order.md=交易');
    expect(src).toContain('controllers/trade/OrderController.md=交易');
    // 不再生成逐文档宽表：标记区间内无旧格式表头（fixture 中未标记的手工旧表保留不动，属既有只追加语义）
    const section = src.slice(src.indexOf('<!-- docgraph:docs-index -->'), src.indexOf('<!-- /docgraph -->'));
    expect(section).not.toContain('相关文档');
    expect(section).toContain('| 交易 | 3 | 1 | 1 | 1 | 0 | order |');
    expect(src).toContain('## 项目简介');
    expect(src).toContain('Spring Boot + Vue');
  });
  it('二次 sync 后业务域仍由注释块富化（聚合形态闭环）', () => {
    initIndex(root);
    syncIndex(root);
    const src = fs.readFileSync(overviewPath, 'utf8');
    expect(src).toContain('pages/order.md=交易');
    expect(src).toMatch(/\| 交易 \| 3 \|/);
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
