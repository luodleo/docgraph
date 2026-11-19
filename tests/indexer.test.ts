import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initIndex, syncIndex, statusIndex } from '../src/indexer.js';
import { openDb, getMeta } from '../src/db.js';
import { VERSION, PARSER_VERSION } from '../src/version.js';

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'docgraph-index-'));
  fs.cpSync(path.resolve('tests/fixtures/repo-a/.luodleo'), path.join(root, '.luodleo'), { recursive: true });
});

describe('indexer', () => {
  it('initIndex 全量建索引', () => {
    const report = initIndex(root);
    expect(report.added).toBeGreaterThanOrEqual(5); // page/controller/flow/sql + 临时任务文档（overview.md 已废除不入库）
    expect(report.errors).toEqual([]);
    const db = openDb(path.join(root, '.docgraph', 'graph.sqlite'), { readonly: true });
    const page = db.prepare("SELECT domain FROM nodes WHERE id='doc:pages/order.md'").get() as any;
    expect(page.domain).toBe('交易');
    const api = db.prepare("SELECT * FROM nodes WHERE id='api:POST /api/order'").get() as any;
    expect(api.kind).toBe('api');
    expect(api.path).toBe('controllers/trade/OrderController.md');
    const edgeCount = (db.prepare('SELECT COUNT(*) c FROM edges').get() as any).c;
    expect(edgeCount).toBeGreaterThanOrEqual(9); // overview.md 废除后不再产生 mentions/overview_index 边
    db.close();
  });
  it('syncIndex 增量：变更重解析、删除清理', () => {
    initIndex(root);
    fs.appendFileSync(path.join(root, '.luodleo/pages/order.md'), '\n追加一行\n');
    let report = syncIndex(root);
    expect(report.updated).toBeGreaterThanOrEqual(1);
    expect(report.added).toBe(0);
    fs.rmSync(path.join(root, '.luodleo/pages/order.md'));
    report = syncIndex(root);
    expect(report.removed).toBeGreaterThanOrEqual(1);
    const db = openDb(path.join(root, '.docgraph', 'graph.sqlite'), { readonly: true });
    expect(db.prepare("SELECT COUNT(*) c FROM nodes WHERE id='doc:pages/order.md'").get() as any).toEqual({ c: 0 });
    db.close();
  });
  it('syncIndex 幂等：hash 未变不重解析', () => {
    initIndex(root);
    const countAll = () => {
      const db = openDb(path.join(root, '.docgraph', 'graph.sqlite'), { readonly: true });
      const nodes = (db.prepare("SELECT COUNT(*) c FROM nodes WHERE kind IN ('page','controller','flow','sql','task','bug','progress')").get() as any).c;
      const edges = (db.prepare('SELECT COUNT(*) c FROM edges').get() as any).c;
      db.close();
      return { nodes, edges };
    };
    const before = countAll();
    const report = syncIndex(root);
    // 核心契约：全部 hash 未变 → 零重解析、零变更
    expect(report.total).toBe(0);
    expect(report.added).toBe(0);
    expect(report.updated).toBe(0);
    expect(report.removed).toBe(0);
    expect(report.errors).toEqual([]);
    // DB 状态稳定：doc 节点数与边数均不变
    expect(countAll()).toEqual(before);
  });
  it('statusIndex 报告计数与 degraded', () => {
    initIndex(root);
    const s = statusIndex(root);
    expect(s.indexed).toBe(true);
    expect(s.counts.page).toBe(1);
    expect(s.counts.flow).toBe(1);
    expect(s.degraded).toEqual([]);
    expect(s.lastSync).toBeTruthy();
  });
  it('索引写入 docgraph/parser 版本，statusIndex 读回；旧索引版本可判过期', () => {
    initIndex(root);
    const db = openDb(path.join(root, '.docgraph', 'graph.sqlite'), { readonly: true });
    expect(getMeta(db, 'docgraph_version')).toBe(VERSION);
    expect(getMeta(db, 'parser_version')).toBe(PARSER_VERSION);
    db.close();
    const s = statusIndex(root);
    expect(s.indexVersion).toBe(VERSION);
    expect(s.parserVersion).toBe(PARSER_VERSION);
  });
  it('业务域来自文档 frontmatter（overview.md 废除后注册表长在事实源上）', async () => {
    const { runExplore } = await import('../src/query/run.js');
    initIndex(root);
    const db = openDb(path.join(root, '.docgraph', 'graph.sqlite'), { readonly: true });
    expect((db.prepare("SELECT domain FROM nodes WHERE id='doc:controllers/trade/OrderController.md'").get() as any).domain).toBe('交易');
    expect((db.prepare("SELECT domain FROM nodes WHERE id='doc:sql/trade/001-init.sql'").get() as any).domain).toBeNull();
    db.close();
    // 未标注 domain 的文档查询时无域标注；overview.md 不参与索引
    expect(runExplore(root, 'order')).toContain('doc:pages/order.md');
  });
  it('docs --type flow 列出涉及端（替代已废除的 flows-index 表）', async () => {
    const { runDocs } = await import('../src/query/run.js');
    initIndex(root);
    expect(runDocs(root, { type: 'flow' })).toContain('涉及端');
  });
});
