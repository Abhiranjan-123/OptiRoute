'use client';

import { useState, useEffect, useCallback } from 'react';
import Navbar from '@/components/Navbar';
import AuthModal from '@/components/AuthModal';
import Footer from '@/components/Footer';

const AUTH_API = (process.env.NEXT_PUBLIC_AUTH_API_URL || 'https://optiroute-1.onrender.com').replace(/\/$/, '');

const TEAM_MEMBERS = [
  {
    name: 'Abhiranjan Singh',
    role: 'Tech Lead, AI & OptiRoute Architecture',
    avatar: '/images/abhiranjan.jpg',
    initials: 'AS',
    bio: 'Abhiranjan Singh led the core technical team and handled the end-to-end engineering of OptiRoute, including model building, the OptiRoute routing engine, API integrations, agentic AI workflows, and overall system orchestration.',
  },
  {
    name: 'Shruti Kumari',
    role: 'Authentication System',
    avatar: '',
    initials: 'SK',
    bio: 'Shruti Kumari built and structured the authentication system for OptiRoute, handling user access, session security, and account verification flows so users can enter the workspace reliably.',
  },
  {
    name: 'Bindiya & Arun Kumar Singh',
    role: 'Frontend Design',
    avatar: '',
    initials: 'BA',
    bio: 'Bindiya and Arun Kumar Singh shaped the frontend design of OptiRoute, focusing on layout clarity, visual hierarchy, responsive components, and a clean user experience across pages.',
  },
];

export default function TeamPage() {
  const [user, setUser] = useState(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [failedImages, setFailedImages] = useState({});

  const showToast = useCallback((msg) => {
    setToast(msg);
    window.clearTimeout(window.__optirouteTeamToast);
    window.__optirouteTeamToast = window.setTimeout(() => setToast(''), 3000);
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
        }
      } catch {
        // Optional session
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

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar
        user={user}
        onOpenAuth={() => setAuthModalOpen(true)}
        onUpdateAvatar={handleUpdateAvatar}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="text-center mb-10">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
            Our <span className="text-blue-600">Team</span>
          </h1>
          <p className="text-slate-600 mt-2 text-sm sm:text-base">
            The people behind OptiRoute&apos;s models, authentication, and interface.
          </p>
        </div>

        <div className="space-y-6">
          {TEAM_MEMBERS.map((member) => {
            const showPhoto = Boolean(member.avatar) && !failedImages[member.name];

            return (
              <section
                key={member.name}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center gap-6"
              >
                <div className="h-24 w-24 rounded-2xl overflow-hidden bg-blue-600 text-white flex items-center justify-center shrink-0 ring-2 ring-blue-100">
                  {showPhoto ? (
                    <img
                      src={member.avatar}
                      alt={member.name}
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [member.name]: true }))
                      }
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <span className="text-2xl font-black">{member.initials}</span>
                  )}
                </div>

                <div className="min-w-0">
                  <h2 className="text-xl font-extrabold text-slate-900">{member.name}</h2>
                  <p className="text-sm font-semibold text-blue-600 mt-0.5">{member.role}</p>
                  <p className="text-sm sm:text-base text-slate-700 leading-relaxed mt-3">
                    {member.bio}
                  </p>
                </div>
              </section>
            );
          })}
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

