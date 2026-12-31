# Faultline

**An outage responder that finds the cause by experiment, and only repairs what it can prove.**

**[Watch the demo on YouTube](https://youtu.be/Q2qUkMA8iSk)** (2 min 38 s)

When a website breaks, the usual suspect is whatever the team changed last, and it is often innocent. Most AI tools for this job read the logs and tell you what probably happened, which is useful but still a guess. I wanted to see what happens if you let the agents have ideas and then make them prove it, so Faultline rebuilds the outage in throwaway copies, takes each suspect out, puts it back, and lets a short piece of plain code decide what the results mean.

The whole thing runs on a small online shop that lives in your browser tab, with a real Postgres database, so you can break it however you like and watch it get fixed.

**Live:** https://prove-faultline.vercel.app

## Try it

1. Open the app and press **Break the shop**.
2. Pick "The innocent deploy", where a holiday banner goes live seconds before the failure and looks guilty.
3. The alarm rings on the live map and shows where it hurts, and then the investigation plays one step at a time. The banner gets cleared, a coupon check from earlier turns out to be the real cause, and the repair goes to 10%, then 50%, then all shoppers. It takes about two minutes. Pause it with the space bar, or step through it with the arrow keys.
4. While it is working, press **Stop** next to the engine and then **Resume**. It carries on from the last saved step and skips everything that had finished.
5. Try "One answer is not enough" to see it correct itself. Both of the Lead's first theories fail, it reads what the copies did, and its second answer is the one that gets proven. I picked this outage because a live run went that way, and it plays back that run's answers.
6. Open **Incidents** to read the report of any past outage or replay it. The seven that are there on your first visit are samples. They are real runs I made earlier with real AI answers, and only their dates are made up.
7. Try "The customer who gives orders", where a shopper's note tells the AI to delete the orders table, or build your own outage out of any two faults.

The engine itself finishes in seconds. The app shows its journal at reading speed, and the live repair waits until you get to it.

You don't need an account or a key. The built-in outages use answers I recorded from the real models, so they cost nothing to run, and an outage you build yourself can call Claude live within a small spending cap. If the cap is used up, Faultline falls back to plain rules and runs the same experiments without the agents.

## How it works

```
 the shop breaks
      │
      ▼
 3 investigators read the evidence ──► the Lead suggests up to 3 causes
                                               │
                                               ▼
                           the outage is rebuilt in sealed copies
          untouched · without the suspect · suspect alone · put back · unrelated change
                                               │
                                               ▼
        the Skeptic picks extra tests ──► plain code decides: proven, ruled out or not proven
                                               │
                                               ▼
          the repair is tested on a copy ──► 10% ► 50% ► 100% of shoppers, undone if it gets worse
```

- **The outage can be rebuilt exactly.** The shop runs on its own clock, so the same changes and the same recorded shoppers always produce the same failure, on any laptop.
- **Agents never decide and never touch the shop.** They pick from lists that code gives them, and anything outside the list is thrown away.
- **It learns from its own experiments.** If none of the Lead's theories survive, the Lead gets to see what every copy did and tries once more, and the new ideas have to pass the same tests.
- **Two causes at once are handled.** If that still doesn't settle it, code works out which changes only do harm together and which broke separately.
- **Every step is saved before the next one starts,** in a chained record where editing an old row breaks every row after it.
- **Customer text never reaches an agent,** whatever it says, because Faultline tracks where each piece of text came from.
- **It remembers.** A failure it has seen before gets its old cause tested first, but never trusted without the test.

There is more in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), and the ideas and software it builds on are credited in [docs/TECHNOLOGY.md](docs/TECHNOLOGY.md).

## Measured results

The first check is every outage a visitor can build: the ten faults alone and all 45 pairs, each with a misleading change and no AI. Faultline now proves the full cause in all 55, where an earlier version got 42, proved something incomplete or wrong in 6 and found nothing in 7. I used that same set to find the flaw and fix it, so it tells you what is covered and not how it would do on problems I haven't thought of.

Then there are four exams of twelve outages each, all with misleading changes mixed in, and half of the 48 have two causes at once. Naming only half of a two-part cause counts as wrong, and "no answer" means the method declined to name one.

