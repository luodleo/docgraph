import { describe, it, expect } from 'vitest';
import { parseTemp } from '../src/parser/temp.js';
import { fixture } from './helpers.js';

describe('parseTemp', () => {
  it('task：名称、状态、desc', () => {
    const p = parseTemp('pages/order.20260807-video.task.md',
      fixture('repo-a/.luodleo/pages/order.20260807-video.task.md'),
      { kind: 'task' });
    expect(p.name).toBe('订单视频');
    expect(p.status).toBe('待开始');
    expect(p.desc).toContain('加视频');
  });
});
