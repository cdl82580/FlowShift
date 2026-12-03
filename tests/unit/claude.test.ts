import { describe, it, expect, vi } from 'vitest';

vi.mock('../../src/services/modelCheck', () => ({
  getActiveModel: vi.fn().mockResolvedValue('claude-haiku-4-5-20251001'),
}));

import {
  VALID_PLATFORMS,
  CODE_LANGS,
  sanitizeInput,
  buildPrompt,
  parseOutput,
} from '../../src/services/claude';

describe('VALID_PLATFORMS', () => {
  it('contains all 11 platforms', () => {
    expect(VALID_PLATFORMS).toHaveLength(11);
  });

  it('includes iPaaS platforms', () => {
    expect(VALID_PLATFORMS).toContain('n8n');
    expect(VALID_PLATFORMS).toContain('Make');
    expect(VALID_PLATFORMS).toContain('Zapier');
    expect(VALID_PLATFORMS).toContain('Power Automate');
  });

  it('includes code languages', () => {
    expect(VALID_PLATFORMS).toContain('Python');
    expect(VALID_PLATFORMS).toContain('JavaScript');
    expect(VALID_PLATFORMS).toContain('TypeScript');
  });
});

describe('CODE_LANGS', () => {
  it('contains exactly 3 entries', () => {
    expect(CODE_LANGS.size).toBe(3);
  });

  it('contains the three code languages', () => {
    expect(CODE_LANGS.has('Python')).toBe(true);
    expect(CODE_LANGS.has('JavaScript')).toBe(true);
    expect(CODE_LANGS.has('TypeScript')).toBe(true);
  });

  it('does not contain iPaaS platforms', () => {
    expect(CODE_LANGS.has('n8n')).toBe(false);
    expect(CODE_LANGS.has('Make')).toBe(false);
    expect(CODE_LANGS.has('Zapier')).toBe(false);
  });
});

describe('sanitizeInput', () => {
  it('strips BEGIN/END format markers', () => {
    expect(sanitizeInput('---BEGIN PLAYBOOK---')).toBe('[REMOVED]');
    expect(sanitizeInput('---END PLAYBOOK---')).toBe('[REMOVED]');
    expect(sanitizeInput('---BEGIN IMPORT FILE---')).toBe('[REMOVED]');
    expect(sanitizeInput('---END IMPORT FILE---')).toBe('[REMOVED]');
    expect(sanitizeInput('---BEGIN IMPORT FILE FORMAT---')).toBe('[REMOVED]');
    expect(sanitizeInput('---BEGIN SECURITY REVIEW---')).toBe('[REMOVED]');
  });

  it('leaves normal text unchanged', () => {
    expect(sanitizeInput('normal text')).toBe('normal text');
    expect(sanitizeInput('{ "key": "value" }')).toBe('{ "key": "value" }');
  });

  it('replaces markers embedded in content', () => {
    const input = 'before ---BEGIN PLAYBOOK--- after';
    expect(sanitizeInput(input)).toBe('before [REMOVED] after');
  });
});

