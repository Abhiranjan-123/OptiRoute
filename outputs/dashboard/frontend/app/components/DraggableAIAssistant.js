'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bot, ExternalLink, GripHorizontal, Send, X } from 'lucide-react';

export default function DraggableAIAssistant({ onClose, initialPos = { left: 24, top: 96 } }) {
  const panelRef = useRef(null);
  const dragRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    originLeft: initialPos.left,
    originTop: initialPos.top,
  });

  const [pos, setPos] = useState(initialPos);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Hi! Ask me about TSP heuristics, budget tuning, or OptiRoute API calls.',
    },
  ]);

  useEffect(() => {
    const moveAt = (clientX, clientY) => {
      const d = dragRef.current;
      if (!d.active) return;
      const rect = panelRef.current?.getBoundingClientRect();
      const w = rect?.width || 350;
      const h = rect?.height || 400;
      const maxLeft = Math.max(12, window.innerWidth - w - 12);
      const maxTop = Math.max(12, window.innerHeight - h - 12);

      setPos({
        left: Math.max(12, Math.min(maxLeft, d.originLeft + (clientX - d.startX))),
        top: Math.max(12, Math.min(maxTop, d.originTop + (clientY - d.startY))),
      });
    };

    const onPointerMove = (e) => moveAt(e.clientX, e.clientY);
    const onMouseMove = (e) => moveAt(e.clientX, e.clientY);
    const onTouchMove = (e) => {
      const t = e.touches?.[0];
      if (!t || !dragRef.current.active) return;
      e.preventDefault();
      moveAt(t.clientX, t.clientY);
    };
    const stopDrag = () => {
      dragRef.current.active = false;
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', stopDrag);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', stopDrag);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', stopDrag);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', stopDrag);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', stopDrag);
    };
  }, []);

  const beginDrag = (e) => {
    if (e.target.closest('button, a')) return;
    e.preventDefault();
    const clientX = e.touches?.[0]?.clientX ?? e.clientX;
    const clientY = e.touches?.[0]?.clientY ?? e.clientY;
    dragRef.current = {
      active: true,
      startX: clientX,
      startY: clientY,
      originLeft: pos.left,
      originTop: pos.top,
    };
  };

  const sendPrompt = (e) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    setMessages((prev) => [
      ...prev,
      { role: 'user', text: trimmed },
      {
        role: 'assistant',
        text: 'Use NN_2OPT for tight budgets; MULTI_START_2OPT or PERTURB_2OPT for lower tour cost.',
      },
    ]);
    setInput('');
  };

  return (
    <div
      ref={panelRef}
      style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
      className="fixed z-50 w-[350px] max-w-[calc(100vw-24px)] bg-white border-2 border-slate-900 rounded-2xl shadow-[6px_6px_0px_#0f172a] overflow-hidden"
    >
      <div
        onPointerDown={beginDrag}
        onMouseDown={beginDrag}
        onTouchStart={beginDrag}
        className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing touch-none select-none"
      >
        <div className="flex items-center gap-2">
          <GripHorizontal className="w-4 h-4 text-amber-300" />
          <Bot className="w-4 h-4 text-amber-300" />
          <span className="text-xs font-extrabold tracking-wide">Agentic AI Assistant</span>
        </div>

        <div className="flex items-center gap-1.5">
          <Link href="/agentic-ai" title="Open Agentic AI page" className="p-1 rounded-lg hover:bg-slate-800 text-slate-200">
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI assistant"
            className="p-1 rounded-lg hover:bg-slate-800 text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-3.5 h-60 overflow-y-auto space-y-2.5 bg-slate-50 text-xs">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`px-3 py-2 rounded-xl max-w-[88%] ${
              m.role === 'user'
                ? 'ml-auto bg-blue-600 text-white font-medium'
                : 'bg-white border border-slate-200 text-slate-800'
            }`}
          >
            {m.text}
          </div>
        ))}
      </div>

      <form onSubmit={sendPrompt} className="p-2.5 border-t border-slate-200 bg-white flex items-center gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about routing..."
          className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-blue-600"
        />
        <button type="submit" className="p-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white cursor-pointer" aria-label="Send message">
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
