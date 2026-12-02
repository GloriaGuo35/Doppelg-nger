// End-to-end tests for the Express API (server/app.ts), using an in-memory database.
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../server/app';
import { openDB } from '../../server/db';
import { ALL_QUESTIONS, BONUS_QUESTIONS } from '../core/questions';

let server: Server;
let base = '';

beforeAll(async () => {
  server = createApp(openDB(null)).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => server.close());

const OWNER = 'owner-123456789';
const MAYA = 'maya-123456789';
const LEO = 'leo-1234567890';

async function api(user: string | null, method: string, path: string, body?: unknown) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(user ? { 'X-User-Id': user } : {}), 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: res.status === 204 ? null : await res.json() };
}

const answers = ALL_QUESTIONS.map((q) => ({ questionId: q.id, value: q.options[0] }));
const guesses = (pick: number) => BONUS_QUESTIONS.map((q) => ({ questionId: q.id, value: q.options[pick] }));

describe('Express API', () => {
  let id = '';

  it('requires a user ID to create a game', async () => {
    expect((await api(null, 'POST', '/games', { name: 'Gloria' })).status).toBe(401);
  });

  it('creates a game and lists it as mine', async () => {
    const created = await api(OWNER, 'POST', '/games', { name: '  Gloria  ' });
    expect(created.status).toBe(201);
    expect(created.body.name).toBe('Gloria');
    id = created.body.id;
    const mine = await api(OWNER, 'GET', '/games/mine');
    expect(mine.body.map((g: { id: string }) => g.id)).toEqual([id]);
    expect((await api(MAYA, 'GET', '/games/mine')).body).toEqual([]);
  });

  it('hides the owner ID from everyone else', async () => {
    expect((await api(OWNER, 'GET', `/games/${id}`)).body.ownerId).toBe(OWNER);
    expect((await api(MAYA, 'GET', `/games/${id}`)).body.ownerId).toBe('');
  });

  it('validates answers', async () => {
    expect((await api(OWNER, 'PUT', `/games/${id}/answers`, { answers: [{ questionId: 'recharge', value: 'Nope' }] })).status).toBe(400);
    expect((await api(OWNER, 'PUT', `/games/${id}/answers`, { answers: [{ questionId: 'fake', value: 'x' }] })).status).toBe(400);
    expect((await api(MAYA, 'PUT', `/games/${id}/answers`, { answers })).status).toBe(403);
    expect((await api(OWNER, 'PUT', `/games/${id}/answers`, { answers })).status).toBe(200);
  });

  it("won't let friends play until the game is ready", async () => {
    expect((await api(MAYA, 'POST', `/games/${id}/runs`, { playerName: 'Maya', guesses: guesses(0) })).status).toBe(409);
  });

  it('saves the profile and the AI run (owner only)', async () => {
    const profile = { archetype: 'The Test', summary: 's', traits: [], humorStyle: '', decisionStyle: '', values: [], likes: [], dislikes: [] };
    expect((await api(OWNER, 'PATCH', `/games/${id}`, { profile, status: 'ready' })).status).toBe(200);
    expect((await api(MAYA, 'POST', `/games/${id}/runs`, { isAI: true, guesses: guesses(1) })).status).toBe(403);
    const ai = await api(OWNER, 'POST', `/games/${id}/runs`, { isAI: true, guesses: guesses(1) });
    expect(ai.status).toBe(201);
    expect(ai.body.id).toBe('ai-replica');
  });

  it('keeps answers secret until a friend has played', async () => {
    expect((await api(MAYA, 'GET', `/games/${id}/answers`)).status).toBe(403);
    expect((await api(MAYA, 'GET', `/games/${id}/runs`)).status).toBe(403);
    expect((await api(MAYA, 'GET', `/games/${id}/played`)).body.played).toBe(false);
  });

  it('only accepts guesses for the 5 bonus questions', async () => {
    const bad = await api(MAYA, 'POST', `/games/${id}/runs`, { playerName: 'Maya', guesses: [{ questionId: 'recharge', value: ALL_QUESTIONS[0].options[0] }] });
    expect(bad.status).toBe(400);
  });

  it('lets a friend play once, then reveals answers and the leaderboard', async () => {
    const run = await api(MAYA, 'POST', `/games/${id}/runs`, { playerName: 'Maya', guesses: guesses(0) });
    expect(run.status).toBe(201);
    expect(run.body.playerId).toBeUndefined();
    expect((await api(MAYA, 'POST', `/games/${id}/runs`, { playerName: 'Maya', guesses: guesses(0) })).status).toBe(409);
    expect((await api(OWNER, 'POST', `/games/${id}/runs`, { playerName: 'Me', guesses: guesses(0) })).status).toBe(403);
    expect((await api(MAYA, 'GET', `/games/${id}/played`)).body).toEqual({ played: true, runId: run.body.id });
    expect((await api(MAYA, 'GET', `/games/${id}/answers`)).body.answers).toHaveLength(25);

    await api(LEO, 'POST', `/games/${id}/runs`, { playerName: 'Leo', guesses: guesses(2) });
    const board = await api(OWNER, 'GET', `/games/${id}/leaderboard`);
    expect(board.body.map((r: { playerName: string; percent: number }) => `${r.playerName}:${r.percent}`)).toEqual(['Maya:100', 'AI:0', 'Leo:0']);
  });

  it('lets players save only their own verdict', async () => {
    const runId = (await api(MAYA, 'GET', `/games/${id}/played`)).body.runId;
    const insight = { headline: 'Basically twins', text: 'Wow.' };
    expect((await api(LEO, 'PATCH', `/games/${id}/runs/${runId}/insight`, { insight })).status).toBe(403);
    expect((await api(MAYA, 'PATCH', `/games/${id}/runs/${runId}/insight`, { insight })).status).toBe(200);
    expect((await api(OWNER, 'PATCH', `/games/${id}/runs/ai-replica/insight`, { insight })).status).toBe(200);
    const runs = (await api(OWNER, 'GET', `/games/${id}/runs`)).body;
    expect(runs.every((r: { insight?: unknown }) => r.insight)).toBe(false); // Leo has none
    expect(runs.filter((r: { insight?: unknown }) => r.insight)).toHaveLength(2);
  });

  it('lets only the owner delete', async () => {
    expect((await api(MAYA, 'DELETE', `/games/${id}`)).status).toBe(403);
    expect((await api(OWNER, 'DELETE', `/games/${id}`)).status).toBe(204);
    expect((await api(OWNER, 'GET', `/games/${id}`)).status).toBe(404);
  });

  it('returns JSON errors for unknown endpoints and bad JSON', async () => {
    expect((await api(OWNER, 'GET', '/nope')).status).toBe(404);
    const res = await fetch(base + '/games', { method: 'POST', headers: { 'X-User-Id': OWNER, 'Content-Type': 'application/json' }, body: '{oops' });
    expect(res.status).toBe(400);
  });
});
