# FlowShift API Guide

Base URL: `https://flowshift.cdlav.us` (or `http://localhost:8080` locally).

Data endpoints are prefixed `/api` and authenticated with an `X-API-Key` header, obtained from `POST /api/users` and never shown again after rotation.

All request/response bodies are JSON unless noted. Errors are `{ "error": "..." }` with a `4xx`/`5xx` status.

---

## Table of contents

- [Users](#users)
- [Runs](#runs)
- [Chat](#chat)
- [Google Drive OAuth](#google-drive-oauth)
- [Slack](#slack)
- [Health](#health)
- [Internal](#internal)
- [Rate limits](#rate-limits)

---

## Users

### `POST /api/users` — register

| Field | Type | Required | Notes |
|---|---|---|---|
| `email` | string | ✓ | Must contain `@`. Lowercased + trimmed server-side. |
| `name` | string | | Max 200 chars. Omit for no display name (`null`). |

**Minimal (no optional fields):**
```bash
curl -X POST https://flowshift.cdlav.us/api/users \
  -H 'Content-Type: application/json' \
  -d '{"email": "you@example.com"}'
```
```json
{ "id": "...", "email": "you@example.com", "name": null, "api_key": "..." }
```

**With optional `name`:**
```bash
curl -X POST https://flowshift.cdlav.us/api/users \
  -H 'Content-Type: application/json' \
  -d '{"email": "you@example.com", "name": "Corey"}'
```
```json
{ "id": "...", "email": "you@example.com", "name": "Corey", "api_key": "..." }
```

`409` if the email is already registered. **Save `api_key` — it's shown once.**

---

### `GET /api/users/me` — identify by API key

No body, no optional params. Resolves the caller from `X-API-Key` alone — useful when you only have the key, not the user ID.

```bash
curl https://flowshift.cdlav.us/api/users/me \
  -H 'X-API-Key: <key>'
```
```json
{ "id": "...", "email": "you@example.com", "name": "Corey", "gdrive_folder_id": null, "gdrive_folder_url": null, "created_at": "..." }
```

---

### `GET /api/users/:id` — get profile

```bash
curl https://flowshift.cdlav.us/api/users/<id> \
  -H 'X-API-Key: <key>'
```
`403` if `<id>` doesn't match the caller's own ID (the key only ever authorizes its own user).

---

### `GET /api/users/:id/runs` — list a user's runs

| Query param | Type | Default | Max | Notes |
|---|---|---|---|---|
| `limit` | number | `50` | `500` | Clamped into range; non-numeric falls back to default. |
| `offset` | number | `0` | — | Clamped to ≥ 0. |

**No optional params (defaults):**
```bash
curl https://flowshift.cdlav.us/api/users/<id>/runs \
  -H 'X-API-Key: <key>'
```

**With `limit` and `offset` (pagination, page 2 of 10):**
```bash
curl 'https://flowshift.cdlav.us/api/users/<id>/runs?limit=10&offset=10' \
  -H 'X-API-Key: <key>'
```
```json
{ "runs": [ { "id": "...", "source": "n8n", "destination": "Make", "status": "completed", "..." : "..." } ], "limit": 10, "offset": 10 }
```

Returns lightweight summaries only (no `playbook_text` / `import_file_content`) — use `GET /api/runs/:id` for full results.

---

### `POST /api/users/recover` — request an API-key recovery email

| Field | Type | Required |
|---|---|---|
| `email` | string | ✓ |

No optional fields. Always `200` with a neutral message, regardless of whether the email exists (prevents enumeration).

```bash
curl -X POST https://flowshift.cdlav.us/api/users/recover \
  -H 'Content-Type: application/json' \
  -d '{"email": "you@example.com"}'
```
```json
{ "message": "If that email is registered, a recovery link has been sent." }
```

Rate-limited to 5 requests / 15 min per IP.

---

### `POST /api/users/recover/:token` — redeem recovery token

No body. `:token` comes from the emailed link (`<app>/recover?token=...`). Single-use, expires in 15 minutes.

```bash
curl -X POST https://flowshift.cdlav.us/api/users/recover/<token>
```
```json
{ "api_key": "<new key>", "id": "...", "email": "...", "name": "..." }
```
`400` if invalid, already used, or expired. Rotates the API key — the old one stops working immediately.

---

### `POST /api/users/login` — request a magic sign-in link

Same shape as `/recover`, but doesn't rotate the key — just returns the existing one on redemption.

```bash
curl -X POST https://flowshift.cdlav.us/api/users/login \
  -H 'Content-Type: application/json' \
  -d '{"email": "you@example.com"}'
```

---

### `POST /api/users/login/:token` — redeem sign-in token

```bash
curl -X POST https://flowshift.cdlav.us/api/users/login/<token>
```
```json
{ "api_key": "<existing key>", "id": "...", "email": "...", "name": "..." }
```

---

## Runs

### `POST /api/runs` — create a migration or build-guide run

| Field | Type | Required | Notes |
|---|---|---|---|
| `destination` | string | ✓ | One of the [valid platforms](#valid-platforms). |
| `source` | string | | **Omit for Build Guide mode** (no source = build from scratch in `destination`). |
| `description` | string | one of † | Plain-text/markdown description of the workflow. |
| `fileContent` | string | one of † | Full text of the source file (workflow JSON or `.py`/`.js`/`.ts`). |
| `fileName` | string | | Only meaningful with `fileContent` — names the Drive upload. Ignored otherwise. |

† At least one of `description` / `fileContent` is required; you can send both.

Validation: `source` can't equal `destination`; `source` and `destination` can't both be code languages (Python/JavaScript/TypeScript).

**1. Minimal — Build Guide mode (no `source`, description only):**
```bash
curl -X POST https://flowshift.cdlav.us/api/runs \
  -H 'X-API-Key: <key>' \
  -H 'Content-Type: application/json' \
  -d '{
    "destination": "n8n",
    "description": "A workflow that watches a Gmail inbox for invoices and files them in Drive."
  }'
```

**2. Migration — with `source` (description-driven):**
```bash
curl -X POST https://flowshift.cdlav.us/api/runs \
  -H 'X-API-Key: <key>' \
  -H 'Content-Type: application/json' \
  -d '{
    "source": "Zapier",
    "destination": "Make",
    "description": "Zap: new Typeform response -> create HubSpot contact -> Slack notify."
  }'
```

**3. File-driven, with `fileName` (workflow JSON export):**
```bash
curl -X POST https://flowshift.cdlav.us/api/runs \
  -H 'X-API-Key: <key>' \
  -H 'Content-Type: application/json' \
  -d "{
    \"source\": \"n8n\",
    \"destination\": \"Make\",
    \"fileContent\": $(jq -Rs . < workflow.json),
    \"fileName\": \"workflow.json\"
  }"
```

**4. Code → iPaaS (source is a code language, no `fileName` given):**
```bash
curl -X POST https://flowshift.cdlav.us/api/runs \
  -H 'X-API-Key: <key>' \
  -H 'Content-Type: application/json' \
  -d "{
    \"source\": \"Python\",
    \"destination\": \"n8n\",
    \"fileContent\": $(jq -Rs . < sync_script.py)
  }"
```

**5. Both `description` and `fileContent` together (extra context alongside a file):**
```bash
curl -X POST https://flowshift.cdlav.us/api/runs \
  -H 'X-API-Key: <key>' \
  -H 'Content-Type: application/json' \
  -d "{
    \"destination\": \"Workato\",
    \"description\": \"This Zap also retries 3x on HubSpot 429s — please preserve that.\",
    \"fileContent\": $(jq -Rs . < zap_export.json),
    \"fileName\": \"zap_export.json\"
  }"
```

All variants respond `202 Accepted` immediately:
```json
{ "id": "<run-id>", "status": "pending", "source": "n8n", "destination": "Make", "...": "..." }
```
Poll `GET /api/runs/:id` until `status` is `completed` or `failed` (typically 30–60s). Rate-limited to `MAX_RUNS_PER_HOUR` (default 20) per API key.

#### Valid platforms

`n8n` · `Make` · `Zapier` · `Tray` · `Boomi` · `Workato` · `Celigo` · `Power Automate` · `Python` · `JavaScript` · `TypeScript`

---

### `GET /api/runs/:id` — fetch a run

No optional params.

```bash
curl https://flowshift.cdlav.us/api/runs/<id> \
  -H 'X-API-Key: <key>'
```
```json
{
  "id": "...", "source": "n8n", "destination": "Make",
  "status": "completed",
  "playbook_text": "# Migration Playbook\n...",
  "import_file_content": "{ ... }",
  "import_file_name": "flowshift_n8n_to_make.json",
  "import_file_extension": "json",
  "has_import_file": true,
  "gdrive_run_folder_url": "https://drive.google.com/...",
  "error_message": null,
  "created_at": "...", "completed_at": "..."
}
```
`404` if the run doesn't exist or belongs to another user.

---

### `POST /api/runs/:id/email` — email the completed playbook

No body, no optional fields. Requires the run to be `completed`.

```bash
curl -X POST https://flowshift.cdlav.us/api/runs/<id>/email \
  -H 'X-API-Key: <key>'
```
```json
{ "message": "Playbook emailed to you@example.com" }
```
`400` if the run hasn't finished yet; `404` if not found/not yours.

---

## Chat

### `POST /api/chat` — ask the embedded assistant

| Field | Type | Required | Notes |
|---|---|---|---|
| `messages` | array | ✓ | Anthropic `MessageParam[]` — `[{ "role": "user", "content": "..." }, ...]`. Only the last 20 are sent to Claude. |
| `timezone` | string | | IANA tz (e.g. `America/New_York`). When given, the assistant reports dates/times in both UTC and this local zone. |

**Minimal (no `timezone` — assistant reports UTC only):**
```bash
curl -X POST https://flowshift.cdlav.us/api/chat \
  -H 'X-API-Key: <key>' \
  -H 'Content-Type: application/json' \
  -d '{
    "messages": [{ "role": "user", "content": "What'"'"'s the status of my last run?" }]
  }'
```

**With optional `timezone`:**
```bash
curl -X POST https://flowshift.cdlav.us/api/chat \
  -H 'X-API-Key: <key>' \
  -H 'Content-Type: application/json' \
  -d '{
    "messages": [{ "role": "user", "content": "When did my last run finish?" }],
    "timezone": "America/New_York"
  }'
```
```json
{ "message": "Your last run finished on Dec 3, 2026 at 7:30 PM UTC / 2:30 PM EST." }
```

The assistant can call internal tools (`list_runs` with optional `limit` 1–25 default 10 and optional `status` filter; `get_run_detail` by `run_id`) to answer questions about your run history — these are invoked by Claude, not by the caller. Rate-limited to 60 requests/hour per API key.

---

## Google Drive OAuth

Browser flow, not called directly by API consumers.

```
GET /auth/google            → redirects to Google's consent screen
GET /auth/google/callback   → exchanges the code, stores the refresh token
```
Visit `/auth/google` once in a browser; the refresh token persists in the DB and is reused on every subsequent run. `503` if `GOOGLE_OAUTH_CLIENT_ID`/`_SECRET` aren't configured.

---

## Slack

Webhook receivers called by Slack's infrastructure (signed with `X-Slack-Signature`), not meant for direct API use. See [SLACK_SETUP.md](./SLACK_SETUP.md).

```
POST /slack/commands       — /flowshift slash command (help | register | forgot | link <key> | unlink | list | status <run-id> | new)
POST /slack/interactions   — modal submissions (registration, new-run form)
```
`503` if `SLACK_BOT_TOKEN`/`SLACK_SIGNING_SECRET` aren't configured.

---

## Health

```bash
curl https://flowshift.cdlav.us/health
```
```json
{ "status": "ok", "service": "flowshift-api", "timestamp": "...", "model": "claude-opus-4-8" }
```

---

## Internal

### `POST /internal/model-check`

Manually triggers the weekly Claude-model-availability check. Disabled (`401`) unless `MODEL_CHECK_SECRET` is set on the server.

| Header | Required |
|---|---|
| `X-Internal-Secret` | ✓ — must equal `MODEL_CHECK_SECRET` |

```bash
curl -X POST https://flowshift.cdlav.us/internal/model-check \
  -H 'X-Internal-Secret: <MODEL_CHECK_SECRET>'
```
```json
{ "ok": true, "message": "Model check triggered" }
```
Fire-and-forget — responds immediately, check runs in the background.

---

## Rate limits

| Endpoint | Limit | Keyed by |
|---|---|---|
| `POST /api/runs` | `MAX_RUNS_PER_HOUR` (default 20) / hr | `X-API-Key`, else IP |
| `POST /api/chat` | 60 / hr | `X-API-Key`, else IP |
| `POST /api/users` | 10 / hr | IP |
| `POST /api/users/recover` | 5 / 15 min | IP |
| `POST /api/users/login` | 5 / 15 min | IP |
| `POST /internal/model-check` | 10 / hr | IP (plus the secret check above) |

All return `429` with `{ "error": "Too many requests — please slow down." }` (or a recovery/login-specific message) on breach.
