# Which site uses which database

Identify Supabase projects by ref; their display names may change.

| Where | Database | Ref |
|---|---|---|
| www.pickgympt.kr (Vercel project `pickgympt`) | 운영 DB (prod) | `fgmnwsaecuuwylstlkcs` |
| gympt-flow.vercel.app (Vercel project `pickgympt_dev`, online test site) | 개발 DB (dev/test) | `symnrjcgtltcgizwbaax` |
| **테스트 사이트**: `C:\dev\gympt-flow`, `npm run test-site`, localhost:8080 | 개발 DB (dev/test) | `symnrjcgtltcgizwbaax` |
| **실서비스 확인 사이트**: `C:\dev\gympt-live-test`, `npm run live-site`, localhost:8081 | 운영 DB, final check only | `fgmnwsaecuuwylstlkcs` |

Labels in the bottom-left corner (`src/components/DatabaseBadge.tsx`): yellow
"테스트 DB" on any page using the dev database, red "실서비스 DB · 실제 데이터" on a
local page using the prod database. pickgympt.kr itself shows neither once switched.
`.env` opens with Notepad (`notepad .env`); double-clicking may launch a bank
security program that has claimed the extension.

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
   `npm run live-site` there and test on 8081:
   Kakao login, email login, trainer schedule, member booking.
4. There are two Vercel projects, so no per-environment split is needed: in project
   `pickgympt` replace the six Supabase variables with the prod values and redeploy.
   Leave `pickgympt_dev` on the dev values.
5. Open pickgympt.kr: no "테스트 DB" label, and a Kakao login works.
