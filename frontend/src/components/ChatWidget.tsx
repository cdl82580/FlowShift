import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useChat } from '../hooks/useChat';
import { ChatMessages } from './ChatMessages';
import { isAuthenticated, onAuthChange } from '../lib/auth';

const SUGGESTIONS = ['Show my recent runs', 'How do I migrate from n8n to Make?', 'What file types can I upload?'];

// Phones and tablets get the full /chat page instead of the floating popup —
// there's no room for a popup panel at these widths.
const COMPACT_QUERY = '(max-width: 1024px)';

export function ChatWidget() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [authed, setAuthed] = useState(isAuthenticated);
  const [compact, setCompact] = useState(() => window.matchMedia(COMPACT_QUERY).matches);
  const { messages, input, setInput, loading, send, onKey, clear } = useChat();
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => onAuthChange(() => setAuthed(isAuthenticated())), []);

  useEffect(() => {
    const mq = window.matchMedia(COMPACT_QUERY);
    const onChange = (e: MediaQueryListEvent) => setCompact(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (compact) setOpen(false);
  }, [compact]);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      inputRef.current?.focus();
    }
  }, [open, messages]);

  if (!authed) return null;

  function handleBubbleClick() {
    if (compact) navigate('/chat');
    else setOpen(o => !o);
  }

  return (
    <div className="fixed left-4 right-4 bottom-4 sm:left-auto sm:right-5 sm:bottom-5 z-50 flex flex-col items-end gap-3 pb-[env(safe-area-inset-bottom)]">
      {/* Chat panel — desktop only; compact screens go straight to /chat */}
      {open && !compact && (
        <div className="w-full sm:w-96 h-[calc(100dvh-5rem)] flex flex-col rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 shadow-2xl shadow-black/20 dark:shadow-black/40 overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-white/8 bg-slate-50/80 dark:bg-slate-800/60">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-indigo-500 dark:bg-indigo-400" />
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">FlowShift Assistant</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => window.open('/chat', '_blank', 'noopener')}
                className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors p-0.5"
                aria-label="Open in full page"
                title="Open in full page"
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 2H3a1 1 0 00-1 1v10a1 1 0 001 1h10a1 1 0 001-1v-3M9 2h5v5M14 2L7 9" />
                </svg>
              </button>
              {messages.length > 0 && (
                <button
                  onClick={clear}
                  className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors p-0.5"
                  aria-label="Clear chat"
                  title="Clear chat"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 4h12M5 4V3a1 1 0 011-1h4a1 1 0 011 1v1M6.5 7v5M9.5 7v5M3 4l1 8.5a1 1 0 001 .5h6a1 1 0 001-.5L13 4"/>
                  </svg>
                </button>
              )}
              <button
                onClick={() => setOpen(false)}
                className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
                aria-label="Close chat"
              >
                <svg className="w-4 h-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 4L4 12M4 4l8 8" />
                </svg>
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
            <ChatMessages
              messages={messages}
              loading={loading}
              bottomRef={bottomRef}
              suggestions={SUGGESTIONS}
              onSuggestion={q => { setInput(q); inputRef.current?.focus(); }}
            />
          </div>

          {/* Input */}
          <div className="px-3 pb-3 pt-2 border-t border-slate-200 dark:border-white/8">
            <div className="flex gap-2 items-center bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-white/8 px-3 py-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={onKey}
                placeholder="Ask anything…"
                rows={1}
                className="flex-1 bg-transparent text-slate-800 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 text-sm resize-none outline-none max-h-24 py-0 leading-5"
                style={{ fieldSizing: 'content' } as React.CSSProperties}
              />
              <button
                onClick={() => void send()}
                disabled={!input.trim() || loading}
                className="shrink-0 w-7 h-7 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
                aria-label="Send"
              >
                <svg className="w-3.5 h-3.5 text-white" viewBox="0 0 16 16" fill="currentColor">
                  <path d="M1.5 1.5l13 6.5-13 6.5V9.5l9-3-9-3V1.5z" />
                </svg>
              </button>
            </div>
            <p className="text-slate-400 dark:text-slate-600 text-xs text-center mt-1.5">Enter to send · Shift+Enter for newline</p>
          </div>
        </div>
      )}

      {/* Bubble button */}
      <button
        onClick={handleBubbleClick}
        className="w-12 h-12 rounded-full bg-indigo-600 hover:bg-indigo-500 shadow-lg shadow-indigo-900/40 flex items-center justify-center transition-all hover:scale-105 active:scale-95"
        aria-label="Open assistant"
      >
        {open ? (
          <svg className="w-5 h-5 text-white" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
          </svg>
        ) : (
          <svg className="w-5 h-5 text-white" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M18 10c0 3.866-3.582 7-8 7a8.84 8.84 0 01-4.083-.98L2 17l1.338-3.123C2.493 12.767 2 11.434 2 10c0-3.866 3.582-7 8-7s8 3.134 8 7zM7 9H5v2h2V9zm8 0h-2v2h2V9zM9 9h2v2H9V9z" clipRule="evenodd" />
          </svg>
        )}
      </button>
    </div>
  );
}
