import fs from 'node:fs';
import path from 'node:path';
import { assertSafeProjectPath } from './path-guard.js';

/**
 * 自给定路径向上解析项目根：含 .docgraph 索引或 .luodleo 文档目录的最近目录
 * （对齐 codegraph MCP per-project 解析：一个 MCP server 可服务多项目）。
 * 未找到返回 null；敏感目录抛 SensitivePathError。
 */
export function resolveProjectRoot(from: string): string | null {
  assertSafeProjectPath(from);
  let cur = path.resolve(from);
  for (;;) {
    if (fs.existsSync(path.join(cur, '.docgraph')) || fs.existsSync(path.join(cur, '.luodleo'))) return cur;
    const parent = path.dirname(cur);
    if (parent === cur) return null;
    cur = parent;
  }
}
