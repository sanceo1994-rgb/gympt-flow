# AI handoff

## Landing page redesign draft (2026-12-12)

- Draft at `/test2` (`src/components/particle-hero/`); `/` is unchanged until the
  owner approves. Scroll order: hero copy behind the otter, card, otter looks right
  (members), looks left (trainers, with the three "how it works" steps), timetable,
  then the normal sections in `LandingSections.tsx`.
- Scroll ranges in `ParticleHero.tsx` must match `createPoses` and the shader
  thresholds in `particleScene.ts`.
- Owner's rule: no "AI" wording on the landing page.
- Left out on purpose: user count, gym names and reviews (unverified), and
  1/2/3 priority, congestion and no-signup claims (not in the current app).
- `styles.css`: `wide` variant, and `overflow-x: clip` on body for this page only,
  because `hidden` on both html and body breaks `position: sticky`.
- `useScrollVars.ts`: `data-scroll` elements get a smoothed `--t` (0..1) for CSS;
  scene ranges overlap so nothing holds still while scrolling.
- Plans, finder and comparison (`Pricing.tsx`, `PlanFinder.tsx`, `planEstimate.ts`)
  come from the owner's supplied landing page; prices stay in `subscription-plans.ts`.
- Wordmarks `src/assets/pickgympt-wordmark(-light).png` are cut from the official
  logo. The light one is for dark photos (login page).
- Member scene steps 2 and 3 (members moving a confirmed PT themselves, day-of Kakao
  reminder) are marked "오픈 예정": neither exists in the app yet. Build them, then
  drop `soon` in `MemberPick.tsx`, before this page replaces `/`.
- `Reviews.tsx`: put only real, consented reviews in `REVIEWS`. While it is empty the
  section shows everyday situations instead, not presented as reviews.
- `TryPicking.tsx` copies the look of `/booking`'s grid and bar; nothing is saved.

## Closing hours members already picked (2026-12-12)

- `src/components/schedule/DemandGrid.tsx` (grid, name list sheet, close warning) is
  shared by `/schedule` and `/demo/trainer`, so both stay identical.
- Cells show 1 name (phone) or 2 (PC) plus `+N명`. Clicking opens the full list with
  close/reopen; in 시간 막기 mode clicks select several hours.
- Closing a picked hour asks first. Picks stay in the DB, names turn grey, the plan is
  recomputed without the hour, confirmed lessons stay. If a member resubmits while the
  hour is closed, `submit_my_selections` drops their pick for it.
- The demo keeps per-week state in memory and its bottom bar turns green after confirming.

## Roster names and quick scheduling (2026-12-11)

- Trainer-entered names stay primary. Linked members' self-set profile names
  appear in parentheses in student management, quick scheduling and confirmed
  sessions in the trainer profile. Student management searches both names.
- Migration `20261211063623_add_trainer_roster_member_names` is applied to dev.
  Before deploying the feature to prod, apply it through the guarded production
  workflow. The RPC exposes only roster IDs and profile display names for the
  current trainer. Verified with the dev trainer role: no foreign rows, and
  anonymous callers cannot execute it.
- Quick scheduling's manual adjustment grid shows the member's actual 10-minute
  picks. The confirmation dialog allows direct 10-minute start selection and
  keeps duration, overlap and out-of-preference checks.

## Social sharing and connection check (2026-12-11)

- Verified GitHub access to `sanceo1994-rgb/gympt-flow` and signed-in Vercel access.
  Vercel `pickgympt` deploys `main` to `www.pickgympt.kr` (`pickgympt.kr` redirects
  there); `pickgympt_dev` deploys `test1` to `gympt-flow.vercel.app`.
- Shared preview: `src/lib/social-preview.ts`, root/home metadata, and
  `public/pickgympt-social-workout-v1.jpg` (1200x630, 98,688 bytes). The image uses
  the existing otter identity, generated with the built-in image tool. Copy:
  "PT 일정은 간단하게, 운동에 더 집중하게." The image hostname is built from
  `VERCEL_PROJECT_PRODUCTION_URL`; `VITE_PUBLIC_SITE_URL` can explicitly override
  it. Local builds default to `https://www.pickgympt.kr`.
