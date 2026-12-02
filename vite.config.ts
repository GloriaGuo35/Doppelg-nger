import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * GET /llm-status reports which local model server is up (Ollama or OpenAI-compatible) and its models, without the proxy
 * erroring (and the browser logging failed requests) when it isn't running.
 */
function localLLMStatus(target: string): Plugin {
  const handler: Connect.NextHandleFunction = async (req, res, next) => {
    if (req.url !== '/llm-status') return next();
    let body: { kind: 'ollama' | 'openai' | null; models: string[] } = { kind: null, models: [] };
    try {
      // Ollama's native API first…
      const r = await fetch(`${target}/api/tags`, { signal: AbortSignal.timeout(2000) });
      const data = r.ok ? ((await r.json()) as { models?: { name: string }[] }) : null;
      if (Array.isArray(data?.models)) body = { kind: 'ollama', models: data.models.map((m) => m.name) };
    } catch {
      /* not Ollama, or not running */
    }
    if (!body.kind) {
      try {
        // …then any OpenAI-compatible server (LM Studio, llama.cpp, vLLM).
        const r = await fetch(`${target}/v1/models`, { signal: AbortSignal.timeout(2000) });
        if (r.ok) {
          const data = (await r.json()) as { data?: { id: string }[] };
          body = { kind: 'openai', models: (data.data ?? []).map((m) => m.id) };
        }
      } catch {
        /* not running */
      }
    }
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(body));
  };
  return {
    name: 'local-llm-status',
    configureServer: (server) => void server.middlewares.use(handler),
    configurePreviewServer: (server) => void server.middlewares.use(handler),
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Where your local model server runs. Ollama: 11434, LM Studio: 1234.
  const target = (env.LOCAL_LLM_URL || 'http://localhost:11434').replace(/\/$/, '');
  const proxy = {
    '/llm': { target, changeOrigin: true, rewrite: (p: string) => p.replace(/^\/llm/, '') },
  };
  return {
    plugins: [react(), localLLMStatus(target)],
    server: { proxy },
    preview: { proxy },
  };
});
