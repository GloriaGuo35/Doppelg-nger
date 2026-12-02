import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // The Express backend (server/index.ts). It serves the API and talks to Ollama.
  const api = `http://localhost:${env.PORT || 8787}`;
  const proxy = { '/api': api, '/llm': api, '/llm-status': api };
  return {
    plugins: [react()],
    server: { proxy, host: true },
    preview: { proxy },
  };
});
