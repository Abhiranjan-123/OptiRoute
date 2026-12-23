import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const envSnapshot = {
  OLLAMA_URL: (process.env.OLLAMA_URL || '').trim(),
  OLLAMA_MODEL: (process.env.OLLAMA_MODEL || '').trim(),
};

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const OLLAMA_URL = (
  envSnapshot.OLLAMA_URL ||
  process.env.OLLAMA_URL ||
  'http://localhost:11434'
)
  .trim()
  .replace(/\/+$/, '');

const OLLAMA_MODEL = (
  envSnapshot.OLLAMA_MODEL ||
  process.env.OLLAMA_MODEL ||
  'qwen2.5:3b'
).trim();

const LLM_API_KEY = (
  process.env.LLM_API_KEY ||
  process.env.GROQ_API_KEY ||
  process.env.OPENAI_API_KEY ||
  ''
).trim();

const LLM_API_URL = (
  process.env.LLM_API_URL ||
  (process.env.GROQ_API_KEY
    ? 'https://api.groq.com/openai/v1/chat/completions'
    : 'https://api.openai.com/v1/chat/completions')
)
  .trim()
  .replace(/\/+$/, '');

const LLM_MODEL = (
  process.env.LLM_MODEL ||
  (process.env.GROQ_API_KEY ? 'llama-3.1-8b-instant' : 'gpt-4o-mini')
).trim();

const ML_HEALTH_TIMEOUT_MS = Number(process.env.ML_HEALTH_TIMEOUT_MS || 25000);
const ML_OPTIMIZE_TIMEOUT_MS = Number(process.env.ML_OPTIMIZE_TIMEOUT_MS || 35000);
const ML_RETRIES = Number(process.env.ML_RETRIES || 1);
const OLLAMA_TIMEOUT_MS = Number(process.env.OLLAMA_TIMEOUT_MS || 12000);
const CLOUD_LLM_TIMEOUT_MS = Number(process.env.CLOUD_LLM_TIMEOUT_MS || 25000);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isLocalhostUrl = (url) =>
  /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(String(url || '').trim());

const isRenderRuntime = Boolean(process.env.RENDER || process.env.RENDER_SERVICE_ID);

const app = express();
app.set('trust proxy', 1);

const PORT = Number(process.env.PORT || process.env.AGENT_PORT || 5001);
const ML_API_URL = (
  process.env.ML_API_URL ||
  process.env.ML_SERVICE_URL ||
  'https://optiroute-3.onrender.com'
)
  .trim()
  .replace(/\/+$/, '');

const allowedOrigins = (
  process.env.FRONTEND_ORIGIN ||
  process.env.CLIENT_URL ||
  'https://optirout-57qs.vercel.app,http://localhost:3000'
)
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const previewOriginRegex = /^https:\/\/optirout-[a-z0-9-]+\.vercel\.app$/;

app.use(
  cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true);
      const normalized = origin.replace(/\/+$/, '');
      if (allowedOrigins.includes(normalized) || previewOriginRegex.test(normalized)) {
        return cb(null, true);
      }
      return cb(new Error(`Not allowed by CORS: ${origin}`));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));

async function fetchMlWithWakeRetry(pathName, options = {}, timeoutMs, retries = ML_RETRIES) {
  let lastErr;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${ML_API_URL}${pathName}`, {
        ...options,
        signal: AbortSignal.timeout(timeoutMs),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.detail || `ML ${pathName} returned HTTP ${res.status}`);
      }
      return data;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await sleep(1500);
      }
    }
  }

  throw lastErr;
}

async function checkMlHealth() {
  return fetchMlWithWakeRetry('/health', { method: 'GET' }, ML_HEALTH_TIMEOUT_MS, ML_RETRIES);
}

async function runMlOptimize(payload) {
  return fetchMlWithWakeRetry(
    '/optimize',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    ML_OPTIMIZE_TIMEOUT_MS,
    ML_RETRIES
  );
}

function buildMessages(message, safeHistory, toolOutputs) {
  return [
    {
      role: 'system',
      content:
        'You are OptiRoute Agentic AI. Use provided tool outputs accurately, explain TSP/VRP algorithms and delivery constraints clearly, and match the user language (English or Hinglish).',
    },
    ...safeHistory.slice(-10).map((m) => ({
      role: m?.role === 'assistant' ? 'assistant' : 'user',
      content: String(m?.content || ''),
    })),
    {
      role: 'user',
      content: Object.keys(toolOutputs).length
        ? `${message}\n\n[Agent Tool Outputs]\n${JSON.stringify(toolOutputs)}`
        : String(message),
    },
  ];
}

async function callOllama(message, safeHistory, toolOutputs) {
  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(OLLAMA_TIMEOUT_MS),
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      stream: false,
      messages: buildMessages(message, safeHistory, toolOutputs),
      options: { temperature: 0.4 },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Ollama HTTP ${res.status}`);
  }
  return data?.message?.content?.trim() || 'No response generated.';
}

