import { describe, it, expect } from 'vitest';
import { parseController } from '../src/parser/controller.js';
import { fixture } from './helpers.js';

describe('parseController', () => {
  const rel = 'controllers/trade/OrderController.md';
  const parsed = parseController(rel, fixture('repo-a/.luodleo/controllers/trade/OrderController.md'));
  it('名称与描述', () => {
    expect(parsed.name).toBe('OrderController');
    expect(parsed.desc).toContain('订单域接口');
  });
  it('defines 接口实体与相关 Flow', () => {
    expect(parsed.entities).toContainEqual(
      { id: 'api:POST /api/order', kind: 'api', name: 'createOrder', method: 'POST', apiPath: '/api/order', defines: true });
    expect(parsed.docRefs).toContainEqual(
      { toPath: 'flows/order-submit.md', kind: 'related_flow', context: '' });
  });
  it('调用方生成 multi_end 引用', () => {
    expect(parsed.docRefs).toContainEqual(
      { toPath: 'pages/order.md', kind: 'multi_end', context: 'createOrder' });
  });
  it('MQ 抽取为 publishes', () => {
    expect(parsed.entities).toContainEqual(
      { id: 'mq:order.created', kind: 'mq', name: 'order.created', defines: false });
    expect(parsed.edges).toContainEqual(
      { from: `doc:${rel}`, to: 'mq:order.created', kind: 'publishes', context: '' });
  });
});
