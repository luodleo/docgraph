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
  it('docgraph:domains 注释块解析为 indexRows（docs-index 聚合形态下映射不落可见表）', () => {
    const src = [
      '# demo',
      '',
      '<!-- docgraph:docs-index -->',
      '| 业务域 | 文档数 | Page | Controller | Flow | SQL | 入口文档 |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      '| 交易 | 4 | 1 | 1 | 1 | 1 | order |',
      '',
      '<!-- docgraph:domains',
      'controllers/trade/OrderController.md=交易',
      'pages/order.md=交易',
      '-->',
      '<!-- /docgraph -->',
    ].join('\n');
    const parsed2 = parseOverview('overview.md', src);
    expect(parsed2.indexRows).toHaveLength(2);
    expect(parsed2.indexRows).toContainEqual(
      { toPath: 'pages/order.md', domain: '交易', status: undefined });
    expect(parsed2.indexRows).toContainEqual(
      { toPath: 'controllers/trade/OrderController.md', domain: '交易', status: undefined });
  });
});
