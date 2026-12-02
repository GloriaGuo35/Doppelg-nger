// The Doppelgänger REST API.
//
// Identity: each browser makes a random user ID and sends it in the `X-User-Id` header.
// IDs are never shown to other users, so knowing a game's link doesn't let you edit it.
//
//   GET    /api/health                         server status
//   POST   /api/games                          create a game            { name }
//   GET    /api/games/mine                     games you own
//   GET    /api/games/:id                      a game's public info (name, profile)
//   PATCH  /api/games/:id                      owner: update            { name?, status?, profile? }
//   DELETE /api/games/:id                      owner: delete
//   PUT    /api/games/:id/answers              owner: save your answers { answers }
//   GET    /api/games/:id/answers              owner, or a friend after playing
//   POST   /api/games/:id/runs                 submit guesses           { playerName, guesses, isAI? }
//   GET    /api/games/:id/runs                 owner, or a friend after playing
//   GET    /api/games/:id/played               has this user played?
//   PATCH  /api/games/:id/runs/:runId/insight  save an AI verdict       { insight }
//   GET    /api/games/:id/leaderboard          ranked match percentages
import express, { type NextFunction, type Request, type Response } from 'express';
import { randomBytes } from 'node:crypto';
import { BONUS_QUESTIONS, findQuestion } from '../src/core/questions';
import { rankRuns } from '../src/core/scoring';
import type { Answer, PredictionRun, Replica } from '../src/core/types';
import type { DB, GameRecord, RunRecord } from './db';

export const AI_RUN_ID = 'ai-replica';

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const newId = (len = 10) => {
  const chars = 'abcdefghijkmnpqrstuvwxyz23456789';
  return Array.from(randomBytes(len), (b) => chars[b % chars.length]).join('');
};

/** Wrap an async route so thrown errors become JSON error responses. */
const route =
  (fn: (req: Request, res: Response) => unknown) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req, res)).catch(next);

function userId(req: Request): string {
  const id = req.get('x-user-id') ?? '';
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) throw new HttpError(401, 'Missing or invalid X-User-Id header');
  return id;
}

function cleanName(v: unknown, max: number): string {
  const name = typeof v === 'string' ? v.trim().slice(0, max) : '';
  if (!name) throw new HttpError(400, 'A name is required');
  return name;
}

/** Answers must be a list of { questionId, value } where value is one of the question's options. */
function validAnswers(v: unknown, allowed?: Set<string>): Answer[] {
  if (!Array.isArray(v)) throw new HttpError(400, 'Expected a list of answers');
  const seen = new Set<string>();
  return v.map((a) => {
    const q = findQuestion(String(a?.questionId));
    if (!q || (allowed && !allowed.has(q.id))) throw new HttpError(400, `Unknown question: ${a?.questionId}`);
    if (!q.options.includes(a?.value)) throw new HttpError(400, `"${a?.value}" is not an option for ${q.id}`);
    if (seen.has(q.id)) throw new HttpError(400, `Duplicate answer for ${q.id}`);
    seen.add(q.id);
    return { questionId: q.id, value: a.value as string };
  });
}

function toReplica(g: GameRecord, viewer: string | null): Replica {
  // Only reveal the owner ID to the owner themselves.
  return { id: g.id, ownerId: viewer === g.ownerId ? g.ownerId : '', name: g.name, status: g.status, profile: g.profile, createdAt: g.createdAt };
}

const toRun = (r: RunRecord): PredictionRun => ({
  id: r.id,
  playerName: r.playerName,
  isAI: r.isAI,
  guesses: r.guesses,
  ...(r.insight ? { insight: r.insight } : {}),
  createdAt: r.createdAt,
});

