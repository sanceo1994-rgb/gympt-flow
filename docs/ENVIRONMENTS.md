# Which site uses which database

Identify Supabase projects by ref; their display names may change.

| Where | Database | Ref |
|---|---|---|
| pickgympt.kr (Vercel **Production**) | 운영 DB (prod) | `fgmnwsaecuuwylstlkcs` |
| Vercel **Preview** deployments | 개발 DB (dev/test) | `symnrjcgtltcgizwbaax` |
| `C:\dev\gympt-flow`, localhost:8080 | 개발 DB (dev/test) | `symnrjcgtltcgizwbaax` |
| `C:\dev\gympt-live-test`, localhost:8081 | 운영 DB, final check only | `fgmnwsaecuuwylstlkcs` |

Any page on the dev database shows a yellow "테스트 DB" label in the bottom-left
corner (`src/components/DatabaseBadge.tsx`). The real service never shows it.

## Variables per environment

Set the same names in each place, with that environment's project:

- `VITE_SUPABASE_URL`, `SUPABASE_URL`: `https://<ref>.supabase.co`
- `VITE_SUPABASE_PROJECT_ID`: `<ref>`
- `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_PUBLISHABLE_KEY`: that project's publishable key
- `SUPABASE_SERVICE_ROLE_KEY`: that project's service role key (server only)

Kakao, Aligo and GA variables are the same for every environment.

## Switching the live site to prod (not done yet, as of 2026-12-11)

1. Owner confirmed 2026-12-11: the dev database holds test accounts only, so nothing
   is copied to prod.
2. Done 2026-12-11: dev and prod are on the same migration version. Keep it so:
   apply every new migration to dev (`npm run db:push`), then to prod
   (`npm run db:push:prod:dry`, `npm run db:push:prod -- pickgympt-live`).
3. Fill the two prod keys in `C:\dev\gympt-live-test\.env` (the rest is set), run
   `npm run dev:prod-check` there and test on 8081:
   Kakao login, email login, trainer schedule, member booking.
4. In Vercel > Settings > Environment Variables, set the variables above:
   Production = prod, Preview and Development = dev. Redeploy production.
5. Open pickgympt.kr: no "테스트 DB" label, and a Kakao login works.
