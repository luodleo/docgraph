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
  it('预置活跃锁文件时 init 报 busy 并以退出码 2 结束', () => {
    // 选 busy 路径：锁文件刚写入、mtime 即当前时间，ageMs 极小必判 busy，
    // 无需像 stale 那样回拨 mtime（Windows 上 utimes 粒度易抖动），更确定。
    // 锁文件路径与格式对齐 src/lock.ts 的 acquireLock：root/.docgraph/lock，内容为 { pid, ts } JSON。
    const graphDir = path.join(root, '.docgraph');
    fs.mkdirSync(graphDir, { recursive: true });
    fs.writeFileSync(path.join(graphDir, 'lock'), JSON.stringify({ pid: process.pid, ts: Date.now() }));
    let status: number | undefined;
    let stderr = '';
    try {
      cli(['--root', root, 'init']);
    } catch (e: any) {
      // execFileSync 在非零退出时抛错，status 即退出码，stderr 为子进程错误输出
      status = e.status;
      stderr = e.stderr ?? '';
    }
    expect(status).toBe(2);
    expect(stderr).toContain('其他会话正在索引');
  });
  it('graph.sqlite 损坏时 sync 抛中文恢复指引而非英文栈', () => {
    // 写入非 SQLite 字节损坏 graph.sqlite，sync 经 openDb 收口应报中文指引
    const graphDir = path.join(root, '.docgraph');
    fs.mkdirSync(graphDir, { recursive: true });
    fs.writeFileSync(path.join(graphDir, 'graph.sqlite'), Buffer.from('not a sqlite db'));
    let stderr = '';
    try {
      cli(['--root', root, 'sync']);
    } catch (e: any) {
      stderr = e.stderr ?? '';
    }
    expect(stderr).toContain('数据库损坏');
    expect(stderr).toContain('docgraph init --force');
    expect(stderr).not.toContain('SqliteError');
  });
  it('status --strict：无索引/索引过期退出码非零，新鲜索引为 0', async () => {
    let err: any;
    try { cli(['--root', root, 'status', '--strict']); } catch (e: any) { err = e; }
    expect(err?.status).toBe(1);
    cli(['--root', root, 'init']);
    expect(cli(['--root', root, 'status', '--strict'])).toContain('已索引');
    // 篡改版本号模拟过期索引
    const { openDb, setMeta } = await import('../src/db.js');
    const db = openDb(path.join(root, '.docgraph', 'graph.sqlite'));
    setMeta(db, 'docgraph_version', '0.0.1');
    db.close();
    err = undefined;
    try { cli(['--root', root, 'status', '--strict']); } catch (e: any) { err = e; }
    expect(err?.status).toBe(1);
    expect((err?.stderr ?? '') + (err?.stdout ?? '')).toContain('索引过期');
  });
});
