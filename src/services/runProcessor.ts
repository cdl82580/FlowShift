import { Client } from '@libsql/client';
import { config } from '../config';
import { generateMigrationPlaybook, Submission } from './claude';
import { getDriveClient, getOrCreateUserFolder, createRunFolder, uploadFile, uploadAsGoogleDoc, exportGoogleDocAsDocx } from './drive';

export interface ProcessRunArgs {
  runId: string;
  user: { id: string; email: string };
  db: Client;
  submission: Submission;
}

/**
 * Generates the playbook, uploads it to Drive (if enabled), and persists the
 * result. Shared by the web (routes/runs.ts) and Slack (routes/slack.ts)
 * entry points so both produce the same Drive output for a given run.
 *
 * Never throws — all failure paths are caught and recorded on the run row,
 * so callers can safely `await` this and then act on the final run state.
 */
export async function processRun({ runId, user, db, submission }: ProcessRunArgs): Promise<void> {
  try {
    await db.execute({
      sql: "UPDATE runs SET status = 'processing' WHERE id = ?",
      args: [runId],
    });

    const result = await generateMigrationPlaybook(submission);

    let runFolderUrl: string | null = null;
    let runFolderId: string | null  = null;

    if (config.driveEnabled) {
      try {
        // Create one Drive client for the entire upload sequence (one DB read, one OAuth2 instance)
        const drive = await getDriveClient();

        // Re-fetch only the needed column to get latest gdrive_folder_id
        // (may have been set by a concurrent run since the request started)
        const userRow = await db.execute({
          sql: 'SELECT gdrive_folder_id FROM users WHERE id = ?',
          args: [user.id],
        });
        const latestFolderId = (userRow.rows[0]?.gdrive_folder_id as string | null) ?? null;

        const { folderId: userFolderId, folderUrl: userFolderUrl } = await getOrCreateUserFolder(
          drive, user.email, latestFolderId
        );

        if (!latestFolderId) {
          await db.execute({
            sql: 'UPDATE users SET gdrive_folder_id = ?, gdrive_folder_url = ? WHERE id = ?',
            args: [userFolderId, userFolderUrl, user.id],
          });
        }

        const runFolder = await createRunFolder(drive, userFolderId, runId);
        runFolderId = runFolder.folderId;
        runFolderUrl = runFolder.folderUrl;

        // Build a human-readable document name for this run
        const safe = (s: string) => s.replace(/[^a-zA-Z0-9 &]/g, '').trim();
        const docBaseName = submission.source
          ? `FlowShift - ${safe(submission.source)} to ${safe(submission.destination)} Migration Playbook`
          : `FlowShift - ${safe(submission.destination)} Build Guide`;

        // Upload raw markdown
        console.log(`Run ${runId}: uploading .md…`);
        await uploadFile(drive, runFolderId, `${docBaseName}.md`, result.playbookText, 'text/markdown');
        console.log(`Run ${runId}: .md uploaded`);

        // Upload as native Google Doc (markdown → HTML → GDoc conversion)
        let googleDocId: string | null = null;
        try {
          console.log(`Run ${runId}: uploading Google Doc…`);
          googleDocId = await uploadAsGoogleDoc(drive, runFolderId, docBaseName, result.playbookText);
          console.log(`Run ${runId}: Google Doc uploaded (id=${googleDocId})`);
        } catch (gdocErr: unknown) {
          const msg = gdocErr instanceof Error ? gdocErr.message : String(gdocErr);
          console.error(`Run ${runId}: Google Doc upload failed: ${msg}`, gdocErr);
        }

        // Export the Google Doc as .docx and upload alongside
        if (googleDocId) {
          try {
            console.log(`Run ${runId}: exporting .docx…`);
            await exportGoogleDocAsDocx(drive, runFolderId, `${docBaseName}.docx`, googleDocId);
            console.log(`Run ${runId}: .docx uploaded`);
          } catch (docxErr: unknown) {
            const msg = docxErr instanceof Error ? docxErr.message : String(docxErr);
            console.error(`Run ${runId}: DOCX export failed: ${msg}`, docxErr);
          }
        }

        if (result.importFileContent && result.importFileName) {
          const mime = result.importFileExtension === 'json' ? 'application/json' : 'text/plain';
          await uploadFile(drive, runFolderId, result.importFileName, result.importFileContent, mime);
        }
      } catch (driveErr: unknown) {
        console.error(`Run ${runId}: Drive upload failed (run still saved):`, driveErr);
      }
    }

    await db.execute({
      sql: `UPDATE runs SET
              status = 'completed',
              playbook_text = ?,
              import_file_content = ?,
              import_file_name = ?,
              import_file_extension = ?,
              gdrive_run_folder_id = ?,
              gdrive_run_folder_url = ?,
              completed_at = datetime('now')
            WHERE id = ?`,
      args: [
        result.playbookText,
        result.importFileContent,
        result.importFileName,
        result.importFileExtension,
        runFolderId,
        runFolderUrl,
        runId,
      ],
    });

    console.log(`Run ${runId} completed.`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`Run ${runId} failed:`, err);
    await db
      .execute({
        sql: `UPDATE runs SET status = 'failed', error_message = ?, completed_at = datetime('now') WHERE id = ?`,
        args: [msg, runId],
      })
      .catch(console.error);
  }
}
