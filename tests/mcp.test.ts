import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initIndex } from '../src/indexer.js';
import { createTools } from '../src/mcp-server.js';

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
});
