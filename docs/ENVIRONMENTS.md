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

## Switching the live site to prod (done 2026-12-11)

pickgympt.kr has served the prod database since 2026-12-11 (checked: the site's
bundle and requests use `fgmnwsaecuuwylstlkcs`). It still runs the June code
(`2799904`) plus `d6272a7` on `main`, which only updates TanStack Start: Vercel
refuses to build the vulnerable version (CVE-2026-102989). The `VITE_` variables in
project `pickgympt` are now type Config, because Vercel no longer accepts Secret
for them. Project `pickgympt` builds production only (Ignored Build Step).
Steps as planned:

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

## Release flow (owner's decision 2026-12-11: official testing on Vercel, not localhost)

1. Build on `test1`, check on localhost:8080 while working.
2. New migration: `npm run db:push` (dev) first.
3. Push `test1` to GitHub; test on gympt-flow.vercel.app (dev database).
4. Before merging: `npm run db:push:prod:dry`, then `npm run db:push:prod -- pickgympt-live`.
   Prod must never be behind the code that main deploys.
5. Merge `test1` into `main`; www.pickgympt.kr deploys it.

8081 (`live-site`) stays available for checking prod locally but is no longer part of
the normal flow.

## Payments

- gympt-flow.vercel.app uses the PG's test mode keys and test webhook address only;
  live PG keys exist only in the `pickgympt` Vercel project.
- Test on the dev site before every release that touches billing: first payment,
  renewal, failed renewal, cancel at period end, full and partial refund, credits
  applied, duplicate webhook, tampered amount.
- After launch, one small real payment and refund on www.pickgympt.kr.
