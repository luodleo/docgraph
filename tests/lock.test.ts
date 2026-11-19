import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { acquireLock, releaseLock, removeLock, LockError } from '../src/lock.js';

function tmpRoot() { return fs.mkdtempSync(path.join(os.tmpdir(), 'docgraph-')); }

describe('lock', () => {
  it('占用中再获取抛 busy；释放后可获取', () => {
    const root = tmpRoot();
    acquireLock(root);
    try { acquireLock(root); expect.unreachable(); } catch (e: any) { expect(e.reason).toBe('busy'); }
    releaseLock(root);
    acquireLock(root);
    releaseLock(root);
  });
  it('10 分钟前的锁报 stale，force 可移除', () => {
    const root = tmpRoot();
    acquireLock(root);
    const past = new Date(Date.now() - 11 * 60 * 1000);
    fs.utimesSync(path.join(root, '.docgraph', 'lock'), past, past);
    try { acquireLock(root); expect.unreachable(); } catch (e: any) { expect(e.reason).toBe('stale'); }
    expect(removeLock(root, { force: true })).toBe('removed-stale');
  });
  it('死进程留下的锁直接回收，不再等 10 分钟', () => {
    const root = tmpRoot();
    const graphDir = path.join(root, '.docgraph');
    fs.mkdirSync(graphDir, { recursive: true });
    // 起一个立刻退出的子进程，拿到确定已死的 pid
    const dead = spawnSync(process.execPath, ['-e', ''], { encoding: 'utf8' });
    expect(dead.pid).toBeGreaterThan(0);
    fs.writeFileSync(path.join(graphDir, 'lock'), JSON.stringify({ pid: dead.pid, ts: Date.now() }));
    acquireLock(root); // 不再抛 busy/stale，直接接管
    releaseLock(root);
    // 正常占用语义不受影响
    acquireLock(root);
    try { acquireLock(root); expect.unreachable(); } catch (e: any) { expect(e.reason).toBe('busy'); }
    releaseLock(root);
  });
});
