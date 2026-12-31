# Submission: Faultline (YouTube and Devpost)

Zyrelyx Global AI Hackathon. Deadline: December 31, 2026, 7:15 AM PST.
Copy each field as is. Every number comes from `README.md` and the files in `src/data`.

Everything to upload goes in this folder, `/Users/arvind/Documents/Hackathons/Zyrelyx Global AI Hackathon 2026/faultline/submission`.

| File | Where it goes |
|---|---|
| `faultline-demo.mp4` | YouTube video, 2:38, 1440p, captions already in the picture |
| `faultline-demo.srt` | YouTube captions (for search and translation; the picture has them too) |
| `faultline-source.zip` | Devpost file upload |
| `youtube-thumbnail.png` | YouTube thumbnail, 1280x720 |
| `devpost-thumbnail.png` | Devpost thumbnail, 3:2 |
| `gallery-01.png` to `gallery-06.png` | Devpost image gallery, in that order |

## Before you submit

- [x] The GitHub repo is public.
- [ ] The video is on YouTube as **Public**, between 2 and 4 minutes long, with its captions and thumbnail.
- [ ] Its URL is pasted into the Devpost form.
- [ ] https://prove-faultline.vercel.app opens in a private window.

# Part 1: YouTube

**Title**

```
Faultline: an outage responder that proves the cause by experiment
```

**Description**

```
When a website breaks, the last change usually gets the blame, and it is often innocent. Faultline lets AI agents suggest what went wrong, then rebuilds the outage in throwaway copies and tests every suggestion before it repairs anything.

In this video I break a small online shop in two ways at once. The first two answers both fail their tests, the lead agent reads what the copies did, and its second answer is the one that gets proven and repaired. The shop is a demo I built, and the agents' answers in this outage are played back from a real live run.

Try it, with no account: https://prove-faultline.vercel.app
Source: https://github.com/ArvindVivek/faultline

Chapters
0:00 The last change gets the blame
0:31 Breaking the shop
0:45 Agents name the suspects
1:00 Testing each one on copies
1:14 The second look
1:30 The proven repair
1:44 What agents can't do
1:59 Proven by code, saved at every step
2:12 All 55 outages
2:27 Try it yourself

Everything in the app is real footage of the live site. Waiting time between steps is cut.

Built for the Zyrelyx Global AI Hackathon.
```

**Tags**

```
ai agents, outage, incident response, root cause, sre, multi agent, claude, postgres, pglite, nextjs, hackathon
```

**Settings**

- Made for kids: No
- Altered or synthetic content: No (real recording, real voice, plain motion graphics)
- Category: Science & Technology
- Visibility: Public

# Part 2: Devpost

## 1. Project overview

**Project name**

```
Faultline
```

**Elevator pitch**

```
An AI outage responder that has to prove its answer. Agents suggest causes, Faultline tests each one on rebuilt copies of the broken system, and only a proven cause gets repaired.
```

## 2. Project details

**About the project**

