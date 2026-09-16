import { describe, it, expect } from 'vitest';
import { parsePage } from '../src/parser/page.js';
import { fixture } from './helpers.js';

describe('parsePage', () => {
  const parsed = parsePage('pages/order.md', fixture('repo-a/.luodleo/pages/order.md'));
  it('名称与描述', () => {
    expect(parsed.name).toBe('order');
    expect(parsed.desc).toContain('订单提交与列表');
  });
  it('相关 Flow 引用', () => {
    expect(parsed.docRefs).toEqual([
      { toPath: 'flows/order-submit.md', kind: 'related_flow', context: '' },
    ]);
  });
  it('接口实体（引用方）与 calls 边', () => {
    expect(parsed.entities).toEqual([
      { id: 'api:POST /api/order', kind: 'api', name: 'createOrder', method: 'POST', apiPath: '/api/order', defines: false },
    ]);
    expect(parsed.edges).toEqual([
      { from: 'doc:pages/order.md', to: 'api:POST /api/order', kind: 'calls', context: '' },
    ]);
  });
});
