import type { User, RegisterResponse, Run, RunSummary } from './types';

function getApiKey(): string {
  try {
    const auth = JSON.parse(localStorage.getItem('flowshift_auth') || '{}');
    return auth.apiKey || '';
  } catch {
    return '';
  }
}

const API = '/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const apiKey = getApiKey();
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      ...(apiKey ? { 'X-API-Key': apiKey } : {}),
      ...options?.headers,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as Record<string, unknown>;
    throw new Error((body.error as string) || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  register: (email: string, name?: string) =>
    request<RegisterResponse>('/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name }),
    }),

  getMe: () => request<User>('/users/me'),

  getRuns: (userId: string) =>
    request<{ runs: RunSummary[] }>(`/users/${userId}/runs`),

  createRun: (data: { source: string; destination: string; description?: string; fileContent?: string; fileName?: string }) =>
    request<Run>('/runs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),

  getRun: (id: string) => request<Run>(`/runs/${id}`),

  emailRun: (id: string) => request<{ message: string }>(`/runs/${id}/email`, { method: 'POST' }),

  requestRecovery: (email: string) =>
    request<{ message: string }>('/users/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    }),

  redeemRecovery: (token: string) =>
    request<{ api_key: string; id: string; email: string; name: string | null }>(
      `/users/recover/${token}`,
      { method: 'POST' }
    ),

  requestLogin: (email: string) =>
    request<{ message: string }>('/users/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    }),

  redeemLogin: (token: string) =>
    request<{ api_key: string; id: string; email: string; name: string | null }>(
      `/users/login/${token}`,
      { method: 'POST' }
    ),

  chat: (messages: { role: 'user' | 'assistant'; content: string }[]) =>
    request<{ message: string }>('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
    }),
};