```markdown
## Inspiration
When a website goes down, the first question is what changed last, and whoever shipped that change has a bad afternoon even when they had nothing to do with it. AI tools for this are getting good at reading logs and telling you what probably happened, but an answer like that is still a guess, and acting on a wrong guess during an outage can make things worse. I kept coming back to the idea that a scientist wouldn't accept it, because they would take the suspect out, see if the problem goes away, put it back, and see if it returns.

So I built an outage responder that has to work that way. The agents are free to have ideas, but none of those ideas count until an experiment backs them up.

## What it does
Faultline watches over a small online shop that runs in your browser tab, with a real Postgres database behind it. You pick a way to break it (or build your own outage out of ten faults), and then three investigator agents read the requests, the database and the recent changes, while a Lead agent turns what they found into rival theories.

Each theory then goes to the lab. Faultline rebuilds the same outage in throwaway copies and runs the shop without the suspect, with the suspect put back, with only the suspect, and with an unrelated change plus a restart, since plenty of outages go away after any restart and that makes the wrong fix look like a cure. If no theory survives, the Lead sees what every copy did and answers again, and its new ideas have to pass the same tests. A Skeptic agent picks extra tests to try to break the winning answer.

Once a cause is proven, the repair is tried on failing copies first and then goes to 10%, 50% and finally all of the shoppers, and it is taken back if it doesn't help. Repairs that touch the database, turn shoppers away or take orders without charging wait for a person to approve them. A database change can't be tried on 10% of shoppers, so that kind goes live all at once, and if it doesn't help Faultline says so and asks for a person.

The engine does all of this in seconds, which was way too fast to follow when I first built it. So the app plays it back one step at a time, from the alarm to a final report, with the actual traces, queries, logs and test runs under every step and the fix as a pull request with its diff, and you can pause it, step through it or replay it later. The live repair really does wait until you get to that step. There are also seven past incidents in there when you first open it, and those are real runs I made earlier, marked as samples.

## How I built it
The part I'm happiest with is that the outage can be rebuilt at all. The shop runs on its own clock with its own random numbers, so the same changes and the same recorded shoppers always give the same failure. Postgres is real (PGlite, which is Postgres compiled to WebAssembly), and I charge time for each page of data a query reads, so dropping an index slows the shop down for the real reason and a fast laptop can't hide it.

The agents use Claude Haiku 5.5 for reading evidence and Claude Opus 5.6 for the Lead. They only hand back ids and short text in a fixed shape, and code checks every one of those against what really exists, so an agent can't run a command or invent a suspect. The function that says "proven" is short, plain code with no AI in it. Every step is saved in a chained journal before the next one starts, which means you can stop the engine halfway, reload the page, and it carries on without doing anything twice.

I wrote the agent engine, the journal, the lab, the memory and the test suite myself instead of using an agent framework. The website is Next.js on Vercel, and Supabase keeps saved answers and a strict spending cap for live AI calls.

## Challenges I ran into
The hardest bug was one where Faultline was confidently wrong. With two faults at once, a slow second one sometimes hadn't shown up by the time a copy stopped, so the copy looked healthy and half of the cause passed as the whole thing. To see how bad it was I ran every outage a visitor can build, which is ten faults alone and 45 pairs, and it got 42 of 55 right, with 6 incomplete or wrong proofs and 7 where it found nothing. Now the copies keep serving new shoppers well after the recording ends, and all 55 come out right. I used that same set to find the flaw, so I treat it as coverage and not as a score on problems it has never seen.

My own scoring had hidden part of this as well, because it only looked at outages that ended repaired. I regraded everything on what was proven, and the results in the README include the one that was wrong.

## Accomplishments that I'm proud of
There is an outage in the app called "One answer is not enough" where both of the Lead's first theories fail. It reads the results, works out that two separate things broke, and the second answer is the one that gets proven. Watching that happen in a live run for the first time was great, because it was the whole idea working without me. I haven't measured how often that second try helps, and it is one outage I picked because it went that way.

I'm also glad I compared it with something simple. I wrote four exams of twelve outages, and a single Claude Opus call that reads all the evidence got 12, 12, 12 and 9 right, while Faultline got 8, 11, 11 and 12 as it improved. The last exam leans on the kind of outage I had just fixed and its combinations are also in the set of 55, so I wouldn't read 12 against 9 as a win. So on a shop this small one strong model is very good at naming the cause, and what it can't do is show that it's right or hand you a repair that has already been tested.

## What I learned
Most of the reliability came from the experiments and not from better prompts. The lab with no AI at all scores the same as the full system, and what the agents add is that it needs fewer experiments (24 instead of 31 on average in the last exam) and that a person can read why. I also learned that a test which can't fail for the wrong reason takes real work to design, since one of my early ones rejected true causes just because a quieter crowd of shoppers never triggered the problem.

## What's next for Faultline
The shop is mine and it is small, so the next step is a real system. That needs adapters for a team's telemetry and deploy history, and a staging build that can be started from a snapshot, because the experiments only mean something if the copy fails the same way the real thing did. I'd start with a single service and its database, since that is where a rebuild is realistic and where a lot of the painful outages happen anyway.

After that I want the memory to do more. Right now Faultline tests an old cause first when it sees the same failure again, and over time a team would build up a set of outages with proven causes. Those could run against every new deploy before it ships, so a problem you have already paid for once gets caught on a copy instead of by your customers.
```

**Built with**

```
typescript, next.js, react, postgresql, pglite, webassembly, web-workers, claude, supabase, vercel, tailwindcss, zod, vitest, playwright
```

**"Try it out" links**

```
https://prove-faultline.vercel.app
https://github.com/ArvindVivek/faultline
```

**Image gallery** (upload in this order)

1. `gallery-01.png`: Both first theories fail, the Lead thinks again, and its second answer passes every test
2. `gallery-02.png`: How the shop, engine, experiments, journal and agents fit together
3. `gallery-03.png`: The live shop at the moment it breaks
4. `gallery-04.png`: The repair, tested on failing copies and then rolled out step by step
5. `gallery-05.png`: Every outage a visitor can build, before and after the fix
6. `gallery-06.png`: The journal, where every step can be checked

**Demo video URL**

[paste the YouTube URL after upload]

## 3. Additional info

### File upload (project zip)
/Users/arvind/Documents/Hackathons/Zyrelyx Global AI Hackathon 2026/faultline/submission/faultline-source.zip
(7.7 MB, the code without this folder. Kept out of git. A fresh unzip, install and `npm run gate` passed on Dec 30.)

[This hackathon's own questions go here once they are pasted from the form.]
