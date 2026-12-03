import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';

// Must be hoisted so the mock factory can close over it
const { mockCreate } = vi.hoisted(() => ({ mockCreate: vi.fn() }));

vi.mock('../../src/auth', () => ({
  requireApiKey: (req: any, _res: any, next: any) => {
    req.user = {
      id: 'chat-user-id',
      email: 'chat@example.com',
      name: null,
      api_key: 'chat-api-key',
      gdrive_folder_id: null,
      gdrive_folder_url: null,
      created_at: '2024-01-01T00:00:00',
    };
    next();
  },
}));

vi.mock('@anthropic-ai/sdk', () => ({
  default: vi.fn().mockImplementation(function () {
    return { messages: { create: mockCreate } };
  }),
}));

import chatRouter from '../../src/routes/chat';
import { initDb, getDb } from '../../src/db';

const app = express();
app.use(express.json());
app.use('/api/chat', chatRouter);

// ── helpers ───────────────────────────────────────────────────────────────────

function textResponse(text: string) {
  return { stop_reason: 'end_turn', content: [{ type: 'text', text }] };
}

function toolUseResponse(name: string, id: string, input: Record<string, unknown>) {
  return { stop_reason: 'tool_use', content: [{ type: 'tool_use', id, name, input }] };
}

function toolResultsFromCall(callIndex: number): unknown {
  const messages: any[] = mockCreate.mock.calls[callIndex][0].messages;
  const last = messages[messages.length - 1];
  return JSON.parse(last.content[0].content);
}

// ── seed ──────────────────────────────────────────────────────────────────────

beforeAll(async () => {
  await initDb();
  const db = getDb();
  await db.execute({
    sql: 'INSERT OR IGNORE INTO users (id, email, name, api_key) VALUES (?, ?, ?, ?)',
    args: ['chat-user-id', 'chat@example.com', null, 'chat-api-key'],
  });
  await db.execute({
    sql: 'INSERT OR IGNORE INTO users (id, email, name, api_key) VALUES (?, ?, ?, ?)',
    args: ['other-user-id', 'other@example.com', null, 'other-api-key'],
  });
  await db.execute({
    sql: 'INSERT OR IGNORE INTO runs (id, user_id, destination, status) VALUES (?, ?, ?, ?)',
    args: ['chat-run-1', 'chat-user-id', 'Make', 'completed'],
  });
  await db.execute({
    sql: 'INSERT OR IGNORE INTO runs (id, user_id, destination, status) VALUES (?, ?, ?, ?)',
    args: ['chat-run-2', 'chat-user-id', 'n8n', 'pending'],
  });
  await db.execute({
    sql: 'INSERT OR IGNORE INTO runs (id, user_id, destination, status) VALUES (?, ?, ?, ?)',
    args: ['other-run-1', 'other-user-id', 'Zapier', 'completed'],
  });
});

beforeEach(() => mockCreate.mockReset());

// ── POST /api/chat — validation (negative) ────────────────────────────────────

describe('POST /api/chat — validation', () => {
  it('returns 400 when messages is missing', async () => {
    const res = await request(app).post('/api/chat').send({});
    expect(res.status).toBe(400);
  });

  it('returns 400 when messages is an empty array', async () => {
    const res = await request(app).post('/api/chat').send({ messages: [] });
    expect(res.status).toBe(400);
  });

  it('returns 400 when messages is not an array', async () => {
    const res = await request(app)
      .post('/api/chat')
      .send({ messages: 'tell me about my runs' });
    expect(res.status).toBe(400);
  });
});

// ── POST /api/chat — happy paths (positive) ───────────────────────────────────

