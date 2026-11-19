import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** 敏感目录被作为查询项目打开（对齐 codegraph 1.6.3 安全修复 #2929/#3012 的思路） */
export class SensitivePathError extends Error {}

function sensitiveRoots(): string[] {
  const roots = [path.join(os.homedir(), '.ssh')];
  if (process.platform === 'win32') roots.push('C:\\Windows');
  else roots.push('/etc');
  return roots;
}

function normalize(p: string): string {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

/**
 * 拒绝以敏感目录（~/.ssh、/etc、C:\Windows）作为查询项目。
 * 先做 realpath 解析，防符号链接/交接点/大小写变体绕过（win32 大小写不敏感，统一转小写比较）。
 */
export function assertSafeProjectPath(p: string): void {
  let real: string;
  try { real = fs.realpathSync.native(p); } catch { real = path.resolve(p); }
  const target = normalize(real);
  for (const s of sensitiveRoots()) {
    const ns = normalize(s);
    if (target === ns || target.startsWith(ns + path.sep)) {
      throw new SensitivePathError(`拒绝以敏感目录 ${s} 作为查询项目（来自路径 ${p}）`);
    }
  }
}
