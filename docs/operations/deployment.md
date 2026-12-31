# Deployment

Vtopia deploys in three separate ways, and only the website is automatic.

| What | How | Who |
|---|---|---|
| Website | Merging a PR to `main` → Vercel builds and goes live in about a minute | automatic |
| Database migrations | Paste the SQL file into **Supabase Dashboard → SQL Editor → Run** | owner, by hand |
| Edge functions | `supabase functions deploy <name>` | owner, by hand |

Production changes need the owner's explicit OK: merges, migrations, function deploys and secrets.

## Releasing a change

1. The PR is green: lint, unit tests and the build all pass.
2. **Migrations go first.** If the PR adds a migration, run it in the SQL Editor *before* merging, so the new code never runs against an old database. New migrations are written to be safe to re-run, but older ones aren't, and `001_initial_schema.sql` drops every table: never re-run a file without reading it first (see [ADR 0006](../adr/0006-migrations-by-hand.md)).
3. **Then edge functions.** Deploy any function the PR changed (see [../edge-functions.md](../edge-functions.md#deploying)).
4. **Merge.** Vercel deploys the website.
5. **Check it:**
   - Open the changed page on vtopia.world, on a phone and on a computer.
   - Check that Sentry shows no new errors.
6. **Record it:** move the item to Done in TODO.md and add it to CHANGELOG.md. This normally happens inside the PR itself.

## Checking a migration ran

Run a quick query in the SQL Editor that proves the change is there. For example:

```sql
select column_name from information_schema.columns
where table_name = 'experience_menus';
```

You can also check through the public REST API with the anon key, for data the public is allowed to read.

## Never

- **Never run `supabase db push`.** The project's remote migration history is empty, so it would try to re-run all 40-plus migrations.
- **Never commit secrets.** Keys go in Vercel's environment settings (public `VITE_` values) or in Supabase function secrets (server values).
- **Never edit a migration that has already been applied.** Add a new one.

## Rolling back

| What broke | How to undo it |
|---|---|
| Website | Vercel → Deployments → choose the last good deploy → **Promote to Production**. Then revert the PR on GitHub |
| Edge function | Check out the last good commit and run `supabase functions deploy <name>` again |
| Migration | Write a new migration that undoes it. Supabase's free plan has no point-in-time restore, so think before running anything destructive |

## Environments

| | Production | Local |
|---|---|---|
| Website | vtopia.world (Vercel) | `npm run dev` |
| Database | the one Supabase project | the same project, through the anon key |

There is no separate staging database yet. This is why new migrations should be safe to re-run and changes that only add things are preferred.
