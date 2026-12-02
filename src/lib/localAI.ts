// Local AI: talks to an LLM running on your own machine (Ollama by default, or LM Studio,
// llama.cpp server, vLLM: anything with an OpenAI-compatible /v1/chat/completions endpoint).
// No API key needed. The browser calls `/llm/...`, which Vite proxies to LOCAL_LLM_URL
// (default http://localhost:11434), so there are no CORS problems.

export interface LLMMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AIStatus {
  available: boolean;
  model: string | null;
  baseUrl: string;
}

const BASE = (import.meta.env.VITE_LOCAL_LLM_BASE || '/llm').replace(/\/$/, '');
const PREFERRED_MODEL = import.meta.env.VITE_LOCAL_LLM_MODEL || '';
const DISABLED = import.meta.env.VITE_LOCAL_LLM === 'off';

async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 2500): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

let statusPromise: Promise<AIStatus> | null = null;

/** Detect the local model server once per page load (re-check with `force`). */
export function detectLocalAI(force = false): Promise<AIStatus> {
  if (DISABLED) return Promise.resolve({ available: false, model: null, baseUrl: BASE });
  if (statusPromise && !force) return statusPromise;
  statusPromise = (async () => {
    try {
      let ids: string[];
      if (BASE === '/llm') {
        // Ask the dev server, which checks quietly (no failed requests if nothing is running).
        const res = await fetchWithTimeout('/llm-status', {}, 4000);
        ids = res.ok ? ((await res.json())?.models ?? []) : [];
      } else {
        const res = await fetchWithTimeout(`${BASE}/v1/models`);
        if (!res.ok) throw new Error(String(res.status));
        ids = ((await res.json())?.data ?? []).map((m: { id: string }) => m.id).filter(Boolean);
      }
      // Skip embedding-only models.
      const chatIds = ids.filter((id) => !/embed/i.test(id));
      const model = PREFERRED_MODEL && ids.includes(PREFERRED_MODEL) ? PREFERRED_MODEL : PREFERRED_MODEL || chatIds[0] || null;
      return { available: !!model && ids.length > 0, model, baseUrl: BASE };
    } catch {
      return { available: false, model: null, baseUrl: BASE };
    }
  })();
  return statusPromise;
}

/** Send a chat completion to the local model. Throws if it isn't reachable. */
export async function complete(opts: {
  system: string;
  messages: LLMMessage[];
  json?: boolean;
  temperature?: number;
  timeoutMs?: number;
}): Promise<string> {
  const status = await detectLocalAI();
  if (!status.available || !status.model) throw new Error('Local AI is not running');

  const body: Record<string, unknown> = {
    model: status.model,
    temperature: opts.temperature ?? 0.7,
    stream: false,
    messages: [{ role: 'system', content: opts.system }, ...opts.messages],
  };
  const send = async (withJsonMode: boolean) =>
    fetchWithTimeout(
      `${BASE}/v1/chat/completions`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(withJsonMode ? { ...body, response_format: { type: 'json_object' } } : body),
      },
      opts.timeoutMs ?? 120_000,
    );

  let res = await send(!!opts.json);
  // Some servers don't support JSON mode; the prompt asks for JSON anyway.
  if (!res.ok && opts.json && res.status >= 400 && res.status < 500) res = await send(false);
  if (!res.ok) throw new Error(`Local AI error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const text: string = data?.choices?.[0]?.message?.content ?? '';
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
