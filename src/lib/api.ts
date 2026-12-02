// Talks to our own Express backend (server/app.ts) over its REST API.
import type { Answer, PredictionRun, Replica } from '../core/types';
import type { Store } from './store';

const UID_KEY = 'doppelganger:uid';

/** A random ID for this browser, sent as X-User-Id. Treat it like a password: it proves you own your games. */
function browserId(): string {
  const make = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    let id = localStorage.getItem(UID_KEY);
    if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
      id = make();
      localStorage.setItem(UID_KEY, id);
    }
    return id;
  } catch {
    return (sessionId ??= make());
  }
}
let sessionId: string | undefined;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { 'X-User-Id': browserId(), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Is it running? (npm run dev)");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Request failed (${res.status})`);
  return data as T;
}

/** Return null instead of throwing for "not found" / "not allowed". */
async function orNull<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof ApiError && (e.status === 403 || e.status === 404)) return null;
    throw e;
  }
}

export function apiStore(): Store {
  return {
    mode: 'server',
    uid: async () => browserId(),

    createReplica: async (name) => (await call<Replica>('POST', '/games', { name })).id,
    getReplica: (id) => orNull(call<Replica>('GET', `/games/${encodeURIComponent(id)}`)),
    updateReplica: async (id, patch) => void (await call('PATCH', `/games/${id}`, patch)),
    deleteReplica: async (id) => void (await call('DELETE', `/games/${id}`)),
    myReplicas: () => call<Replica[]>('GET', '/games/mine'),

    setAnswers: async (id, answers) => void (await call('PUT', `/games/${id}/answers`, { answers })),
    getAnswers: async (id) => (await orNull(call<{ answers: Answer[] }>('GET', `/games/${id}/answers`)))?.answers ?? null,

    submitRun: async (id, run) => (await call<PredictionRun>('POST', `/games/${id}/runs`, run)).id,
    listRuns: async (id) => (await orNull(call<PredictionRun[]>('GET', `/games/${id}/runs`))) ?? [],
    playedRunId: async (id) => (await call<{ runId: string | null }>('GET', `/games/${id}/played`)).runId,
    setInsight: async (id, runId, insight) => void (await call('PATCH', `/games/${id}/runs/${runId}/insight`, { insight })),
  };
}
