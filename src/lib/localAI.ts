// Local AI: talks to an LLM running on your own machine. No API key needed.
//
// Ollama (default) is used through its native API:
//   GET  /api/tags  lists installed models
//   POST /api/chat  chat, with `format` set to a JSON schema for structured output
// Other local servers (LM Studio, llama.cpp, vLLM) work through the OpenAI-compatible
// /v1/models and /v1/chat/completions endpoints.
//
// The browser calls `/llm/...`, which Vite proxies to LOCAL_LLM_URL
// (default http://localhost:11434), so there are no CORS problems.

export interface LLMMessage {
  role: 'user' | 'assistant';
  content: string;
}

export type ServerKind = 'ollama' | 'openai';

export interface AIStatus {
  available: boolean;
  model: string | null;
  kind: ServerKind | null;
  baseUrl: string;
}

const BASE = (import.meta.env.VITE_LOCAL_LLM_BASE || '/llm').replace(/\/$/, '');
const PREFERRED_MODEL = import.meta.env.VITE_LOCAL_LLM_MODEL || '';
const DISABLED = import.meta.env.VITE_LOCAL_LLM === 'off';
const OFFLINE: AIStatus = { available: false, model: null, kind: null, baseUrl: BASE };

async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 2500): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

/** Ask the server directly which models it has (used when not going through the dev proxy). */
async function probe(base: string): Promise<{ kind: ServerKind; models: string[] } | null> {
  try {
    const res = await fetchWithTimeout(`${base}/api/tags`);
    if (res.ok) {
      const body = await res.json();
      if (Array.isArray(body?.models)) return { kind: 'ollama', models: body.models.map((m: { name: string }) => m.name) };
    }
  } catch {
    /* not Ollama */
  }
  try {
    const res = await fetchWithTimeout(`${base}/v1/models`);
    if (res.ok) return { kind: 'openai', models: ((await res.json())?.data ?? []).map((m: { id: string }) => m.id) };
  } catch {
    /* not running */
  }
  return null;
}

let statusPromise: Promise<AIStatus> | null = null;

/** Detect the local model server once per page load (re-check with `force`). */
export function detectLocalAI(force = false): Promise<AIStatus> {
  if (DISABLED) return Promise.resolve(OFFLINE);
  if (statusPromise && !force) return statusPromise;
  statusPromise = (async () => {
    try {
      let found: { kind: ServerKind; models: string[] } | null;
      if (BASE === '/llm') {
        // Ask the dev server, which checks quietly (no failed requests if nothing is running).
        const res = await fetchWithTimeout('/llm-status', {}, 5000);
        const body = res.ok ? await res.json() : null;
        found = body?.kind ? { kind: body.kind, models: body.models ?? [] } : null;
      } else {
        found = await probe(BASE);
      }
      if (!found) return OFFLINE;
      // Skip embedding-only models.
      const chat = found.models.filter((id) => id && !/embed/i.test(id));
      const preferred = PREFERRED_MODEL && found.models.find((m) => m === PREFERRED_MODEL || m === `${PREFERRED_MODEL}:latest`);
      const model = preferred || chat[0] || null;
      return { available: !!model, model, kind: found.kind, baseUrl: BASE };
    } catch {
      return OFFLINE;
    }
  })();
  return statusPromise;
}

export interface CompleteOptions {
  system: string;
  messages: LLMMessage[];
  /** Ask for a JSON reply. With a schema, Ollama constrains the output to match it. */
  json?: boolean;
  schema?: Record<string, unknown>;
  temperature?: number;
  timeoutMs?: number;
}

async function post(url: string, body: unknown, timeoutMs: number): Promise<Response> {
  return fetchWithTimeout(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, timeoutMs);
}

/** Ollama native /api/chat. */
async function ollamaChat(model: string, opts: CompleteOptions): Promise<string> {
  const base = {
    model,
    stream: false,
    keep_alive: '15m', // keep the model loaded between questions
    options: { temperature: opts.temperature ?? 0.7 },
    messages: [{ role: 'system', content: opts.system }, ...opts.messages],
  };
  const timeout = opts.timeoutMs ?? 180_000;
  const wantJson = opts.json || !!opts.schema;
  let res = await post(`${BASE}/api/chat`, wantJson ? { ...base, format: opts.schema ?? 'json' } : base, timeout);
  // Ollama versions before 0.5 only accept format: "json", not a schema.
  if (!res.ok && opts.schema && res.status >= 400 && res.status < 500) res = await post(`${BASE}/api/chat`, { ...base, format: 'json' }, timeout);
  if (!res.ok) throw new Error(`Ollama error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return data?.message?.content ?? '';
}

/** OpenAI-compatible /v1/chat/completions (LM Studio, llama.cpp, vLLM…). */
async function openaiChat(model: string, opts: CompleteOptions): Promise<string> {
  const body = {
    model,
    temperature: opts.temperature ?? 0.7,
    stream: false,
    messages: [{ role: 'system', content: opts.system }, ...opts.messages],
  };
  const timeout = opts.timeoutMs ?? 180_000;
  const wantJson = opts.json || !!opts.schema;
  let res = await post(`${BASE}/v1/chat/completions`, wantJson ? { ...body, response_format: { type: 'json_object' } } : body, timeout);
  // Some servers don't support JSON mode; the prompt asks for JSON anyway.
  if (!res.ok && wantJson && res.status >= 400 && res.status < 500) res = await post(`${BASE}/v1/chat/completions`, body, timeout);
  if (!res.ok) throw new Error(`Local AI error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return data?.choices?.[0]?.message?.content ?? '';
}

/** Send a chat request to the local model. Throws if it isn't reachable. */
export async function complete(opts: CompleteOptions): Promise<string> {
  const status = await detectLocalAI();
  if (!status.available || !status.model) throw new Error('Local AI is not running');
  const text = status.kind === 'ollama' ? await ollamaChat(status.model, opts) : await openaiChat(status.model, opts);
  // Reasoning models (e.g. deepseek-r1, qwen3) may include their thinking; drop it.
  return text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

/** Pull the first JSON object out of a model reply (tolerates ```json fences and chatter). */
export function parseJSON<T = unknown>(raw: string): T {
  const cleaned = raw.replace(/```(?:json)?/gi, '').trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1)) as T;
    throw new Error('Model did not return valid JSON');
  }
}
