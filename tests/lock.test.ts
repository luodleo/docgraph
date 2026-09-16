import { describe, it, expect } from 'vitest';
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
});
