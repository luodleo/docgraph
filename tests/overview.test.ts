import { describe, it, expect } from 'vitest';
import { parseOverview } from '../src/parser/overview.js';
import { fixture } from './helpers.js';

describe('parseOverview', () => {
  const parsed = parseOverview('overview.md', fixture('repo-a/.luodleo/overview.md'));
  it('项目名与简介', () => {
    expect(parsed.name).toBe('demo');
    expect(parsed.desc).toContain('演示项目');
  });
  it('业务域索引行（domain/status）', () => {
    expect(parsed.indexRows).toContainEqual(
      { toPath: 'pages/order.md', domain: '交易', status: '正常' });
    expect(parsed.indexRows).toContainEqual(
      { toPath: 'controllers/trade/OrderController.md', domain: '交易', status: '正常' });
  });
  it('跨端 Flow 总览生成 overview_index 引用', () => {
    expect(parsed.docRefs).toContainEqual(
      { toPath: 'flows/order-submit.md', kind: 'overview_index', context: '' });
  });
  it('数据表关系生成 table mentions', () => {
    expect(parsed.entities).toContainEqual(
      { id: 'table:orders', kind: 'table', name: 'orders', defines: false });
  });
});
