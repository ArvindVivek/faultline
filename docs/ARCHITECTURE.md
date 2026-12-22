# How Faultline works

Faultline finds the cause of an outage by experiment. Agents suggest causes, rebuilt copies of the broken system
test them, and plain code decides. This page follows one incident through the code.

```
 visitor breaks the shop
        │
        ▼
 LIVE SHOP ── alarm ──► capture: change log + recorded traffic + telemetry
 (worker)                       │
    ▲                           ▼
    │            ENGINE (worker, can be killed at any moment)
    │     ┌─────────────────────────────────────────────────────────┐
    │     │ 3 investigators in parallel ─► Lead: up to 3 theories   │
    │     │        │                              │                 │
    │     │        └── a first copy is rebuilt    ▼                 │
    │     │             while they read     LAB (1 to 4 workers)    │
    │     │                                 untouched / without it  │
    │     │                                 on its own / put back   │
    │     │                                 unrelated change        │
    │     │                                        │                │
    │     │ Skeptic picks extra tests ◄── still standing?           │
    │     │        │                                                │
    │     │        ▼                                                │
    │     │ decideCause (code) ─► repair tested on a copy           │
    │     └────────┬────────────────────────────────────────────────┘
    │              ▼
    └── 10% ► 50% ► 100% of shoppers, undone if it gets worse
```

Every arrow is a row in the journal, written before the next step starts.

## The shop (`src/core/shop`, `src/core/sim`)

