// Connects the backend to Ollama (or any OpenAI-compatible local model server).
//
//   GET  /llm-status  → { kind: 'ollama' | 'openai' | null, models: string[] }
//   *    /llm/...     → forwarded to the model server, e.g. /llm/api/chat → http://localhost:11434/api/chat
import express from 'express';

export function ollamaRouter(target) {
  const router = express.Router();
  const base = target.replace(/\/$/, '');

  router.get('/llm-status', async (_req, res) => {
    let body = { kind: null, models: [] };
    try {
      // Ollama's native API first…
      const r = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(2000) });
      const data = r.ok ? await r.json() : null;
      if (Array.isArray(data?.models)) body = { kind: 'ollama', models: data.models.map((m) => m.name) };
    } catch {
      /* not Ollama, or not running */
    }
    if (!body.kind) {
      try {
        // …then any OpenAI-compatible server (LM Studio, llama.cpp, vLLM).
        const r = await fetch(`${base}/v1/models`, { signal: AbortSignal.timeout(2000) });
        if (r.ok) body = { kind: 'openai', models: ((await r.json()).data ?? []).map((m) => m.id) };
      } catch {
        /* not running */
      }
    }
    res.json(body);
  });

  router.use('/llm', express.raw({ type: '*/*', limit: '2mb' }), async (req, res) => {
    try {
      const upstream = await fetch(`${base}${req.url}`, {
        method: req.method,
        headers: { 'Content-Type': req.get('content-type') ?? 'application/json' },
        body: ['GET', 'HEAD'].includes(req.method) ? undefined : req.body,
        signal: AbortSignal.timeout(180_000),
      });
      res.status(upstream.status);
      res.type(upstream.headers.get('content-type') ?? 'application/json');
      res.send(Buffer.from(await upstream.arrayBuffer()));
    } catch {
      res.status(503).json({ error: 'Local model server is not running' });
    }
  });

  return router;
}
