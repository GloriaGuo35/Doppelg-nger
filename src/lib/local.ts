// Local mode: everything lives in this browser's localStorage. Good for trying the app
// out and for single-device demos; share links won't work on other devices.
import type { Answer, PredictionRun, Replica, VerifyItem } from '../core/types';
import type { Store } from './store';

interface DB {
  replicas: Record<string, Replica>;
  secrets: Record<string, Answer[]>;
  runs: Record<string, PredictionRun[]>;
  verify: Record<string, VerifyItem[]>;
}

const KEY = 'doppelganger:db';
const UID_KEY = 'doppelganger:uid';

let memory: DB | null = null;

function load(): DB {
  if (memory) return memory;
  try {
    memory = JSON.parse(localStorage.getItem(KEY) || '') as DB;
  } catch {
    memory = null;
  }
  memory ??= { replicas: {}, secrets: {}, runs: {}, verify: {} };
  return memory;
}

function save(db: DB) {
  memory = db;
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* storage full or blocked: keep working in memory */
  }
}

export function newId(len = 10): string {
  const chars = 'abcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

function uidSync(): string {
  try {
    let id = localStorage.getItem(UID_KEY);
    if (!id) {
      id = 'local-' + newId(12);
      localStorage.setItem(UID_KEY, id);
    }
    return id;
  } catch {
    return 'local-anon';
  }
}

export function localStore(): Store {
  return {
    mode: 'local',
    uid: async () => uidSync(),

    async createReplica(name) {
      const db = load();
      const id = newId();
      db.replicas[id] = { id, ownerId: uidSync(), name, status: 'draft', coreAnswers: [], profile: null, createdAt: Date.now() };
      save(db);
      return id;
    },
    async getReplica(id) {
      return load().replicas[id] ?? null;
    },
    async updateReplica(id, patch) {
      const db = load();
      if (!db.replicas[id]) throw new Error('Replica not found');
      db.replicas[id] = { ...db.replicas[id], ...patch };
      save(db);
    },
    async deleteReplica(id) {
      const db = load();
      delete db.replicas[id];
      delete db.secrets[id];
      delete db.runs[id];
      delete db.verify[id];
      save(db);
    },
    async myReplicas() {
      const me = uidSync();
      return Object.values(load().replicas)
        .filter((r) => r.ownerId === me)
        .sort((a, b) => b.createdAt - a.createdAt);
    },

    async setSecretAnswers(id, answers) {
      const db = load();
      db.secrets[id] = answers;
      save(db);
    },
    async getSecretAnswers(id) {
      return load().secrets[id] ?? null;
    },

    async submitRun(id, run, runId) {
      const db = load();
      const list = (db.runs[id] ??= []);
      const entry: PredictionRun = { ...run, id: runId ?? newId(), createdAt: Date.now() };
      const existing = list.findIndex((r) => r.id === entry.id);
      if (existing >= 0) list[existing] = entry;
      else list.push(entry);
      save(db);
      return entry.id;
    },
    async listRuns(id) {
      return load().runs[id] ?? [];
    },
    // In local mode everyone shares one browser, so allow unlimited plays.
    hasPlayed: async () => false,

    async createVerify(id, item) {
      const db = load();
      const entry: VerifyItem = { ...item, id: newId(), askerId: uidSync(), createdAt: Date.now() };
      (db.verify[id] ??= []).push(entry);
      save(db);
      return entry;
    },
    async listVerify(id) {
      return [...(load().verify[id] ?? [])].sort((a, b) => b.createdAt - a.createdAt);
    },
    async resolveVerify(id, itemId, realAnswer, match) {
      const db = load();
      const item = db.verify[id]?.find((v) => v.id === itemId);
      if (!item) throw new Error('Question not found');
      Object.assign(item, { realAnswer, match, answeredAt: Date.now() });
      save(db);
    },
  };
}
