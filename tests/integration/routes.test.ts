import { describe, it, expect, vi, beforeAll } from 'vitest';
import request from 'supertest';
import express from 'express';

vi.mock('../../src/auth', () => ({
  requireApiKey: (req: any, _res: any, next: any) => {
    req.user = {
      id: 'test-user-id',
      email: 'test@example.com',
      name: null,
      api_key: 'test-api-key',
      gdrive_folder_id: null,
      gdrive_folder_url: null,
      created_at: '2024-01-01T00:00:00',
    };
    next();
  },
}));

vi.mock('../../src/services/claude', () => ({
  VALID_PLATFORMS: ['n8n', 'Make', 'Zapier', 'Tray', 'Boomi', 'Workato', 'Celigo', 'Power Automate', 'Python', 'JavaScript', 'TypeScript'],
  CODE_LANGS: new Set(['Python', 'JavaScript', 'TypeScript']),
  generateMigrationPlaybook: vi.fn().mockResolvedValue({
    playbookText: 'Test playbook content',
    importFileContent: null,
    importFileName: null,
    importFileExtension: null,
    securityReview: null,
    errorHandlingReview: null,
    suggestions: null,
  }),
}));

vi.mock('../../src/services/drive', () => ({
  getDriveClient: vi.fn(),
  getOrCreateUserFolder: vi.fn(),
  createRunFolder: vi.fn(),
  uploadFile: vi.fn(),
  uploadAsGoogleDoc: vi.fn(),
  exportGoogleDocAsDocx: vi.fn(),
}));

vi.mock('../../src/services/email', () => ({
  sendEmail: vi.fn().mockResolvedValue(undefined),
}));

import runsRouter from '../../src/routes/runs';
import usersRouter from '../../src/routes/users';
import { initDb, getDb } from '../../src/db';
import { sendEmail } from '../../src/services/email';

const app = express();
app.use(express.json());
app.use('/api/runs', runsRouter);
app.use('/api/users', usersRouter);

beforeAll(async () => {
  await initDb();
  const db = getDb();
  // Seed the test user used by the requireApiKey mock (satisfies FK constraint)
  await db.execute({
    sql: 'INSERT OR IGNORE INTO users (id, email, name, api_key) VALUES (?, ?, ?, ?)',
    args: ['test-user-id', 'test@example.com', null, 'test-api-key'],
  });
  // Seed a completed run for email endpoint tests
  await db.execute({
    sql: `INSERT OR IGNORE INTO runs
            (id, user_id, source, destination, status, playbook_text)
          VALUES (?, ?, ?, ?, ?, ?)`,
    args: [
      'email-run-with-playbook', 'test-user-id', 'Make', 'n8n', 'completed',
      '# My Playbook\n\nStep 1: Do something.\n\nStep 2: Do something else.',
    ],
  });
  await db.execute({
    sql: `INSERT OR IGNORE INTO runs
            (id, user_id, destination, status)
          VALUES (?, ?, ?, ?)`,
    args: ['email-run-no-playbook', 'test-user-id', 'Zapier', 'completed'],
  });
  await db.execute({
    sql: `INSERT OR IGNORE INTO runs
            (id, user_id, destination, status)
          VALUES (?, ?, ?, ?)`,
    args: ['email-run-pending', 'test-user-id', 'Make', 'pending'],
  });
});

// ── POST /api/runs — validation ───────────────────────────────────────────────

