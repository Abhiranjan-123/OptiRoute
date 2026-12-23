'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowLeft,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Loader2,
  MapPin,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
  User,
  Wrench,
} from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';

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

const OLLAMA_BASE = (process.env.NEXT_PUBLIC_OLLAMA_URL || '')
  .trim()
  .replace(/\/+$/, '');

const INITIAL_MESSAGES = [
  {
    id: 'welcome',
    role: 'assistant',
    provider: 'optiroute-agent',
    content:
      'Namaste! Main OptiRoute Agentic AI hoon. Mujhse TSP heuristics (NN, 2-Opt, Multi-Start, Perturb), ML model health, delivery route constraints, ya C++/Python optimization ke baare mein pooch sakte ho.',
    steps: [],
    toolUsed: null,
    toolOutputs: null,
  },
];

const QUICK_PROMPTS = [
  'Check ML API health & heuristics',
  'Compare 2-Opt vs Nearest Neighbor',
  'Optimize delivery routes with constraints',
  'Explain my last TSP Studio run',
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
  const [mode, setMode] = useState('auto');
  const [includeRouteContext, setIncludeRouteContext] = useState(true);
  const [savedContext, setSavedContext] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [healthStatus, setHealthStatus] = useState('checking'); // checking | ok | degraded | offline
  const [activeProviderLabel, setActiveProviderLabel] = useState('');
  const [ollamaModels, setOllamaModels] = useState([]);
  const [expandedTraces, setExpandedTraces] = useState({});
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);

  const bottomRef = useRef(null);

  useEffect(() => {
    setSavedContext(getSavedRouteContext());
    checkGatewayHealth();
    if (OLLAMA_BASE) {
      checkOllamaHealth();
    }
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
        signal: AbortSignal.timeout(5000),
      });
      const data = await res.json().catch(() => ({}));
      if (data?.provider) {
        setActiveProviderLabel(
          data.model ? `${data.provider} · ${data.model}` : data.provider
        );
      }
      if (res.ok) {
        setHealthStatus('ok');
      } else if (res.status === 503) {
        setHealthStatus('degraded');
      } else {
        setHealthStatus('offline');
      }
    } catch {
      setHealthStatus('offline');
    }
  };

  const checkOllamaHealth = async () => {
    if (!OLLAMA_BASE) {
      setOllamaModels([]);
      return;
    }
    try {
      const res = await fetch(`${OLLAMA_BASE}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(2500),
      });
      if (!res.ok) {
        setOllamaModels([]);
        return;
      }
      const data = await res.json().catch(() => ({}));
      const names = Array.isArray(data?.models)
        ? data.models.map((m) => m?.name || m?.model).filter(Boolean)
        : [];
      setOllamaModels(names);
    } catch {
      setOllamaModels([]);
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

  const sendQuestion = async (rawQuestion) => {
    const question = String(rawQuestion || '').trim();
    if (!question || isLoading) return;

    const userMsg = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: question,
    };

    const historyPayload = [...messages, userMsg]
      .filter((m) => m.id !== 'welcome' && !m.isError)
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const latestSaved = getSavedRouteContext();
      setSavedContext(latestSaved);
      const routeContext = includeRouteContext ? latestSaved : null;

      const res = await fetch(`${API_BASE}/api/agent/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          message: question,
          mode,
          history: historyPayload,
          routeContext,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        throw new Error(
          data?.error || data?.detail || `Server error (HTTP ${res.status})`
        );
      }

      const replyText =
        data.reply || data.answer || data.message || 'No response received.';

      setHealthStatus('ok');
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          role: 'assistant',
          content: replyText,
          provider: data.provider || 'optiroute-ai',
          steps: Array.isArray(data.steps) ? data.steps : [],
          toolUsed: data.tool_used || null,
          toolOutputs: data.tool_outputs || null,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `Connection issue: ${err?.message || 'Unable to reach Agent AI backend.'}`,
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    await sendQuestion(input);
  };

  const statusMeta = {
    ok: {
      dot: 'bg-emerald-500',
      label: 'Gateway Online',
      pill: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    },
    degraded: {
      dot: 'bg-amber-500',
      label: 'Gateway Up · ML Waking',
      pill: 'bg-amber-50 border-amber-200 text-amber-800',
    },
    checking: {
      dot: 'bg-indigo-500 animate-pulse',
      label: 'Connecting...',
      pill: 'bg-indigo-50 border-indigo-200 text-indigo-800',
    },
    offline: {
      dot: 'bg-rose-500',
      label: 'Gateway Offline',
      pill: 'bg-rose-50 border-rose-200 text-rose-800',
    },
  }[healthStatus || 'checking'];

  return (
    <div className="min-h-[100dvh] w-full bg-gradient-to-b from-slate-50 via-indigo-50/30 to-slate-100/80 text-slate-900 flex flex-col">
      {/* Sticky Glass Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 py-2.5 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 sm:px-3 py-2 rounded-xl border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 active:scale-[0.98] transition shrink-0 shadow-2xs"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-indigo-600" />
              <span className="hidden sm:inline">Home</span>
            </Link>

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 text-white flex items-center justify-center shadow-sm shadow-indigo-500/20 shrink-0">
                <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 truncate">
                    OptiRoute AI
                  </h1>
                  <span className="hidden sm:inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80">
                    Copilot
                  </span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      checkGatewayHealth();
                      checkOllamaHealth();
                    }}
                    title="Tap to refresh health status"
                    className={`inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold px-2 py-0.5 rounded-full border cursor-pointer transition ${statusMeta.pill}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
                    {statusMeta.label}
                  </button>

                  {(ollamaModels.length > 0 || activeProviderLabel) && (
                    <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border border-slate-200 bg-slate-50 text-slate-600">
                      <Cpu className="w-3 h-3 text-indigo-600" />
                      {ollamaModels.length > 0
                        ? `Ollama: ${ollamaModels[0]}`
                        : activeProviderLabel}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Desktop Controls */}
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <select
              aria-label="Agent mode"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 hover:border-indigo-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 cursor-pointer shadow-2xs"
            >
              <option value="auto">Mode: Auto</option>
              <option value="chat">Mode: Chat</option>
              <option value="route-tool">Mode: Route Tool</option>
            </select>

            <button
              type="button"
              onClick={handleClearChat}
              disabled={isLoading}
              title="Clear Chat"
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer transition shadow-2xs"
            >
              <RotateCcw className="w-3.5 h-3.5 text-indigo-600" />
              <span>Clear</span>
            </button>

            <ThemeToggle />
          </div>

          {/* Mobile Controls Toggle */}
          <div className="flex sm:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileControlsOpen((v) => !v)}
              aria-label="Toggle controls"
              className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
              <span className="capitalize">{mode}</span>
            </button>
            <ThemeToggle />
          </div>
        </div>

        {/* Mobile Expandable Toolbar */}
        {mobileControlsOpen && (
          <div className="sm:hidden border-t border-slate-100 bg-white px-3 py-2.5 flex items-center justify-between gap-2">
            <select
              aria-label="Agent mode mobile"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="flex-1 text-xs font-semibold px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-800"
            >
              <option value="auto">Mode: Auto</option>
              <option value="chat">Mode: Chat</option>
              <option value="route-tool">Mode: Route Tool</option>
            </select>

            <button
              type="button"
              onClick={handleClearChat}
              disabled={isLoading}
              className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5 text-indigo-600" />
              Clear
            </button>
          </div>
        )}
      </header>

      {/* Route Context Strip */}
      <div className="border-b border-slate-200/70 bg-white/75 backdrop-blur-xs">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-5 h-5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
              <MapPin className="w-3 h-3" />
            </span>
            {savedContext?.modelUsedMethod ? (
              <span className="truncate">
                Last TSP Run:{' '}
                <strong className="text-slate-900">{savedContext.modelUsedMethod}</strong> ·{' '}
                <span className="font-semibold text-emerald-700">
                  {savedContext.totalKm ?? 'N/A'} km
                </span>
              </span>
            ) : (
              <span className="truncate">
                No saved TSP Studio run yet ·{' '}
                <Link href="/workspace" className="font-semibold text-indigo-600 hover:underline">
                  Open Studio
                </Link>
              </span>
            )}
          </div>

          <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer select-none shrink-0">
            <input
              type="checkbox"
              checked={includeRouteContext}
              onChange={(e) => setIncludeRouteContext(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Attach route context
          </label>
        </div>
      </div>

      {/* Chat Thread */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-5 overflow-y-auto">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          const hasTrace =
            !isUser &&
            ((msg.steps && msg.steps.length > 0) ||
              (msg.toolOutputs && Object.keys(msg.toolOutputs).length > 0));
          const isTraceOpen = !!expandedTraces[msg.id];

          return (
            <div
              key={msg.id}
              className={`flex items-start gap-2.5 sm:gap-3 ${
                isUser ? 'flex-row-reverse' : 'flex-row'
              }`}
            >
              <div
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-2xl flex items-center justify-center shrink-0 mt-0.5 shadow-2xs ${
                  isUser
                    ? 'bg-gradient-to-br from-indigo-600 to-blue-600 text-white'
                    : 'bg-white border border-slate-200 text-indigo-600'
                }`}
              >
                {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>

              <div
                className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-3.5 sm:px-4 py-3 sm:py-3.5 text-[13.5px] sm:text-sm leading-relaxed shadow-2xs ${
                  isUser
                    ? 'bg-gradient-to-br from-indigo-600 to-blue-600 text-white rounded-tr-sm shadow-indigo-600/15'
                    : msg.isError
                    ? 'border border-rose-200 bg-rose-50/90 text-rose-900 rounded-tl-sm'
                    : 'bg-white border border-slate-200/90 text-slate-800 rounded-tl-sm'
                }`}
              >
                {!isUser && (msg.provider || msg.toolUsed) && (
                  <div className="mb-2 flex flex-wrap items-center gap-1.5">
                    {msg.provider && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80">
                        <Cpu className="w-2.5 h-2.5" />
                        {msg.provider}
                      </span>
                    )}
                    {msg.toolUsed && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                        <Wrench className="w-2.5 h-2.5" />
                        {msg.toolUsed}
                      </span>
                    )}
                  </div>
                )}

                <p className="whitespace-pre-wrap break-words">{msg.content}</p>

                {hasTrace && (
                  <div className="mt-3 pt-2.5 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => toggleTrace(msg.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                    >
                      {isTraceOpen ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" />
                          Hide Agent Trace
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" />
                          Show Agent Trace ({msg.steps.length} steps)
                        </>
                      )}
                    </button>

                    {isTraceOpen && (
                      <div className="mt-2 rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 text-[11px] font-mono space-y-1.5 text-slate-700">
                        {msg.steps.map((s, idx) => (
                          <div key={idx} className="flex items-start gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span className="break-words">{s}</span>
                          </div>
                        ))}
                        {msg.toolOutputs && Object.keys(msg.toolOutputs).length > 0 && (
                          <pre className="mt-2 p-2 rounded-lg bg-white border border-slate-200 overflow-x-auto text-[10px] text-slate-700">
                            {JSON.stringify(msg.toolOutputs, null, 2)}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isLoading && (
          <div className="flex items-start gap-2.5 sm:gap-3">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-2xl bg-white border border-slate-200 text-indigo-600 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="rounded-2xl rounded-tl-sm px-4 py-3 bg-white border border-slate-200 text-xs sm:text-sm text-slate-600 flex items-center gap-2 shadow-2xs">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              Orchestrating tools &amp; generating reply...
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </main>

      {/* Bottom Composer */}
      <footer className="sticky bottom-0 z-20 border-t border-slate-200/80 bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-2.5 flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-1">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isLoading}
              onClick={() => sendQuestion(prompt)}
              className="text-[11px] font-semibold px-3 py-1.5 rounded-full border border-slate-200 bg-slate-50/80 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 whitespace-nowrap disabled:opacity-50 cursor-pointer transition"
            >
              {prompt}
            </button>
          ))}
        </div>

        <form
          onSubmit={handleSend}
          className="max-w-5xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex items-center gap-2"
        >
          <button
            type="button"
            disabled={isLoading}
            onClick={() => {
              setMode('route-tool');
              sendQuestion('Check ML API health & available heuristics');
            }}
            title="Run ML Health Check"
            className="inline-flex items-center justify-center p-3 rounded-2xl border border-slate-200 bg-slate-50 text-emerald-600 hover:bg-emerald-50 hover:border-emerald-200 disabled:opacity-50 cursor-pointer transition shrink-0"
          >
            <Activity className="w-4 h-4" />
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isLoading}
            placeholder="Ask about TSP heuristics, constraints, or route optimization..."
            className="flex-1 min-w-0 px-3.5 sm:px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition"
          />

          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-sm font-bold shadow-sm shadow-indigo-600/20 disabled:opacity-50 cursor-pointer transition shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </footer>
    </div>
  );
}
