// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { ThemeProvider, useTheme } from '../hooks/useTheme';

function wrapper({ children }: { children: React.ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>;
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove('dark');
});

afterEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove('dark');
});

describe('useTheme — initial state', () => {
  it('defaults to auto when localStorage is empty', () => {
    const { result } = renderHook(() => useTheme(), { wrapper });
    expect(result.current.theme).toBe('auto');
  });

  it('reads saved theme from localStorage', () => {
    localStorage.setItem('flowshift_theme', 'dark');
    const { result } = renderHook(() => useTheme(), { wrapper });
    expect(result.current.theme).toBe('dark');
  });

  it('reads light theme from localStorage', () => {
    localStorage.setItem('flowshift_theme', 'light');
    const { result } = renderHook(() => useTheme(), { wrapper });
    expect(result.current.theme).toBe('light');
  });
});

describe('useTheme — setTheme', () => {
  it('updates theme state', () => {
    const { result } = renderHook(() => useTheme(), { wrapper });
    act(() => { result.current.setTheme('dark'); });
    expect(result.current.theme).toBe('dark');
  });

  it('persists theme to localStorage', () => {
    const { result } = renderHook(() => useTheme(), { wrapper });
    act(() => { result.current.setTheme('light'); });
    expect(localStorage.getItem('flowshift_theme')).toBe('light');
  });

  it('cycles through all three values', () => {
    const { result } = renderHook(() => useTheme(), { wrapper });
    act(() => { result.current.setTheme('light'); });
    expect(result.current.theme).toBe('light');
    act(() => { result.current.setTheme('dark'); });
    expect(result.current.theme).toBe('dark');
    act(() => { result.current.setTheme('auto'); });
    expect(result.current.theme).toBe('auto');
  });
});

describe('useTheme — dark class application', () => {
  it('adds dark class when theme is dark', () => {
    const { result } = renderHook(() => useTheme(), { wrapper });
    act(() => { result.current.setTheme('dark'); });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('removes dark class when theme is light', () => {
    document.documentElement.classList.add('dark');
    const { result } = renderHook(() => useTheme(), { wrapper });
    act(() => { result.current.setTheme('light'); });
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('removes dark class in auto mode when system prefers light (matchMedia returns false)', () => {
    // matchMedia stub returns matches: false (light preference)
    document.documentElement.classList.add('dark');
    const { result } = renderHook(() => useTheme(), { wrapper });
    act(() => { result.current.setTheme('auto'); });
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('adds dark class in auto mode when system prefers dark', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      media: '(prefers-color-scheme: dark)',
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    } as unknown as MediaQueryList);

    const { result } = renderHook(() => useTheme(), { wrapper });
    act(() => { result.current.setTheme('auto'); });
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    vi.restoreAllMocks();
  });
});
