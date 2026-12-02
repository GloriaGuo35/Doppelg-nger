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

No API key is needed. AI runs through the **Ollama API** on your own machine (localhost). If Ollama isn't running, the
app uses a built-in personality engine instead.

## How scoring works

- **Match %** = bonus answers matched ÷ 5, for friends and the AI alike. It's an exact count.
- **Compatibility verdict:** a headline and a couple of sentences written by the AI (Ollama). Without Ollama, the
  built-in engine writes it.
- **The AI's guesses:** made from your profile and main answers. With Ollama, the reply is limited by a JSON schema to
  the real options for each question.

## Project layout

| What | Where |
|---|---|
| Question bank (20 core + 5 bonus, all multiple choice) | `src/core/questions.ts` |
| Match scoring | `src/core/scoring.ts` |
| Built-in engine (profile, AI guesses, verdicts) | `src/core/engine.ts` |
| Ollama client and the AI functions | `src/lib/localAI.ts`, `src/lib/brain.ts` |
| Storage: Firebase Firestore, or browser storage | `src/lib/store.ts`, `firebase.ts`, `local.ts` |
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

**How it connects:** the browser calls `/llm/...` on the Vite dev server, which proxies it to Ollama, so there are no
CORS issues. Ollama is only reachable from the computer running it. Friends playing on other devices get verdicts from the
built-in engine. The AI's own answers and verdict are made once, on your computer, when you finish your questions.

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
- Anyone with the link can see your name and personality profile.
- **Your answers are hidden** from a friend until they've submitted their guesses. Each friend gets exactly one try, and
  afterwards they can only add their AI verdict, not change their answers.
- Only you can change your answers or delete the game.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with the local AI proxy |
| `npm test` | Unit tests (questions, scoring, engine, Ollama response parsing) |
| `npm run build` | Typecheck and production build in `dist/` |
| `npm run preview` | Serve the production build locally (the local AI proxy works here too) |
