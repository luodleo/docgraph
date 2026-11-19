import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initIndex } from '../src/indexer.js';
import { createTools } from '../src/mcp-server.js';
import { openDb, setMeta } from '../src/db.js';

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'docgraph-mcp-'));
  fs.cpSync('tests/fixtures/repo-a/.luodleo', path.join(root, '.luodleo'), { recursive: true });
  initIndex(root);
});

describe('MCP tools', () => {
  it('docgraph_explore / impact / chain / status', () => {
    const tools = createTools(root);
    expect(tools.docgraph_explore({ query: 'order' })).toContain('doc:pages/order.md');
    expect(tools.docgraph_impact({ target: 'POST /api/order' })).toContain('OrderController.md');
    expect(tools.docgraph_chain({ target: 'order' })).toContain('api:POST /api/order');
    expect(tools.docgraph_status({})).toContain('已索引');
  });
  it('索引记录版本；旧版本索引首次回答提醒一次后不再重复', () => {
    // 模拟旧版本构建的索引
    const dbFile = path.join(root, '.docgraph', 'graph.sqlite');
    const db = openDb(dbFile);
    setMeta(db, 'docgraph_version', '0.0.1');
    db.close();
    const tools = createTools(root);
    const first = tools.docgraph_explore({ query: 'order' });
    expect(first).toContain('索引建于旧版本');
    expect(tools.docgraph_explore({ query: 'order' })).not.toContain('索引建于旧版本');
    // status 显示索引版本与当前版本的差异
    expect(createTools(root).docgraph_status({})).toContain('0.0.1');
    expect(createTools(root).docgraph_status({})).toContain('索引过期');
  });
  it('projectPath 解析对端项目；无索引路径与敏感目录返回提示而非抛异常', () => {
    const other = fs.mkdtempSync(path.join(os.tmpdir(), 'docgraph-mcp-other-'));
    fs.cpSync('tests/fixtures/repo-b/.luodleo', path.join(other, '.luodleo'), { recursive: true });
    initIndex(other);
    const nested = path.join(other, 'sub', 'dir');
    fs.mkdirSync(nested, { recursive: true });
    const tools = createTools(root);
    expect(tools.docgraph_explore({ query: 'pay', projectPath: nested })).toContain('PayController');
    const noIndex = fs.mkdtempSync(path.join(os.tmpdir(), 'docgraph-mcp-none-'));
    expect(tools.docgraph_explore({ query: 'x', projectPath: noIndex })).toContain('均未找到');
    expect(tools.docgraph_explore({ query: 'x', projectPath: path.join(os.homedir(), '.ssh') })).toContain('敏感目录');
  });
});