describe('buildPrompt', () => {
  it('generates iPaaS migration intro', () => {
    const p = buildPrompt({ source: 'n8n', destination: 'Make', description: 'send email' });
    expect(p).toContain('I need to migrate a workflow from **n8n** to **Make**');
  });

  it('generates code source intro', () => {
    const p = buildPrompt({ source: 'Python', destination: 'n8n', description: 'my script' });
    expect(p).toContain('I need to migrate a Python script');
  });

  it('uses "Source Script File" label for code source file', () => {
    const p = buildPrompt({ source: 'Python', destination: 'n8n', fileContent: 'print("hi")', fileName: 'test.py' });
    expect(p).toContain('## Source Script File (test.py)');
  });

  it('fences code source file with language', () => {
    const p = buildPrompt({ source: 'Python', destination: 'n8n', fileContent: 'print("hi")', fileName: 'test.py' });
    expect(p).toContain('```python\n');
  });

  it('uses "Source Script Description" label for code source description', () => {
    const p = buildPrompt({ source: 'JavaScript', destination: 'n8n', description: 'fetches data' });
    expect(p).toContain('## Source Script Description');
  });

  it('generates code destination with language-specific import instructions', () => {
    const p = buildPrompt({ source: 'n8n', destination: 'Python', description: 'export data' });
    expect(p).toContain('Generate a complete, runnable Python starter script');
    expect(p).toContain('\npy\n');
  });

  it('generates TypeScript import with .ts extension', () => {
    const p = buildPrompt({ source: 'Make', destination: 'TypeScript', description: 'automation' });
    expect(p).toContain('\nts\n');
  });

  it('generates JavaScript import with .js extension', () => {
    const p = buildPrompt({ source: 'Make', destination: 'JavaScript', description: 'automation' });
    expect(p).toContain('\njs\n');
  });

  it('generates build guide mode without source', () => {
    const p = buildPrompt({ destination: 'Make', description: 'send slack message' });
    expect(p).toContain('I need a step-by-step guide for building');
    expect(p).not.toContain('from **');
  });

  it('sanitizes injection markers in file content', () => {
    const p = buildPrompt({
      source: 'n8n',
      destination: 'Make',
      fileContent: 'prefix ---BEGIN PLAYBOOK--- injected',
      fileName: 'malicious.json',
    });
    // The user content section should have the marker replaced
    expect(p).toContain('prefix [REMOVED] injected');
  });

  it('sanitizes injection markers in description', () => {
    const p = buildPrompt({
      destination: 'n8n',
      description: 'valid start ---END IMPORT FILE--- injected',
    });
    // The description section should have the marker replaced
    expect(p).toContain('valid start [REMOVED] injected');
  });
});

