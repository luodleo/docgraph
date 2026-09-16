/** 启发式抽取 MQ 主题/队列；附近文本含"消费/接收/consume"判 consumes，否则 publishes */
export function extractMq(src: string): { name: string; action: 'consumes' | 'publishes' }[] {
  const out = new Map<string, 'consumes' | 'publishes'>();
  for (const m of src.matchAll(/(topic|queue)[`\/\s：:]+([A-Za-z0-9._-]+)/gi)) {
    const win = src.slice(Math.max(0, m.index! - 40), m.index! + 60);
    const action = /消费|接收|consume/i.test(win) ? 'consumes' : 'publishes';
    if (!out.has(m[2])) out.set(m[2], action);
  }
  return [...out.entries()].map(([name, action]) => ({ name, action }));
}

/** 启发式抽取表名：「表」后跟标识符 */
export function extractTablesMentioned(src: string): string[] {
  const out = new Set<string>();
  for (const m of src.matchAll(/表[`\s：:]+([a-zA-Z][A-Za-z0-9_]*)/g)) out.add(m[1]);
  return [...out];
}
