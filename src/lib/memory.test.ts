import { beforeEach, describe, expect, test, vi } from 'vitest';

const state = vi.hoisted(() => ({ uid: 'asha' as string | null, fail: false, rows: [] as { id: string; user_id: string; content: string; created_at: string }[] }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  auth: { getSession: async () => ({ data: { session: state.uid ? { user: { id: state.uid } } : null }, error: null }) },
  from: () => {
    let action = 'select';
    let values: Record<string, string> = {};
    const filters: Record<string, string> = {};
    const query = {
      select: () => query,
      order: () => query,
      range: () => query,
      eq: (key: string, value: string) => { filters[key] = value; return query; },
      insert: (data: Record<string, string>) => { action = 'insert'; values = data; return query; },
      update: (data: Record<string, string>) => { action = 'update'; values = data; return query; },
      delete: () => { action = 'delete'; return query; },
      single: async () => { const result = await execute(); return { ...result, data: result.data?.[0] ?? null }; },
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => execute().then(resolve, reject),
    };
    async function execute() {
      if (state.fail) return { data: null, error: { message: 'offline' } };
      const matches = (row: Record<string, string>) => Object.entries(filters).every(([k,v]) => row[k] === v);
      if (action === 'insert') state.rows.push({ id: `row-${state.rows.length}`, user_id: values['user_id'] ?? '', content: values['content'] ?? '', created_at: '2026-12-05T20:10:00Z' });
      if (action === 'update') state.rows = state.rows.map((r) => matches(r) ? { ...r, ...values } : r);
      const data = action === 'insert' ? state.rows.slice(-1) : state.rows.filter(matches);
      if (action === 'delete') state.rows = state.rows.filter((r) => !matches(r));
      return { data, error: null };
    }
    return query;
  },
} }));

import { addMemory, loadMemories, refreshMemories, updateMemory } from './memory';

beforeEach(() => { state.uid = 'asha'; state.rows = []; state.fail = false; });
describe('durable account memories', () => {
  test('survives logout, cache clearing, and signing into the same account again', async () => {
    await addMemory('Remember my birthday is June 10.');
    state.uid = null;
    await expect(refreshMemories()).rejects.toThrow('Sign in');
    expect(loadMemories()).toEqual([]);
    state.uid = 'asha';
    await refreshMemories();
    expect(loadMemories().map((m) => m.content)).toEqual(['Remember my birthday is June 10.']);
  });
  test('another account cannot see or change the first account memories', async () => {
    const memory = await addMemory('My private birthday is June 10.');
    if (!memory) throw new Error('expected saved memory');
    state.uid = 'juma';
    await refreshMemories();
    expect(loadMemories()).toEqual([]);
    await expect(updateMemory(memory.id, 'Changed birthday.')).rejects.toThrow();
    expect(state.rows[0]?.content).toBe('My private birthday is June 10.');
  });
  test('a correction updates the existing cloud row instead of accumulating stale facts', async () => {
    const first = await addMemory('User lives in Dar es Salaam.');
    const corrected = await addMemory('User lives in Dodoma.');
    expect(corrected?.id).toBe(first?.id);
    expect(state.rows.map((r) => r.content)).toEqual(['User lives in Dodoma.']);
  });
  test('failed writes are not reported as saved', async () => {
    await refreshMemories();
    state.fail = true;
    await expect(addMemory('Remember my birthday is June 10.')).rejects.toThrow();
    expect(state.rows).toEqual([]);
    expect(loadMemories()).toEqual([]);
  });
});