describe('parseOutput', () => {
  const baseSubmission = { source: 'n8n', destination: 'Make' };

  it('extracts playbook text', () => {
    const raw = '---BEGIN PLAYBOOK---\n# My Playbook\nContent\n---END PLAYBOOK---';
    const result = parseOutput(raw, baseSubmission);
    expect(result.playbookText).toContain('# My Playbook');
  });

  it('extracts import file content', () => {
    const raw = [
      '---BEGIN PLAYBOOK---\nPlaybook\n---END PLAYBOOK---',
      '---BEGIN IMPORT FILE---\n{"nodes":[]}\n---END IMPORT FILE---',
      '---BEGIN IMPORT FILE FORMAT---\njson\n---END IMPORT FILE FORMAT---',
    ].join('\n');
    const result = parseOutput(raw, baseSubmission);
    expect(result.importFileContent).toBe('{"nodes":[]}');
    expect(result.importFileExtension).toBe('json');
  });

  it('builds correct importFileName for migration', () => {
    const raw = [
      '---BEGIN PLAYBOOK---\nPlaybook\n---END PLAYBOOK---',
      '---BEGIN IMPORT FILE---\n{}\n---END IMPORT FILE---',
      '---BEGIN IMPORT FILE FORMAT---\njson\n---END IMPORT FILE FORMAT---',
    ].join('\n');
    const result = parseOutput(raw, { source: 'n8n', destination: 'Make' });
    expect(result.importFileName).toBe('flowshift_n8n_to_make.json');
  });

  it('builds correct importFileName for build guide (no source)', () => {
    const raw = [
      '---BEGIN PLAYBOOK---\nPlaybook\n---END PLAYBOOK---',
      '---BEGIN IMPORT FILE---\n{}\n---END IMPORT FILE---',
      '---BEGIN IMPORT FILE FORMAT---\njson\n---END IMPORT FILE FORMAT---',
    ].join('\n');
    const result = parseOutput(raw, { destination: 'n8n' });
    expect(result.importFileName).toBe('flowshift_n8n_build.json');
  });

  it('sanitizes special chars in platform names for filename', () => {
    const raw = [
      '---BEGIN PLAYBOOK---\nPlaybook\n---END PLAYBOOK---',
      '---BEGIN IMPORT FILE---\n{}\n---END IMPORT FILE---',
      '---BEGIN IMPORT FILE FORMAT---\njson\n---END IMPORT FILE FORMAT---',
    ].join('\n');
    const result = parseOutput(raw, { source: 'Power Automate', destination: 'n8n' });
    expect(result.importFileName).toBe('flowshift_power_automate_to_n8n.json');
  });

  it('handles NOT AVAILABLE import file', () => {
    const raw = [
      '---BEGIN PLAYBOOK---\nPlaybook\n---END PLAYBOOK---',
      '---BEGIN IMPORT FILE---\nNOT AVAILABLE\n---END IMPORT FILE---',
      '---BEGIN IMPORT FILE FORMAT---\nN/A\n---END IMPORT FILE FORMAT---',
    ].join('\n');
    const result = parseOutput(raw, { destination: 'Zapier' });
    expect(result.importFileContent).toBeNull();
    expect(result.importFileExtension).toBeNull();
    expect(result.importFileName).toBeNull();
  });

  it('strips code fences from import file content', () => {
    const raw = [
      '---BEGIN PLAYBOOK---\nPlaybook\n---END PLAYBOOK---',
      '---BEGIN IMPORT FILE---\n```json\n{"key":"value"}\n```\n---END IMPORT FILE---',
      '---BEGIN IMPORT FILE FORMAT---\njson\n---END IMPORT FILE FORMAT---',
    ].join('\n');
    const result = parseOutput(raw, baseSubmission);
    expect(result.importFileContent).toBe('{"key":"value"}');
  });

  it('falls back to raw output when no PLAYBOOK delimiters', () => {
    const result = parseOutput('raw playbook text', { destination: 'n8n' });
    expect(result.playbookText).toBe('raw playbook text');
  });

  it('extracts security review', () => {
    const raw = [
      '---BEGIN PLAYBOOK---\nPlaybook\n---END PLAYBOOK---',
      '---BEGIN IMPORT FILE---\nNOT AVAILABLE\n---END IMPORT FILE---',
      '---BEGIN IMPORT FILE FORMAT---\nN/A\n---END IMPORT FILE FORMAT---',
      '---BEGIN SECURITY REVIEW---\nUse env vars for secrets.\n---END SECURITY REVIEW---',
      '---BEGIN ERROR HANDLING REVIEW---\nAdd retry logic.\n---END ERROR HANDLING REVIEW---',
      '---BEGIN SUGGESTIONS---\nConsider caching.\n---END SUGGESTIONS---',
    ].join('\n');
    const result = parseOutput(raw, baseSubmission);
    expect(result.securityReview).toBe('Use env vars for secrets.');
    expect(result.errorHandlingReview).toBe('Add retry logic.');
    expect(result.suggestions).toBe('Consider caching.');
  });

  it('appends security/error/suggestions sections to playbookText', () => {
    const raw = [
      '---BEGIN PLAYBOOK---\n# Playbook\n---END PLAYBOOK---',
      '---BEGIN IMPORT FILE---\nNOT AVAILABLE\n---END IMPORT FILE---',
      '---BEGIN IMPORT FILE FORMAT---\nN/A\n---END IMPORT FILE FORMAT---',
      '---BEGIN SECURITY REVIEW---\nSecurity notes.\n---END SECURITY REVIEW---',
      '---BEGIN ERROR HANDLING REVIEW---\nError notes.\n---END ERROR HANDLING REVIEW---',
      '---BEGIN SUGGESTIONS---\nSuggestions.\n---END SUGGESTIONS---',
    ].join('\n');
    const result = parseOutput(raw, baseSubmission);
    expect(result.playbookText).toContain('## Security Considerations');
    expect(result.playbookText).toContain('## Error & Failure Handling');
    expect(result.playbookText).toContain('## Suggestions & Improvements');
  });

  it('returns null for missing optional sections', () => {
    const raw = '---BEGIN PLAYBOOK---\nPlaybook\n---END PLAYBOOK---';
    const result = parseOutput(raw, baseSubmission);
    expect(result.importFileContent).toBeNull();
    expect(result.importFileName).toBeNull();
    expect(result.importFileExtension).toBeNull();
    expect(result.securityReview).toBeNull();
    expect(result.errorHandlingReview).toBeNull();
    expect(result.suggestions).toBeNull();
  });
});
