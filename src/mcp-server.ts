import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { statusIndex } from './indexer.js';
import { runChain, runDocs, runExplore, runImpact } from './query/run.js';
import { formatStatus } from './report.js';

export function statusText(root: string): string {
  return formatStatus(root, statusIndex(root));
}

/** 纯函数工具映射：MCP 注册与测试共用 */
export function createTools(root: string = process.cwd()) {
  return {
    docgraph_explore: (args: { query: string }) => runExplore(root, args.query),
    docgraph_impact: (args: { target: string }) => runImpact(root, args.target),
    docgraph_chain: (args: { target: string }) => runChain(root, args.target),
    docgraph_status: (_args: Record<string, never>) => statusText(root),
    docgraph_docs: (args: { type?: string; domain?: string }) => runDocs(root, args),
  };
}

export async function startMcpServer(): Promise<void> {
  const server = new McpServer({ name: 'docgraph', version: '0.1.0' });
  server.tool('docgraph_explore', '按关键词查找 .luodleo 文档与实体（接口/表/消息），返回命中与一跳关系', { query: z.string() },
    async (args) => ({ content: [{ type: 'text', text: createTools().docgraph_explore(args) }] }));
  server.tool('docgraph_impact', '影响面分析：改动某接口/表/文档波及的文档清单', { target: z.string() },
    async (args) => ({ content: [{ type: 'text', text: createTools().docgraph_impact(args) }] }));
  server.tool('docgraph_chain', '链路展开：从页面/Flow/接口沿关联展开调用链', { target: z.string() },
    async (args) => ({ content: [{ type: 'text', text: createTools().docgraph_chain(args) }] }));
  server.tool('docgraph_status', '索引状态：节点统计、解析异常、联邦端与 .gitignore 检查', {},
    async () => ({ content: [{ type: 'text', text: createTools().docgraph_status({}) }] }));
  await server.connect(new StdioServerTransport());
}

// 无自执行入口：由 cli.ts 的 `docgraph mcp` 或 package.json scripts.mcp 调用 startMcpServer()
