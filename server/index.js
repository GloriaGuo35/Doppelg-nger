// Starts the Doppelgänger backend.
//   npm run dev    → API on :8787 (the Vite dev server on :5173 forwards /api to it)
//   npm start      → API + the built website (dist/) together on one port
import express from 'express';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createApp } from './app.js';
import { openDB } from './db.js';
import { ollamaRouter } from './ollama.js';

// Load .env if there is one (no extra dependency needed).
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const PORT = Number(process.env.PORT || 8787);
const DB_FILE = process.env.DB_FILE || 'data/db.json';
const LOCAL_LLM_URL = process.env.LOCAL_LLM_URL || 'http://localhost:11434';

const app = createApp(openDB(DB_FILE));
app.use(ollamaRouter(LOCAL_LLM_URL));

// In production, also serve the built website.
const dist = resolve('dist');
if (process.env.NODE_ENV === 'production' && existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(resolve(dist, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`Doppelgänger API on http://localhost:${PORT}  (data: ${DB_FILE}, Ollama: ${LOCAL_LLM_URL})`);
});
