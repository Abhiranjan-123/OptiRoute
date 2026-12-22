'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Camera, LogOut, Menu, X } from 'lucide-react';

const AVATAR_PALETTE = [
  'from-rose-500 to-orange-500 ring-rose-200',
  'from-emerald-500 to-teal-600 ring-emerald-200',
  'from-violet-600 to-fuchsia-600 ring-violet-200',
  'from-emerald-600 to-green-500 ring-emerald-200',
  'from-cyan-500 to-blue-600 ring-cyan-200',
];

function getAvatarTone(seed = '') {
  let sum = 0;
  for (let i = 0; i < seed.length; i += 1) sum += seed.charCodeAt(i);
  return AVATAR_PALETTE[sum % AVATAR_PALETTE.length];
}

function OptiRouteLogo() {
  return (
    <span className="flex items-center gap-2.5 group">
      <span className="relative h-10 w-10 rounded-xl bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 p-[1.5px] shadow-sm group-hover:shadow-md group-hover:scale-[1.02] transition">
        <span className="h-full w-full rounded-[10.5px] bg-slate-950 flex items-center justify-center">
          <svg
            viewBox="0 0 28 28"
            className="w-5 h-5 text-emerald-400"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M5.5 21L11.5 9.5L17 16.5L22.5 7"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="5.5" cy="21" r="2.3" fill="#ffffff" />
            <circle cx="11.5" cy="9.5" r="2" fill="#34d399" />
            <circle cx="17" cy="16.5" r="2" fill="#34d399" />
            <circle cx="22.5" cy="7" r="2.5" fill="#a7f3d0" />
          </svg>
        </span>
      </span>

      <span className="flex flex-col leading-none">
        <span className="text-[18px] font-extrabold tracking-tight text-slate-900">
          Opti<span className="text-emerald-600">Route</span>
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 mt-0.5">
          Route Engine
        </span>
      </span>
    </span>
  );
}

export default function Navbar({ user, onOpenAuth, onUpdateAvatar, onLogout }) {
  const pathname = usePathname();
  const fileInputRef = useRef(null);
  const menuRef = useRef(null);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [user?.avatar, user?.profilePic, user?.picture]);

  useEffect(() => {
    if (!profileOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setProfileOpen(false);
    };
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [profileOpen]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateAvatar?.(reader.result);
        setImgFailed(false);
      }
      setProfileOpen(false);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const rawAvatar = user?.avatar || user?.profilePic || user?.picture || '';
  const showAvatarImg = Boolean(rawAvatar) && !imgFailed;
  const labelText = user?.name || user?.fullName || user?.username || user?.email || 'User';
  const initials = labelText.trim().charAt(0).toUpperCase() || 'U';
  const toneClass = getAvatarTone(String(user?.email || labelText));

  const navLinkClass = (href) =>
    `px-3.5 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap transition ${
      pathname === href
        ? 'bg-emerald-600 text-white shadow-sm'
        : 'text-slate-700 hover:text-slate-950 hover:bg-slate-100'
    }`;

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md text-slate-900 border-b border-slate-200">
      <div className="w-full h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        <Link href="/" className="shrink-0 focus:outline-none">
          <OptiRouteLogo />
        </Link>

        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <nav className="hidden md:flex items-center gap-1.5">
            <Link href="/" className={navLinkClass('/')}>
              Home
            </Link>
            <Link href="/contact" className={navLinkClass('/contact')}>
              Contact Us
            </Link>
            <Link href="/team" className={navLinkClass('/team')}>
              Our Team
            </Link>
          </nav>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          {user ? (
            <div className="relative shrink-0" ref={menuRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((p) => !p)}
                aria-label="Open profile options"
                className={`h-10 w-10 rounded-full ring-2 bg-gradient-to-br ${toneClass} overflow-hidden flex items-center justify-center shadow-sm hover:scale-105 transition cursor-pointer`}
              >
                {showAvatarImg ? (
                  <img
                    src={rawAvatar}
                    alt={labelText}
                    onError={() => setImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-sm font-black text-white">{initials}</span>
                )}
              </button>

              {profileOpen && (
                <div className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-full mt-2 w-[calc(100vw-24px)] sm:w-72 bg-white text-slate-900 border-2 border-slate-900 rounded-2xl shadow-2xl p-4 z-50">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`h-11 w-11 rounded-full ring-2 bg-gradient-to-br ${toneClass} overflow-hidden flex items-center justify-center shrink-0`}
                      >
                        {showAvatarImg ? (
                          <img
                            src={rawAvatar}
                            alt={labelText}
                            onError={() => setImgFailed(true)}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="text-base font-black text-white">{initials}</span>
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-slate-900 truncate">{labelText}</p>
                        {user?.email && <p className="text-xs text-slate-500 truncate">{user.email}</p>}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setProfileOpen(false)}
                      aria-label="Close profile box"
                      className="h-8 w-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="pt-3 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        fileInputRef.current?.click();
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold flex items-center gap-2.5 cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      Change Profile Picture
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onLogout?.();
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center gap-2.5 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      Logout
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer shrink-0"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="md:hidden h-10 w-10 rounded-xl bg-slate-100 border border-slate-200 text-slate-900 flex items-center justify-center cursor-pointer shrink-0"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden w-full border-t border-slate-200 bg-white px-4 py-3 flex flex-col gap-2">
          <Link href="/" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-lg text-sm font-semibold text-slate-800 hover:bg-slate-100">
            Home
          </Link>
          <Link href="/contact" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-lg text-sm font-semibold text-slate-800 hover:bg-slate-100">
            Contact Us
          </Link>
          <Link href="/team" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-lg text-sm font-semibold text-slate-800 hover:bg-slate-100">
            Our Team
          </Link>
        </div>
      )}
    </header>
  );
}
