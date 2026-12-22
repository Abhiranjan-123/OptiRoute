'use client';
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import AuthModal from '@/components/AuthModal';
import HeroMapAnimation from '@/components/HeroMapAnimation';
import DraggableAIAssistant from '@/components/DraggableAIAssistant';
import Footer from '@/components/Footer';
import { ArrowRight, BarChart3, Compass, Cpu, KeyRound, ShieldCheck } from 'lucide-react';
const AUTH_API = (process.env.NEXT_PUBLIC_AUTH_API_URL || 'https://optiroute-1.onrender.com').replace(/\/$/, '');
async function fetchAuthJson(path, options = {}) {
  const url = `${AUTH_API}${path}`;
  const res = await fetch(url, {
    cache: 'no-store',
    credentials: 'include',
    ...options,
  });
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Expected JSON from ${url}, got non-JSON (${res.status})`);
  }
  return { res, data };
}
export default function MainDashboard() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [redirectAfterAuth, setRedirectAfterAuth] = useState(false);
  const [pendingRoute, setPendingRoute] = useState('/workspace');
  const [toast, setToast] = useState('');
  const showToast = useCallback((msg) => {
    setToast(msg);
    window.clearTimeout(window.__optirouteToastTimer);
    window.__optirouteToastTimer = window.setTimeout(() => setToast(''), 3000);
  }, []);
  useEffect(() => {
    let active = true;
    async function checkSession() {
      try {
        const { res, data } = await fetchAuthJson('/api/auth/me');
        if (!active) return;
        if (res.ok && data?.user) {
          setUser(data.user);
          setAuthModalOpen(false);
        } else {
          setUser(null);
          setAuthModalOpen(true);
        }
      } catch {
        if (!active) return;
        setUser(null);
        setAuthModalOpen(true);
      }
    }
    checkSession();
    return () => {
      active = false;
    };
  }, []);
  const handleNavigateProtected = (targetRoute = '/workspace') => {
    if (user) {
      router.push(targetRoute);
      return;
    }
    setPendingRoute(targetRoute);
    setRedirectAfterAuth(true);
    setAuthModalOpen(true);
  };
  const handleLetsStart = () => handleNavigateProtected('/workspace');
  const handleAuthSuccess = (loggedInUser) => {
    setUser(loggedInUser);
    setAuthModalOpen(false);
    showToast(`Welcome, ${loggedInUser?.name || 'Explorer'}`);
    if (redirectAfterAuth) {
      setRedirectAfterAuth(false);
      router.push(pendingRoute || '/workspace');
    }
  };
  const handleUpdateAvatar = async (base64Image) => {
    try {
      const { res, data } = await fetchAuthJson('/api/auth/profile-pic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatar: base64Image }),
      });
      if (!res.ok || !data?.success) {
        showToast(data?.error || 'Could not update profile picture');
        return;
      }
      setUser(data.user);
      showToast('Profile picture updated');
    } catch {
      showToast('Network error while uploading picture');
    }
  };
  const handleLogout = async () => {
    try {
      await fetchAuthJson('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network error on logout; clear local state anyway
    } finally {
      setUser(null);
      setRedirectAfterAuth(false);
      setPendingRoute('/workspace');
      setAuthModalOpen(true);
    }
  };
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar
        user={user}
        onOpenAuth={() => {
          setRedirectAfterAuth(false);
          setAuthModalOpen(true);
        }}
        onUpdateAvatar={handleUpdateAvatar}
        onLogout={handleLogout}
      />
      <HeroMapAnimation />
      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 text-center">
        <span className="inline-block px-3.5 py-1 rounded-full bg-blue-100 text-blue-700 text-xs font-bold uppercase tracking-wider mb-4">
          Adaptive Route Optimization Platform
        </span>
        <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight mb-6">
          Smart Path Planning Powered by <span className="text-blue-600">OptiRoute</span>
        </h1>
        <p className="text-base sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed mb-10">
          OptiRoute combines high-speed C++ Traveling Salesman Problem (TSP) heuristics—including
          Nearest Neighbor, 2-Opt, Multi-Start 2-Opt, and Perturbation search—with machine
          learning heuristic selection and interactive map visualization. Whether you are planning
          multi-stop logistics, benchmarking runtime-versus-cost trade-offs, or optimizing delivery
          fleets, OptiRoute computes near-optimal routes in milliseconds.
        </p>
        <div className="flex flex-col items-center gap-4">
          <button
            type="button"
            onClick={handleLetsStart}
            className="inline-flex items-center gap-3 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-base sm:text-lg px-8 py-4 rounded-2xl shadow-lg shadow-blue-600/25 transition cursor-pointer"
          >
            Let&apos;s Start
            <ArrowRight className="w-5 h-5" />
          </button>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => handleNavigateProtected('/visualizations')}
              className="inline-flex items-center gap-2 bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 font-semibold text-sm px-5 py-2.5 rounded-xl shadow-sm transition cursor-pointer"
            >
              <BarChart3 className="w-4 h-4 text-blue-600" />
              Visualizations
            </button>
            <button
              type="button"
              onClick={() => handleNavigateProtected('/api_subscription')}
              className="inline-flex items-center gap-2 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold text-sm px-5 py-2.5 rounded-xl shadow-sm transition cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-blue-700" />
              API Subscription
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-16 text-left">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <Compass className="w-8 h-8 text-blue-600 mb-3" />
            <h3 className="font-bold text-slate-900 mb-1">Interactive Map Routing</h3>
            <p className="text-sm text-slate-600">
              Select waypoints directly on the map and visualize real-time optimal tour connections.
            </p>
          </div>
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <Cpu className="w-8 h-8 text-blue-600 mb-3" />
            <h3 className="font-bold text-slate-900 mb-1">ML Heuristic Selector</h3>
            <p className="text-sm text-slate-600">
              Automatically selects the best solver strategy based on node density and compute budget.
            </p>
          </div>
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <ShieldCheck className="w-8 h-8 text-blue-600 mb-3" />
            <h3 className="font-bold text-slate-900 mb-1">Verified Workspace</h3>
            <p className="text-sm text-slate-600">
              Save route runs, customize your profile, and collaborate with Agentic AI assistance.
            </p>
          </div>
        </div>
      </main>
      <Footer />
      <DraggableAIAssistant />
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setRedirectAfterAuth(false);
        }}
        onSuccess={handleAuthSuccess}
      />
      {toast && (
        <div className="fixed top-20 right-5 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-lg border border-slate-700">
          {toast}
        </div>
      )}
    </div>
  );
}

