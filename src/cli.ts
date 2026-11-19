#!/usr/bin/env node
import { Command } from 'commander';
import fs from 'node:fs';
import path from 'node:path';
import { initIndex, syncIndex, statusIndex, staleReason } from './indexer.js';
import { runExplore, runImpact, runChain, runDocs } from './query/run.js';
import { removeLock, LockError } from './lock.js';
import { exportOverview } from './export-overview.js';
import { formatStatus, formatSyncReport } from './report.js';
import { startMcpServer } from './mcp-server.js';
import { VERSION } from './version.js';

function handleLockError(e: unknown): void {
  if (e instanceof LockError) {
    if (e.reason === 'busy') console.error('其他会话正在索引，请等待其完成后重试');
    else console.error(`检测到残留死锁（${(e.ageMs / 60000).toFixed(1)} 分钟）。确认其他窗口无索引任务后可执行 docgraph unlock`);
    process.exitCode = 2;
    return;
  }
  throw e;
}

function ensureGitignore(root: string): void {
  const gi = path.join(root, '.gitignore');
  const lines = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8').split(/\r?\n/) : [];
  if (lines.some(l => ['.docgraph', '.docgraph/'].includes(l.trim()))) return;
  fs.appendFileSync(gi, `${lines.length && lines[lines.length - 1] !== '' ? '\n' : ''}.docgraph/\n`);
  console.log('已在 .gitignore 追加 .docgraph/ 条目');
}

const program = new Command();
program
  .name('docgraph')
  .description('luodleo 文档知识图谱：.luodleo/ 派生索引查询')
  .version(VERSION, '-V, --version', '显示版本号')
  .option('--root <path>', '项目根目录（默认当前目录）', process.cwd());

program.command('init')
  .description('全量建索引')
  .option('--force', '忽略现有索引，强制全量重建（数据库损坏时用此重建）')
  .action(() => {
    const root = program.opts().root;
    try {
      console.log(formatSyncReport(initIndex(root)));
      ensureGitignore(root);
    } catch (e) { handleLockError(e); }
  });

program.command('sync').description('增量刷新索引并重建 overview 三表').action(() => {
  try { console.log(formatSyncReport(syncIndex(program.opts().root))); }
  catch (e) { handleLockError(e); }
});

program.command('status')
  .description('索引状态')
  .option('--strict', '索引缺失/损坏/过期时退出码非零（供脚本/CI 使用，对齐 codegraph status --strict）')
  .action((opts: { strict?: boolean }) => {
    const root = program.opts().root;
    const s = statusIndex(root);
    console.log(formatStatus(root, s));
    if (opts.strict) {
      if (!s.indexed) { console.error('严格模式：无索引'); process.exitCode = 1; return; }
      const stale = staleReason(s.indexVersion, s.parserVersion);
      if (stale) { console.error(`严格模式：索引过期（${stale}）`); process.exitCode = 1; }
    }
  });

program.command('unlock').description('移除残留锁文件（确认死锁后使用）').action(() => {
  console.log(removeLock(program.opts().root, { force: true }));
});

program.command('explore').argument('<关键词>').description('查找文档/实体').action((kw: string) => {
  console.log(runExplore(program.opts().root, kw));
});

program.command('impact').argument('<目标>').description('影响面分析（接口/表/文档）').action((target: string) => {
  console.log(runImpact(program.opts().root, target));
});

program.command('chain').argument('<目标>').description('链路展开').action((target: string) => {
  console.log(runChain(program.opts().root, target));
});

program.command('docs').option('--type <type>', 'page/controller/flow/sql/overview')
  .option('--domain <domain>', '业务域').action((opts: { type?: string; domain?: string }) => {
    console.log(runDocs(program.opts().root, opts));
  });

program.command('export').description('重建 overview 三表').action(() => {
  console.log(exportOverview(program.opts().root));
});

program.command('mcp').description('启动 MCP server（stdio）').action(async () => {
  await startMcpServer();
});

program.parse(process.argv);
