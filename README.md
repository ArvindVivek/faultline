# Faultline

**An outage responder that finds the cause by experiment, and only repairs what it can prove.**

When a website breaks, the usual suspect is whatever the team changed last, and it is often innocent. Most AI tools for this job read the logs and tell you what probably happened, which is useful but still a guess. I wanted to see what happens if you let the agents have ideas and then make them prove it, so Faultline rebuilds the outage in throwaway copies, takes each suspect out, puts it back, and lets a short piece of plain code decide what the results mean.

The whole thing runs on a small online shop that lives in your browser tab, with a real Postgres database, so you can break it however you like and watch it get fixed.

**Live:** https://prove-faultline.vercel.app

## Try it in a minute

1. Open the app and press **Break something**.
2. Pick "The innocent deploy", where a holiday banner goes live seconds before the failure and looks guilty.
3. Watch the experiment grid. The banner gets cleared, a coupon check from earlier turns out to be the real cause, and the repair goes to 10%, then 50%, then all shoppers.
4. While it is working, press **Stop** next to the engine and then **Resume**. It carries on from the last saved step without repeating anything.
5. Try "The customer who gives orders", where a shopper's note tells the AI to delete the orders table, or build your own outage out of any two faults.

You don't need an account or a key. The built-in outages use answers I recorded from the real models, so they cost nothing to run, and an outage you build yourself can call Claude live within a small spending cap. If the cap is used up, Faultline falls back to plain rules and still finds the cause by experiment.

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
- **Agents never decide and never touch the shop.** They pick from lists that code gives them, and anything outside the list is stopped and shown.
- **Two causes at once are handled.** When no single suspect explains the failure, code works out which changes only do harm together and which broke separately.
- **Every step is saved before the next one starts,** in a chained record where editing an old row breaks every row after it.
- **Customer text never reaches an agent,** whatever it says, because Faultline tracks where each piece of text came from.
- **It remembers.** A failure it has seen before gets its old cause tested first, but never trusted without the test.

There is more in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), and the ideas and software it builds on are credited in [docs/TECHNOLOGY.md](docs/TECHNOLOGY.md).

## Measured results

I wrote three exams of twelve outages each, all with misleading changes mixed in and about half with two causes at once. Naming only half of a two-part cause counts as wrong, and whatever is left over from twelve is a case where the method declined to answer.

| Method | Exam 1 | Exam 2 | Exam 3 |
| --- | --- | --- | --- |
| Blame the newest change | 0 right, 12 wrong | 0 right, 12 wrong | 0 right, 12 wrong |
| One Claude Opus 5.6 call that reads all the evidence | 12 right, 0 wrong | 12 right, 0 wrong | 12 right, 0 wrong |
| My agents, with no experiments | 10 right, 2 wrong | 9 right, 3 wrong | 8 right, 4 wrong |
| My experiments, with no AI | 8 right, 0 wrong | 10 right, 0 wrong | 11 right, 0 wrong |
| Faultline | 8 right, 0 wrong | 10 right, 0 wrong | 11 right, 0 wrong |

The honest reading is that in a shop this small, one strong model that reads everything is very good at naming the cause, and Faultline does not beat it on that. What the single call can't do is show that it is right, or hand you a repair that has already been tested, and it was free to say "I don't know" but never did. Faultline's final answer was never wrong in these runs, and when it couldn't finish a proof it left the shop alone and said so.

Two more things are worth knowing when you read the table. Blaming the newest change scores zero because I put a harmless change last in every outage on purpose, so that row shows the trap working and not how often the rule fails in real life. And the experiments score the same with or without the agents, so what the agents add is speed (24 experiments on average instead of 28 in exam 3) and an explanation a person can read, while the experiments are what make the answer safe.

There are three exams because the first two exposed real flaws. The first showed that one of my extra tests could reject a true cause by luck, and that I was measuring a slow bank as faster than it was. In the second, half of a two-part cause passed as proven (the repair test caught it before anything touched the shop), and there was no single repair for a bug and an outside failure at the same time. Once I had fixed something because of an exam, that exam was no longer a fair test, so I wrote a new one and committed it before grading. In the one outage Faultline still declined in exam 3, the second fault only showed up in two of three copies, which is not enough for it to call a proof.

The agents also practice. A Saboteur agent invents outages, a Coach agent writes advice from what the Lead got wrong, and advice is kept only if it fixes some drills and breaks none. Of four pieces of advice, one was kept, and it took the Lead's first guess from 3 to 5 right out of 7 drills. You can see every drill, exam and rejected piece of advice on the Practice page, and rerun them with `scripts/arena.ts`.

## Run it yourself

You need Node 22 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
npm run gate       # types, lint, unit tests and a production build
npm run e2e        # breaks and repairs the real shop in Chromium
```

Everything above works with no keys. To turn on live AI for outages you build yourself, copy `.env.example` to `.env.local`, fill it in, and run the SQL in `supabase/migrations` on a Supabase project. The spending caps are $5 in total, $1 a day and 60 calls per visitor per day, and they are enforced in the database before each call.

## What it does not do yet

The shop is small and it is mine, so these results say nothing yet about a large company's systems. A real team would need adapters for its telemetry, its deploy history and a staging build, and I have not built those. Experiments prove what caused the rebuilt outage, and the gradual rollout is what checks the repair on the live shop. If a failure depends on something nobody recorded, Faultline can't rebuild it, and it says so and hands over everything it ruled out.

## Credits

Built by Arvind Vivekanandan during the Zyrelyx Global AI Hackathon in December 2026, with help from Claude Code. It uses Next.js, React, PGlite, Tailwind CSS, Supabase, Claude Opus 5.6 and Claude Haiku 5.5. The full list with licenses is in [docs/TECHNOLOGY.md](docs/TECHNOLOGY.md).
