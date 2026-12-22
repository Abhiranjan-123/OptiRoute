import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Preserve non-empty process.env overrides before dotenv loads backend/.env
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

const app = express();

const PORT = Number(process.env.PORT || process.env.AGENT_PORT || 5001);
const ML_API_URL = (
  process.env.ML_API_URL ||
  process.env.ML_SERVICE_URL ||
  'https://optiroute-t94i.onrender.com'
)
  .trim()
  .replace(/\/+$/, '');

const allowedOrigins = (
  process.env.FRONTEND_ORIGIN ||
  process.env.CLIENT_URL ||
  'http://localhost:3000'
)
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, cb) {
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      return cb(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));

async function checkMlHealth() {
  const res = await fetch(`${ML_API_URL}/health`, { signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`ML /health returned HTTP ${res.status}`);
  return res.json();
}

async function runMlOptimize(payload) {
  const res = await fetch(`${ML_API_URL}/optimize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.detail || `ML /optimize returned HTTP ${res.status}`);
  return data;
}

function buildMessages(message, safeHistory, toolOutputs) {
  return [
    {
      role: 'system',
      content:
        'You are OptiRoute Agentic AI. Use provided tool outputs accurately, answer clearly and concisely, and match the user language.',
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
    signal: AbortSignal.timeout(60000),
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

function buildFallbackReply(message, toolOutputs, reason) {
  const lines = [
    `OptiRoute AI (Local Fallback — ${reason}):`,
    `Message: "${String(message).trim()}"`,
  ];
  if (toolOutputs.last_tsp_run) {
    const r = toolOutputs.last_tsp_run;
    lines.push(
      `Last TSP Run: ${r.method || 'N/A'} | Total Distance: ${r.total_km ?? 'N/A'} km | Cities: ${(r.cities || []).join(' -> ')}`
    );
  }
  if (toolOutputs.optimize) {
    lines.push(`Optimize Tool: completed (${JSON.stringify(toolOutputs.optimize).slice(0, 240)})`);
  }
  if (toolOutputs.ml_health) {
    lines.push(`ML Health: ${JSON.stringify(toolOutputs.ml_health)}`);
  }
  if (!Object.keys(toolOutputs).length) {
    lines.push(`Ensure Ollama is running at ${OLLAMA_URL} with model "${OLLAMA_MODEL}".`);
  }
  return lines.join('\n');
}

app.get('/health', async (_req, res) => {
  try {
    const ml = await checkMlHealth();
    return res.json({
      status: 'ok',
      service: 'agentic-server1',
      port: PORT,
      provider: 'ollama',
      model: OLLAMA_MODEL,
      ml,
    });
  } catch (err) {
    return res.status(503).json({
      status: 'degraded',
      service: 'agentic-server1',
      port: PORT,
      provider: 'ollama',
      model: OLLAMA_MODEL,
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

    let provider = 'fallback';
    let reply = '';

    try {
      reply = await callOllama(message, safeHistory, toolOutputs);
      provider = 'ollama';
      steps.push(`Synthesizer: ollama (${OLLAMA_MODEL})`);
    } catch (err) {
      console.error('[server1 ollama error]', err.message);
      reply = buildFallbackReply(message, toolOutputs, `ollama: ${err.message}`);
      steps.push('Synthesizer: fallback summary');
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
  console.log('[server1 404]', req.method, req.originalUrl);
  res.status(404).json({
    error: `Route not found on server1: ${req.method} ${req.originalUrl}`,
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(
    `Agentic server1 running on http://localhost:${PORT} (ML_API_URL=${ML_API_URL}, provider=ollama (${OLLAMA_MODEL}) @ ${OLLAMA_URL})`
  );
});
