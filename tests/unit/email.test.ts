import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../src/config', () => ({
  config: {
    resendApiKey: 'test-resend-key',
    fromEmail: 'noreply@flowshift.io',
  },
}));

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

import { sendEmail } from '../../src/services/email';

describe('sendEmail', () => {
  beforeEach(() => {
    fetchMock.mockResolvedValue({ ok: true });
  });

  afterEach(() => fetchMock.mockReset());

  it('POSTs to the Resend endpoint', async () => {
    await sendEmail('user@example.com', 'Subject', '<p>body</p>');
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.resend.com/emails');
  });

  it('sends correct from / to / subject / html fields', async () => {
    await sendEmail('user@example.com', 'My Subject', '<p>hello</p>');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.from).toContain('noreply@flowshift.io');
    expect(body.to).toEqual(['user@example.com']);
    expect(body.subject).toBe('My Subject');
    expect(body.html).toBe('<p>hello</p>');
  });

  it('sets Authorization header with API key', async () => {
    await sendEmail('user@example.com', 'S', '<p/>');
    const { headers } = fetchMock.mock.calls[0][1];
    expect(headers.Authorization).toBe('Bearer test-resend-key');
  });

  it('omits attachments key when no attachments given', async () => {
    await sendEmail('user@example.com', 'S', '<p/>');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).not.toHaveProperty('attachments');
  });

  it('omits attachments key when empty array given', async () => {
    await sendEmail('user@example.com', 'S', '<p/>', []);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).not.toHaveProperty('attachments');
  });

  it('includes attachments in payload when provided', async () => {
    const att = [{ filename: 'playbook.html', content: 'base64abc' }];
    await sendEmail('user@example.com', 'S', '<p/>', att);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.attachments).toEqual(att);
  });

  it('throws when Resend returns a non-ok status', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 422,
      text: async () => 'Unprocessable Entity',
    });
    await expect(sendEmail('x@y.com', 'S', '<p/>')).rejects.toThrow('422');
  });
});
