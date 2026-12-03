import { config } from '../config';

interface Attachment {
  filename: string;
  content: string; // base64-encoded
}

export async function sendEmail(
  to: string,
  subject: string,
  html: string,
  attachments?: Attachment[]
): Promise<void> {
  if (!config.resendApiKey) {
    console.log(`[EMAIL] No RESEND_API_KEY — would send "${subject}" to ${to}`);
    return;
  }

  const body: Record<string, unknown> = {
    from: `FlowShift <${config.fromEmail}>`,
    to: [to],
    subject,
    html,
  };
  if (attachments?.length) body.attachments = attachments;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Resend error ${res.status}: ${body}`);
  }
}
