import { describe, expect, test } from 'vitest';
import { accountName, replacementMemory } from './memory-rules';

describe('account recognition', () => {
  test('uses the name registered with the account without a chat introduction', () => {
    expect(accountName({ full_name: 'Asha Kalunde', username: 'asha' }, {})).toBe('Asha Kalunde');
    expect(accountName(null, { full_name: 'Asha Kalunde' })).toBe('Asha Kalunde');
  });
  test('never invents a name from an email address', () => {
    expect(accountName(null, { email: 'someone@example.com' })).toBeNull();
  });
});

describe('memory corrections', () => {
  test('replaces an old location in the same durable memory', () => {
    expect(replacementMemory([{ id: 'saved', content: 'User lives in Dar es Salaam.' }], 'User lives in Dodoma.')?.id).toBe('saved');
  });
  test('keeps unrelated memories intact', () => {
    expect(replacementMemory([{ id: 'saved', content: 'User enjoys football.' }], 'User enjoys music.')).toBeUndefined();
  });
});
