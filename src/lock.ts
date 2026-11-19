import fs from 'node:fs';
import { graphPaths } from './config.js';

export class LockError extends Error {
  constructor(public reason: 'busy' | 'stale', public ageMs: number) { super(reason); }
}

/** pid 是否仍在运行（Windows 上 kill(pid, 0) 可作存在性探针；EPERM = 存在但无权发信号 */
function pidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; }
  catch (e: any) { return e?.code === 'EPERM'; }
}

function readLockPid(lockPath: string): number | null {
  try {
    const pid = JSON.parse(fs.readFileSync(lockPath, 'utf8'))?.pid;
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch { return null; }
}

function writeLock(lockPath: string): void {
  fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, ts: Date.now() }), { flag: 'wx' });
}

export function acquireLock(root: string): void {
  const { graphDir, lockPath } = graphPaths(root);
  fs.mkdirSync(graphDir, { recursive: true });
  // 死进程留下的锁直接回收重试（最多 3 次，对齐 codegraph writer-lock 的归属校验思路）；
  // 活进程的锁维持 busy/stale 语义不变
  for (let attempt = 0; ; attempt++) {
    try { writeLock(lockPath); return; }
    catch (e: any) {
      if (e.code !== 'EEXIST') throw e;
      const ageMs = Date.now() - fs.statSync(lockPath).mtimeMs;
      const pid = readLockPid(lockPath);
      if (pid !== null && !pidAlive(pid)) {
        if (attempt < 2) { try { fs.rmSync(lockPath, { force: true }); } catch { /* 竞态：他窗口同时回收，下一轮写锁见分晓 */ } continue; }
        throw new LockError('stale', ageMs);
      }
      throw new LockError(ageMs > 10 * 60 * 1000 ? 'stale' : 'busy', ageMs);
    }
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
