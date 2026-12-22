'use client';

import { useState, useEffect, useCallback } from 'react';
import Navbar from '@/components/Navbar';
import AuthModal from '@/components/AuthModal';
import Footer from '@/components/Footer';
import {
  Mail,
  Phone,
  MapPin,
  Send,
  CheckCircle2,
  AlertCircle,
  Globe,
  Share2,
  Terminal,
  MessageSquare,
  Briefcase,
  Video,
} from 'lucide-react';

const AUTH_API = (process.env.NEXT_PUBLIC_AUTH_API_URL || 'https://optiroute-1.onrender.com').replace(/\/$/, '');

const SOCIAL_LINKS = [
  { name: 'OptiRoute X', handle: '@optiroute_hq', href: 'https://x.com/optiroute_hq', Icon: MessageSquare },
  { name: 'OptiRoute LinkedIn', handle: '/company/optiroute-labs', href: 'https://linkedin.com/company/optiroute-labs', Icon: Briefcase },
  { name: 'OptiRoute GitHub', handle: 'github.com/optiroute-dev', href: 'https://github.com/optiroute-dev', Icon: Terminal },
  { name: 'OptiRoute YouTube', handle: '@optiroute_studio', href: 'https://youtube.com/@optiroute_studio', Icon: Video },
  { name: 'OptiRoute Insta', handle: '@optiroute.official', href: 'https://instagram.com/optiroute.official', Icon: Share2 },
  { name: 'OptiRoute Web', handle: 'optiroute.io', href: 'https://optiroute.io', Icon: Globe },
];

export default function ContactPage() {
  const [user, setUser] = useState(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toast, setToast] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState({ type: '', text: '' });

  const showToast = useCallback((msg) => {
    setToast(msg);
    window.clearTimeout(window.__optirouteContactToast);
    window.__optirouteContactToast = window.setTimeout(() => setToast(''), 3000);
  }, []);

  useEffect(() => {
    let active = true;
    async function checkSession() {
      try {
        const res = await fetch(`${AUTH_API}/api/auth/me`, {
          cache: 'no-store',
          credentials: 'include',
        });
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (res.ok && data?.user) {
          setUser(data.user);
          setEmail((prev) => prev || data.user.email || '');
          setName((prev) => prev || data.user.name || '');
        }
      } catch {
        // Optional session on contact page
      }
    }
    checkSession();
    return () => {
      active = false;
    };
  }, []);

  const handleUpdateAvatar = async (base64Image) => {
    try {
      const res = await fetch(`${AUTH_API}/api/auth/profile-pic`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ avatar: base64Image }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        setUser(data.user);
        showToast('Profile picture updated');
      }
    } catch {
      showToast('Could not update profile picture');
    }
  };

  const handleLogout = async () => {
    try {
      await fetch(`${AUTH_API}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } finally {
      setUser(null);
      showToast('Logged out');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus({ type: '', text: '' });

    if (!name.trim() || !email.trim() || !message.trim()) {
      setStatus({ type: 'error', text: 'Please fill Name, Email, and Message.' });
      return;
    }
    if (!agreed) {
      setStatus({ type: 'error', text: 'Please tick the confirmation checkbox before sending.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          message: message.trim(),
          agreed,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Could not send message.');
      }

      setStatus({
        type: 'success',
        text: 'Message sent to the OptiRoute team.',
      });
      setMessage('');
      setAgreed(false);
    } catch (err) {
      setStatus({
        type: 'error',
        text: err?.message || 'Unable to send message right now.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar
        user={user}
        onOpenAuth={() => setAuthModalOpen(true)}
        onUpdateAvatar={handleUpdateAvatar}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="inline-block px-3.5 py-1 rounded-full bg-blue-100 text-blue-700 text-xs font-bold uppercase tracking-wider mb-3">
            Get In Touch
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
            Contact <span className="text-blue-600">OptiRoute</span>
          </h1>
          <p className="text-slate-600 mt-3 text-sm sm:text-base">
            Send a message to the OptiRoute team or reach our support desk using the details below.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5"
          >
            <div>
              <label htmlFor="contact-name" className="block text-sm font-bold text-slate-800 mb-1.5">
                Your Name
              </label>
              <input
                id="contact-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label htmlFor="contact-email" className="block text-sm font-bold text-slate-800 mb-1.5">
                Email Address
              </label>
              <input
                id="contact-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label htmlFor="contact-message" className="block text-sm font-bold text-slate-800 mb-1.5">
                Message
              </label>
              <textarea
                id="contact-message"
                rows={5}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write your message here..."
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
              />
            </div>

            <label className="flex items-start gap-3 text-sm text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>
                I confirm that my details can be sent to the OptiRoute support team for response.
              </span>
            </label>

            {status.text && (
              <div
                className={`flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm font-medium ${
                  status.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                {status.type === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                )}
                <span>{status.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm sm:text-base py-3.5 px-6 rounded-xl shadow-md shadow-blue-600/20 transition cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Sending...' : 'Send Msg'}
            </button>
          </form>

          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
              <h2 className="text-lg font-extrabold text-slate-900">Direct Contact Info</h2>

              <div className="flex items-start gap-3 text-sm">
                <Mail className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-900">Support Email</p>
                  <a href="mailto:optiroute234@gmail.com" className="text-blue-600 hover:underline">
                    optiroute234@gmail.com
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3 text-sm">
                <Phone className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-900">Contact Numbers</p>
                  <p className="text-slate-700">89653247</p>
                  <p className="text-slate-700">7852635978</p>
                </div>
              </div>

              <div className="flex items-start gap-3 text-sm">
                <MapPin className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-900">Office Location</p>
                  <p className="text-slate-700">OptiRoute Transit Hub, Begusarai, Bihar</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
              <h2 className="text-lg font-extrabold text-slate-900 mb-4">Social Channels</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SOCIAL_LINKS.map(({ name, handle, href, Icon }) => (
                  <a
                    key={name}
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-blue-400 hover:bg-blue-50/50 transition"
                  >
                    <span className="h-9 w-9 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{name}</p>
                      <p className="text-[11px] text-slate-500 truncate">{handle}</p>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(loggedInUser) => {
          setUser(loggedInUser);
          setAuthModalOpen(false);
          showToast(`Welcome, ${loggedInUser?.name || 'Explorer'}`);
        }}
      />

      {toast && (
        <div className="fixed top-20 right-5 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