async function callCloudLlm(message, safeHistory, toolOutputs) {
  if (!LLM_API_KEY) throw new Error('Cloud LLM API key not configured');

  const res = await fetch(LLM_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${LLM_API_KEY}`,
    },
    signal: AbortSignal.timeout(CLOUD_LLM_TIMEOUT_MS),
    body: JSON.stringify({
      model: LLM_MODEL,
      messages: buildMessages(message, safeHistory, toolOutputs),
      temperature: 0.4,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Cloud LLM HTTP ${res.status}`);
  }
  return data?.choices?.[0]?.message?.content?.trim() || 'No response generated.';
}

function buildSmartFallbackReply(message, toolOutputs) {
  const q = String(message || '').toLowerCase();
  const sections = [];

  if (toolOutputs.ml_health) {
    const h = toolOutputs.ml_health;
    sections.push(
      `ML API Status: ${h.status || 'ok'} | Classes: ${(h.classes || []).join(', ')}`
    );
  }

  if (toolOutputs.last_tsp_run) {
    const r = toolOutputs.last_tsp_run;
    sections.push(
      `Last TSP Studio Run:\n• Method: ${r.method || 'N/A'}\n• Total Distance: ${r.total_km ?? 'N/A'} km\n• Route: ${(r.cities || []).join(' -> ')}`
    );
  }

  if (/sort|order|sequence|tour/.test(q)) {
    sections.push(
      `Sorting & Tour Ordering in TSP:\n` +
        `• Nearest Neighbor sorts stops greedily by closest next node.\n` +
        `• 2-Opt / Or-Opt re-orders segments to remove crossings.\n` +
        `• Multi-Start / Perturb-2-Opt diversifies sequences within budget_ms.`
    );
  } else if (/constraint|delivery|vrp|window|capacity/.test(q)) {
    sections.push(
      `Optimizing Delivery Routes with Constraints (VRP):\n` +
        `1. Road Cost Matrix: Build asymmetric driving distances/durations via OSRM instead of straight-line distances.\n` +
        `2. Hard vs. Soft Constraints: Enforce vehicle capacity and depot return as hard checks; treat time-window delays as weighted penalties in the objective.\n` +
        `3. Construct + Improve: Build an initial tour with Nearest Neighbor or Clarke-Wright Savings, then run 2-Opt / Or-Opt / Perturb-2-Opt within budget_ms.`
    );
  } else if (/2-opt|2opt|nearest|heuristic|compare/.test(q)) {
    sections.push(
      `NN vs. 2-Opt Heuristics:\n` +
        `• Nearest Neighbor (NN): O(n²) greedy construction — fastest (~1 ms), but often leaves crossing edges.\n` +
        `• NN + 2-Opt: Removes crossing paths by reversing sub-segments until local optimum.\n` +
        `• Multi-Start / Perturb 2-Opt: Escapes local minima using multiple starts or double-bridge kicks inside your budget_ms.`
    );
  } else if (!sections.length) {
    sections.push(
      `OptiRoute Assistant Ready:\n• Ask about NN, NN_2OPT, MULTI_START_2OPT, or PERTURB_2OPT.\n• Click the pulse icon to check live ML API health, or run a route in TSP Studio and attach context.`
    );
  }

  return sections.join('\n\n');
}

app.get('/health', async (_req, res) => {
  const provider = LLM_API_KEY ? 'cloud-llm' : 'ollama+smart-fallback';
  const model = LLM_API_KEY ? LLM_MODEL : OLLAMA_MODEL;
  try {
    const ml = await checkMlHealth();
    return res.json({
      status: 'ok',
      service: 'agentic-server1',
      port: PORT,
      provider,
      model,
      ml,
    });
  } catch (err) {
    return res.status(503).json({
      status: 'degraded',
      service: 'agentic-server1',
      port: PORT,
      provider,
      model,
      mlError: err.message,
    });
  }
});