export function createApp(db: DB) {
  const app = express();
  app.use('/api', express.json({ limit: '200kb' }));

  const game = (id: string): GameRecord => {
    const g = db.data.games[id];
    if (!g) throw new HttpError(404, 'Game not found');
    return g;
  };
  const ownGame = (req: Request): GameRecord => {
    const g = game(req.params.id);
    if (g.ownerId !== userId(req)) throw new HttpError(403, 'Only the owner can do that');
    return g;
  };
  const hasPlayed = (g: GameRecord, uid: string) => g.runs.some((r) => !r.isAI && r.playerId === uid);
  /** Owner, or a friend who has already submitted their guesses. */
  const canSeeAnswers = (req: Request, g: GameRecord) => {
    const uid = userId(req);
    if (g.ownerId !== uid && !hasPlayed(g, uid)) throw new HttpError(403, 'Play first to see the answers');
  };

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, games: Object.keys(db.data.games).length });
  });

  app.post(
    '/api/games',
    route((req, res) => {
      const uid = userId(req);
      const g: GameRecord = { id: newId(), ownerId: uid, name: cleanName(req.body?.name, 60), status: 'draft', profile: null, createdAt: Date.now(), answers: [], runs: [] };
      db.data.games[g.id] = g;
      db.save();
      res.status(201).json(toReplica(g, uid));
    }),
  );

  app.get(
    '/api/games/mine',
    route((req, res) => {
      const uid = userId(req);
      const mine = Object.values(db.data.games)
        .filter((g) => g.ownerId === uid)
        .sort((a, b) => b.createdAt - a.createdAt);
      res.json(mine.map((g) => toReplica(g, uid)));
    }),
  );

  app.get(
    '/api/games/:id',
    route((req, res) => {
      const viewer = req.get('x-user-id') ?? null;
      res.json(toReplica(game(req.params.id), viewer));
    }),
  );

  app.patch(
    '/api/games/:id',
    route((req, res) => {
      const g = ownGame(req);
      const { name, status, profile } = req.body ?? {};
      if (name !== undefined) g.name = cleanName(name, 60);
      if (status !== undefined) {
        if (status !== 'draft' && status !== 'ready') throw new HttpError(400, 'status must be "draft" or "ready"');
        g.status = status;
      }
      if (profile !== undefined) {
        if (profile !== null && (typeof profile !== 'object' || typeof profile.archetype !== 'string' || !Array.isArray(profile.traits))) {
          throw new HttpError(400, 'Invalid profile');
        }
        g.profile = profile;
      }
      db.save();
      res.json(toReplica(g, g.ownerId));
    }),
  );

  app.delete(
    '/api/games/:id',
    route((req, res) => {
      const g = ownGame(req);
      delete db.data.games[g.id];
      db.save();
      res.status(204).end();
    }),
  );

  app.put(
    '/api/games/:id/answers',
    route((req, res) => {
      const g = ownGame(req);
      g.answers = validAnswers(req.body?.answers);
      db.save();
      res.json({ answers: g.answers });
    }),
  );

  app.get(
    '/api/games/:id/answers',
    route((req, res) => {
      const g = game(req.params.id);
      canSeeAnswers(req, g);
      res.json({ answers: g.answers });
    }),
  );

  const bonusIds = new Set(BONUS_QUESTIONS.map((q) => q.id));

  app.post(
    '/api/games/:id/runs',
    route((req, res) => {
      const uid = userId(req);
      const g = game(req.params.id);
      const isAI = req.body?.isAI === true;
      const guesses = validAnswers(req.body?.guesses, bonusIds);

      if (isAI) {
        // The AI's run is made by the owner's browser, and replaces any earlier one.
        if (g.ownerId !== uid) throw new HttpError(403, "Only the owner can submit the AI's guesses");
        g.runs = g.runs.filter((r) => r.id !== AI_RUN_ID);
        const run: RunRecord = { id: AI_RUN_ID, playerId: uid, playerName: 'AI', isAI: true, guesses, createdAt: Date.now() };
        g.runs.push(run);
        db.save();
        return res.status(201).json(toRun(run));
      }

      if (g.ownerId === uid) throw new HttpError(403, "You can't guess your own answers");
      if (g.status !== 'ready') throw new HttpError(409, "This game isn't ready yet");
      if (hasPlayed(g, uid)) throw new HttpError(409, 'You already played');
      const run: RunRecord = { id: newId(), playerId: uid, playerName: cleanName(req.body?.playerName, 40), isAI: false, guesses, createdAt: Date.now() };
      g.runs.push(run);
      db.save();
      res.status(201).json(toRun(run));
    }),
  );

  app.get(
    '/api/games/:id/runs',
    route((req, res) => {
      const g = game(req.params.id);
      canSeeAnswers(req, g);
      res.json(g.runs.map(toRun));
    }),
  );

  app.get(
    '/api/games/:id/played',
    route((req, res) => {
      const uid = userId(req);
      const g = game(req.params.id);
      const run = g.runs.find((r) => !r.isAI && r.playerId === uid);
      res.json({ played: !!run, runId: run?.id ?? null });
    }),
  );

  app.patch(
    '/api/games/:id/runs/:runId/insight',
    route((req, res) => {
      const uid = userId(req);
      const g = game(req.params.id);
      const run = g.runs.find((r) => r.id === req.params.runId);
      if (!run) throw new HttpError(404, 'Run not found');
      // The AI's verdict is saved by the owner; a friend's by that friend.
      if (run.playerId !== uid) throw new HttpError(403, 'Not your run');
      const { headline, text } = req.body?.insight ?? {};
      if (typeof headline !== 'string' || typeof text !== 'string') throw new HttpError(400, 'insight needs a headline and text');
      run.insight = { headline: headline.slice(0, 120), text: text.slice(0, 800) };
      db.save();
      res.json(toRun(run));
    }),
  );

  app.get(
    '/api/games/:id/leaderboard',
    route((req, res) => {
      const g = game(req.params.id);
      canSeeAnswers(req, g);
      res.json(
        rankRuns(g.runs.map(toRun), g.answers).map((s, i) => ({
          rank: i + 1,
          playerName: s.run.playerName,
          isAI: s.run.isAI,
          matched: s.matched,
          total: s.total,
          percent: s.percent,
        })),
      );
    }),
  );

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'No such endpoint' });
  });

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err instanceof SyntaxError) return res.status(400).json({ error: 'Invalid JSON' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  });

  return app;
}
