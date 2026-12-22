'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Volume2, VolumeX } from 'lucide-react';
function playSoftMeowChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(610, now + 0.28);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
    osc.onended = () => ctx.close();
  } catch {
    // Browser autoplay policy may block sound before first click
  }
}
export default function CatAssistantBubble({ href = '/agentic-ai' }) {
  const router = useRouter();
  const [peek, setPeek] = useState(false);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    let hideTimer;
    const triggerPeek = () => {
      setPeek(true);
      if (!mutedRef.current) {
        playSoftMeowChime();
      }
      hideTimer = window.setTimeout(() => {
        setPeek(false);
      }, 2200);
    };
    const initialTimer = window.setTimeout(triggerPeek, 1200);
    const interval = window.setInterval(triggerPeek, 4800);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearTimeout(hideTimer);
      window.clearInterval(interval);
    };
  }, []);
  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-1.5">
      <div
        className={`transition-all duration-500 ease-out origin-bottom ${
          peek
            ? 'translate-y-0 opacity-100 scale-100 pointer-events-auto'
            : 'translate-y-10 opacity-0 scale-90 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={() => router.push(href)}
          className="group relative flex items-center gap-3 bg-white border border-blue-200 shadow-xl shadow-blue-900/15 rounded-2xl px-4 py-2.5 pr-5 hover:border-blue-500 cursor-pointer"
        >
          <span className="text-2xl leading-none select-none" aria-hidden="true">
            🐱
          </span>
          <div className="text-left">
            <p className="text-xs font-extrabold text-slate-900">May I help you?</p>
            <p className="text-[11px] text-blue-600 font-medium">Open Agentic AI</p>
          </div>
        </button>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          title={muted ? 'Unmute cat chime' : 'Mute cat chime'}
          className="h-8 w-8 rounded-full bg-white border border-slate-200 text-slate-600 hover:text-slate-900 flex items-center justify-center shadow cursor-pointer"
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => router.push(href)}
          className="h-11 px-4 rounded-full bg-slate-900 hover:bg-blue-600 text-white text-xs font-bold shadow-lg flex items-center gap-2 transition cursor-pointer"
        >
          <span>🐱</span>
          Agentic AI
        </button>
      </div>
    </div>
  );
}
