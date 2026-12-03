import { useTheme, type Theme } from '../hooks/useTheme';

const LABELS: Record<Theme, string> = {
  light: 'Light mode',
  auto: 'Auto (system)',
  dark: 'Dark mode',
};

function SunIcon() {
  return (
    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <circle cx="12" cy="12" r="4" />
      <path strokeLinecap="round" d="M12 2v2M12 20v2M2 12h2M20 12h2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  );
}

function MonitorIcon() {
  return (
    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path strokeLinecap="round" d="M8 21h8M12 17v4" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
    </svg>
  );
}

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, setTheme } = useTheme();

  return (
    <div className={`flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 gap-0.5 ${className}`}>
      {(['light', 'auto', 'dark'] as const).map(t => (
        <button
          key={t}
          onClick={() => setTheme(t)}
          title={LABELS[t]}
          aria-label={LABELS[t]}
          className={`p-1.5 rounded-md transition-colors ${
            theme === t
              ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
              : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
          }`}
        >
          {t === 'light' && <SunIcon />}
          {t === 'auto' && <MonitorIcon />}
          {t === 'dark' && <MoonIcon />}
        </button>
      ))}
    </div>
  );
}
