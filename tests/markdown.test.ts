import { describe, it, expect } from 'vitest';
import { extractTables, sectionText, h1Name, firstLine, cellText } from '../src/parser/markdown.js';

const SRC = `# Page: order

> 引用说明。

## 概述

- **页面职责**：订单提交与列表。
- **业务场景**：用户下单。

## 接口调用契约

| 接口 | 方法 | 路径 |
|------|------|------|
| \`createOrder\` | POST | \`/api/order\` |

## 注意事项与坑

- [位置：\`src/views/order.vue\`] 防重复点击。
`;

describe('markdown helpers', () => {
  it('h1Name 取冒号后名称', () => {
    expect(h1Name(SRC)).toBe('order');
    expect(h1Name('# 设计文档：订单视频')).toBe('订单视频');
    expect(h1Name('无标题')).toBeNull();
  });
  it('sectionText 取节区', () => {
    const sec = sectionText(SRC, '概述');
    expect(sec).toContain('订单提交与列表');
    expect(sec).not.toContain('接口调用契约');
    expect(sectionText(SRC, '不存在的节')).toBe('');
  });
  it('extractTables 解析表头与行', () => {
    const tables = extractTables(SRC);
    expect(tables).toHaveLength(1);
    expect(tables[0].header).toEqual(['接口', '方法', '路径']);
    expect(tables[0].rows[0]).toEqual(['createOrder', 'POST', '/api/order']);
  });
  it('firstLine 去列表符与加粗前缀', () => {
    expect(firstLine(sectionText(SRC, '概述'))).toBe('订单提交与列表。');
  });
  it('cellText 去链接保留文本', () => {
    expect(cellText('`pages/a.md`')).toBe('pages/a.md');
    expect(cellText('[flow](flows/a.md)')).toBe('flow');
  });
});
