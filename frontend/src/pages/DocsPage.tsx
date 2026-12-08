import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { Logo } from '../components/Logo';
import { ThemeToggle } from '../components/ThemeToggle';
import { isAuthenticated } from '../lib/auth';

function renderMarkdown(src: string): string {
  const raw = marked.parse(src);
  const html = typeof raw === 'string' ? raw : '';
  return DOMPurify.sanitize(html);
}

export function DocsPage() {
  const [html, setHtml] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/API.md', { signal: controller.signal })
      .then(r => {
        if (!r.ok) throw new Error('not found');
        return r.text();
      })
      .then(text => setHtml(renderMarkdown(text)))
      .catch(e => { if (e.name !== 'AbortError') setError(true); });
    return () => controller.abort();
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-950">
      <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-white/5 bg-white/80 dark:bg-slate-950/80 backdrop-blur-sm">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <Link to={isAuthenticated() ? '/' : '/auth'}>
            <Logo size="sm" />
          </Link>
          <div className="flex items-center gap-4">
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {error && (
          <p className="text-slate-500 dark:text-slate-400 text-sm">
            Couldn't load the API guide. View it on{' '}
            <a href="https://github.com/cdl82580/FlowShift/blob/main/API.md" className="text-indigo-600 dark:text-indigo-400 underline">
              GitHub
            </a>{' '}
            instead.
          </p>
        )}
        {!error && !html && (
          <div className="flex justify-center py-20">
            <div className="w-6 h-6 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
          </div>
        )}
        {!error && html && (
          <div
            className="prose dark:prose-invert prose-sm max-w-none
              prose-headings:font-bold prose-headings:tracking-tight
              prose-h1:text-2xl prose-h2:text-lg prose-h2:border-b
              prose-h2:border-slate-200 dark:prose-h2:border-white/8 prose-h2:pb-2
              prose-h3:text-base
              prose-code:text-indigo-600 dark:prose-code:text-indigo-300
              prose-code:bg-indigo-50 dark:prose-code:bg-indigo-500/10
              prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:text-xs
              prose-code:font-mono prose-code:before:content-none prose-code:after:content-none
              prose-pre:border prose-pre:border-slate-200 dark:prose-pre:border-white/8
              prose-pre:rounded-xl prose-pre:bg-slate-50 dark:prose-pre:bg-slate-800/80
              prose-table:text-sm
              prose-th:border prose-th:border-slate-200 dark:prose-th:border-white/8
              prose-th:px-3 prose-th:py-2 prose-th:bg-slate-50 dark:prose-th:bg-white/3
              prose-td:border prose-td:border-slate-200 dark:prose-td:border-white/8
              prose-td:px-3 prose-td:py-2
              prose-a:text-indigo-600 dark:prose-a:text-indigo-400
              prose-a:no-underline hover:prose-a:underline
              prose-blockquote:border-indigo-500/50"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )}
      </main>
    </div>
  );
}