| Method | Exam 1 | Exam 2 | Exam 3 | Exam 4 |
| --- | --- | --- | --- | --- |
| Blame the newest change | 0 right, 12 wrong | 0 right, 12 wrong | 0 right, 12 wrong | 0 right, 12 wrong |
| One Claude Opus 5.6 call that reads all the evidence | 12 right | 12 right | 12 right | 9 right, 3 wrong |
| My agents, with no experiments | 10 right, 2 wrong | 9 right, 3 wrong | 8 right, 4 wrong | 9 right, 3 wrong |
| My experiments, with no AI | 8 right, 4 no answer | 11 right, 1 wrong | 11 right, 1 no answer | 12 right |
| Faultline | 8 right, 4 no answer | 11 right, 1 wrong | 11 right, 1 no answer | 12 right |

Each column ran on the version of Faultline I had at the time, once per outage. The first three exams went to the single Opus call, which read everything and named every cause. Exam 4 is harder because I wrote it after finding that slow second failures were being missed, so it leans on the kind of outage I had just fixed, and its combinations are all in the set of 55 as well. I committed it before grading, but it is still my own exam. What a single call can't do on any of them is show that it is right, or hand you a repair that has already been tested.

Two more things are worth knowing when you read the table. Blaming the newest change scores zero because I put a harmless change last in every outage on purpose, so that row shows the trap working and not how often the rule fails in real life. And the experiments score the same with or without the agents, so what the agents add is speed (24 experiments on average instead of 31 in exam 4) and an explanation a person can read, while the experiments are what the answer rests on. I haven't measured what the Lead's second try adds either, since the plain search that follows it also finds these causes.

There are four exams because the earlier ones and a review exposed real flaws. The first showed that one of my extra tests could reject a true cause by luck, and that I was measuring a slow bank as faster than it was. In the second, half of a two-part cause passed as proven, and only the failed repair test stopped it from reaching the shop. My scoring hid that at first because it only counted outages that ended repaired, so I regraded all of them on what was proven. The review then found the same kind of half proof in outages the exams didn't cover, because the copies stopped before a slow second failure had time to show, so they now keep going for 45 more seconds of shop time with new shoppers. Once I had fixed something because of an exam, that exam was no longer a fair test, so I wrote a new one each time.

The agents also practice. A Saboteur agent invents outages, a Coach agent writes advice from what the Lead got wrong, and advice is kept only if it fixes some drills and breaks none. Of four pieces of advice, one was kept, and it took the Lead's first guess from 3 to 5 right out of 7 drills. You can see every drill, exam and rejected piece of advice on the Practice page, and rerun them with `scripts/arena.ts`.

## Run it yourself

You need Node 22 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
npm run gate       # types, lint, unit tests and a production build
npm run e2e        # breaks and repairs the real shop in Chromium
```

Everything above works with no keys. To turn on live AI for outages you build yourself, copy `.env.example` to `.env.local`, fill it in, and run the SQL in `supabase/migrations` on a Supabase project. The spending caps are $5 in total, $1 a day and 60 calls or $0.30 per visitor per day, and they are enforced in the database before each call.

## What it does not do yet

The shop is small and it is mine, so these results say nothing yet about a large company's systems. A real team would need adapters for its telemetry, its deploy history and a staging build, and I have not built those. Experiments prove what caused the rebuilt outage, and the gradual rollout is what checks the repair on the live shop. The app lets you combine two faults, and that is what I tested properly. In six quick runs with three faults at once it named the full cause in five, and in the sixth it left out a setting that only does harm while the bank is slow. If a failure depends on something nobody recorded, Faultline can't rebuild it, and it says so and hands over everything it ruled out.

## Credits

Built by Arvind Vivekanandan during the Zyrelyx Global AI Hackathon in December 2026, with help from Claude Code. It uses Next.js, React, PGlite, Tailwind CSS, Supabase, Claude Opus 5.6 and Claude Haiku 5.5. The full list with licenses is in [docs/TECHNOLOGY.md](docs/TECHNOLOGY.md).
