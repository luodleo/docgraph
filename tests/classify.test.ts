import { describe, it, expect } from 'vitest';
import { classifyDoc } from '../src/parser/classify.js';

describe('classifyDoc', () => {
  it('目录分类与 scope', () => {
    expect(classifyDoc('pages/order.md')).toMatchObject({ kind: 'page', temp: false, scope: null });
    expect(classifyDoc('pages/web/order.md')).toMatchObject({ kind: 'page', scope: 'web' });
    expect(classifyDoc('controllers/trade/OrderController.md')).toMatchObject({ kind: 'controller', scope: 'trade' });
    expect(classifyDoc('flows/order-submit.md')).toMatchObject({ kind: 'flow', scope: null });
    expect(classifyDoc('sql/trade/001-init.sql')).toMatchObject({ kind: 'sql', scope: 'trade' });
  });
  it('临时文档优先识别并取 ticketId', () => {
    expect(classifyDoc('pages/order.20260807-video.task.md'))
      .toMatchObject({ kind: 'task', temp: true, ticketId: '20260807-video' });
    expect(classifyDoc('controllers/trade/Order.20260807-x.bug.progress.md'))
      .toMatchObject({ kind: 'progress', ticketId: '20260807-x' });
  });
  it('排除状态文件与路径主本', () => {
    for (const rel of ['tickets/20260807-x.md', '.active-docs.md', '.active-ticket', 'flows/project-path.md'])
      expect(classifyDoc(rel)).toBeNull();
  });
  it('overview.md 已废除：残留文件不参与索引', () => {
    expect(classifyDoc('overview.md')).toBeNull();
  });
  it('未知文件返回 null', () => {
    expect(classifyDoc('README.md')).toBeNull();
    expect(classifyDoc('pages/order.txt')).toBeNull();
  });
});
