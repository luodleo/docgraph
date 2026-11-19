import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveProjectRoot } from '../src/resolve.js';
import { assertSafeProjectPath, SensitivePathError } from '../src/path-guard.js';

describe('per-call projectPath 解析', () => {
  it('含 .luodleo 的目录即项目根；子目录向上解析；无标记返回 null', () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'docgraph-resolve-'));
    const repo = path.join(base, 'my-repo');
    fs.mkdirSync(path.join(repo, '.luodleo'), { recursive: true });
    const nested = path.join(repo, 'src', 'deep');
    fs.mkdirSync(nested, { recursive: true });
    expect(resolveProjectRoot(repo)).toBe(path.resolve(repo));
    expect(resolveProjectRoot(nested)).toBe(path.resolve(repo));
    const orphan = path.join(base, 'orphan');
    fs.mkdirSync(orphan, { recursive: true });
    expect(resolveProjectRoot(orphan)).toBeNull();
  });
  it('敏感目录（~/.ssh、C:\\Windows）拒绝作为查询项目，大小写变体也不放过', () => {
    expect(() => assertSafeProjectPath(path.join(os.homedir(), '.ssh'))).toThrow(SensitivePathError);
    expect(() => assertSafeProjectPath(path.join(os.homedir(), '.SSH', 'id_rsa'))).toThrow(SensitivePathError);
    expect(() => assertSafeProjectPath('C:\\Windows\\System32')).toThrow(SensitivePathError);
    expect(() => assertSafeProjectPath('c:\\windows')).toThrow(SensitivePathError);
  });
});
