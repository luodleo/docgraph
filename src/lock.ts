import fs from 'node:fs';
import { graphPaths } from './config.js';

export class LockError extends Error {
  constructor(public reason: 'busy' | 'stale', public ageMs: number) { super(reason); }
}

export function acquireLock(root: string): void {
  const { graphDir, lockPath } = graphPaths(root);
  fs.mkdirSync(graphDir, { recursive: true });
  try {
    fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, ts: Date.now() }), { flag: 'wx' });
  } catch (e: any) {
    if (e.code !== 'EEXIST') throw e;
    const ageMs = Date.now() - fs.statSync(lockPath).mtimeMs;
    throw new LockError(ageMs > 10 * 60 * 1000 ? 'stale' : 'busy', ageMs);
  }
}
export function releaseLock(root: string): void {
  try { fs.rmSync(graphPaths(root).lockPath, { force: true }); } catch { /* 忽略 */ }
}
/** 返回 'removed-stale' | 'removed' | 'none' */
export function removeLock(root: string, opts: { force?: boolean } = {}): string {
  const { lockPath } = graphPaths(root);
  if (!fs.existsSync(lockPath)) return 'none';
  const ageMs = Date.now() - fs.statSync(lockPath).mtimeMs;
  if (!opts.force && ageMs <= 10 * 60 * 1000) throw new LockError('busy', ageMs);
  fs.rmSync(lockPath, { force: true });
  return ageMs > 10 * 60 * 1000 ? 'removed-stale' : 'removed';
}
