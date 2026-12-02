// A tiny JSON-file database. Good enough for a class project: no setup, survives restarts,
// and you can open data/db.json to see exactly what's stored.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Answer, Insight, PersonalityProfile } from '../src/core/types';

export interface RunRecord {
  id: string;
  /** Who submitted it (the browser's user ID). Never sent to other users. */
  playerId: string;
  playerName: string;
  isAI: boolean;
  guesses: Answer[];
  insight?: Insight;
  createdAt: number;
}

export interface GameRecord {
  id: string;
  ownerId: string;
  name: string;
  status: 'draft' | 'ready';
  profile: PersonalityProfile | null;
  createdAt: number;
  /** The owner's own answers: kept private until a friend has played. */
  answers: Answer[];
  runs: RunRecord[];
}

interface Data {
  games: Record<string, GameRecord>;
}

export interface DB {
  data: Data;
  /** Persist changes to disk. */
  save(): void;
}

/** Open (or create) the database. Pass `null` for an in-memory database (used by tests). */
export function openDB(file: string | null): DB {
  let data: Data = { games: {} };
  if (file && existsSync(file)) {
    try {
      data = JSON.parse(readFileSync(file, 'utf8')) as Data;
      data.games ??= {};
    } catch (e) {
      console.error(`[db] could not read ${file}, starting empty:`, e);
    }
  }
  return {
    data,
    save() {
      if (!file) return;
      mkdirSync(dirname(file), { recursive: true });
      // Write to a temp file then rename, so a crash mid-write can't corrupt the database.
      const tmp = `${file}.tmp`;
      writeFileSync(tmp, JSON.stringify(data, null, 2));
      renameSync(tmp, file);
    },
  };
}
