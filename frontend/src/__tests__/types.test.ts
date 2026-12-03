import { describe, it, expect } from 'vitest';
import { PLATFORMS, CODE_LANGS, PLATFORM_COLORS } from '../types';

describe('PLATFORMS', () => {
  it('contains 11 entries', () => {
    expect(PLATFORMS).toHaveLength(11);
  });

  it('includes all 8 iPaaS platforms', () => {
    const ipaas = ['n8n', 'Make', 'Zapier', 'Tray', 'Boomi', 'Workato', 'Celigo', 'Power Automate'];
    ipaas.forEach(p => expect(PLATFORMS).toContain(p));
  });

  it('includes the 3 code languages', () => {
    expect(PLATFORMS).toContain('Python');
    expect(PLATFORMS).toContain('JavaScript');
    expect(PLATFORMS).toContain('TypeScript');
  });

  it('contains no duplicates', () => {
    const unique = new Set(PLATFORMS);
    expect(unique.size).toBe(PLATFORMS.length);
  });
});

describe('CODE_LANGS', () => {
  it('contains exactly 3 entries', () => {
    expect(CODE_LANGS.size).toBe(3);
  });

  it('contains the code languages', () => {
    expect(CODE_LANGS.has('Python')).toBe(true);
    expect(CODE_LANGS.has('JavaScript')).toBe(true);
    expect(CODE_LANGS.has('TypeScript')).toBe(true);
  });

  it('does not contain iPaaS platforms', () => {
    expect(CODE_LANGS.has('n8n')).toBe(false);
    expect(CODE_LANGS.has('Make')).toBe(false);
    expect(CODE_LANGS.has('Zapier')).toBe(false);
    expect(CODE_LANGS.has('Power Automate')).toBe(false);
  });

  it('is a strict subset of PLATFORMS', () => {
    CODE_LANGS.forEach(lang => {
      expect(PLATFORMS).toContain(lang);
    });
  });
});

describe('PLATFORM_COLORS', () => {
  it('has an entry for every platform', () => {
    PLATFORMS.forEach(p => {
      expect(PLATFORM_COLORS).toHaveProperty(p);
    });
  });

  it('every entry has bg, text, and dot keys', () => {
    PLATFORMS.forEach(p => {
      const cfg = PLATFORM_COLORS[p as keyof typeof PLATFORM_COLORS];
      expect(cfg).toHaveProperty('bg');
      expect(cfg).toHaveProperty('text');
      expect(cfg).toHaveProperty('dot');
    });
  });

  it('all color values are non-empty strings', () => {
    PLATFORMS.forEach(p => {
      const cfg = PLATFORM_COLORS[p as keyof typeof PLATFORM_COLORS];
      expect(typeof cfg.bg).toBe('string');
      expect(cfg.bg.length).toBeGreaterThan(0);
      expect(typeof cfg.text).toBe('string');
      expect(cfg.text.length).toBeGreaterThan(0);
      expect(typeof cfg.dot).toBe('string');
      expect(cfg.dot.length).toBeGreaterThan(0);
    });
  });

  it('code language entries have distinct colors from each other', () => {
    const pyColors = PLATFORM_COLORS['Python'];
    const jsColors = PLATFORM_COLORS['JavaScript'];
    const tsColors = PLATFORM_COLORS['TypeScript'];
    expect(pyColors.bg).not.toBe(jsColors.bg);
    expect(jsColors.bg).not.toBe(tsColors.bg);
    expect(pyColors.bg).not.toBe(tsColors.bg);
  });
});
