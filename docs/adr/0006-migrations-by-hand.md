# 0006: Migrations are applied by hand

**Status:** Accepted (December 2026)

## Context
- **The CLI's history is empty.** The project's migrations were always pasted into the SQL Editor, so the Supabase CLI's remote history table has no entries.
- **`supabase db push` would try to re-run everything.**
- **The CLI can't run on the owner's machine.** Windows Smart App Control blocks it.

## Decision
- **Migrations are numbered files**, and each one is safe to run twice.
- **The owner pastes each one into the SQL Editor**, then runs a check query to confirm it applied.
- **Never use `supabase db push`.**
- **Migrations run before the code that needs them is merged.**

## Consequences
- **No automatic record of what has been applied.** The live database itself is the record: confirm a migration by querying for what it added.
- **Possible follow-up:** fill in the CLI's history table with `supabase migration repair` so `db push` could be used safely. Only worth doing once there is a staging database.
