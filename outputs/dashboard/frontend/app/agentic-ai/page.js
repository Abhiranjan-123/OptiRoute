'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Loader2,
  RotateCcw,
  Send,
} from 'lucide-react';

const rawAgentBase = (
  process.env.NEXT_PUBLIC_AGENT_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'https://optiroute-2.onrender.com'
)
  .trim()
  .replace(/\/+$/, '');

const API_BASE = rawAgentBase.endsWith('/api')
  ? rawAgentBase.slice(0, -4)
  : rawAgentBase;

const INITIAL_MESSAGES = [
  {
    id: 'welcome',
    role: 'assistant',
    provider: 'optiroute-ai',
    content:
      'OptiRoute AI ready. Ask about TSP heuristics (NN, 2-Opt, Multi-Start, Perturb), delivery constraints, or live ML health.',
    steps: [],
  },
];

const QUICK_PROMPTS = [
  'Check ML API health & heuristics',
  'Compare 2-Opt vs Nearest Neighbor',
  'Optimize delivery routes with constraints',
  'Sorting in TSP tours',
];

function getSavedRouteContext() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem('optiroute_last_tsp_run');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function AgenticChatPage() {
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [healthStatus, setHealthStatus] = useState('checking'); // checking | ok | degraded | offline
  const [providerLabel, setProviderLabel] = useState('');
  const [expandedTraces, setExpandedTraces] = useState({});

  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    checkGatewayHealth();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const checkGatewayHealth = async () => {
    setHealthStatus('checking');
    try {
      const res = await fetch(`${API_BASE}/health`, {
        method: 'GET',
        credentials: 'include',
        signal: AbortSignal.timeout(12000),
      });
      const data = await res.json().catch(() => ({}));
      if (data?.provider) {
        setProviderLabel(data.model ? `${data.provider} · ${data.model}` : data.provider);
      }
      if (res.ok) setHealthStatus('ok');
      else if (res.status === 503) setHealthStatus('degraded');
      else setHealthStatus('offline');
    } catch {
      setHealthStatus('offline');
    }
  };

  const toggleTrace = (id) => {
    setExpandedTraces((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleClearChat = () => {
    if (isLoading) return;
    setMessages(INITIAL_MESSAGES);
    setExpandedTraces({});
    setInput('');
  };

  const sendQuestion = async (rawQuestion, forcedMode = 'auto') => {
    const question = String(rawQuestion ?? input).trim();
    if (!question || isLoading) return;

    const userMsg = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      content: question,
    };

    const historyPayload = [...messages, userMsg]
      .filter((m) => m.id !== 'welcome' && !m.isError)
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    if (rawQuestion === undefined) setInput('');
    setIsLoading(true);

    try {
      const routeContext = getSavedRouteContext();
      const res = await fetch(`${API_BASE}/api/agent/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        signal: AbortSignal.timeout(45000),
        body: JSON.stringify({
          message: question,
          mode: forcedMode,
          history: historyPayload,
          routeContext,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        throw new Error(data?.error || data?.detail || `Server error (HTTP ${res.status})`);
      }

      if (data.provider) setProviderLabel(data.provider);
      setHealthStatus('ok');

      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          content: data.reply || data.answer || data.message || 'No response received.',
          provider: data.provider || 'optiroute-ai',
          steps: Array.isArray(data.steps) ? data.steps : [],
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          content:
            err?.name === 'TimeoutError' || err?.name === 'AbortError'
              ? 'Request timed out while waking the server. Please try again.'
              : `Connection issue: ${err?.message || 'Unable to reach Agent AI backend.'}`,
          provider: 'error',
          steps: [],
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const statusText = {
    ok: 'Online',
    degraded: 'Waking ML',
    checking: 'Checking',
    offline: 'Offline',
  }[healthStatus || 'checking'];

  return (
    <div className="min-h-[100dvh] w-full bg-[radial-gradient(circle_at_top_left,#cce6ff_0%,#e9f4ff_48%,#dceeff_100%)] text-[#090d16] flex flex-col relative overflow-x-clip">
      {/* Subtle Cool Ambient Glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-28 -right-24 h-72 w-72 rounded-full bg-sky-300/35 blur-3xl" />
        <div className="absolute top-1/3 -left-24 h-72 w-72 rounded-full bg-cyan-200/40 blur-3xl" />
      </div>

      {/* Minimal Header */}
      <header className="sticky top-0 z-30 border-b border-sky-200/80 bg-[#e9f4ff]/85 backdrop-blur-md">
        <div className="max-w-3xl mx-auto px-3.5 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/workspace"
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-white text-[#090d16] border border-sky-200 hover:bg-sky-50 transition shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Studio</span>
            </Link>

            <span className="font-bold text-sm sm:text-[15px] tracking-tight text-[#090d16] truncate">
              OptiRoute AI
            </span>

            <button
              type="button"
              onClick={checkGatewayHealth}
              title={providerLabel || 'Refresh status'}
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white text-[#090d16] border border-sky-200 cursor-pointer shrink-0"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  healthStatus === 'ok'
                    ? 'bg-emerald-500'
                    : healthStatus === 'degraded'
                    ? 'bg-amber-500'
                    : healthStatus === 'checking'
                    ? 'bg-sky-500 animate-pulse'
                    : 'bg-rose-500'
                }`}
              />
              {statusText}
            </button>
          </div>

          <button
            type="button"
            onClick={handleClearChat}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-white text-[#090d16] border border-sky-200 hover:bg-sky-50 disabled:opacity-45 cursor-pointer transition shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </header>

      {/* Chat Stream */}
      <main className="relative z-10 flex-1 w-full max-w-3xl mx-auto px-3.5 sm:px-6 py-5 space-y-3.5">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          const hasTrace = !isUser && Array.isArray(msg.steps) && msg.steps.length > 0;
          const isOpen = !!expandedTraces[msg.id];

          return (
            <div
              key={msg.id}
              className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              <article
                className={`rounded-3xl bg-white text-[#090d16] border border-sky-200/90 shadow-[0_10px_28px_-16px_rgba(14,116,144,0.28)] px-4 py-3.5 ${
                  isUser
                    ? 'max-w-[85%] sm:max-w-[74%] rounded-br-lg'
                    : 'w-full sm:max-w-[92%] rounded-bl-lg'
                }`}
              >
                {!isUser && msg.provider && (
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#090d16]/70">
                      {msg.provider}
                    </span>
                    {hasTrace && (
                      <button
                        type="button"
                        onClick={() => toggleTrace(msg.id)}
                        className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#090d16]/75 hover:text-[#090d16] cursor-pointer"
                      >
                        {isOpen ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            Hide
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            Trace
                          </>
                        )}
                      </button>
                    )}
                  </div>
                )}

                <div className="whitespace-pre-wrap break-words text-[14.5px] sm:text-[15px] leading-relaxed text-[#090d16]">
                  {msg.content}
                </div>

                {hasTrace && isOpen && (
                  <ul className="mt-3 pt-2.5 border-t border-sky-100 space-y-1 text-xs font-mono text-[#090d16]/80 list-disc pl-4">
                    {msg.steps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                )}
              </article>
            </div>
          );
        })}

        {isLoading && (
          <div className="flex justify-start">
            <div className="rounded-3xl rounded-bl-lg bg-white text-[#090d16] border border-sky-200/90 px-4 py-3 text-sm inline-flex items-center gap-2 shadow-[0_10px_28px_-16px_rgba(14,116,144,0.28)]">
              <Loader2 className="w-4 h-4 animate-spin text-[#090d16]" />
              <span>Thinking…</span>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </main>

      {/* Bottom Composer */}
      <footer className="sticky bottom-0 z-20 border-t border-sky-200/80 bg-[#e9f4ff]/88 backdrop-blur-md pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-3xl mx-auto px-3.5 sm:px-6 pt-2.5 space-y-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isLoading}
                onClick={() => sendQuestion(prompt)}
                className="shrink-0 text-[11.5px] font-semibold px-3 py-1.5 rounded-full bg-white text-[#090d16] border border-sky-200 hover:bg-sky-50 disabled:opacity-50 cursor-pointer transition"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion();
            }}
            className="flex items-center gap-2 rounded-3xl bg-white border border-sky-200 p-1.5 shadow-[0_12px_30px_-16px_rgba(14,116,144,0.35)]"
          >
            <button
              type="button"
              disabled={isLoading}
              onClick={() =>
                sendQuestion('Check ML API health & available heuristics', 'route-tool')
              }
              title="Run ML Health Check"
              className="inline-flex items-center justify-center p-2.5 rounded-2xl bg-sky-50 text-[#090d16] border border-sky-200 hover:bg-sky-100 disabled:opacity-45 cursor-pointer transition shrink-0"
            >
              <Activity className="w-4 h-4" />
            </button>

            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isLoading}
              placeholder="Ask anything…"
              className="flex-1 min-w-0 bg-transparent px-2.5 py-2 text-[15px] text-[#090d16] placeholder:text-[#090d16]/45 focus:outline-none"
            />

            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#090d16] hover:bg-[#1b2436] text-white text-sm font-semibold disabled:opacity-40 cursor-pointer transition shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      </footer>
    </div>
  );
}
