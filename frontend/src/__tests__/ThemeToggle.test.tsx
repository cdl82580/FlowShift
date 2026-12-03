// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeContext } from '../hooks/useTheme';
import { ThemeToggle } from '../components/ThemeToggle';
import type { Theme } from '../hooks/useTheme';

function renderToggle(theme: Theme = 'auto', setTheme = vi.fn()) {
  return render(
    <ThemeContext.Provider value={{ theme, setTheme }}>
      <ThemeToggle />
    </ThemeContext.Provider>
  );
}

describe('ThemeToggle — rendering', () => {
  it('renders all three mode buttons', () => {
    renderToggle();
    expect(screen.getByRole('button', { name: /light mode/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /auto.*system/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /dark mode/i })).toBeInTheDocument();
  });
});

describe('ThemeToggle — interaction', () => {
  it('calls setTheme("light") when Light button is clicked', () => {
    const setTheme = vi.fn();
    renderToggle('auto', setTheme);
    fireEvent.click(screen.getByRole('button', { name: /light mode/i }));
    expect(setTheme).toHaveBeenCalledWith('light');
  });

  it('calls setTheme("dark") when Dark button is clicked', () => {
    const setTheme = vi.fn();
    renderToggle('light', setTheme);
    fireEvent.click(screen.getByRole('button', { name: /dark mode/i }));
    expect(setTheme).toHaveBeenCalledWith('dark');
  });

  it('calls setTheme("auto") when Auto button is clicked', () => {
    const setTheme = vi.fn();
    renderToggle('dark', setTheme);
    fireEvent.click(screen.getByRole('button', { name: /auto.*system/i }));
    expect(setTheme).toHaveBeenCalledWith('auto');
  });

  it('calls setTheme exactly once per click', () => {
    const setTheme = vi.fn();
    renderToggle('auto', setTheme);
    fireEvent.click(screen.getByRole('button', { name: /dark mode/i }));
    expect(setTheme).toHaveBeenCalledTimes(1);
  });
});

describe('ThemeToggle — active state styling', () => {
  it('active button has distinct classes from inactive buttons', () => {
    renderToggle('dark');
    const darkBtn  = screen.getByRole('button', { name: /dark mode/i });
    const lightBtn = screen.getByRole('button', { name: /light mode/i });
    // Active button should contain shadow-sm (the active indicator class)
    expect(darkBtn.className).toContain('shadow-sm');
    expect(lightBtn.className).not.toContain('shadow-sm');
  });

  it('auto button is active when theme is auto', () => {
    renderToggle('auto');
    const autoBtn  = screen.getByRole('button', { name: /auto.*system/i });
    const darkBtn  = screen.getByRole('button', { name: /dark mode/i });
    expect(autoBtn.className).toContain('shadow-sm');
    expect(darkBtn.className).not.toContain('shadow-sm');
  });
});