describe('POST /api/chat — happy paths', () => {
  it('returns 200 with a message string for a simple text response', async () => {
    mockCreate.mockResolvedValueOnce(textResponse('FlowShift generates migration playbooks.'));

    const res = await request(app)
      .post('/api/chat')
      .send({ messages: [{ role: 'user', content: 'What does FlowShift do?' }] });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('FlowShift generates migration playbooks.');
  });

  it('executes the tool-use loop and returns the final text', async () => {
    mockCreate
      .mockResolvedValueOnce(toolUseResponse('list_runs', 'tool_1', {}))
      .mockResolvedValueOnce(textResponse('You have 2 runs.'));

    const res = await request(app)
      .post('/api/chat')
      .send({ messages: [{ role: 'user', content: 'Show my runs' }] });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('You have 2 runs.');
    expect(mockCreate).toHaveBeenCalledTimes(2);
  });

  it('list_runs returns only the authenticated user\'s runs', async () => {
    mockCreate
      .mockResolvedValueOnce(toolUseResponse('list_runs', 'tool_1', {}))
      .mockResolvedValueOnce(textResponse('Here are your runs.'));

    await request(app)
      .post('/api/chat')
      .send({ messages: [{ role: 'user', content: 'List my runs' }] });

    const rows = toolResultsFromCall(1) as any[];
    expect(rows).toHaveLength(2);
    expect(rows.find((r: any) => r.id === 'other-run-1')).toBeUndefined();
    expect(rows.find((r: any) => r.id === 'chat-run-1')).toBeDefined();
    expect(rows.find((r: any) => r.id === 'chat-run-2')).toBeDefined();
  });

  it('get_run_detail returns data for the authenticated user\'s own run', async () => {
    mockCreate
      .mockResolvedValueOnce(toolUseResponse('get_run_detail', 'tool_1', { run_id: 'chat-run-1' }))
      .mockResolvedValueOnce(textResponse('Here are the details.'));

    await request(app)
      .post('/api/chat')
      .send({ messages: [{ role: 'user', content: 'Show run chat-run-1' }] });

    const result = toolResultsFromCall(1) as any;
    expect(result.id).toBe('chat-run-1');
    expect(result.destination).toBe('Make');
    expect(result.error).toBeUndefined();
  });
});

// ── POST /api/chat — timezone injection ──────────────────────────────────────

describe('POST /api/chat — timezone injection', () => {
  it('injects timezone into system prompt when provided', async () => {
    mockCreate.mockResolvedValueOnce(textResponse('Here is some info.'));

    await request(app)
      .post('/api/chat')
      .send({
        messages: [{ role: 'user', content: 'What time is it?' }],
        timezone: 'America/New_York',
      });

    const system: string = mockCreate.mock.calls[0][0].system;
    expect(system).toContain('America/New_York');
  });

  it('does not add timezone note when timezone field is absent', async () => {
    mockCreate.mockResolvedValueOnce(textResponse('No tz.'));

    await request(app)
      .post('/api/chat')
      .send({ messages: [{ role: 'user', content: 'Hello' }] });

    const system: string = mockCreate.mock.calls[0][0].system;
    expect(system).not.toContain('local timezone');
  });
});

// ── POST /api/chat — access control (negative) ────────────────────────────────

describe('POST /api/chat — access control', () => {
  it('get_run_detail denies access to another user\'s run', async () => {
    mockCreate
      .mockResolvedValueOnce(toolUseResponse('get_run_detail', 'tool_1', { run_id: 'other-run-1' }))
      .mockResolvedValueOnce(textResponse('I could not find that run.'));

    const res = await request(app)
      .post('/api/chat')
      .send({ messages: [{ role: 'user', content: 'Show run other-run-1' }] });

    expect(res.status).toBe(200);
    const result = toolResultsFromCall(1) as any;
    expect(result.error).toMatch(/not found/i);
    expect(result.destination).toBeUndefined();
  });

  it('list_runs with status filter never exposes another user\'s runs', async () => {
    mockCreate
      .mockResolvedValueOnce(toolUseResponse('list_runs', 'tool_1', { status: 'completed' }))
      .mockResolvedValueOnce(textResponse('Here are your completed runs.'));

    await request(app)
      .post('/api/chat')
      .send({ messages: [{ role: 'user', content: 'Show completed runs' }] });

    const rows = toolResultsFromCall(1) as any[];
    expect(rows.find((r: any) => r.id === 'other-run-1')).toBeUndefined();
    expect(rows.find((r: any) => r.id === 'chat-run-1')).toBeDefined();
  });
});