app.post('/api/route/optimize', async (req, res) => {
  try {
    const data = await runMlOptimize(req.body || {});
    return res.json(data);
  } catch (err) {
    return res.status(502).json({ error: err.message || 'ML service unavailable' });
  }
});

app.post(['/api/agent/chat', '/agent/chat'], async (req, res) => {
  try {
    const {
      message,
      mode = 'auto',
      history = [],
      routePayload = null,
      routeContext = null,
    } = req.body || {};

    if (!message || !String(message).trim()) {
      return res.status(400).json({ error: 'message is required' });
    }

    const safeHistory = Array.isArray(history) ? history : [];
    const steps = ['Planner: classified request'];
    const toolOutputs = {};

    if (routeContext?.modelUsedMethod) {
      toolOutputs.last_tsp_run = {
        method: routeContext.modelUsedMethod,
        total_km: routeContext.totalKm,
        cities: routeContext.cityNames,
        steps: routeContext.stepsText,
      };
      steps.push('Context loaded: last TSP Studio run');
    }

    if (routePayload?.distance_matrix && routePayload?.cities) {
      try {
        toolOutputs.optimize = await runMlOptimize(routePayload);
        steps.push('Tool executed: ml_api /optimize');
      } catch (err) {
        steps.push(`Tool failed: ml_api /optimize (${err.message})`);
      }
    }

    if (mode === 'route-tool' || /ml_api|model_selector|health|heuristic|tsp/i.test(message)) {
      try {
        toolOutputs.ml_health = await checkMlHealth();
        steps.push('Tool executed: ml_api /health');
      } catch (err) {
        steps.push(`Tool warning: ml_api /health unreachable (${err.message})`);
      }
    }

    let provider = 'optiroute-knowledge';
    let reply = '';
    const skipLocalOllama = isRenderRuntime && isLocalhostUrl(OLLAMA_URL);

    if (LLM_API_KEY) {
      try {
        reply = await callCloudLlm(message, safeHistory, toolOutputs);
        provider = `cloud (${LLM_MODEL})`;
        steps.push(`Synthesizer: ${provider}`);
      } catch {
        if (!skipLocalOllama) {
          try {
            reply = await callOllama(message, safeHistory, toolOutputs);
            provider = `ollama (${OLLAMA_MODEL})`;
            steps.push(`Synthesizer: ${provider}`);
          } catch {
            reply = buildSmartFallbackReply(message, toolOutputs);
            steps.push('Synthesizer: domain knowledge fallback');
          }
        } else {
          reply = buildSmartFallbackReply(message, toolOutputs);
          steps.push('Synthesizer: domain knowledge fallback');
        }
      }
    } else if (!skipLocalOllama) {
      try {
        reply = await callOllama(message, safeHistory, toolOutputs);
        provider = `ollama (${OLLAMA_MODEL})`;
        steps.push(`Synthesizer: ${provider}`);
      } catch {
        reply = buildSmartFallbackReply(message, toolOutputs);
        steps.push('Synthesizer: domain knowledge fallback');
      }
    } else {
      reply = buildSmartFallbackReply(message, toolOutputs);
      steps.push('Synthesizer: domain knowledge fallback');
    }

    return res.json({
      reply,
      provider,
      steps,
      tool_used: Object.keys(toolOutputs).length ? Object.keys(toolOutputs).join(', ') : mode,
      tool_outputs: toolOutputs,
    });
  } catch (err) {
    console.error('[server1 agent error]', err);
    return res.status(500).json({ error: err?.message || 'Agent orchestration error' });
  }
});

app.use((err, _req, res, next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body', detail: err.message });
  }
  return next(err);
});

app.use((req, res) => {
  res.status(404).json({
    error: `Route not found on server1: ${req.method} ${req.originalUrl}`,
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(
    `Agentic server1 running on port ${PORT} (ML_API_URL=${ML_API_URL}, OLLAMA_URL=${OLLAMA_URL}, CLOUD_LLM=${Boolean(LLM_API_KEY)})`
  );
});
