# Doppelgänger

Build a digital replica of your personality, then see if your friends can tell the difference.

You answer questions about your preferences, decision-making, humor and opinions. The app turns them into a
personality profile and a chatbot that talks like you. Friends chat with your replica, play "guess my answers"
against it, and send its answers to the real you to check.

**Demo moment:** ask a friend's replica a question, then have the friend answer it for real. Compare the two side by
side and rate how close the replica got.

No API key is needed. AI runs on a model on your own machine (localhost), and if none is running the app uses a
built-in personality engine.

## Features

- **Personality questionnaire:** 20 questions (scales, choices and free text), plus a 10-question secret round.
- **Personality profile:** an archetype, a summary, five trait scores, humor and decision style, values, likes and
  dislikes, and a "voice" section (writing quirks and phrases you'd say).
- **Replica chatbot:** answers in your voice. It copies lowercase, emoji and "lol" habits and reasons from your traits.
- **Share link:** friends enter their name, then chat with your replica.
- **Guess my answers:** friends guess your secret-round answers. The replica guesses too, using only your profile (it
  never sees those answers). The leaderboard shows who knows you best, friends or the machine.
- **Ask & Verify:** under any replica reply, a friend can tap *"Ask the real one"*. It lands in your inbox. You write
  your real answer before seeing the replica's, then rate the match.
- **Twin test:** the same check on one screen, for live demos. Pick a question, the replica answers in secret, you
  answer, then reveal both.
- **Replica accuracy:** the average of all your ratings, shown on your dashboard.

## The build, step by step

| Step | What | Where |
|---|---|---|
| 1 | Scaffold: Vite + React + TypeScript | `package.json`, `vite.config.ts` |
| 2 | Question bank and questionnaire UI | `src/core/questions.ts`, `src/pages/Questionnaire.tsx` |
| 3 | Data layer: Firebase Firestore, or browser storage as a fallback | `src/lib/store.ts`, `firebase.ts`, `local.ts` |
| 4 | AI layer: local LLM on localhost, with the built-in engine as a fallback | `src/lib/localAI.ts`, `src/lib/brain.ts`, `src/core/engine.ts` |
| 5 | Replica chatbot and share link | `src/components/Chat.tsx`, `src/pages/FriendHub.tsx` |
| 6 | Guessing game and leaderboard | `src/components/GuessGame.tsx`, `Leaderboard.tsx`, `src/core/scoring.ts` |
| 7 | Ask & Verify and Twin test | `src/components/Verify.tsx`, `TwinTest.tsx`, `src/pages/Dashboard.tsx` |
| 8 | Firestore security rules and deploy config | `firestore.rules`, `firebase.json` |

## Run it

You need Node.js 18 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5173. That's all you need. Data is saved in your browser and replies come from the built-in engine.

### Optional: local AI (no API key)

Install [Ollama](https://ollama.com), pull a model and keep it running:

```bash
ollama pull llama3.2
```

```bash
ollama serve
```

Restart `npm run dev`. The header pill changes from **Built-in engine** to **Local AI · llama3.2**. The local model
now builds the profile, chats, plays the guessing game and judges answers. If it stops or returns bad output, the app
falls back to the built-in engine for that request.

Other local servers work too, as long as they're OpenAI-compatible (LM Studio, llama.cpp, vLLM). Copy `.env.example`
to `.env` and set:

```bash
LOCAL_LLM_URL=http://localhost:1234   # LM Studio's default port
VITE_LOCAL_LLM_MODEL=                 # blank = first model the server lists
```

How it connects: the browser calls `/llm/...` on the Vite dev server, which proxies it to `LOCAL_LLM_URL`. That avoids
CORS issues. The local model is only reachable from the computer running it. Friends on other devices get the
built-in engine's replies.

### Optional: Firebase (share with friends on other devices)

Without Firebase, everything lives in one browser, so share links only work on the same device. To share for real:

1. Create a project at https://console.firebase.google.com.
2. Turn on **Authentication → Anonymous** sign-in.
3. Create a **Firestore** database.
4. Add a **Web app** and copy its config into `.env` (the `VITE_FIREBASE_*` values from `.env.example`).
5. Deploy the security rules and the site:

```bash
npm install -g firebase-tools
```

```bash
firebase login
```

```bash
firebase use --add
```

```bash
npm run build && firebase deploy
```

### How the data is protected (`firestore.rules`)

- Everyone signs in anonymously, so each browser gets its own ID.
- Anyone with the link can read a replica's public persona, which is needed to chat with it.
- **Secret-round answers** are hidden from friends until they've submitted their own guesses. Each friend gets
  exactly one run, and it can't be edited afterwards.
- Only the owner can answer Ask & Verify questions or change the replica.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with the local AI proxy |
| `npm test` | Unit tests (engine, scoring, AI response parsing) |
| `npm run build` | Typecheck and production build in `dist/` |
| `npm run preview` | Serve the production build locally (the local AI proxy works here too) |

## Project layout

```
src/
  core/         pure logic, no UI: types, question bank, scoring, built-in engine
  lib/          storage (Firebase / local), local AI client, brain (AI with engine fallback)
  components/   chat, guessing game, leaderboard, verify cards, twin test, profile
  pages/        Home, Questionnaire, Dashboard (owner), FriendHub (friends)
firestore.rules Firestore security rules
```
