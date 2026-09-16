import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initIndex } from '../src/indexer.js';
import { runExplore } from '../src/query/run.js';

let base: string, repoA: string, repoB: string;
beforeEach(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), 'docgraph-fed-'));
  repoA = path.join(base, 'repo-a');
  repoB = path.join(base, 'repo-b');
  fs.cpSync('tests/fixtures/repo-a/.luodleo', path.join(repoA, '.luodleo'), { recursive: true });
  fs.cpSync('tests/fixtures/repo-b/.luodleo', path.join(repoB, '.luodleo'), { recursive: true });
  fs.writeFileSync(path.join(repoA, '.luodleo/flows/project-path.md'),
    `# 项目路径\n\n- 项目根目录：${base}\n- 端 web：${repoA}\n- 端 trade：${repoB}\n- 端 ghost：${path.join(base, 'nope')}\n`);
  initIndex(repoA);
  initIndex(repoB);
});

describe('联邦查询', () => {
  it('explore 聚合对端结果并标注端名', () => {
    const out = runExplore(repoA, 'pay');
    expect(out).toContain('PayController');
    expect(out).toContain('[trade]');
  });
  it('missing 端输出提示', () => {
    const out = runExplore(repoA, 'order');
    expect(out).toContain('ghost');
    expect(out).toContain('无索引');
  });
  it('本端与其他端均无索引时降级为中文提示且不抛异常', () => {
    const repoC = path.join(base, 'repo-c');
    fs.mkdirSync(path.join(repoC, '.luodleo', 'flows'), { recursive: true });
    fs.writeFileSync(path.join(repoC, '.luodleo', 'flows', 'project-path.md'),
      `# 项目路径\n\n- 端 ghost：${path.join(base, 'nope')}\n`);
    expect(() => runExplore(repoC, 'pay')).not.toThrow();
    const out = runExplore(repoC, 'pay');
    expect(out).toContain('无索引');
    expect(out).toContain('docgraph init');
  });
});