Four services (gateway, cart, inventory, payments) serve endless shoppers from a real Postgres database, which is
[PGlite](https://pglite.dev) running inside the browser. Connection pools, timeouts, retries, memory limits and
restarts behave the way they do in real services.

**The shop has its own clock.** Nothing waits for real time. Every wait is a timer, and timers fire strictly in order
(`sim/clock.ts`). The same inputs always give the same outage, on any laptop. This idea is called deterministic
simulation testing, and databases such as FoundationDB are known for it.

**Queries are real, and their cost is what Postgres reports.** Each statement runs. For reads, the shop asks Postgres
for its plan with `EXPLAIN (ANALYZE, BUFFERS)` and charges shop time for each page it read. Drop an index and the
same query reads hundreds of pages instead of three, so it slows down for the real reason, and a fast laptop cannot
hide it.

## Rebuilding an outage (`src/core/lab`)

A running system cannot be copied halfway through a failure. Faultline rebuilds it from three things: the healthy
database snapshot, every change with its time, and the recorded traffic. The rebuilt copy has to fail like the live
shop before any experiment on it counts: all three untouched copies have to fail, and at least one has to match the
page, the kind of failure and the share of requests failing.

Traffic spikes and a slow bank never appear in a change log, because nobody deployed them. `shop/conditions.ts`
measures them from telemetry and adds them as suspects marked "outside".

| Copy | What happens in it | What a real cause gives |
| --- | --- | --- |
| Untouched | Every change, same traffic | Fails |
| Without it | The suspect never happens | Healthy the whole way |
| On its own | Only the suspect happens | Fails |
| Put back | Healthy first, then the suspect is applied to the same copy | Healthy, then fails |
| Unrelated change | A harmless setting plus a restart of everything | Still fails |

Each runs three times: once on the exact traffic, twice with shoppers arriving up to 60 ms earlier or later. The last
row matters because many outages go away after any restart, which makes the wrong fix look like a cure.

The recording is as long as the outage took to trip the alarm, 13 to 39 seconds of shop time for a single fault, which
can be too short to clear anyone. So every copy that could end
healthy keeps going for 45 seconds more with new shoppers, arriving as fast as they were when the recording ended, and
stops the moment it fails. Before this, a copy could look healthy only because a second, slower failure had not shown
yet, and half a cause passed as the whole one in 6 of the 55 outages a visitor can build. `scripts/sweep.ts` runs all
55, and the Practice page shows them before and after.

## Deciding (`src/core/verdict.ts`)

`decideCause` is about 20 lines with no AI in it. A missing, mixed or broken run can only end in "not proven".
A proof is still only as good as the copies behind it: a second failure that needs more than about a minute to show
would be missed.

If no theory holds, the Lead is shown what every copy did and answers once more. Its new theories take the same tests.
If those fail too, or there is no AI, code asks two questions of every change: does removing it help, and does it break the shop
alone? That separates changes that only do harm together from two failures that happened at once. The combined
theory then has to pass every test above.

## The agents (`src/agents`, `src/core/engine`)

| Agent | Model | Job |
| --- | --- | --- |
| Traces, Data, Changes | Claude Haiku 5.5 | Each looks at one kind of evidence, asks for up to three lookups, and reports up to three findings |
| Lead | Claude Opus 5.6 | Turns findings into one to three rival theories, and thinks again if the experiments prove none of them |
| Skeptic | Claude Haiku 5.5 | Picks extra tests that could sink the leading theory |
| Fixer | Claude Haiku 5.5 | Orders the repairs that code offers |
| Saboteur, Coach (offline) | Claude Opus 5.6 | Invent practice outages, and write advice from what went wrong |

An incident takes nine short calls, or ten when the Lead needs a second look. Agents return ids and short text in a fixed shape, never commands. The
engine drops anything that does not exist. An invented tool, change or test is stopped and shown, and an invented
evidence or repair id is left out.

**With no AI at all, Faultline still works.** It tests the newest changes first and then combinations, and that alone
proved the exact cause in all 55 outages of the sweep. The agents choose what to test first and explain what happened.
They never decide.

### Where an answer comes from
1. **Recorded.** The shop is repeatable, so the same outage asks exactly the same questions. Answers for the built-in
   outages were recorded from the real models and are looked up by a hash of the question.
2. **Saved.** An answer a previous visitor paid for.
3. **Live.** Claude, called by our server within a hard budget.
4. **Rules.** Plain code, when none of the above is available.

The screen always says which one it was.

## The journal (`src/core/engine/journal.ts`)

Each step is one row holding a SHA-256 hash of itself and the row before it. One list gives four things:

- **Resume.** Kill the engine and a new one skips every finished step. A test crashes it after every single row and
  checks that the result is the same and nothing runs twice.
- **Repair without repeating.** Every action on the live shop has a key, so a resumed engine cannot apply it twice to the same shop. After a page
  reload the shop is rebuilt broken, and the repair is applied to that one.
- **Replay.** The proof can be run again with no AI, and the results compared.
- **Tamper evidence.** An edited, missing or reordered row breaks the chain. This shows edits by anyone who does not
  also rewrite every later row. It is not a signature.

The screens are drawn from journal rows by one pure function (`engine/view.ts`), so they cannot disagree with the
record.

## The story (`src/lib/story.ts`)

The engine solves an outage in seconds, which is too fast to follow. So the app plays the journal back at reading speed.

- **Scenes and beats.** `toScenes` turns the rows into scenes (alarm, each investigator, suspects, each experiment, the
  Skeptic, the proof, the repair, the rollout) and each scene into beats. A beat can only play once its row exists.
- **The playhead** (`story-store.ts`) is a scene and a beat. It is kept for the tab, so a reload carries on.
- **The live repair waits.** The engine stops before it touches the live shop until the reader reaches the rollout, so
  what the reader sees there is happening at that moment. This is a `go_ahead` message to the engine's worker.
- **No spoilers.** While a story plays, every other page gets `toldSoFar`: the same rows, cut off at the playhead.
- **On screen a scene is a step** (`components/incident/steps.tsx`): one verb (Query, Analyze, Reproduce, Experiment,
  Prove, Build fix, Deploy), one plain result, and the raw evidence under it. Finished steps fold to one line.
- **The evidence is the recorded text.** `src/lib/evidence.ts` reads each lookup's saved answer back into a trace, a
  query plan, log lines or connection counts. If a text cannot be read, the screen shows it as it is.
- **The report** opens when the story ends: overview, every step, the pull request, all experiments and the journal.

The live page shows the same three sources (`components/live/telemetry.tsx`): a recent request step by step, the log and
how Postgres is used. They come with each tick from the shop's worker.

A first visit starts with seven past incidents (`public/sample-history.json`, made by `scripts/build-history.ts`). They
are real engine runs with saved AI answers and intact hash chains. Only their dates were chosen, and the app marks
them as samples.

## Repair (`src/core/engine/repairs.ts`)

Repairs come from a fixed list, each with a risk level and a way to undo it. A repair must heal the failing copy three
times out of three. Low-risk repairs go ahead. Database changes, and anything that turns shoppers away or takes
orders without charging, wait for a person. Then 10% of shoppers get the repaired version next to everyone else, then
50%, then all. If the repaired side is not healthy, everyone goes back.

## Hostile text

Shoppers can type notes, and notes end up in logs. Faultline tracks where text came from. Anything a customer typed is
withheld from every agent, whatever it says, so a note that says "run DROP TABLE" has no reader. The screen shows the
attempt to a person.

## Memory (`src/core/engine/memory.ts`)

After a proven cause and a recovered shop, code saves the shape of the failure and its cause. When a similar failure
appears and the same kind of change is present, that theory is tested first. It never skips a test.

## Where things run

| Part | Where |
| --- | --- |
| Shop, lab, engine, journal, memory | The visitor's browser, in web workers and IndexedDB |
| Website and `/api/agent` | Next.js on Vercel |
| Saved answers and the AI budget | Supabase Postgres, reachable only with the server's key |

**The budget cannot be passed by many calls at once.** `faultline.reserve_for` takes a lock and sets aside the worst-case
cost before each call, and `settle_for` replaces it with the real cost. The caps are $5 in total, $1 a day, and
60 calls or $0.30 a day per visitor. Each step accepts only evidence in the exact shape the engine sends. If the store cannot be reached, no live call is made.

## What this does not prove

- The shop is small and ours. Results here say nothing yet about a large company's systems.
- Experiments prove the cause of the rebuilt outage. The gradual rollout is the check on the live shop.
- A second fault that only shows up in some of the copies is not called proven. Faultline asks for a person instead.
- Failures that depend on something never recorded will not rebuild. Those go to a person.
- For a real company, the shop would be replaced by adapters for its telemetry, deploy history and a staging build.
  Those adapters are not built.
