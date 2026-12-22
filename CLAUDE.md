# Faultline: working notes

Read `docs/ARCHITECTURE.md` first. Rule of the project: agents suggest, experiments test, code decides.

## Commands
- `npm run dev` builds the workers, then starts the app. The workers are
  prebuilt files in `public/engine`: after a change in `src/workers` or `src/core`, run `npm run workers`, or the old engine keeps running.
- `npm run gate` = typecheck, lint, unit tests, build. `npm run e2e` drives the real shop in Chromium.
- `npx tsx scripts/record.ts [scenario]` records answers for the built-in outages through Claude Code (no API cost).
- `npx tsx scripts/arena.ts practice` and `exam 1|2|3|4` make `src/data/practice.json`, `lessons.json` and `bench.json` (newest exam).
- `npx tsx scripts/sweep.ts <part> <parts>` runs all 55 outages a visitor can build with no AI, then `sweep.ts publish`.
- `npx tsx scripts/build-example.ts` saves the real run the landing page shows.
- `npx tsx scripts/build-history.ts` makes the seven sample incidents (about 2.5 minutes, no API cost).

## Things that will bite you
- **Recorded answers are found by a hash of the exact question.** Any change to a prompt, a lesson, the shop, the
  scenarios or the evidence text makes them miss, and the app falls back to live AI or rules. Raise `PROMPT_VERSION`
  when a prompt changes, reset `public/recordings.json` to `{}`, and record all of them again.
- **Copies finish in any order.** Anything built from their results must be sorted first, or the question changes and a
  recorded answer is missed (see `resultOf`).
- **Never use real time or `Math.random` in `src/core/shop`, `sim` or `lab`.** It breaks exact rebuilds.
- **`src/core` is bundled into web workers.** No Node or Next imports there.
- **An extra test needs a sound expectation.** "Different shoppers, suspect still there" once rejected true causes,
  because a quieter crowd does not trigger some outages at all. See `counterTests`.
- **A copy that stops early can hide a second failure.** Slow ones need about 35 s of shop time, so copies run 45 s past
  the recording (`AFTER_MS`). Shorten that and half a cause passes as the whole one. Run the sweep after any lab change.
- **Score the proven cause, not the outcome.** Exams once hid a wrong proof behind the failed repair that followed it.
- **`src/server/inputs.ts` lists exactly what each step may receive.** Change what the engine sends and it must change too.
- **A call cut off by our own timeout is a lower bound, not an answer time.** See `bankSlowdown`.
- **Exams are never used for practice.** If a fix comes from an exam result, write a new exam before grading the fix.
- **The story reads rows that may be far ahead of it.** The engine is usually done while the reader is at the alarm, so
  a check in `toScenes` must ask about its own round or scene, never about the whole incident. Once this hid a second round.
- **`evidence/evidence.tsx` is used by server pages.** Import `cx` from `classes.ts` there, not from `ui.tsx`.
- **Workers are prebuilt.** After a change to `src/core` or `src/workers`, run `npm run workers`, or a running dev server
  keeps the old one and new fields are missing on screen.
- **The look is a technical tool.** Real evidence, thin lines, small type, normal scrolling. Motion only shows how parts
  connect or that work is running. A 3D landing page and one-headline scenes were tried and taken out.
- Tests and scripts are slow on a busy Mac. Split them and check `uptime` before blaming the code.

## Secrets and spending
- The API key exists only in the deployed app. Local work uses fakes, recorded answers or Claude Code.
- Caps live in `src/server/store.ts` and are enforced by `faultline.reserve_for` in Supabase. The database project is
  shared with other apps, so only touch the `faultline` schema.

@AGENTS.md
