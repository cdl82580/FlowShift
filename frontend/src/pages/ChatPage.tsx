import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { ThemeToggle } from '../components/ThemeToggle';
import { ChatMessages } from '../components/ChatMessages';
import { useChat } from '../hooks/useChat';

const SUGGESTIONS = ['Show my recent runs', 'How do I migrate from n8n to Make?', 'What file types can I upload?'];

export function ChatPage() {
  const { messages, input, setInput, loading, send, onKey, clear } = useChat();
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-slate-50 dark:bg-slate-950">
      <header className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-white/8 bg-white dark:bg-slate-900">
        <Link to="/" className="shrink-0"><Logo size="sm" /></Link>
        <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">FlowShift Assistant</span>
        <div className="flex items-center gap-3">
          {messages.length > 0 && (
            <button
              onClick={clear}
              className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors text-xs"
            >
              Clear chat
            </button>
          )}
          <ThemeToggle />
        </div>
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto px-4 py-6 space-y-3">
          <ChatMessages
            messages={messages}
            loading={loading}
            bottomRef={bottomRef}
            suggestions={SUGGESTIONS}
            onSuggestion={q => { setInput(q); inputRef.current?.focus(); }}
          />
        </div>
      </div>

      <div className="border-t border-slate-200 dark:border-white/8 bg-white dark:bg-slate-900 px-4 py-4">
        <div className="max-w-2xl mx-auto flex gap-2 items-center bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-white/8 px-4 py-2.5">
          <textarea
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={onKey}
            placeholder="Ask anything…"
            rows={1}
            autoFocus
            className="flex-1 bg-transparent text-slate-800 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 text-base resize-none outline-none max-h-32 py-0 leading-5"
            style={{ fieldSizing: 'content' } as React.CSSProperties}
          />
          <button
            onClick={() => void send()}
            disabled={!input.trim() || loading}
            className="shrink-0 w-8 h-8 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
            aria-label="Send"
          >
            <svg className="w-4 h-4 text-white" viewBox="0 0 16 16" fill="currentColor">
              <path d="M1.5 1.5l13 6.5-13 6.5V9.5l9-3-9-3V1.5z" />
            </svg>
          </button>
        </div>
        <p className="text-slate-400 dark:text-slate-600 text-xs text-center mt-1.5">Enter to send · Shift+Enter for newline</p>
      </div>
    </div>
  );
}