- Feature commit: `fe9f694` on `test1`; isolated equivalent for main: `9c2a235`
  on `codex/social-preview-main`, in
  `C:\Users\User\.codex\worktrees\social-preview\gympt-flow`.
- Test deployment is Ready; its raw HTML references the test-domain JPEG,
  which returns HTTP 200 and decodes to 1200x630. Production push was blocked
  by automatic approval review because explicit production approval is needed.
  User approval is pending; main is still `d6272a7`. After approval, push
  `codex/social-preview-main` to main (no test1 merge), then verify live metadata.
- Local build, TypeScript and raw SSR metadata/image checks passed. No database
  changes. `npm run db:status` confirmed dev history matches through
  `20261211041609`; older "not applied" notes below are historical.
- Pre-existing uncommitted prototype work was preserved and excluded from this
  change: `src/routes/test.tsx`, `test1.tsx`, `test2.tsx`, `routeTree.gen.ts`,
  `src/components/particle-hero/`, `scheduling-lab/`, otter particles and outputs.

## Start of every session

```bash
git status
git diff
git log -5 --oneline
npm run db:status
```

Read existing uncommitted work before editing. Never reset, overwrite, or delete
another agent's changes just because they are uncommitted.

## Work in progress (updated 2026-12-08)

- Development moves to another PC. Setup steps: `docs/NEW_PC_SETUP.md`. Work in
  `C:\dev\gympt-flow` on branch `test1`; the old OneDrive copy is abandoned.
- **Domain**: `pickgympt.kr` was bought. Code fallbacks and the support address
  use it. Vercel domain/DNS, Supabase Auth URLs and the Kakao web domain are
  dashboard steps for the owner; whether they were done is unconfirmed.
- **Dev/prod database split**: approved by the owner on 2026-12-08, in progress.
  `symnrjcgtltcgizwbaax` is dev/test, `fgmnwsaecuuwylstlkcs` is prod. The owner may
  rename both in the dashboard, so identify them by ref, not by name.
  - Done on prod: schema from `supabase/baselines/20261208064917_prod_baseline.sql`,
    8,839 gyms, 4 plans, 2 empty buckets. All 56 migration versions up to
    `20261208064917` are recorded as applied. Test accounts, demo schedules and ads
    were left out on purpose.
  - Auth URLs, the Kakao provider and the admin account are set on prod (2026-12-09).
    A full Kakao login against prod has not been tried yet.
  - Target layout and switch steps: `docs/ENVIRONMENTS.md`. Pages on the dev database
    show a "테스트 DB" label. Dev and prod are on the same migration version
    (2026-12-11). `C:\dev\gympt-live-test` is a worktree detached at the latest test1
    commit with a prod `.env`; the owner still has to paste the two prod keys, then
    `npm run live-site` serves it on 8081 (실서비스 확인 사이트).
  - **The live site uses the prod database since 2026-12-11**, still with the June
    code (see `docs/ENVIRONMENTS.md`). `main` has `d6272a7` (TanStack) and `3303367`
    (legal pages, footer links), which `test1` lacks;
    merge `main` into `test1` before the next release. Prod migrations go through
    `npm run db:push:prod:dry` and `npm run db:push:prod -- pickgympt-live`.
  - Owner's decision: email signup stays, but people are verified by phone, not by
    email. "Confirm email" is off on prod.
  - Phone verification gaps, deferred by the owner until SMS is connected, to close
    before the live switch: it is only enforced in the UI (and `/signup-email` skips
    it), `confirmUserPhone` trusts the `userId` it is given, and the test numbers in
    `phone-otp.functions.ts` also work in production.
  - Kakao quick login needs `KAKAO_APP_ID` in `.env` and Vercel. Without it the login
    page falls back to the OAuth redirect.
  - Every new migration must also reach prod before the live site needs it.
  - `is_admin()` trusts an email address. Keep email confirmation on in prod and
    have the owner register that address before opening signup.
