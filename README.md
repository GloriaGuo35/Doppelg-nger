# Doppelgänger

How well do your friends really know you, and can an AI beat them?

1. **You answer 20 multiple-choice questions** about your preferences, decision-making, humor, opinions and values.
   An AI turns them into your personality profile.
2. **Then 5 bonus questions.** These answers are kept secret.
3. **You get a link to send to friends.** They guess how you answered the 5 bonus questions.
4. **The AI guesses too.** It sees your profile and your 20 main answers, but never the bonus answers.
5. **Everyone gets a match percentage** (out of 5) and an AI-written compatibility verdict. A leaderboard ranks friends
   against the AI.

**Demo moment:** a friend finishes and sees "You: 80% vs AI: 40%", plus a verdict about what they got right.

**Tech stack:** React frontend in plain JavaScript (HTML/CSS/JS), an **Express backend with its own REST API**, and the
**Ollama API** for AI. No API key is needed: Ollama runs on your own machine. If Ollama isn't running, the app uses a
built-in personality engine instead.

## How scoring works

- **Match %** = bonus answers matched ÷ 5, for friends and the AI alike. It's an exact count.
- **Compatibility verdict:** a headline and a couple of sentences written by the AI (Ollama). Without Ollama, the
  built-in engine writes it.
- **The AI's guesses:** made from your profile and main answers. With Ollama, the reply is limited by a JSON schema to
  the real options for each question.

## Project layout

| What | Where |
|---|---|
| Question bank (20 core + 5 bonus, all multiple choice) | `src/core/questions.js` |
| Match scoring | `src/core/scoring.js` |
| Built-in engine (profile, AI guesses, verdicts) | `src/core/engine.js` |
| Ollama client and the AI functions | `src/lib/localAI.js`, `src/lib/brain.js` |
| **Express backend:** REST API and JSON-file database | `server/app.js`, `server/db.js`, `server/index.js` |
| Backend ↔ Ollama connection | `server/ollama.js` |
| Frontend API client | `src/lib/api.js` (optional Firebase alternative: `src/lib/firebase.js`) |
| Pages: home, your questions, your results, friend quiz | `src/pages/` |
| Security rules | `firestore.rules` |

## Run it

You need Node.js 18 or newer.

```bash
npm install
```

```bash
npm run dev
```

This starts both parts:
- the **Express API** on http://localhost:8787
- the **website** on http://localhost:5173 (open this one; it forwards `/api` calls to Express)

Data is saved in `data/db.json`. To play as a friend on the same computer, open the share link in a private/incognito
window, since each browser counts as a different person. Friends on the same Wi-Fi can use the "Network" address that
`npm run dev` prints.

**Production / demo day:** build once, then one command serves the website and the API on port 8787:

```bash
npm run build
```

```bash
npm start
```

## The REST API

Every request sends an `X-User-Id` header: a random ID each browser makes for itself. It's how the server knows who
owns a game, so it's never shown to other users. In Postman, set it to any string of 8+ letters/numbers.

| Method | Endpoint | Who | What it does |
|---|---|---|---|
| GET | `/api/health` | anyone | Server status |
| POST | `/api/games` | anyone | Create a game. Body: `{ "name": "Gloria" }` |
| GET | `/api/games/mine` | anyone | Games you own |
| GET | `/api/games/:id` | anyone | A game's name and personality profile |
| PATCH | `/api/games/:id` | owner | Update `name`, `status` or `profile` |
| DELETE | `/api/games/:id` | owner | Delete a game |
| PUT | `/api/games/:id/answers` | owner | Save your 25 answers. Body: `{ "answers": [{ "questionId", "value" }] }` |
| GET | `/api/games/:id/answers` | owner, or a friend after playing | The real answers |
| POST | `/api/games/:id/runs` | friends (once each); owner for the AI | Submit 5 bonus guesses. Body: `{ "playerName", "guesses": [...] }` |
| GET | `/api/games/:id/runs` | owner, or a friend after playing | Everyone's guesses and verdicts |
| GET | `/api/games/:id/played` | anyone | Whether you've played, and your run ID |
| PATCH | `/api/games/:id/runs/:runId/insight` | that run's player | Save the AI verdict. Body: `{ "insight": { "headline", "text" } }` |
| GET | `/api/games/:id/leaderboard` | owner, or a friend after playing | Ranked match percentages |
| GET | `/llm-status`, `*` `/llm/...` | anyone | Ollama status, and requests forwarded to Ollama |

The server validates everything: answers must be real options, friends can only guess the 5 bonus questions, each
friend plays once, and answers stay secret until you've played. Errors come back as `{ "error": "..." }` with a
proper status code (400, 401, 403, 404, 409).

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
| The AI guessing your 5 bonus answers | `POST /api/chat` with a schema that only allows each question's options |
| Compatibility verdict for each player | `POST /api/chat` with a `{headline, text}` schema |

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

**How it connects:** the browser calls `/llm/...` on the Express backend, which forwards it to Ollama, so there are
no CORS issues. Ollama is only reachable from the computer running it. Friends playing on other devices get verdicts from the
built-in engine. The AI's own answers and verdict are made once, on your computer, when you finish your questions.

### Optional: Firebase instead of the Express database

The Express backend is the default. If you'd rather host the data in Firebase (e.g. to deploy the website as static
files), the app also supports Firestore. Express is still used for Ollama.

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
- Anyone with the link can see your name and personality profile.
- **Your answers are hidden** from a friend until they've submitted their guesses. Each friend gets exactly one try, and
  afterwards they can only add their AI verdict, not change their answers.
- Only you can change your answers or delete the game.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Express API + website, with auto-reload |
| `npm start` | Production: API + built website on one port |
| `npm test` | Unit tests plus REST API tests |
| `npm run build` | Typecheck and production build in `dist/` |