describe('POST /api/runs — validation', () => {
  it('returns 400 when destination is missing', async () => {
    const res = await request(app)
      .post('/api/runs')
      .send({ source: 'n8n', description: 'test workflow' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/destination/i);
  });

  it('returns 400 for invalid destination platform', async () => {
    const res = await request(app)
      .post('/api/runs')
      .send({ destination: 'FakePlatform', description: 'test' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/invalid destination/i);
  });

  it('returns 400 for invalid source platform', async () => {
    const res = await request(app)
      .post('/api/runs')
      .send({ source: 'NotAPlatform', destination: 'Make', description: 'test' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/invalid source/i);
  });

  it('returns 400 when source equals destination', async () => {
    const res = await request(app)
      .post('/api/runs')
      .send({ source: 'n8n', destination: 'n8n', description: 'test' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/same/i);
  });

  it('returns 400 for code-to-code runs', async () => {
    const res = await request(app)
      .post('/api/runs')
      .send({ source: 'Python', destination: 'JavaScript', description: 'convert script' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/programming languages/i);
  });

  it('returns 400 when neither file nor description provided', async () => {
    const res = await request(app)
      .post('/api/runs')
      .send({ source: 'n8n', destination: 'Make' });
    expect(res.status).toBe(400);
  });

  it('returns 400 when whitespace-only description and no file', async () => {
    const res = await request(app)
      .post('/api/runs')
      .send({ source: 'n8n', destination: 'Make', description: '   ' });
    expect(res.status).toBe(400);
  });
});

// ── POST /api/runs — happy paths ──────────────────────────────────────────────

describe('POST /api/runs — happy paths', () => {
  it('returns 202 for valid iPaaS-to-iPaaS migration', async () => {
    const res = await request(app)
      .post('/api/runs')
      .send({ source: 'n8n', destination: 'Make', description: 'send email workflow' });
    expect(res.status).toBe(202);
    expect(res.body.status).toBe('pending');
    expect(res.body.source).toBe('n8n');
    expect(res.body.destination).toBe('Make');
    expect(res.body.id).toBeTruthy();
  });

  it('returns 202 for code-to-iPaaS migration', async () => {
    const res = await request(app)
      .post('/api/runs')
      .send({ source: 'Python', destination: 'n8n', description: 'script that processes data' });
    expect(res.status).toBe(202);
    expect(res.body.source).toBe('Python');
  });

  it('returns 202 for iPaaS-to-code migration', async () => {
    const res = await request(app)
      .post('/api/runs')
      .send({ source: 'Make', destination: 'TypeScript', description: 'automation workflow' });
    expect(res.status).toBe(202);
    expect(res.body.destination).toBe('TypeScript');
  });

  it('returns 202 for build guide mode (no source)', async () => {
    const res = await request(app)
      .post('/api/runs')
      .send({ destination: 'n8n', description: 'daily report workflow' });
    expect(res.status).toBe(202);
    expect(res.body.source).toBeNull();
    expect(res.body.destination).toBe('n8n');
  });

  it('trims whitespace from source and destination', async () => {
    const res = await request(app)
      .post('/api/runs')
      .send({ source: '  ', destination: 'Make', description: 'test workflow' });
    expect(res.status).toBe(202);
    expect(res.body.source).toBeNull();
  });
});

// ── POST /api/users — registration ───────────────────────────────────────────

describe('POST /api/users — registration', () => {
  it('returns 400 when email is missing', async () => {
    const res = await request(app)
      .post('/api/users')
      .send({ name: 'Test User' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/email/i);
  });

  it('returns 400 for invalid email (no @)', async () => {
    const res = await request(app)
      .post('/api/users')
      .send({ email: 'notanemail' });
    expect(res.status).toBe(400);
  });

  it('returns 400 when name exceeds 200 characters', async () => {
    const res = await request(app)
      .post('/api/users')
      .send({ email: 'toolong@example.com', name: 'a'.repeat(201) });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/200/);
  });

  it('returns 201 with user data on successful registration', async () => {
    const res = await request(app)
      .post('/api/users')
      .send({ email: 'newuser@example.com', name: 'Test User' });
    expect(res.status).toBe(201);
    expect(res.body.email).toBe('newuser@example.com');
    expect(res.body.name).toBe('Test User');
    expect(res.body.id).toBeTruthy();
    expect(res.body.api_key).toBeTruthy();
  });

  it('returns 409 on duplicate email', async () => {
    await request(app)
      .post('/api/users')
      .send({ email: 'duplicate@example.com', name: 'First User' });

    const res = await request(app)
      .post('/api/users')
      .send({ email: 'duplicate@example.com', name: 'Second User' });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already exists/i);
  });

  it('normalizes email to lowercase', async () => {
    const res = await request(app)
      .post('/api/users')
      .send({ email: 'MixedCase@Example.COM' });
    expect(res.status).toBe(201);
    expect(res.body.email).toBe('mixedcase@example.com');
  });
});

// ── POST /api/runs/:id/email ──────────────────────────────────────────────────

describe('POST /api/runs/:id/email', () => {
  beforeEach(() => vi.mocked(sendEmail).mockClear());

  it('returns 404 for a run that does not exist', async () => {
    const res = await request(app).post('/api/runs/nonexistent-run-id/email');
    expect(res.status).toBe(404);
  });

  it('returns 400 when the run is not completed', async () => {
    const res = await request(app).post('/api/runs/email-run-pending/email');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/not completed/i);
  });

  it('calls sendEmail and returns 200 for a completed run', async () => {
    const res = await request(app).post('/api/runs/email-run-with-playbook/email');
    expect(res.status).toBe(200);
    expect(vi.mocked(sendEmail)).toHaveBeenCalledOnce();
  });

  it('attaches an HTML file when run has playbook_text', async () => {
    await request(app).post('/api/runs/email-run-with-playbook/email');
    const [, , , attachments] = vi.mocked(sendEmail).mock.calls[0];
    expect(attachments).toHaveLength(1);
    expect(attachments![0].filename).toMatch(/\.html$/);
    // Attachment content is base64-encoded HTML
    const decoded = Buffer.from(attachments![0].content, 'base64').toString('utf-8');
    expect(decoded).toContain('<!DOCTYPE html>');
    expect(decoded).toContain('My Playbook');
  });

  it('attachment filename uses platform names (lowercase, hyphenated)', async () => {
    await request(app).post('/api/runs/email-run-with-playbook/email');
    const [, , , attachments] = vi.mocked(sendEmail).mock.calls[0];
    expect(attachments![0].filename).toBe('flowshift-make-to-n8n.html');
  });

  it('sends no attachment when run has no playbook_text', async () => {
    const res = await request(app).post('/api/runs/email-run-no-playbook/email');
    expect(res.status).toBe(200);
    const [, , , attachments] = vi.mocked(sendEmail).mock.calls[0];
    expect(attachments).toBeUndefined();
  });

  it('email body mentions the HTML attachment', async () => {
    await request(app).post('/api/runs/email-run-with-playbook/email');
    const [, , html] = vi.mocked(sendEmail).mock.calls[0];
    expect(html).toMatch(/attached/i);
  });
});
