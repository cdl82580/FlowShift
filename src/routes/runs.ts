import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { marked } from 'marked';
import { getDb } from '../db';
import { requireApiKey, AuthedRequest } from '../auth';
import { VALID_PLATFORMS, CODE_LANGS } from '../services/claude';
import { processRun } from '../services/runProcessor';
import { sendEmail } from '../services/email';
import { config } from '../config';

const router = Router();

// ── POST /runs ── accepts JSON: { source, destination, description?, fileContent?, fileName? }
router.post('/', requireApiKey, async (req: Request, res: Response) => {
  const { user } = req as AuthedRequest;
  const { source: rawSource, destination, description, fileContent, fileName } = req.body as Record<string, string>;
  const source = rawSource?.trim() || null;   // empty string → null

  if (!destination) {
    return res.status(400).json({ error: 'destination is required' });
  }
  if (source && !(VALID_PLATFORMS as readonly string[]).includes(source)) {
    return res.status(400).json({ error: `Invalid source. Valid platforms: ${VALID_PLATFORMS.join(', ')}` });
  }
  if (!(VALID_PLATFORMS as readonly string[]).includes(destination)) {
    return res.status(400).json({ error: `Invalid destination. Valid platforms: ${VALID_PLATFORMS.join(', ')}` });
  }
  if (source && source === destination) {
    return res.status(400).json({ error: 'source and destination cannot be the same' });
  }
  if (source && CODE_LANGS.has(source as never) && CODE_LANGS.has(destination as never)) {
    return res.status(400).json({ error: 'source and destination cannot both be programming languages' });
  }
  if (!fileContent?.trim() && !description?.trim()) {
    return res.status(400).json({ error: 'Provide a file or a description (or both)' });
  }

  const runId = uuidv4();
  const db = getDb();

  await db.execute({
    sql: `INSERT INTO runs (id, user_id, source, destination, description, original_filename, status)
          VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
    args: [runId, user.id, source, destination, description?.trim() ?? null, fileName?.trim() ?? null],
  });

  // Respond immediately — client will poll GET /runs/:id
  const pending = await db.execute({ sql: 'SELECT * FROM runs WHERE id = ?', args: [runId] });
  res.status(202).json(formatRun(pending.rows[0] as Record<string, unknown>));

  // Fire-and-forget background processing
  void processRun({
    runId,
    user,
    db,
    submission: {
      source:      source ?? undefined,
      destination,
      description: description?.trim() || undefined,
      fileContent: fileContent?.trim() || undefined,
      fileName:    fileName?.trim() || undefined,
    },
  });
});

// ── GET /runs/:id ────────────────────────────────────────────────────────────
router.get('/:id', requireApiKey, async (req: Request, res: Response) => {
  const { user } = req as AuthedRequest;
  const db = getDb();
  const result = await db.execute({
    sql: 'SELECT * FROM runs WHERE id = ? AND user_id = ?',
    args: [req.params.id, user.id],
  });
  if (!result.rows.length) {
    return res.status(404).json({ error: 'Run not found' });
  }
  return res.json(formatRun(result.rows[0] as Record<string, unknown>));
});

// ── POST /runs/:id/email ── emails the playbook + import file link to the caller ────
router.post('/:id/email', requireApiKey, async (req: Request, res: Response) => {
  const { user } = req as AuthedRequest;
  const db = getDb();
  const result = await db.execute({
    sql: 'SELECT * FROM runs WHERE id = ? AND user_id = ?',
    args: [req.params.id, user.id],
  });
  if (!result.rows.length) {
    return res.status(404).json({ error: 'Run not found' });
  }

  const run = formatRun(result.rows[0] as Record<string, unknown>);
  if (run.status !== 'completed') {
    return res.status(400).json({ error: 'Run has not completed yet' });
  }

  const title = run.source ? `${run.source} → ${run.destination}` : `${run.destination} Build Guide`;
  const playbookUrl = `${config.appUrl}/runs/${run.id}`;
  const importUrl   = `${config.appUrl}/runs/${run.id}?tab=import`;

  const links = [
    `<p style="margin:28px 0;text-align:center">
      <a href="${playbookUrl}" style="background:#4f46e5;color:#fff;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;display:inline-block">
        View playbook
      </a>
    </p>`,
    run.has_import_file
      ? `<p style="text-align:center;margin:0 0 12px"><a href="${importUrl}" style="color:#4f46e5;font-size:14px">View import file (.${run.import_file_extension})</a></p>`
      : '',
    run.gdrive_run_folder_url
      ? `<p style="text-align:center;margin:0 0 12px"><a href="${run.gdrive_run_folder_url}" style="color:#4f46e5;font-size:14px">Open in Google Drive</a></p>`
      : '',
  ].join('');

  const attachments: { filename: string; content: string }[] = [];
  if (run.playbook_text) {
    const playbookText = run.playbook_text as string;
    const src = run.source as string | null;
    const dst = run.destination as string;
    const bodyHtml = await marked.parse(playbookText);
    const safeTitle = title.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<title>FlowShift — ${safeTitle}</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#0f172a;color:#cbd5e1;margin:0;padding:0}
  .wrap{max-width:860px;margin:0 auto;padding:40px 32px}
  .header{border-bottom:1px solid #1e293b;padding-bottom:24px;margin-bottom:32px}
  .header h1{color:#f1f5f9;font-size:1.5rem;font-weight:700;margin:0 0 8px}
  .meta{color:#64748b;font-size:.875rem}
  h1,h2,h3,h4{color:#f1f5f9}
  h2{font-size:1.25rem;border-bottom:1px solid #1e293b;padding-bottom:8px;margin-top:32px}
  h3{font-size:1.1rem;margin-top:24px}
  p{line-height:1.7;color:#cbd5e1}
  a{color:#818cf8}
  code{background:#1e293b;border-radius:4px;padding:2px 6px;font-size:.875em;color:#a5f3fc}
  pre{background:#1e293b;border-radius:8px;padding:16px;overflow-x:auto}
  pre code{background:none;padding:0}
  ul,ol{color:#cbd5e1;line-height:1.7;padding-left:1.5em}
  li{margin-bottom:4px}
  blockquote{border-left:3px solid #4f46e5;margin:0;padding-left:16px;color:#94a3b8}
  table{width:100%;border-collapse:collapse;font-size:.9rem}
  th{background:#1e293b;color:#f1f5f9;padding:10px 14px;text-align:left}
  td{border-top:1px solid #1e293b;padding:10px 14px;color:#cbd5e1}
</style>
</head>
<body>
<div class="wrap">
  <div class="header">
    <h1>FlowShift — ${safeTitle}</h1>
    <div class="meta">Generated by FlowShift · ${new Date().toUTCString()}</div>
  </div>
  ${bodyHtml}
</div>
</body></html>`;
    attachments.push({
      filename: src
        ? `flowshift-${src.toLowerCase()}-to-${dst.toLowerCase()}.html`
        : `flowshift-${dst.toLowerCase()}-build-guide.html`,
      content: Buffer.from(fullHtml).toString('base64'),
    });
  }

  try {
    await sendEmail(
      user.email,
      `Your FlowShift playbook: ${title}`,
      `
        <div style="font-family:sans-serif;max-width:520px;margin:40px auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
          <h2 style="color:#4f46e5;margin:0 0 16px">FlowShift — ${title}</h2>
          <p style="color:#374151;line-height:1.6">Your migration playbook is ready. Use the links below to view it. The HTML playbook file is attached to this email.</p>
          ${links}
          <hr style="border:none;border-top:1px solid #f3f4f6;margin:24px 0">
          <p style="color:#9ca3af;font-size:12px;margin:0">FlowShift · iPaaS Migration Playbooks</p>
        </div>`,
      attachments.length ? attachments : undefined
    );
  } catch (err) {
    console.error(`Run ${run.id}: failed to email playbook:`, err);
    return res.status(500).json({ error: 'Failed to send email' });
  }

  return res.json({ message: `Playbook emailed to ${user.email}` });
});

function formatRun(run: Record<string, unknown>) {
  return {
    id: run.id,
    user_id: run.user_id,
    source: run.source,
    destination: run.destination,
    description: run.description,
    original_filename: run.original_filename,
    status: run.status,
    playbook_text: run.playbook_text,
    import_file_name: run.import_file_name,
    import_file_extension: run.import_file_extension,
    import_file_content: run.import_file_content,
    has_import_file: !!run.import_file_content,
    gdrive_run_folder_url: run.gdrive_run_folder_url,
    error_message: run.error_message,
    created_at: run.created_at,
    completed_at: run.completed_at,
  };
}

export default router;
