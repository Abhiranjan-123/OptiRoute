'use client';
import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Mic, Sparkles, X, ExternalLink, Send } from 'lucide-react';
export default function DraggableAIAssistant() {
  const router = useRouter();
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState([
    { role: 'ai', text: 'Hi! I am OptiRoute AI. Ask me about route heuristics or open the full Agentic AI workspace.' },
  ]);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const movedRef = useRef(false);
  const handlePointerDown = (e) => {
    setIsDragging(true);
    movedRef.current = false;
    dragStartRef.current = { x: e.clientX - position.x, y: e.clientY - position.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const handlePointerMove = (e) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    if (Math.abs(dx - position.x) > 4 || Math.abs(dy - position.y) > 4) movedRef.current = true;
    setPosition({ x: dx, y: dy });
  };
  const handlePointerUp = (e) => {
    setIsDragging(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
    if (!movedRef.current) setIsOpen((prev) => !prev);
  };
  const handleSend = (e) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setMessages((prev) => [
      ...prev,
      { role: 'user', text: prompt },
      { role: 'ai', text: 'Agentic AI module is ready for integration. Click "Full View" to launch the dedicated workspace.' },
    ]);
    setPrompt('');
  };
  return (
    <>
      <div
        style={{ transform: `translate(${position.x}px, ${position.y}px)`, touchAction: 'none' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="fixed bottom-5 right-5 z-40 cursor-grab active:cursor-grabbing select-none flex items-center gap-2.5 bg-gradient-to-r from-indigo-600 to-blue-600 text-white pl-2 pr-4 py-2 rounded-full shadow-2xl border-2 border-white/80"
        title="Drag anywhere or click for Agentic AI"
      >
        <div className="relative w-11 h-11 rounded-full bg-amber-100 flex items-center justify-center overflow-hidden border border-white shrink-0">
          <svg viewBox="0 0 64 64" className="w-10 h-10">
            <path d="M16 28 C16 12, 48 12, 48 28 L50 48 L14 48 Z" fill="#1e293b" />
            <circle cx="32" cy="29" r="12" fill="#fed7aa" />
            <circle cx="28" cy="27" r="1.5" fill="#0f172a" />
            <circle cx="36" cy="27" r="1.5" fill="#0f172a" />
            <ellipse cx="32" cy="33" rx="3" ry="2" fill="#e11d48" />
            <path d="M20 27 A12 12 0 0 1 44 27" fill="none" stroke="#38bdf8" strokeWidth="2.5" />
            <path d="M44 29 Q42 36 35 35" fill="none" stroke="#0f172a" strokeWidth="2" />
            <circle cx="35" cy="35" r="2.2" fill="#2563eb" />
          </svg>
          <span className="absolute bottom-0 right-0 bg-emerald-500 p-0.5 rounded-full">
            <Mic className="w-2.5 h-2.5 text-white" />
          </span>
        </div>
        <div className="text-left">
          <p className="text-xs font-extrabold leading-tight">May I Help You?</p>
          <p className="text-[10px] text-blue-100">Agentic AI • Drag me</p>
        </div>
      </div>
      {isOpen && (
        <div className="fixed bottom-24 right-5 z-40 w-[90vw] max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
          <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-400" />
              <span className="text-sm font-bold">OptiRoute Agentic AI</span>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => router.push('/agentic-ai')} className="text-xs bg-blue-600 hover:bg-blue-500 px-2.5 py-1 rounded-lg flex items-center gap-1 font-medium">
                Full View <ExternalLink className="w-3 h-3" />
              </button>
              <button onClick={() => setIsOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="p-4 h-56 overflow-y-auto space-y-3 bg-slate-50">
            {messages.map((m, idx) => (
              <div key={idx} className={`text-xs p-3 rounded-xl max-w-[85%] ${m.role === 'user' ? 'bg-blue-600 text-white ml-auto' : 'bg-white border border-slate-200 text-slate-800'}`}>
                {m.text}
              </div>
            ))}
          </div>
          <form onSubmit={handleSend} className="p-2.5 bg-white border-t border-slate-200 flex gap-2">
            <input type="text" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Ask AI about routes..." className="flex-1 text-xs px-3 py-2 border border-slate-300 rounded-xl text-slate-900" />
            <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white p-2 rounded-xl">
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
