# Doppelgänger

Build a digital replica of your personality, then see if your friends can tell the difference.

You answer questions about your preferences, decision-making, humor and opinions. The app turns them into a
personality profile and a chatbot that talks like you. Friends chat with your replica, play "guess my answers"
against it, and send its answers to the real you to check.

**Demo moment:** ask a friend's replica a question, then have the friend answer it for real. Compare the two side by
side and rate how close the replica got.

No API key is needed. AI runs through the **Ollama API** on your own machine (localhost), and if Ollama isn't running
the app uses a built-in personality engine.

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
| 4 | AI layer: Ollama API on localhost, with the built-in engine as a fallback | `src/lib/localAI.ts`, `src/lib/brain.ts`, `src/core/engine.ts` |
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

### Optional: Ollama for real AI (no API key)

The app uses the [Ollama](https://ollama.com) API to run a language model on your own computer. It's free and needs
no key.

1. Install Ollama from https://ollama.com/download.
2. Pull a model. `llama3.2` (3B) is a good fast default. `qwen2.5:7b` or `llama3.1:8b` are smarter if your machine can
   handle them.

```bash
ollama pull llama3.2
```

3. Make sure Ollama is running (the desktop app starts it automatically), or run:

```bash
ollama serve
```

4. Start the app with `npm run dev`. The header pill changes from **Built-in engine** to **Ollama · llama3.2**.

**What Ollama does in the app:**

| Feature | Ollama API call |
|---|---|
| Finding your installed models | `GET /api/tags` |
| Building your personality profile | `POST /api/chat` with a JSON schema in `format` (structured output) |
| Chatting as your replica | `POST /api/chat` |
| The replica's guesses in the secret round | `POST /api/chat` with a schema that only allows each question's real options |
| Scoring replica vs. real answers | `POST /api/chat` with a `{score, reasoning}` schema |

Structured outputs mean even small models return valid JSON. If Ollama stops or a reply is unusable, that request falls
back to the built-in engine, so the app never breaks. Older Ollama versions (before 0.5) that don't support schemas
fall back to `format: "json"`.

To choose a model or point at another server, copy `.env.example` to `.env`:

```bash
VITE_LOCAL_LLM_MODEL=qwen2.5:7b        # blank = first installed model
LOCAL_LLM_URL=http://localhost:11434   # Ollama's default
```

**Other local servers:** LM Studio, llama.cpp and vLLM work too, through their OpenAI-compatible API. Set
`LOCAL_LLM_URL` to their address (LM Studio uses `http://localhost:1234`). The app detects which kind of server it's
talking to.

**How it connects:** the browser calls `/llm/...` on the Vite dev server, which proxies it to Ollama, so there are no
CORS issues. Ollama is only reachable from the computer running it, so friends on other devices get the built-in
engine's replies.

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
