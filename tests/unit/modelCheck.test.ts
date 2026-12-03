import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';

const { mockModelsList } = vi.hoisted(() => ({ mockModelsList: vi.fn() }));

vi.mock('../../src/config', () => ({
  config: {
    anthropicApiKey: 'test-key',
    claudeModel: 'claude-opus-4-8',
    slackEnabled: false,
  },
}));

vi.mock('@anthropic-ai/sdk', () => ({
  default: vi.fn().mockImplementation(function () {
    return { models: { list: mockModelsList } };
  }),
}));

import { checkAndUpdateModel } from '../../src/services/modelCheck';
import { initDb, getDb } from '../../src/db';

function asyncIter(ids: string[]) {
  return {
    [Symbol.asyncIterator]: async function* () {
      for (const id of ids) yield { id };
    },
  };
}

beforeAll(async () => {
  await initDb();
});

beforeEach(async () => {
  await getDb().execute({ sql: "DELETE FROM settings WHERE key = 'claude_model'", args: [] });
  mockModelsList.mockReset();
});

describe('checkAndUpdateModel — upgrade logic', () => {
  it('upgrades from config default to a newer opus in the API', async () => {
    mockModelsList.mockResolvedValue(asyncIter(['claude-opus-4-8', 'claude-opus-5-5']));

    await checkAndUpdateModel();

    const r = await getDb().execute({
      sql: "SELECT value FROM settings WHERE key = 'claude_model'",
      args: [],
    });
    expect(r.rows[0]?.value).toBe('claude-opus-5-5');
  });

  it('does NOT downgrade when already on the best available model', async () => {
    await getDb().execute({
      sql: "INSERT INTO settings (key, value, updated_at) VALUES ('claude_model', 'claude-opus-5-5', datetime('now'))",
      args: [],
    });
    mockModelsList.mockResolvedValue(asyncIter(['claude-opus-5-5', 'claude-opus-4-8']));

    await checkAndUpdateModel();

    const r = await getDb().execute({
      sql: "SELECT value FROM settings WHERE key = 'claude_model'",
      args: [],
    });
    // Value written by the beforeEach seed should remain (no second upsert from checkAndUpdate)
    expect(r.rows[0]?.value).toBe('claude-opus-5-5');
  });

  it('upgrades from a non-opus current model (the isNewer bug fix)', async () => {
    // Before the fix, isNewer() returned false when current didn't match OPUS_PATTERN,
    // so models like claude-sonnet-5 would never be replaced by a newer opus.
    await getDb().execute({
      sql: "INSERT INTO settings (key, value, updated_at) VALUES ('claude_model', 'claude-sonnet-5', datetime('now'))",
      args: [],
    });
    mockModelsList.mockResolvedValue(asyncIter(['claude-opus-5-5']));

    await checkAndUpdateModel();

    const r = await getDb().execute({
      sql: "SELECT value FROM settings WHERE key = 'claude_model'",
      args: [],
    });
    expect(r.rows[0]?.value).toBe('claude-opus-5-5');
  });

  it('ignores snapshot model IDs (8-digit date suffix)', async () => {
    // claude-opus-4-5-20251101 has an 8-digit "minor" and must NOT be treated as
    // a versioned opus; only clean IDs like claude-opus-5-5 should qualify.
    mockModelsList.mockResolvedValue(
      asyncIter(['claude-opus-4-5-20251101', 'claude-opus-5-5'])
    );

    await checkAndUpdateModel();

    const r = await getDb().execute({
      sql: "SELECT value FROM settings WHERE key = 'claude_model'",
      args: [],
    });
    expect(r.rows[0]?.value).toBe('claude-opus-5-5');
  });

  it('skips when no clean opus models are present in the API response', async () => {
    mockModelsList.mockResolvedValue(
      asyncIter(['claude-haiku-4-5-20251001', 'claude-sonnet-5-5', 'claude-opus-4-5-20251101'])
    );

    await checkAndUpdateModel();

    // No write should occur — settings table stays empty
    const r = await getDb().execute({
      sql: "SELECT value FROM settings WHERE key = 'claude_model'",
      args: [],
    });
    expect(r.rows).toHaveLength(0);
  });
});
