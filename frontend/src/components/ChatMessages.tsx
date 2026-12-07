import { useEffect, useRef, useState } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import type { Message } from '../hooks/useChat';
import { enhanceCodeBlocks } from './codeCopyButtons';

function renderMarkdown(src: string): string {
  const raw = marked.parse(src);
  return DOMPurify.sanitize(typeof raw === 'string' ? raw : '');
}

const PROSE_CLASSES =
  'prose dark:prose-invert prose-sm max-w-none prose-p:my-1 prose-headings:font-semibold prose-headings:my-1 ' +
  'prose-code:text-indigo-600 dark:prose-code:text-indigo-300 prose-code:bg-indigo-50 dark:prose-code:bg-indigo-500/10 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:text-xs prose-code:before:content-none prose-code:after:content-none ' +
  'prose-ul:my-1 prose-ol:my-1 prose-li:my-0 ' +
  'prose-a:text-indigo-600 dark:prose-a:text-indigo-400 prose-a:no-underline hover:prose-a:underline ' +
  'prose-pre:bg-slate-900 dark:prose-pre:bg-black/40';

function AssistantBubble({ content }: { content: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (ref.current) enhanceCodeBlocks(ref.current);
  }, [content]);

  function copyAll() {
    void navigator.clipboard.writeText(content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <div className="group relative max-w-[85%] rounded-xl px-3 py-2 pr-7 text-sm leading-relaxed bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/5">
      <button
        onClick={copyAll}
        aria-label="Copy response"
        title="Copy response"
        className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
      >
        {copied ? (
          <svg className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 8.5l3.5 3.5L13 4.5" />
          </svg>
        ) : (
          <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="5" y="5" width="8" height="8" rx="1.5" />
            <path d="M3 10.5V3.5A1.5 1.5 0 014.5 2h7" />
          </svg>
        )}
      </button>
      <div ref={ref} className={PROSE_CLASSES} dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }} />
    </div>
  );
}

interface ChatMessagesProps {
  messages: Message[];
  loading: boolean;
  bottomRef: React.RefObject<HTMLDivElement>;
  suggestions: string[];
  onSuggestion: (text: string) => void;
}

export function ChatMessages({ messages, loading, bottomRef, suggestions, onSuggestion }: ChatMessagesProps) {
  return (
    <>
      {messages.length === 0 && (
        <div className="text-center pt-8">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/20 flex items-center justify-center mx-auto mb-3">
            <svg className="w-5 h-5 text-indigo-500 dark:text-indigo-400" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M18 10c0 3.866-3.582 7-8 7a8.84 8.84 0 01-4.083-.98L2 17l1.338-3.123C2.493 12.767 2 11.434 2 10c0-3.866 3.582-7 8-7s8 3.134 8 7zM7 9H5v2h2V9zm8 0h-2v2h2V9zM9 9h2v2H9V9z" clipRule="evenodd" />
            </svg>
          </div>
          <p className="text-slate-500 dark:text-slate-400 text-sm">Ask about your runs or how to use FlowShift.</p>
          <div className="mt-4 flex flex-col gap-2 items-center">
            {suggestions.map(q => (
              <button
                key={q}
                onClick={() => onSuggestion(q)}
                className="text-left text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 border border-indigo-500/20 hover:border-indigo-500/40 rounded-lg px-3 py-2 transition-colors bg-indigo-500/5 w-full max-w-sm"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      {messages.map((m, i) =>
        m.role === 'user' ? (
          <div key={i} className="flex justify-end">
            <div className="max-w-[85%] rounded-xl px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap bg-indigo-600 text-white">
              {m.content}
            </div>
          </div>
        ) : (
          <div key={i} className="flex justify-start">
            <AssistantBubble content={m.content} />
          </div>
        )
      )}

      {loading && (
        <div className="flex justify-start">
          <div className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/5 rounded-xl px-3 py-2">
            <div className="flex gap-1 items-center h-4">
              <span className="w-1.5 h-1.5 bg-slate-400 dark:bg-slate-500 rounded-full animate-bounce [animation-delay:0ms]" />
              <span className="w-1.5 h-1.5 bg-slate-400 dark:bg-slate-500 rounded-full animate-bounce [animation-delay:150ms]" />
              <span className="w-1.5 h-1.5 bg-slate-400 dark:bg-slate-500 rounded-full animate-bounce [animation-delay:300ms]" />
            </div>
          </div>
        </div>
      )}

      <div ref={bottomRef} />
    </>
  );
}
