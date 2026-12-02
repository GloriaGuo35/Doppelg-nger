import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * GET /llm-status reports whether the local model server is up, without the proxy
 * erroring (and the browser logging failed requests) when it isn't running.
 */
function localLLMStatus(target: string): Plugin {
  const handler: Connect.NextHandleFunction = async (req, res, next) => {
    if (req.url !== '/llm-status') return next();
    let body: { available: boolean; models: string[] } = { available: false, models: [] };
    try {
      const r = await fetch(`${target}/v1/models`, { signal: AbortSignal.timeout(2000) });
      if (r.ok) {
        const data = (await r.json()) as { data?: { id: string }[] };
        const models = (data.data ?? []).map((m) => m.id);
        body = { available: models.length > 0, models };
      }
    } catch {
      /* not running */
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
