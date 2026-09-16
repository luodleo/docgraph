import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initIndex } from '../src/indexer.js';
import { runExplore, runImpact, runChain, runDocs } from '../src/query/run.js';

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'docgraph-q-'));
  fs.cpSync(path.resolve('tests/fixtures/repo-a/.luodleo'), path.join(root, '.luodleo'), { recursive: true });
  initIndex(root);
});

describe('查询', () => {
  it('explore 命中文档与实体', () => {
    const out = runExplore(root, 'order');
    expect(out).toContain('doc:pages/order.md');
    expect(out).toContain('api:POST /api/order');
  });
  it('impact 从接口波及页面/Controller/Flow', () => {
    const out = runImpact(root, 'POST /api/order');
    expect(out).toContain('pages/order.md');
    expect(out).toContain('OrderController.md');
    expect(out).toContain('order-submit.md');
  });
  it('impact 未命中给出提示', () => {
    expect(runImpact(root, '不存在的目标')).toContain('未找到目标');
  });
  it('chain 从页面展开链路', () => {
    const out = runChain(root, 'order');
    expect(out).toContain('api:POST /api/order');
    expect(out).toContain('OrderController');
  });
  it('docs 按类型过滤', () => {
    const out = runDocs(root, { type: 'flow' });
    expect(out).toContain('order-submit');
    expect(out).not.toContain('pages/order.md');
  });
});
