import { describe, it, expect } from 'vitest';
import { parseFlow } from '../src/parser/flow.js';
import { fixture } from './helpers.js';

describe('parseFlow', () => {
  const rel = 'flows/order-submit.md';
  const parsed = parseFlow(rel, fixture('repo-a/.luodleo/flows/order-submit.md'));
  it('名称与描述', () => {
    expect(parsed.name).toBe('order-submit');
    expect(parsed.desc).toContain('用户提交订单');
  });
  it('多端关联表生成 multi_end 引用', () => {
    expect(parsed.docRefs).toContainEqual(
      { toPath: 'pages/order.md', kind: 'multi_end', context: '前端入口' });
    expect(parsed.docRefs).toContainEqual(
      { toPath: 'controllers/trade/OrderController.md', kind: 'multi_end', context: '业务后端' });
  });
  it('契约快照生成 api 实体与 contains 边', () => {
    expect(parsed.entities).toContainEqual(
      { id: 'api:POST /api/order', kind: 'api', name: 'createOrder', method: 'POST', apiPath: '/api/order', defines: false });
    expect(parsed.edges).toContainEqual(
      { from: `doc:${rel}`, to: 'api:POST /api/order', kind: 'contains', context: '' });
  });
  it('MQ 与表名抽取', () => {
    expect(parsed.edges).toContainEqual(
      { from: `doc:${rel}`, to: 'mq:order.created', kind: 'consumes', context: '' });
    expect(parsed.entities).toContainEqual(
      { id: 'table:orders', kind: 'table', name: 'orders', defines: false });
    expect(parsed.edges).toContainEqual(
      { from: `doc:${rel}`, to: 'table:orders', kind: 'mentions', context: '' });
  });
});
