import { describe, it, expect, beforeEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Windows 下 Node ≥20.12 禁止 execFile 直接 spawn .cmd（EINVAL），改用 node --import tsx 起真实 CLI 子进程
function cli(args: string[]): string {
  return execFileSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', ...args], { cwd: process.cwd(), encoding: 'utf8' });
}

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'docgraph-cli-'));
  fs.cpSync('tests/fixtures/repo-a/.luodleo', path.join(root, '.luodleo'), { recursive: true });
});

describe('CLI', () => {
  it('--help 列出全部命令', () => {
    expect(cli(['--help'])).toContain('explore');
    expect(cli(['--help'])).toContain('impact');
  });
  it('init → status → explore 端到端', () => {
    const initOut = cli(['--root', root, 'init']);
    expect(initOut).toContain('新增');
    const statusOut = cli(['--root', root, 'status']);
    expect(statusOut).toContain('已索引');
    expect(statusOut).toContain('.gitignore');
    const exploreOut = cli(['--root', root, 'explore', 'order']);
    expect(exploreOut).toContain('doc:pages/order.md');
  });
  it('init 后 .gitignore 自动补 .docgraph 条目', () => {
    fs.writeFileSync(path.join(root, '.gitignore'), 'node_modules/\n');
    cli(['--root', root, 'init']);
    expect(fs.readFileSync(path.join(root, '.gitignore'), 'utf8')).toContain('.docgraph');
  });
});
