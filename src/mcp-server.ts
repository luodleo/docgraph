import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import path from 'node:path';
import { statusIndex, buildInfo, staleReason } from './indexer.js';
import { runChain, runDocs, runExplore, runImpact } from './query/run.js';
import { formatStatus } from './report.js';
import { resolveProjectRoot } from './resolve.js';
import { SensitivePathError } from './path-guard.js';
import { VERSION } from './version.js';

export function statusText(root: string): string {
  return formatStatus(root, statusIndex(root));
}

/** 每个 MCP 会话对每个项目只提醒一次索引过期（对齐 codegraph index-version-warning） */
export class StaleWarningState {
  private readonly warned = new Set<string>();
  claim(root: string): boolean {
    const key = process.platform === 'win32' ? path.resolve(root).toLowerCase() : path.resolve(root);
    if (this.warned.has(key)) return false;
    this.warned.add(key);
    return true;
  }
}

export interface ToolArgs { projectPath?: string }

type ResolveResult = { root: string } | { error: string };

function resolveRootOrText(defaultRoot: string, projectPath?: string): ResolveResult {
  if (!projectPath) return { root: defaultRoot };
  try {
    const root = resolveProjectRoot(projectPath);
    if (root) return { root };
    return { error: `路径 ${projectPath} 及其上级目录均未找到 .docgraph 索引或 .luodleo 文档目录` };
  } catch (e) {
    if (e instanceof SensitivePathError) return { error: e.message };
    throw e;
  }
}

/** 纯函数工具映射：MCP 注册与测试共用；各工具可选 projectPath 指定要查询的项目 */
export function createTools(root: string = process.cwd()) {
  const warnings = new StaleWarningState();
  const guard = (text: string, r: string): string => {
    if (!warnings.claim(r)) return text;
    const info = buildInfo(r);
    if (!info) return text;
    const reason = staleReason(info.version, info.parser);
    if (!reason) return text;
    return `⚠️ 本项目 docgraph 索引建于旧版本（${reason}）。答案可能遗漏新版本解析结果，可在项目内执行 docgraph sync 重建。\n\n${text}`;
  };
  const call = <A extends ToolArgs>(fn: (r: string, args: A) => string) =>
    (args: A): string => {
      const r = resolveRootOrText(root, args.projectPath);
      if ('error' in r) return `> ⚠️ ${r.error}`;
      return guard(fn(r.root, args), r.root);
    };
  return {
    docgraph_explore: call<{ query: string } & ToolArgs>((r, a) => runExplore(r, a.query)),
    docgraph_impact: call<{ target: string } & ToolArgs>((r, a) => runImpact(r, a.target)),
    docgraph_chain: call<{ target: string } & ToolArgs>((r, a) => runChain(r, a.target)),
    docgraph_status: call<ToolArgs>((r) => statusText(r)),
    docgraph_docs: call<{ type?: string; domain?: string } & ToolArgs>((r, a) => runDocs(r, a)),
  };
}

const PROJECT_PATH_SCHEMA = {
  projectPath: z.string().optional()
    .describe('可选：要查询的项目路径（该目录或其上级须含 .docgraph 索引或 .luodleo 文档）；缺省为 MCP 启动目录'),
};

export async function startMcpServer(): Promise<void> {
  // stdio 传输独占 stdout：库代码任何 console.log 都会污染协议，MCP 模式下统一改道 stderr
  console.log = console.error;
  console.info = console.error;
  console.warn = console.error;
  // stdout 写入失败（宿主停止读取）即停机信号（对齐 codegraph stdout-teardown，issue #2991）：
  // stdin 仍开、宿主进程仍活，其他看门狗都发现不了这种失败
  let stopped = false;
  const shutdown = (): void => {
    if (stopped) return;
    stopped = true;
    try { (process.stdout as Partial<{ destroy(): void }>).destroy?.(); } catch { /* already gone */ }
    process.exit(0);
  };
  process.stdout.on('error', shutdown);
  process.stdout.on('close', shutdown);

  const server = new McpServer({ name: 'docgraph', version: VERSION });
  const tools = createTools();
  server.tool('docgraph_explore', '按关键词查找 .luodleo 文档与实体（接口/表/消息），返回命中与一跳关系', { query: z.string(), ...PROJECT_PATH_SCHEMA },
    async (args) => ({ content: [{ type: 'text', text: tools.docgraph_explore(args) }] }));
  server.tool('docgraph_impact', '影响面分析：改动某接口/表/文档波及的文档清单', { target: z.string(), ...PROJECT_PATH_SCHEMA },
    async (args) => ({ content: [{ type: 'text', text: tools.docgraph_impact(args) }] }));
  server.tool('docgraph_chain', '链路展开：从页面/Flow/接口沿关联展开调用链', { target: z.string(), ...PROJECT_PATH_SCHEMA },
    async (args) => ({ content: [{ type: 'text', text: tools.docgraph_chain(args) }] }));
  server.tool('docgraph_status', '索引状态：节点统计、解析异常、索引版本、联邦端与 .gitignore 检查', { ...PROJECT_PATH_SCHEMA },
    async (args) => ({ content: [{ type: 'text', text: tools.docgraph_status(args) }] }));
  server.tool('docgraph_docs', '文档清单：按类型/业务域列出 .luodleo 正常文档', {
    type: z.string().optional(), domain: z.string().optional(), ...PROJECT_PATH_SCHEMA,
  }, async (args) => ({ content: [{ type: 'text', text: tools.docgraph_docs(args) }] }));
  await server.connect(new StdioServerTransport());
}

// 无自执行入口：由 cli.ts 的 `docgraph mcp` 或 package.json scripts.mcp 调用 startMcpServer()
