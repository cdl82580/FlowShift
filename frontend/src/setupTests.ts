import '@testing-library/jest-dom';

// Node.js 22+ has an experimental localStorage that is unavailable without
// --localstorage-file. Override it with a simple in-memory implementation.
class LocalStorageMock {
  private store: Record<string, string> = {};
  clear()                        { this.store = {}; }
  getItem(key: string)           { return this.store[key] ?? null; }
  setItem(key: string, v: string){ this.store[key] = v; }
  removeItem(key: string)        { delete this.store[key]; }
  get length()                   { return Object.keys(this.store).length; }
  key(i: number)                 { return Object.keys(this.store)[i] ?? null; }
}

Object.defineProperty(globalThis, 'localStorage', {
  value: new LocalStorageMock(),
  writable: true,
});

// jsdom doesn't implement matchMedia
Object.defineProperty(globalThis, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
});
