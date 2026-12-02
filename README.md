<div align="center">

# The New Me

**Turn the life you want into the work you do today.**

A local-first desktop planner for goals, daily execution, habits, time, money, and AI coaching.

[![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)](https://tauri.app)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=111111)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![SQLite](https://img.shields.io/badge/SQLite-local--first-003B57?logo=sqlite&logoColor=white)](https://www.sqlite.org)
[![AI SDK](https://img.shields.io/badge/Vercel_AI_SDK-multi--provider-000000)](https://sdk.vercel.ai)

</div>

![The New Me — Today dashboard](docs/screenshots/today.png)

The New Me is a **life-change system**, not another task list. It connects the life you are working toward with the next deliberate action: goals become scheduled work, daily non-negotiables become streaks, tracked time and spending show what is actually happening, and an AI coach helps you adjust without losing momentum.

Everything is stored locally. There is no account to create and no cloud workspace to sync. You choose which AI provider to connect, and only the requests you send leave your machine.

## Download

Get the latest installers from **[GitHub Releases](https://github.com/m2wlabs/The-New-Me/releases/latest)**.

| Platform | Packages |
| --- | --- |
| Windows 10/11 (x64) | `.exe` installer or `.msi` |
| macOS (Apple Silicon and Intel) | `.dmg` |
| Linux (x64 and ARM64) | `.AppImage`, `.deb`, or `.rpm` |

The v0.1.0 builds are unsigned. On Windows, choose **More info → Run anyway** if SmartScreen appears. On macOS, right-click the app and choose **Open**, or allow it in **System Settings → Privacy & Security**. There is no auto-updater yet.

---

## Why The New Me

Most planners help you collect tasks. The New Me helps you **become consistent**.

- **Long-term direction, daily execution.** Goals have horizons and deadlines; tasks belong to today.
- **Consistency you can see.** A 52-week routines heatmap, current and best streaks, and 30-day completion make showing up measurable.
- **A complete picture.** Tasks, time entries, money, habits, and weekly reports live in one workspace instead of five disconnected apps.
- **A coach with context.** The AI reads the same goals, tasks, routines, time, and spending you do — then proposes concrete changes as one-click cards.
- **Private by default.** Your planner database stays on your computer, and API keys are encrypted separately from your data.

## Features

### Plan from the life you want

Set goals across a month, week, or year, attach them to themes, and break them into tasks. Today shows what matters now, flags overdue work, and lets you reschedule in one click. Tomorrow, week, month, and year views keep the longer arc visible.

### Build daily non-negotiables

Routines are the habits that compound. The New Me gives them a dedicated home:

- 52-week GitHub-style heatmap with month labels and five intensity levels
- Monthly calendar view and per-habit history
- Current streak, best streak, and 30-day consistency
- Retroactive check-ins for any past day
- Voice notes attached to calendar days
- Add, edit, reorder, archive, and permanently delete habits

### Track time without friction

Start a timer directly from a task. Entries roll into today's overview and weekly reports, so you can see the difference between a busy day and a day that moved the right work forward.

### Understand your money

A simple ledger for income and spending, linked to goals and tasks where useful. Reports combine cashflow, completion, and routine consistency so the week is evaluated as a whole.

### AI coaching grounded in your workspace

Open **AI Coach** from the sidebar or press `Ctrl+K`. The coach can:

- prioritize today's work and reschedule overdue tasks
- break a goal into concrete tasks
- audit tracked time, completion, and spending
- review habit consistency and propose a smaller reset

Replies stream as clean Markdown. Proposed changes appear as explicit action cards — **New task**, **Reschedule**, **Complete**, **New goal**, **Money**, **Theme**, or **Non-negotiable** — and are only applied when you click **Apply**. The coach cannot delete records or run arbitrary database operations.

![The New Me — AI Coach with workspace context](docs/screenshots/ai-coach.png)

### Voice in and out

- **Text to speech:** Microsoft Edge neural voices by default, plus browser speech, OpenAI, Gemini, and OpenAI-compatible providers.
- **Speech to text:** browser recognition or OpenAI/OpenAI-compatible transcription.
- Auto-speak replies, auto-send after voice input, and a visible Voice Mode state.
- Edge playback is chunked by sentence so the first words start quickly while the next chunk synthesizes.

### Local-first data and backups

- SQLite database with WAL mode and versioned migrations
- Automatic weekend snapshots, optional AES-256-GCM encryption, and safe restore
- AI credentials stored in a separate encrypted file, never inside database backups
- Full JSON export available from Settings

## Screenshots

| Goals | Routines |
| --- | --- |
| [![Goals](docs/screenshots/goals.png)](docs/screenshots/goals.png) | [![Routines](docs/screenshots/routines.png)](docs/screenshots/routines.png) |

The remaining screenshots live in [`docs/screenshots/`](docs/screenshots). All screenshots use seeded demo data.

## Tech stack

| Layer | Choice |
| --- | --- |
| Desktop shell | Tauri 2 (Rust) |
| UI | React 19, TypeScript, Vite, TanStack Router and Query |
| Data | SQLite via `rusqlite`, WAL mode, versioned migrations |
| AI | Vercel AI SDK with Anthropic, OpenAI, Google Gemini, and OpenAI-compatible transports |
| Speech | Microsoft Edge neural TTS, browser speech APIs, OpenAI/Gemini-compatible TTS and STT |
| Styling | Custom design system and responsive CSS |

## Getting started

### Prerequisites

- [Bun](https://bun.sh) 1.2+
- [Rust](https://www.rust-lang.org/tools/install) (stable)
- The [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform
  - Windows: WebView2 and the Microsoft C++ build tools
  - macOS: Xcode command-line tools
  - Linux: WebKitGTK and the usual Tauri system packages

### Run the desktop app

```bash
bun install
bun run tauri dev
```

### Run the browser preview

```bash
bun run dev
```

The browser preview uses a local fallback store with demo data so you can explore the interface without the desktop shell. Native backups, encrypted AI credentials, and Edge neural speech require the Tauri app.

### Package

```bash
bun run tauri build
```

Installers are written to `src-tauri/target/release/bundle/` (Windows: `msi/` and `nsis/`).

### Checks

```bash
bun run typecheck
bun run build
cd src-tauri && cargo test
```

## Configure AI

1. Open **Settings → AI providers**.
2. Add a provider and paste its API key — or point a custom OpenAI-compatible provider at a local server.
3. Verify the connection. Models are discovered from the provider's live `/models` endpoint, not hardcoded.
4. Pick a model and start a conversation.

Supported providers include Anthropic, OpenAI, Google Gemini, xAI, DeepSeek, Mistral, Cohere, OpenRouter, Groq, Cerebras, Together AI, Fireworks, Ollama, LM Studio, and many more. No provider is pre-added and no key is bundled.

API keys are encrypted with AES-256-GCM in `ai-config.enc`, with a separate `ai-config.key`, beside the database rather than inside it. Database backups therefore never contain credentials.

## Where your data lives

| Data | Location |
| --- | --- |
| Planner database | `%APPDATA%\com.myplanner.app\MyPlanner\my-planner.db` on Windows; the equivalent app-data directory on macOS/Linux |
| AI and voice config | `ai-config.enc` + `ai-config.key` beside the database |
| Backups | The folder chosen in Settings or First Run |
| Managed snapshots | `my-planner-YYYYMMDD-HHMMSS.db` or `.enc` |

Automatic backups run at most once per weekend. The last `N` snapshots (default 30) are kept; `pre-restore-*.db` safety copies and unrelated files are never pruned.

## Project structure

```text
src/
  App.tsx                  routes, AI drawer provider, weekly review
  components/
    ui.tsx                 shell, top bar, task rows, modals, shared primitives
    AiFloatingIsland.tsx   floating AI composer
    AiWidgets.tsx          provider manager, voice settings, usage
  pages/
    planning.tsx           Today, Goals, Tomorrow/Week/Month/Year, Themes
    routines.tsx           heatmap, calendar, habit manager, day inspector
    money.tsx              ledger and reports
    ai.tsx                 AI Coach page, Markdown rendering, action cards
    setup.tsx              first run and settings
  lib/
    api.ts                 typed Tauri commands and shared types
    aiEngine.ts            provider transports, model discovery, streaming
    aiParser.ts            reply/action parsing
    voiceEngine.ts         TTS/STT routing and chunked playback
    hooks.ts               TanStack Query hooks and optimistic updates
    browserFallback.ts     browser-preview store with command parity
src-tauri/src/
  db.rs                    schema migrations, CRUD, planner context
  backup.rs                WAL-safe snapshots, encryption, restore
  ai_store.rs              encrypted AI config, turns, usage, action execution
  edge_tts.rs              Microsoft Edge neural speech
```

## Design principles

- **Consistency over intensity.** Small actions, repeated, beat heroic weeks.
- **Show the real picture.** Tracked time and spending are part of the plan, not a separate ritual.
- **Action, not just insight.** AI suggestions become editable planner objects, never silent changes.
- **Local-first.** Your data is yours, on your machine, in a format you can export.

---

Built for the version of you that is still becoming.
