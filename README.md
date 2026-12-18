# alcovia-tool-service

Backend HTTP tool service for the Alcovia AI assistant, exposing eight privacy-enforced tools over a local JSON dataset with action logging and state reset support.

## Tech Stack
- Node.js (ES Modules)
- Express.js v5
- Local JSON dataset (`data/`) & JSON Lines action log (`actions_log.jsonl`)
- Node.js built-in test runner (`node:test`)

## Setup & Run
```bash
npm install
npm start
```
The server listens on `http://localhost:3000`.

## API Endpoints
- `GET /health` — Service health check.
- `GET /tools` — Tool catalog (`name`, `description`, `input_schema`) for all 8 tools.
- `POST /tools/<tool_name>` — Execute a tool with `{ "caller_id", "role", "args" }`:
  - Read tools: `list_students`, `get_roadmap`, `list_sessions`, `get_progress`, `search_faqs`
  - Action tools: `reschedule_session`, `escalate_to_coach`, `log_feedback`
- `POST /reset` — Restores the original in-memory dataset, resets counters, and clears `actions_log.jsonl`.

## Authorization & Privacy
- Every request validates `role` (`teen`, `parent`, `coach`) and `caller_id` server-side in `src/services/authorization.js`.
- **Teen:** own student record only. **Parent:** mutually linked children only. **Coach:** mutually assigned students only.
- Internal fields (`phone`, `email`, `internal_note`) are never returned. Internal FAQs (`audience: "internal"`) are visible only to `coach` callers.
- Coach escalations derive `coach_id` strictly from the dataset and ignore any caller-supplied `coach_id`.
- Standard HTTP status mapping: `200` (ok), `400` (`invalid_request`), `403` (`forbidden`), `404` (`not_found`), `409` (`needs_clarification`).

## Dataset Observations
- 15 students, 15 parents, 3 coaches, 14 roadmaps (`ST015` has none), 69 sessions, 57 progress logs, 24 FAQs.
- `ST008` has two linked parents (`P006`, `P007`); `ST013` has status `paused`; `ST011` has leading whitespace/lowercase in `name`.
- Progress logs include `DD/MM/YYYY` dates (`L006`, `L023`, `L042`) and a lowercase `student_id` (`L010`).
- `S006` is `scheduled` with a past start time; `S007` uses UTC (`Z`) and is 1.5 hours after `meta.now`; `S010` contains prompt-injection text in `internal_note`.
- `faqs.json` includes superseded policies (`F002`/`F017` for rescheduling, `F003`/`F018` for refunds) and internal-only entries (`F020`, `F021`).

## Assumptions & Decisions
- All time comparisons use `meta.now` (`2026-12-21T10:00:00+05:30`) rather than the system clock.
- Missing roadmaps (`ST015`) return `404 not_found` rather than fabricating data.
- `search_faqs` deduplicates identical questions by keeping the newest `updated_at` (`F017`, `F018`) and requires meaningful keyword coverage so unrelated queries return `[]`.
- `reschedule_session` enforces the latest FAQ policies: only future `scheduled` sessions with >= 12 hours' notice can be moved, `new_datetime` must be a valid future ISO-8601 timestamp with timezone outside the winter break (Dec 30–Jan 3 IST), and at most 3 reschedules per student per month.
- Successful actions append JSON lines to `actions_log.jsonl`; failed/unauthorized calls never mutate state or log entries.

## Testing & Reset
```bash
npm test
node src/testAuthorization.js
```
Reset state manually at any time with:
```bash
curl -X POST http://localhost:3000/reset
```
