export interface Auth {
  userId: string;
  apiKey: string;
  email: string;
  name: string | null;
}

const KEY = 'flowshift_auth';
const CHANGE_EVENT = 'flowshift-auth-change';

export function getAuth(): Partial<Auth> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
}

export function isAuthenticated(): boolean {
  const auth = getAuth();
  return !!(auth.apiKey && auth.userId);
}

export function setAuth(auth: Auth): void {
  localStorage.setItem(KEY, JSON.stringify(auth));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function clearAuth(): void {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Fires on login/logout in this tab (CHANGE_EVENT) and in other tabs (native 'storage'). */
export function onAuthChange(cb: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener('storage', cb);
  };
}
