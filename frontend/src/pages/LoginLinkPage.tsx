import { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { api } from '../api';
import { Logo } from '../components/Logo';
import { ThemeToggle } from '../components/ThemeToggle';

export function LoginLinkPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') ?? '';

  const [status, setStatus] = useState<'loading' | 'error'>('loading');
  const [error, setError]   = useState('');
  const redeemed = useRef(false);

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setError('No sign-in token found in the URL. Check your email and try the link again.');
      return;
    }
    if (redeemed.current) return;
    redeemed.current = true;

    api.redeemLogin(token)
      .then(data => {
        localStorage.setItem('flowshift_auth', JSON.stringify({
          userId: data.id,
          apiKey: data.api_key,
          email: data.email,
          name: data.name,
        }));
        navigate('/', { replace: true });
      })
      .catch(err => {
        setError(err instanceof Error ? err.message : 'Sign in failed');
        setStatus('error');
      });
  }, [token, navigate]);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-950 flex items-center justify-center p-8 relative">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md">
        <div className="mb-8"><Logo /></div>

        {status === 'loading' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/5 rounded-2xl p-8 text-center">
            <div className="w-8 h-8 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin mx-auto mb-4" />
            <p className="text-slate-500 dark:text-slate-400 text-sm">Signing you in…</p>
          </div>
        )}

        {status === 'error' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/5 rounded-2xl p-8 text-center">
            <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-red-500 dark:text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <p className="text-slate-900 dark:text-white font-semibold mb-2">Sign in failed</p>
            <p className="text-slate-500 dark:text-slate-400 text-sm mb-6">{error}</p>
            <Link
              to="/auth"
              className="text-indigo-600 dark:text-indigo-400 text-sm underline hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
            >
              ← Back to sign in
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
