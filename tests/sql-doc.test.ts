import { describe, it, expect } from 'vitest';
import { parseSqlDoc } from '../src/parser/sql-doc.js';
import { fixture } from './helpers.js';

describe('parseSqlDoc', () => {
  const rel = 'sql/trade/001-init.sql';
  const parsed = parseSqlDoc(rel, fixture('repo-a/.luodleo/sql/trade/001-init.sql'));
  it('CREATE/ALTER 生成 table 实体（defines:true）', () => {
    expect(parsed.entities).toEqual([
      { id: 'table:orders', kind: 'table', name: 'orders', defines: true },
    ]);
    expect(parsed.edges).toEqual([
      { from: `doc:${rel}`, to: 'table:orders', kind: 'defines', context: '' },
    ]);
    expect(parsed.name).toBe('001-init');
  });
});