- **RLS audit (2026-12-09)**: `20261209004300_close_rls_gaps` is on dev and prod
  (prod: 2026-12-11). It sorts before the unapplied `20261209004320` on purpose, so either can be
  pushed without the other blocking it.
  - `trainer_profiles` and `app_ads` have column-level SELECT grants. `select("*")` on
    them fails, and a new column must be granted before the app can read it. The admin
    page reads ads through `admin_list_ads()`.
  - Trainers no longer read members' `profiles` rows; photos come from
    `get_my_student_avatars()`. The deployed site still uses the old query and shows
    no member photos to trainers until this code is deployed.
  - Roster rows no longer receive the member's email. Emails stored before are kept.
  - Still open: free plan upgrades (`subscription_plan` by function or direct update),
    to close with payments; roster access by email match while email is unconfirmed,
    to close with phone verification; `get_week_points` answers for any user id.
- **Never replay `supabase/migrations/` onto an empty database.** No migration creates
  `trainer_profiles`, and `20260618190000` seeds test accounts. Use the baseline.
- **Booking runs in two rounds (owner's decision).** PT members pick first and the
  trainer confirms them. Only then does the trainer open the OT round, where OT
  members pick from the time that is left. `mark_schedule_requested` with no
  roster ids invites PT members only; OT members must be passed explicitly.
- **Students pick 10-minute cells** (`20261208064917`). `time_slots` is still
  hourly; `student_selections.available_minutes` holds the chosen minutes of that
  hour (default: the whole hour, which is how older responses count).
  `get_booking_context()` tells a student whether they are OT and, for OT only,
  which times are taken, without names.
- **Sessions are minute-precise** (`20261208055810`). Start minute and length exist
  only on `pt_sessions` (`scheduled_at`, `duration_minutes`) and a session always
  starts inside the hour of its confirmed slot. `pt_sessions_no_trainer_overlap`
  rejects double-booking (error `23P01`). Defaults: PT 50 min, OT 20 min, no break
  in between. OT is derived from the `[OT]` memo tag or 0/0 sessions:
  `isOtMember()` and `is_ot_member()` must stay in step.
- **Recommendation**: `allocateSessions()` in `src/lib/maximize-schedule.ts` places
  as many PT members as it can, then OT around them. It is a bounded search, not a
  proven optimum; `npm run test:scheduling` compares it with exhaustive search on
  small cases.
- **Picks survive trainer changes** (`20261210235851`, written and tested locally,
  **not applied to dev or prod**). `student_selections.student_picked` is false for a
  confirmed row the trainer created at a time the member never picked. Moving,
  cancelling or overriding a confirmation turns picked rows back into `selected`
  and deletes only the trainer-created ones (`release_confirmed_selections`). A
  member whose confirmation was undone by another member's move gets a `bumped`
  activity row and a "확정 풀림" notice on `/schedule`.
- Members submit through `submit_my_selections()` (one transaction, refuses once a
  time is confirmed, locks the week row like `confirm_weekly_schedule`). RLS no
  longer lets members delete a confirmed row. Until the migration is applied the
  booking page falls back to the old delete-and-insert.
- `/schedule` links responses to members by account, not by name. Duplicate names
  look identical (owner's decision): a zero-width `SAME_NAME_MARK` keeps them apart
  internally, and the trainer tells them apart by photo and trainer-only note.
  `student_name` sent to the server is always the roster name.
- **Trainer-only member notes** (`20261211014914`, not applied): table `member_notes`,
  readable only by the trainer. `student_rosters.memo` is readable by the member, so
  the migration moves its free text there and leaves only the `[PT]`/`[OT]` tag.
  `/students` edits notes; `/schedule` shows them under names. Before the migration
  the app falls back to the old memo (`src/lib/member-notes.ts`).
- Still open from the launch review: no messages are actually sent (buttons say
  Kakao), no copy-link button for requests, unplaced members are not told, one
  session per member per week (confirming deletes the member's other sessions that
  week), no realtime refresh, no response deadline.
- `/test` and `/test1` are the old in-memory prototypes and can be removed once
  the owner has accepted the real screens.
- **Session times were stored 9 hours late** (Korean hour saved as UTC). The RPCs
  now use `slot_starts_at()` (Asia/Seoul) and 17 dev rows were corrected. Three
  past rows (2026-06-23 to 06-26) could not be proven wrong and were left as is.
- The new screens were checked against a local stand-in database, not yet with a
  signed-in account on the dev project.
- **Email login asks for the email only**, then branches on `email_exists`: members
  get a password field, new people go to signup where the password is set. Trainers
  can pick a listed gym or register a typed name on both desktop and mobile.
- The Basic-plan limit on `trainer_default_closed_slots` is checked in the UI only;
  its RLS checks ownership, not the plan.
- **Legal documents** live at `/terms`, `/privacy`, `/refund`, `/marketing` (newest);
  `/terms/1` is the first version, `/terms/2` the next. Texts are in `src/legal/`.
  Never edit a version once it is in force: add a new one on top in
  `src/legal/documents.ts` (next version number) and bump `CONSENT_VERSIONS` in `src/lib/consents.ts`.
  The new versions are dated 2026-12-17 and promise 7 days' notice, so move the
  date if the deploy comes later than 2026-12-10.
- **Referral credits**: 10,000 to the inviter on the invited trainer's first payment,
  5,000 to the invited trainer on signup, 10,000 more per five paid invites, no cap.
  `src/lib/referral.ts`, `referral_settings()` and the terms must stay in step.
  `20261209004320` is **written and tested locally, not applied to dev or prod**.
  Until it is, credits show as 0 and consents are not saved to `user_consents`.
- The payment server must write `trainer_billing_events` with `metadata.credit_used`,
  and on refunds set `status = 'refunded'` plus `metadata.refunded_amount`. A trigger
  does the rest.
- To fix before real payments: `set_trainer_subscription_plan` lets a trainer switch
  to any paid plan without paying; deleting an account also deletes its billing
  events, which must be kept for 5 years; extra Alimtalk prices differ between
  `/pricing` and `/profile`; plan changes are not prorated yet; cancellation is by email;
  marketing consent needs a reconfirmation message every 2 years.
- The build and `npx tsc --noEmit` both pass with no errors (2026-12-08).

## Current database state

- Linked Supabase project: `symnrjcgtltcgizwbaax`
- 2026-12-12: `20261211180909_referral_invite_lookup.sql` (/invite/<code> page) is applied to
  **dev only**; without it on prod every invite link shows "확인할 수 없어요".
- 2026-12-12: `20261211171928_trainer_billing_automation_and_admin_quotas.sql` is applied
  to **dev only** (enables pg_cron and schedules `expire-trainer-subscriptions`). The future
  PortOne webhook must call `apply_trainer_subscription_payment(...)` with the service role;
  trainers can no longer switch themselves to a paid plan.
- 2026-12-12: `20261211170401_admin_trainer_subscriptions.sql` (/admin → 구독 tab) is
  applied to **dev only**; apply it to prod together with the one below before merging.
- 2026-12-11: `20261211041609_email_login_method.sql` is applied to **dev only**.
  Apply it to prod (`npm run db:push:prod:dry`, then
  `npm run db:push:prod -- pickgympt-live`) before `test1` is merged into `main`.
  The login screen falls back to `email_exists` if the function is missing.
- 2026-12-11: www.pickgympt.kr (Vercel `pickgympt`) now uses the prod database;
  gympt-flow.vercel.app (`pickgympt_dev`, branch `test1`) uses dev. `main` got only
  the TanStack security update (`d6272a7`, from the `C:\dev\gympt-hotfix` worktree).
- Last checked with `npm run db:push` on 2026-06-29.
- Remote migration history now matches every local migration from
  `20260512065037` through `20260622015032`; the workflow reports no unexplained
  historical migration gap.
- Remote migration history currently matches local through
  `20261208064917_add_ten_minute_picks_and_ot_phase.sql` (checked 2026-12-08).
- `20260630160432` keeps annual billing at 30% off and adds the next referral
  discount layer: `subscription_discounts`, `validate_referral_code(...)`, and
  `calculate_trainer_subscription_price(...)`. The pricing RPC applies annual
  30%, active referred-signup/reward discounts, and a minimum paid amount of
  1,000 KRW for paid plans.
- `20260630154744`, `20260630155322`, and `20260630155558` add trainer billing
  and referral foundations: `trainer_subscriptions`, `trainer_billing_events`,
  unique per-trainer `trainer_referral_codes`, `trainer_referrals`, RPCs for
  owned plan changes and referral claims, signup-trigger referral recording,
  and nonblocking behavior for invalid optional invite codes.
- `20260630153508` restores the combined `handle_new_user()` signup trigger.
  `20260628154817` had accidentally replaced it with profile/avatar-only logic,
  so email signups after that point could have auth metadata role `trainer`
  without matching `user_roles` or `trainers` rows. The migration backfilled
  affected metadata-driven users, including `trainer.seed2@pickgympt.test`.
- `20261208170459` is applied to dev and prod. It adds `trainers.specs`, matches `get_schedule_demand` by
  `student_user_id` as well as email, and moves booking points into
  `claim_booking_points` (one 10P reward per member and week). The tightened
  `points_insert_own` policy only exists for the build deployed before this
  change; drop it once www.pickgympt.kr runs the new code.
- `trainers.intro` may hold formatted text. Always show it through
  `src/components/trainer-page/RichText.tsx`, never as raw HTML.
- `20260629121227` adds trainer subscription plans (`Free`, `Mini`, `Basic`,
  `Pro`), stores each trainer's `subscription_plan`, enforces active student
  limits on `student_rosters`, and seeds 8,839 deduplicated gyms from
  `C:\dev\crawling\crawling_gym.xlsx` into `public.gyms`.
- `20260629130011` adds `gyms.popularity_rank` for manually curated popular
  gym ordering and seeds ranks 1-5 for the current onboarding search defaults.
- `20260628132304` adds `schedule_request_recipients` and updates
  `mark_schedule_requested` so each time-selection request snapshots the roster
  recipients that were selected at send time. Booking and profile screens now
  read that snapshot so students added later do not inherit old requests.
- `20260628134632` fixes student roster signup linking after `auth.users.phone`
  started being stored as E.164 (`+8210...`). Roster linking and phone-account
  lookup now compare the normalized `auth.users.raw_user_meta_data->>'phone'`
  value, and the migration backfills existing roster rows that were incorrectly
  left unlinked/misclassified as unregistered.
- Continue using `npm run db:status`, `npm run db:push:dry`, and
  `npm run db:push` for database work. Do not bypass the guarded npm workflow.

## Important: weekly_schedules/time_slots schema has drifted beyond any migration file

Verified empirically against the live DB (PostgREST + real auth tokens), not by
reading migration files, since the migration files describe an abandoned design:

- `weekly_schedules.trainer_id` references **`trainer_profiles(id)`**, not
  `trainers(id)`. No migration file in this repo creates `trainer_profiles` or
  documents this FK — it exists live only, presumably created via direct SQL at
  some point.
- `weekly_schedules` also has extra live-only columns not in any migration:
  `title` (nullable), `booking_token` (DB-generated default, not used by any app
  code today), `is_published` (defaults `false`, not read by any RLS policy or
  app code today — does not gate anything currently), `booking_opens_at`,
  `booking_closes_at`.
- `time_slots` has an extra live-only column `is_available` (default `true`,
  unused by app code) and `note`.
- Most trainers (5 of 8 real trainer rows, checked 2026-06-19) have **no**
  `trainer_profiles` row at all. `src/routes/schedule.tsx` now creates one
  on-demand (mirrored from the `trainers` row) the first time that trainer opens
  `/schedule`. `src/routes/booking.tsx` only reads it (a student can't create
  another user's profile row) — if missing, booking silently can't persist
  picks for that trainer/week yet, until the trainer opens `/schedule` once.
- Do not assume `supabase/migrations/20260512123636_*.sql` (which defines
  `weekly_schedules.trainer_id references trainers(id)`) reflects reality. It
  does not. Treat any of the four oldest unresolved migration files as
  describing a different, abandoned design until proven otherwise by checking
  the live schema directly (e.g. `curl .../rest/v1/<table>?select=*&limit=0`
  with a real user JWT, not just the anon key, to also see RLS-shaped results).

Update this section whenever the database drift is reconciled or a task is left
incomplete. Commit this file when its state changes.

## End of a coherent task

- Run relevant tests/builds.
- Re-run `git status` and summarize every changed file.
- Commit a coherent checkpoint when authorized; never commit `.env`, local CLI
  cache, credentials, or unrelated unfinished work.
- Record any unresolved blocker here before switching tools.
