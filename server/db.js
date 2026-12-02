// A tiny JSON-file database. Good enough for a class project: no setup, survives restarts,
// and you can open data/db.json to see exactly what's stored.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** Open (or create) the database. Pass `null` for an in-memory database (used by tests). */
export function openDB(file) {
  let data = { games: {} };
  if (file && existsSync(file)) {
    try {
      data = JSON.parse(readFileSync(file, 'utf8'));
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
