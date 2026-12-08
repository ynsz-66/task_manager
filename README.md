# Task Manager

> A web todo list that an AI can drive through an **MCP** server.

![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Express](https://img.shields.io/badge/Express_5-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?logo=mongodb&logoColor=white)
![Python](https://img.shields.io/badge/Python_3.12-3776AB?logo=python&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-Streamable_HTTP-D97757)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

## About

A task manager with categories, nested subtasks and drag and drop. Alongside the website, an
**MCP server** lets an AI (Claude, or a local model) list, create, update and delete tasks.

```mermaid
flowchart LR
    B["Browser"] --> F["React app"]
    F -- "/api" --> API["Express API"]
    AI["Claude / local AI"] -- "MCP" --> MCP["MCP server (Python)"]
    MCP -- "HTTP" --> API
    API --> DB[("MongoDB")]
    API -- "due tasks" --> N["ntfy"]
    N -- "push" --> P["Phone"]
```

The website and the MCP server both go through the Express API; only the API talks to MongoDB.
The website requires logging in (single account, no sign-up); the MCP server authenticates with a Bearer token (`API_TOKEN`).

## Stack

| Part | Tech |
|---|---|
| **Front end** | React 19, TypeScript, Vite, `@dnd-kit/core`, axios |
| **Back end** | Node.js, Express 5, Mongoose, TypeScript (run directly by Node, no build step) |
| **Database** | MongoDB |
| **MCP server** | Python 3.12, `uv`, `mcp` SDK (FastMCP), httpx, Streamable HTTP transport |
| **Tests** | Postman CLI (API + MCP collections), Vitest, Testing Library |

## Features

- Custom categories: create, rename, reorder by drag and drop
- **Subtasks of unlimited depth**: nest a task by dropping it on another one, move whole subtrees
- Reorder tasks within a list or across columns
- Checking a task checks its whole subtree; a `Done` column collects finished tasks
- Due dates, with a push notification on your phone when a task is due ([ntfy](#reminders-ntfy))
- Color flags on tasks (yellow, blue, red, green, purple)
- Keyboard first: Vim-style navigation, `⌘K` command palette, press `?` for every shortcut
- Focus mode (`f`): one category full width; otherwise 3 columns in view, the rest scroll sideways
- Light / dark theme, mobile friendly

### MCP tools

| Tool | Purpose |
|---|---|
| `get_tasks` | List tasks |
| `create_task` | Create a task or a subtask, with an optional due date and flag |
| `update_task` | Rename, check, flag, change category, move, reorder |
| `delete_task` | Delete a task and its subtasks |
| `get_categories` / `update_category` | List, rename, reorder categories |
| `get_category_task` / `delete_category_task` | A category's tasks, clear a category |
| `get_stats` | Completion stats over the last days |

## Project structure

```
task_manager/
├── frontend/   # React app (Vite)
├── backend/    # Express + Mongoose API
├── mcp/        # Python MCP server (uv)
├── postman/    # API and MCP test collections
└── scripts/    # account scripts (create-user, delete-user) and test-api.sh
```

## Quick start (Docker)

Requires Docker. Everything runs in containers: MongoDB, the API, the MCP server, ntfy and the front end (served by Caddy).

```bash
cp .env.example .env    # fill in the secrets, each one has its generate command
make up                 # docker compose up -d --build
```

Create your account (no sign-up page): open `mongosh` in the database container,

```bash
docker compose exec -it mongo mongosh task_manager
```

then paste this (the password is prompted, use 12+ characters):

```js
const crypto = require("crypto"), pw = passwordPrompt(), salt = crypto.randomBytes(16)
db.users.updateOne({ username: "admin" }, { $set: {
  passwordHash: salt.toString("hex") + ":" + crypto.scryptSync(pw, salt, 64).toString("hex"),
  failedAttempts: 0, lockedUntil: null } }, { upsert: true })
```

Run it again to reset the password or unlock the account.

| URL | What |
|---|---|
| `http://localhost` | The website (`/api` and `/mcp` are routed by Caddy) |
| `http://localhost/mcp` | MCP server |
| `http://<your-ip>:8080` | ntfy, for your phone |

- Log in on `http://localhost` with Chrome or Firefox: session cookies are `Secure`, so it doesn't work from another device over plain HTTP.
- Plain HTTP only. To serve a domain over HTTPS, replace `:80` with the domain in `frontend/Caddyfile` and publish port 443.
- `make logs`, `make ps`, `make down`.

Connect Claude Code to the MCP server:

```bash
claude mcp add --transport http tasks http://localhost/mcp --header "Authorization: Bearer <MCP_TOKEN>"
```

## Reminders (ntfy)

[ntfy](https://github.com/binwiederhier/ntfy) is a self-hosted push notification server. Every minute, the API sends one notification per task whose due date is reached; the ntfy app on your phone receives it.

The Docker stack runs ntfy with access closed to everyone except one admin account. Set it up in `.env`:

```bash
NTFY_TOPIC=reminders
NTFY_BASE_URL=http://192.168.1.10:8080   # your machine's IP: the URL your phone uses
NTFY_USER=admin
NTFY_PASSWORD_HASH='$2a$10$...'          # docker run --rm -it binwiederhier/ntfy user hash  (keep the single quotes)
NTFY_TOKEN=tk_...                        # docker run --rm binwiederhier/ntfy token generate
```

Then, on your phone:

1. Install the ntfy app ([Android](https://play.google.com/store/apps/details?id=io.heckel.ntfy), [iOS](https://apps.apple.com/app/ntfy/id1625396347)).
2. Add the server `NTFY_BASE_URL` and log in with `NTFY_USER` and the password you hashed.
3. Subscribe to `NTFY_TOPIC`.

The phone must reach your machine (same Wi-Fi, or a VPN like Tailscale). The API itself reaches ntfy inside Docker at `http://ntfy`, so `NTFY_URL` is only used by `make dev`.

## Deploy on Vercel

1. Fork the repo and import it in Vercel: `vercel.json` sets up the front end, the API and the MCP server.
2. Add a MongoDB Atlas database (`MONGODB_URI`), then set `API_TOKEN`, `AUTH_SECRET` and `MCP_TOKEN`. Don't set `API_URL`: Vercel injects it.
3. Deploy, then create your account on the production database:

```bash
MONGODB_URI="mongodb+srv://..." scripts/create-user.sh <username>
```

The login page is public, and 3 wrong passwords lock the account for 15 minutes: pick a username that's hard to guess (not `admin`). You can also add a Vercel Firewall rate limit on `/api/auth/login`.

### Reminders with Vercel

Vercel can't run ntfy or the every-minute check that sends the reminders. Run both on a machine that stays on 24/7 (a VPS or a computer at home), connected to the same database:

1. Clone the repo there and fill in `.env` (see [Reminders](#reminders-ntfy)), with `MONGODB_URI` set to the Atlas database and `NTFY_URL=http://localhost:8080`.
2. Start ntfy and the API:

```bash
docker compose up -d ntfy
cd backend && npm ci --omit=dev && npm start    # keep it running (systemd, pm2...)
```

The `NTFY_*` variables go in that machine's `.env`, not in the Vercel project: the API ignores them on Vercel.

Your phone must reach ntfy. Set `NTFY_BASE_URL` to the URL it uses:

- **Your own domain, over HTTPS**, behind a reverse proxy (Caddy or nginx, for example): over plain HTTP, your ntfy password would travel unencrypted. Add `NTFY_BEHIND_PROXY: "true"` to the `ntfy` service in `docker-compose.yml` ([ntfy docs](https://docs.ntfy.sh/config/)).
- **No domain:** [Tailscale](https://tailscale.com) on the machine and the phone, with `http://<tailscale-ip>:8080`.
- **Cloudflare Tunnel** (`cloudflared`) to port 8080: should work, not tested.

Only ntfy has to be reachable: keep port 3000 (the API) closed to the outside.

## Running it locally

### Requirements

- Node.js 24+
- Python 3.12+ and [`uv`](https://docs.astral.sh/uv/)
- MongoDB (local install, or Docker: `docker run -d -p 127.0.0.1:27017:27017 --name mongo mongo:8`)
- [`mongosh`](https://www.mongodb.com/docs/mongodb-shell/install/) (account scripts)
- Docker, for `make dev`

`make dev` does steps 1, 2 and 4 at once: it starts MongoDB and ntfy in Docker, then the back end, the front end and the MCP server (Ctrl+C stops them, `make dev-down` removes the containers).

### 0. Environment

One `.env` at the repo root, read by the back end, the account scripts and the MCP server:

```bash
cp .env.example .env    # then set MONGODB_URI, API_TOKEN and AUTH_SECRET (and the NTFY_* values for reminders)
openssl rand -base64 32 # a value for AUTH_SECRET (32+ characters)
```

### 1. Back end

```bash
cd backend
npm install
```

```bash
npm run dev    # http://localhost:3000/api
```

### 2. Front end

```bash
cd frontend
npm install
npm run dev    # http://localhost:5173
```

The Vite dev server proxies `/api` to the back end.

### 3. Create your account

There is no sign-up page: create the account directly in the database (password prompted, 12+ characters):

```bash
scripts/create-user.sh admin
```

- **Forgot the password?** Run the same command again to set a new one, or delete the account with `scripts/delete-user.sh admin` and create it again.
- 3 wrong passwords lock the account for 15 minutes; `create-user.sh` also unlocks it.
- Session cookies are `Secure`: on `http://localhost`, use Chrome or Firefox (Safari rejects them).
- On Vercel, run the scripts with `MONGODB_URI` pointing to the production database.

### 4. MCP server (optional)

```bash
cd mcp
uv run server.py    # http://127.0.0.1:8000/mcp
```

Connect Claude Code to it:

```bash
claude mcp add --transport http tasks http://127.0.0.1:8000/mcp --header "Authorization: Bearer <MCP_TOKEN>"
```

## Tests

With the back end running:

```bash
scripts/test-api.sh                  # Postman collections (API + MCP), needs the Postman CLI and mongosh
npm --prefix frontend test           # Vitest
npm --prefix backend test            # node:test (auth, logger)
(cd mcp && .venv/bin/python -m unittest)   # MCP client
npm --prefix backend run typecheck
```

Optional: `git config core.hooksPath .githooks` runs the relevant tests before each push.

## License

[MIT](LICENSE)
