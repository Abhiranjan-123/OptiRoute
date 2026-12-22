'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowLeft,
  Bot,
  ChevronDown,
  ChevronUp,
  Cpu,
  Loader2,
  MapPin,
  RotateCcw,
  Send,
  Sparkles,
  User,
  Wrench,
} from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';

const rawAgentBase = (
  process.env.NEXT_PUBLIC_AGENT_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:5001'
)
  .trim()
  .replace(/\/+$/, '');

const API_BASE = rawAgentBase.endsWith('/api')
  ? rawAgentBase.slice(0, -4)
  : rawAgentBase;

const OLLAMA_BASE = (
  process.env.NEXT_PUBLIC_OLLAMA_URL || 'http://localhost:11434'
)
  .trim()
  .replace(/\/+$/, '');

const INITIAL_MESSAGES = [
  {
    id: 'welcome',
    role: 'assistant',
    provider: 'optiroute',
    content:
      'Hi! I am OptiRoute Agentic AI. Ask me about TSP heuristics, ML health checks, C++/Python algorithms, or route optimization.',
    steps: [],
    toolUsed: null,
    toolOutputs: null,
  },
];

const QUICK_PROMPTS = [
  'Check ML API health & available heuristics',
  'Compare 2-opt vs Nearest Neighbor for TSP',
  'Explain how to optimize delivery routes with constraints',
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
  const [healthStatus, setHealthStatus] = useState(null); // 'checking' | 'ok' | 'degraded' | 'offline'
  const [ollamaModels, setOllamaModels] = useState([]);
  const [expandedTraces, setExpandedTraces] = useState({});

  const bottomRef = useRef(null);

  useEffect(() => {
    setSavedContext(getSavedRouteContext());
    checkGatewayHealth();
    checkOllamaHealth();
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
        signal: AbortSignal.timeout(4000),
      });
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
      const routeContext = includeRouteContext ? getSavedRouteContext() : null;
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
          provider: data.provider || 'fallback',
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
          content: `Error: ${err?.message || 'Unable to connect to Agent AI backend.'}`,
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
      dot: 'bg-blue-600',
      label: 'Gateway Online',
      text: 'text-black',
      pill: 'bg-blue-50 border-blue-200',
    },
    degraded: {
      dot: 'bg-sky-500',
      label: 'Gateway Up · ML Degraded',
      text: 'text-black',
      pill: 'bg-sky-50 border-sky-200',
    },
    checking: {
      dot: 'bg-blue-400 animate-pulse',
      label: 'Checking...',
      text: 'text-black',
      pill: 'bg-white border-blue-200',
    },
    offline: {
      dot: 'bg-red-600',
      label: 'Gateway Offline',
      text: 'text-red-700',
      pill: 'bg-red-50 border-red-200',
    },
  }[healthStatus || 'checking'];

  return (
    <div className="min-h-screen w-full bg-white text-black flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-blue-100 bg-white">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl border border-blue-200 text-black bg-white hover:bg-blue-50 transition shrink-0"
            >
              <ArrowLeft className="w-4 h-4 text-blue-600" />
              <span className="hidden sm:inline">Home</span>
            </Link>

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-black truncate">
                  OptiRoute Agentic AI
                </h1>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      checkGatewayHealth();
                      checkOllamaHealth();
                    }}
                    title="Click to refresh gateway & Ollama status"
                    className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full border cursor-pointer ${statusMeta.pill} ${statusMeta.text}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
                    {statusMeta.label}
                  </button>
                  <span className="hidden lg:inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border border-blue-200 bg-white text-black">
                    {ollamaModels.length > 0
                      ? `Ollama: ${ollamaModels[0]}`
                      : 'Ollama: local check'}
                  </span>
                  <span className="hidden md:inline text-[11px] text-black/60 font-mono">
                    {API_BASE.replace(/^https?:\/\//, '')}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Agent mode"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="text-xs font-semibold px-2.5 py-2 rounded-xl border border-blue-200 bg-white text-black focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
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
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-blue-200 bg-white text-black hover:bg-blue-50 disabled:opacity-50 cursor-pointer transition"
            >
              <RotateCcw className="w-3.5 h-3.5 text-blue-600" />
              <span className="hidden sm:inline">Clear</span>
            </button>

            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Context Banner */}
      <div className="border-b border-blue-100 bg-white">
        <div className="max-w-5xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-black">
          <div className="flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            {savedContext?.modelUsedMethod ? (
              <span>
                TSP Context: <strong>{savedContext.modelUsedMethod}</strong> (
                {savedContext.totalKm ?? 'N/A'} km)
              </span>
            ) : (
              <span>No saved TSP Studio run in browser storage.</span>
            )}
          </div>

          <label className="inline-flex items-center gap-1.5 font-medium text-black cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeRouteContext}
              onChange={(e) => setIncludeRouteContext(e.target.checked)}
              className="rounded border-blue-300 text-blue-600 focus:ring-blue-500"
            />
            Attach route context
          </label>
        </div>
      </div>

      {/* Chat Messages Area */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-6 space-y-5 overflow-y-auto bg-white">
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
              className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 border ${
                  isUser
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white border-blue-200 text-blue-600'
                }`}
              >
                {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>

              <div
                className={`max-w-[86%] sm:max-w-[78%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed ${
                  isUser
                    ? 'bg-blue-600 text-white rounded-tr-sm'
                    : msg.isError
                    ? 'border border-red-300 bg-red-50 text-red-800 rounded-tl-sm'
                    : 'bg-white border border-blue-200 text-black rounded-tl-sm'
                }`}
              >
                {!isUser && (msg.provider || msg.toolUsed) && (
                  <div className="mb-2 flex flex-wrap items-center gap-1.5">
                    {msg.provider && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-black border border-blue-200">
                        <Cpu className="w-3 h-3 text-blue-600" />
                        {msg.provider}
                      </span>
                    )}
                    {msg.toolUsed && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white text-black border border-blue-200">
                        <Wrench className="w-3 h-3 text-blue-600" />
                        {msg.toolUsed}
                      </span>
                    )}
                  </div>
                )}

                <p className="whitespace-pre-wrap">{msg.content}</p>

                {hasTrace && (
                  <div className="mt-3 pt-2.5 border-t border-blue-100">
                    <button
                      type="button"
                      onClick={() => toggleTrace(msg.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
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
                      <div className="mt-2 rounded-xl bg-white border border-blue-200 p-2.5 text-[11px] font-mono space-y-1.5 text-black">
                        {msg.steps.map((s, idx) => (
                          <div key={idx}>• {s}</div>
                        ))}
                        {msg.toolOutputs && Object.keys(msg.toolOutputs).length > 0 && (
                          <pre className="mt-2 overflow-x-auto text-[10px] text-black">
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
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-white border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="rounded-2xl rounded-tl-sm px-4 py-3 bg-white border border-blue-200 text-sm text-black flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              Orchestrating tools &amp; generating reply...
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </main>

      {/* Bottom Input Box */}
      <footer className="sticky bottom-0 border-t border-blue-100 bg-white">
        <div className="max-w-5xl mx-auto px-4 pt-2.5 flex items-center gap-2 overflow-x-auto pb-1">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isLoading}
              onClick={() => sendQuestion(prompt)}
              className="text-[11px] font-medium px-3 py-1.5 rounded-full border border-blue-200 bg-white text-black hover:bg-blue-50 whitespace-nowrap disabled:opacity-50 cursor-pointer transition"
            >
              {prompt}
            </button>
          ))}
        </div>

        <form
          onSubmit={handleSend}
          className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-2.5"
        >
          <button
            type="button"
            disabled={isLoading}
            onClick={() => {
              setMode('route-tool');
              sendQuestion('Check ML API health');
            }}
            title="Run ML Health Tool"
            className="inline-flex items-center justify-center p-3 rounded-2xl border border-blue-200 bg-white text-blue-600 hover:bg-blue-50 disabled:opacity-50 cursor-pointer transition shrink-0"
          >
            <Activity className="w-4 h-4" />
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isLoading}
            placeholder="Ask about routes, TSP heuristics, ML health, or code..."
            className="flex-1 px-4 py-3 rounded-2xl border border-blue-200 bg-white text-sm text-black placeholder:text-black/50 focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
          />

          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-50 cursor-pointer transition shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </footer>
    </div>
  );
}
