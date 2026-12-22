'use client';

import { useEffect, useRef, useState } from 'react';
import { X, Mail, Lock, User, ArrowRight, CheckCircle2 } from 'lucide-react';

const AUTH_API = (process.env.NEXT_PUBLIC_AUTH_API_URL || 'https://optiroute-1.onrender.com').replace(/\/$/, '');
const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

async function postAuth(path, body) {
  const url = `${AUTH_API}${path}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Expected JSON from ${url}, got non-JSON (${res.status})`);
  }

  if (!res.ok) {
    throw new Error(data.error || 'Authentication failed');
  }

  return data;
}

export default function AuthModal({ isOpen, onClose, onSuccess }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const googleBtnRef = useRef(null);
  const onSuccessRef = useRef(onSuccess);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
    onCloseRef.current = onClose;
  }, [onSuccess, onClose]);

  useEffect(() => {
    if (!isOpen || mode === 'forgot' || !GOOGLE_CLIENT_ID) return;

    let cancelled = false;

    const handleCredentialResponse = async (response) => {
      if (!response?.credential) return;
      setLoading(true);
      setError('');
      setInfo('');

      try {
        const data = await postAuth('/api/auth/google', { idToken: response.credential });
        onSuccessRef.current?.(data.user);
        onCloseRef.current?.();
      } catch (err) {
        setError(err.message || 'Google sign-in failed');
      } finally {
        setLoading(false);
      }
    };

    const renderGoogleButton = () => {
      if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return;

      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleCredentialResponse,
      });

      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 360,
        text: 'continue_with',
      });
    };

    const existingScript = document.getElementById('google-gsi-script');
    if (window.google?.accounts?.id) {
      renderGoogleButton();
    } else if (!existingScript) {
      const script = document.createElement('script');
      script.id = 'google-gsi-script';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = renderGoogleButton;
      document.head.appendChild(script);
    } else {
      existingScript.addEventListener('load', renderGoogleButton);
    }

    return () => {
      cancelled = true;
      existingScript?.removeEventListener('load', renderGoogleButton);
    };
  }, [isOpen, mode]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setInfo('');

    try {
      if (mode === 'forgot') {
        const data = await postAuth('/api/auth/forgot-password', { email });
        setInfo(data.devOtp ? `${data.message} (Dev OTP: ${data.devOtp})` : data.message);
        return;
      }

      if (mode === 'signup') {
        const data = await postAuth('/api/auth/signup', { name, email, password });
        const msg = data.message || 'Your profile is created, please log in.';
        setMode('login');
        setPassword('');
        setInfo(msg);
        window.alert(msg);
        return;
      }

      const data = await postAuth('/api/auth/login', { email, password });
      onSuccess?.(data.user);
      onClose?.();
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 overflow-y-auto">
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 p-2 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="mb-6">
          <h2 className="text-2xl font-bold text-slate-900">
            {mode === 'login' && 'Welcome Back'}
            {mode === 'signup' && 'Create OptiRoute Account'}
            {mode === 'forgot' && 'Reset Password'}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {mode === 'login' && 'Sign in to launch the route optimization workspace.'}
            {mode === 'signup' && 'Sign up first, then log in with your credentials.'}
            {mode === 'forgot' && 'Enter your registered email to generate a reset OTP.'}
          </p>
        </div>

        {mode !== 'forgot' && (
          <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl mb-5">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`py-2 text-sm font-semibold rounded-lg ${mode === 'login' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'}`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('signup'); setError(''); }}
              className={`py-2 text-sm font-semibold rounded-lg ${mode === 'signup' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'}`}
            >
              Sign Up
            </button>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-600 font-medium">
            {error}
          </div>
        )}
        {info && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{info}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Abhiranjan Kumar"
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-xl text-slate-900"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-xl text-slate-900"
              />
            </div>
          </div>

          {mode !== 'forgot' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">Password</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => { setMode('forgot'); setError(''); }}
                    className="text-xs font-medium text-blue-600 hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-xl text-slate-900"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-xl shadow-md flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading
              ? 'Please wait...'
              : mode === 'login'
              ? 'Sign In'
              : mode === 'signup'
              ? 'Create Account'
              : 'Send Reset OTP'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {mode !== 'forgot' && (
          <>
            <div className="my-5 flex items-center gap-3">
              <div className="h-px bg-slate-200 flex-1" />
              <span className="text-xs text-slate-400 font-medium">OR</span>
              <div className="h-px bg-slate-200 flex-1" />
            </div>

            <div className="flex justify-center">
              {GOOGLE_CLIENT_ID ? (
                <div ref={googleBtnRef} className="min-h-[40px]" />
              ) : (
                <p className="text-xs text-slate-500">
                  Set <code className="font-mono">NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> to enable Google Sign-In.
                </p>
              )}
            </div>
          </>
        )}

        {mode === 'forgot' && (
          <button
            type="button"
            onClick={() => setMode('login')}
            className="mt-4 w-full text-center text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            ← Back to Sign In
          </button>
        )}
      </div>
    </div>
  );
}
