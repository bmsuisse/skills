---
name: clockify
description: >
  Use when querying Clockify timesheets, workspaces, users, or projects, or
  logging/updating Jira-tagged time entries via the Clockify REST API. Not for
  Jira issue tracking itself.
---

# Clockify

## Setup

`CLOCKIFY_API_KEY` in `.env` (get it from Clockify → profile icon → Preferences
→ API — a personal key, not a per-workspace one). Every request:

```bash
source .env
curl -s -H "X-Api-Key: $CLOCKIFY_API_KEY" https://api.clockify.me/api/v1/...
```

## Who am I / which workspace

```bash
curl -s -H "X-Api-Key: $CLOCKIFY_API_KEY" https://api.clockify.me/api/v1/user
```

Returns `activeWorkspace` (the workspace id used in every other endpoint) and
`settings.timeZone` (e.g. `Europe/Zurich`) — use that offset, not UTC, when
the user gives a local time like "this morning" or "9-5".

## Find a project

```bash
curl -s -H "X-Api-Key: $CLOCKIFY_API_KEY" \
  "https://api.clockify.me/api/v1/workspaces/$WS/projects?name=<query>&page-size=50"
```

The `name` filter is a loose substring match — if nothing comes back, drop
the filter (`page-size=200`, no `name`) and scan the full list yourself.
Clockify project names don't reliably mirror Jira project/epic names (a
Jira epic called "OneSales" existed with no matching Clockify project at
all) — don't assume a 1:1 match, ask the user which project to use if it's
ambiguous or missing.

## Create a time entry

```bash
curl -s -X POST -H "X-Api-Key: $CLOCKIFY_API_KEY" -H "Content-Type: application/json" \
  -d '{"start":"2026-08-19T06:00:00Z","end":"2026-08-19T10:00:00Z","projectId":"<id>","description":"[BMSBIDWH-703]: OneSales","billable":true}' \
  "https://api.clockify.me/api/v1/workspaces/$WS/time-entries"
```

`start`/`end` are always UTC on the wire (`Z` suffix) regardless of the
workspace's local `timeZone` — convert the user's local time yourself before
sending, or entries land on the wrong hour/day.

**Always set `"billable": true`** — this workspace bills all tracked work by
default. Only omit/set `false` when the user explicitly says the work isn't
billable.

## Update a time entry

```bash
curl -s -X PUT -H "X-Api-Key: $CLOCKIFY_API_KEY" -H "Content-Type: application/json" \
  -d '{"start":"...","end":"...","projectId":"<id>","description":"...","billable":false}' \
  "https://api.clockify.me/api/v1/workspaces/$WS/time-entries/<entryId>"
```

`PUT` replaces the whole entry — always resend `start`/`end`/`projectId`,
not just the field you're changing. Include `"billable": true` in that
resend too, unless the entry is a deliberate exception.

## Description convention — always reference Jira

Every entry in this workspace follows `[JIRA-KEY]: Summary`, e.g.
`[BMSBIDWH-680]: CIP`. This is mandatory, not optional — never create or
update a Clockify time entry with a bare description. Always resolve a Jira
key first:

```bash
curl -s -u "$JIRA_EMAIL:$JIRA_API_TOKEN" "$JIRA_SITE/rest/api/3/issue/{key}"          # exact key known
curl -s -u "$JIRA_EMAIL:$JIRA_API_TOKEN" "$JIRA_SITE/rest/api/3/project/search?query=<name>"  # find it by name
```

then use `[KEY]: Title` as the description. If no matching Jira issue exists,
ask the user for the key rather than inventing one or leaving it off.

## Round times to the half hour

`start`/`end` must land on `:00` or `:30` only — never an arbitrary minute
like `08:22` or `13:47`. Round durations to the nearest 30min (minimum
30min) before converting to UTC and sending.

## Gotchas

- **Creating a project can 403 `Access Denied`** for a non-admin API key.
  Don't assume you can create one on demand; if no matching project exists,
  ask the user which existing project to file the entry under instead of
  guessing or silently picking one.
- Times are UTC on the wire — always convert from the workspace's local
  `timeZone`, both when reading a timesheet back and when creating entries.
