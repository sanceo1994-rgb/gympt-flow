# Working agreement for AI coding agents (Codex, Claude Code, etc.)

**Read `docs/START_HERE.md` first**: which site, branch and database is test and
which is real, the release path, and the current state, on one page.

This project is worked on by switching between multiple AI coding tools (e.g. Codex
and Claude Code) in the same local folder. Follow these rules so that switching
tools mid-task never causes lost work, confusion, or database drift.

## 1. Commit early, commit often

- Commit as soon as a coherent unit of work is done (one fix, one feature slice) —
  do not wait until the entire task is finished.
- Commits are local and instant: they do not depend on network access or on how
  much of your token/usage budget is left. They are the actual protection against
  a session cutting off mid-task, not pushing.
- Use small, descriptive commits over one giant commit at the end.

## 2. Always check state at the start of a session

- Before starting new work, run `git status` and `git diff` to see whether the
  previous session (whichever tool ran it) left uncommitted changes.
- Treat uncommitted changes as in-progress work, not garbage: read them, figure out
  whether they were a deliberate edit or a partial/interrupted change, and decide
  whether to finish, commit, or fix them before starting something new.
- Do not discard or overwrite uncommitted changes without understanding what they
  are first.

## 3. Database schema changes go through migrations only

- Read `docs/DATABASE_WORKFLOW.md` before any database schema or seed change.
- All Supabase schema changes (tables, columns, RLS policies, functions, triggers)
  must be created with `npm run db:new -- <name>` and applied with
  `npm run db:push`. Do not invoke raw `supabase db push` because the npm command
  performs project, history, and dry-run checks first.
- Never run schema-changing SQL directly in the Supabase Studio SQL Editor. Doing
  so changes the live database but does not record anything in the CLI's
  migration history table, which causes the next `db push` (from either tool) to
  fail with "already exists" errors or, worse, silently diverge from what the
  migration files describe.
- Never run `migration repair` merely because a table exists. First verify every
  statement in that migration, including RLS, functions, triggers, constraints,
  grants, and seed data. Partially applied versions must not be marked applied.
- Before and after database work, run `npm run db:status`.

## Local ports

- Two named sites (see `docs/ENVIRONMENTS.md`):
  - **테스트 사이트**: `npm run test-site` (or `npm run dev`) in `C:\dev\gympt-flow`,
    localhost:8080, dev database. Build and test everything here.
  - **실서비스 확인 사이트**: `npm run live-site` in `C:\dev\gympt-live-test`,
    localhost:8081, prod database (real data). Final check only.
- Both ports are registered as login redirect URLs, so do not change them or let
  Vite pick another port.

## 4. Handoff between AI tools

- Read `docs/AI_HANDOFF.md` at the start of every session.
- Update it before switching tools if work is incomplete, the DB state changed,
  or another agent needs a non-obvious next step.
- Never commit `supabase/.temp/`, `.claude/settings.local.json`, `.env`, tokens,
  database passwords, or generated credentials.

## 5. Pushing to GitHub

- Pushing to the remote (`git push`) is for backup/visibility/PRs, not for
  continuity between tool sessions — the working tree itself is shared on disk.
  Still, push regularly so work isn't only sitting locally.
