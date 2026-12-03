import { Router, Request, Response } from 'express';
import Anthropic from '@anthropic-ai/sdk';
import fs from 'fs';
import path from 'path';
import { requireApiKey, AuthedRequest } from '../auth';
import { getDb } from '../db';
import { config } from '../config';

function loadReadme(): string {
  try {
    return fs.readFileSync(path.join(__dirname, '..', '..', 'README.md'), 'utf-8');
  } catch {
    return '';
  }
}

const README = loadReadme();

const router = Router();
const anthropic = new Anthropic({ apiKey: config.anthropicApiKey });

const SYSTEM = `You are the FlowShift assistant — a concise, helpful chatbot embedded in FlowShift, an iPaaS migration playbook generator.

## About FlowShift
FlowShift uses AI to generate step-by-step migration playbooks for moving automation workflows between iPaaS platforms, or between custom scripts and iPaaS platforms.

## Supported Platforms
iPaaS: n8n, Make (formerly Integromat), Zapier, Tray, Boomi, Workato, Celigo, Power Automate
Code: Python, JavaScript, TypeScript

## Creating a Run
1. Click "New Run" on the dashboard
2. Select source platform (optional — omit for Build Guide mode)
3. Select destination platform (required)
4. Provide a description of your workflow OR upload a file
5. Submit — processing takes 2–10 minutes in the background

## Run Types
- **Migration** (source + destination): step-by-step guide to migrate an existing workflow
- **Build Guide** (destination only, no source): guide to build a new workflow from scratch
- **Code → iPaaS**: upload a .py/.js/.ts script; FlowShift migrates it to the target iPaaS
- **iPaaS → Code**: select a code language as the destination to get a starter script

## Accepted File Uploads
- JSON workflow exports (n8n, Make, etc.)
- Python (.py), JavaScript (.js), TypeScript (.ts) source files

## Run Outputs
- **Playbook**: markdown with step-by-step instructions
- **Import File**: (when available) a workflow file you can import directly into the destination platform
- Security considerations, error handling patterns, and suggestions are appended to the playbook

## Run Status Values
- pending: queued, not yet started
- processing: AI is generating the playbook (2–10 min)
- completed: playbook is ready to view
- failed: generation failed — try again

## Tips
- Detailed descriptions produce better playbooks
- For code migrations, uploading the actual file beats a description
- The import file (when present) can usually be imported directly into the destination platform
- Email delivery of the playbook is available on the run detail page

Use the tools to look up the user's run history when asked. Keep answers short. If asked about something unrelated to FlowShift, politely redirect.${README ? `\n\n---\n\n## Full Project Reference (README)\n\n${README}` : ''}`;

const TOOLS: Anthropic.Tool[] = [
  {
    name: 'list_runs',
    description: "List the authenticated user's recent migration runs",
    input_schema: {
      type: 'object' as const,
      properties: {
        limit: { type: 'number', description: 'Max runs to return (1–25, default 10)' },
        status: {
          type: 'string',
          enum: ['pending', 'processing', 'completed', 'failed'],
          description: 'Filter by status',
        },
      },
    },
  },
  {
    name: 'get_run_detail',
    description: 'Get full details of a specific run, including the generated playbook text',
    input_schema: {
      type: 'object' as const,
      properties: {
        run_id: { type: 'string', description: 'The run UUID' },
      },
      required: ['run_id'],
    },
  },
];

router.post('/', requireApiKey, async (req: Request, res: Response): Promise<void> => {
  const { user } = req as AuthedRequest;
  const { messages, timezone } = req.body as { messages: Anthropic.MessageParam[]; timezone?: string };

  if (!Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({ error: 'messages array required' });
    return;
  }

  const tzNote = timezone
    ? `\n\nThe user's local timezone is **${timezone}**. When mentioning any date or time, always show both the UTC time and the equivalent local time (e.g. "Dec 3, 2026 at 7:30 PM UTC / 2:30 PM EST").`
    : '';

  const db = getDb();
  const current: Anthropic.MessageParam[] = messages.slice(-20);

  for (let i = 0; i < 5; i++) {
    const response = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1024,
      system: SYSTEM + tzNote,
      messages: current,
      tools: TOOLS,
    });

    if (response.stop_reason !== 'tool_use') {
      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === 'text')
        .map(b => b.text)
        .join('');
      res.json({ message: text });
      return;
    }

    current.push({ role: 'assistant', content: response.content });

    const results: Anthropic.ToolResultBlockParam[] = [];

    for (const block of response.content) {
      if (block.type !== 'tool_use') continue;
      const input = block.input as Record<string, unknown>;
      let result: unknown;

      if (block.name === 'list_runs') {
        const limit = Math.min(Math.max(Number(input.limit) || 10, 1), 25);
        const status = input.status as string | undefined;
        const { sql, args } = status
          ? {
              sql: 'SELECT id, source, destination, status, description, original_filename, created_at, completed_at FROM runs WHERE user_id = ? AND status = ? ORDER BY created_at DESC LIMIT ?',
              args: [user.id, status, limit],
            }
          : {
              sql: 'SELECT id, source, destination, status, description, original_filename, created_at, completed_at FROM runs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
              args: [user.id, limit],
            };
        const rows = await db.execute({ sql, args });
        result = rows.rows;
      } else if (block.name === 'get_run_detail') {
        const rows = await db.execute({
          sql: 'SELECT id, source, destination, status, description, original_filename, created_at, completed_at, playbook_text, import_file_name, import_file_extension, error_message FROM runs WHERE id = ? AND user_id = ?',
          args: [input.run_id as string, user.id],
        });
        result = rows.rows[0] ?? { error: 'Run not found or access denied' };
      } else {
        result = { error: 'Unknown tool' };
      }

      results.push({ type: 'tool_result', tool_use_id: block.id, content: JSON.stringify(result) });
    }

    current.push({ role: 'user', content: results });
  }

  res.json({ message: 'I reached the maximum number of steps. Please try rephrasing your question.' });
});

export default router;
