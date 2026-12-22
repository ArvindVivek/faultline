import { ArrowRight, Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { cx } from "../classes";
import { CodeDiff, TraceView } from "../evidence/evidence";
import { Logo } from "../logo";
import type { heroData, LogStep } from "./data";
import { BREAK_IT, incidentPath } from "./parts";

const LINKS = [
  ["Product", "#investigate"],
  ["Architecture", "#architecture"],
  ["Results", "#results"],
  ["How it works", "/app/how-it-works"],
] as const;

export function TopBar() {
  return (
    <header className="lp-nav">
      <div className="lp-wrap flex h-16 items-center gap-8">
        <Link href="/" aria-label="Faultline home" className="tap inline-flex items-center">
          <Logo />
        </Link>
        <nav aria-label="Main" className="ml-auto flex items-center gap-1 max-md:hidden">
          {LINKS.map(([name, href]) => (
            <Link key={name} href={href} className="rounded-md px-3 py-2 text-sm text-ink-2 transition-colors hover:text-ink">
              {name}
            </Link>
          ))}
        </nav>
        <Link href="/app" className="lp-button lp-button-small tap max-md:ml-auto">
          Open the app
        </Link>
      </div>
    </header>
  );
}

type HeroFacts = Awaited<ReturnType<typeof heroData>>;

export function Hero({ facts }: { facts: HeroFacts }) {
  return (
    <section aria-labelledby="top-title" className="lp-hero">
      <div className="lp-wrap">
        <h1 id="top-title" className="lp-h1">
          Prove what broke, <br className="max-sm:hidden" />
          then ship the fix
        </h1>
        <p className="mt-5 max-w-[60ch] text-lg text-ink-2 sm:text-[17px] sm:leading-[27px]">
          AI agents read the traces, logs and database, and name suspects. Faultline replays the outage with and without each one. Code decides which is proven.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href={BREAK_IT} className="lp-button lp-button-main">
            Break the shop <ArrowRight size={16} aria-hidden />
          </Link>
          <Link href={incidentPath(facts.id)} className="lp-button">
            See a past incident
          </Link>
        </div>
        <p className="mt-4 text-sm text-ink-3">Try it on a demo shop that runs in your browser.</p>
        <IncidentScreen facts={facts} />
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- the incident screen

function IncidentScreen({ facts }: { facts: HeroFacts }) {
  return (
    <figure className="lp-frame mt-14 sm:mt-18" aria-label={`Incident ${facts.id}, ${facts.title}, as Faultline recorded it`}>
      <div className="flex min-h-12 items-center gap-2 border-b px-4 text-sm">
        <span className="text-ink-3 max-sm:hidden">Incidents</span>
        <ChevronRight size={13} aria-hidden className="text-ink-3 max-sm:hidden" />
        <span className="num text-ink-2">{facts.id}</span>
        <span className="min-w-0 truncate font-medium">{facts.title}</span>
        <Link href={incidentPath(facts.id)} className="lp-link ml-auto shrink-0 text-xs">
          Open<span className="max-sm:hidden"> this incident</span> <ArrowRight size={13} aria-hidden />
        </Link>
      </div>
      <div className="lp-screen">
        <StepLog steps={facts.steps} />
        <div className="lp-screen-main min-w-0 space-y-4 p-4 sm:p-5">
          <OutageChart chart={facts.chart} />
          <TraceView trace={facts.trace} />
          <CodeDiff change={facts.fix} meta="fix, 1 of 2 files" />
        </div>
        <Properties facts={facts} />
      </div>
    </figure>
  );
}

const DOT: Record<LogStep["tone"], string> = { fail: "bg-fail", ok: "bg-ok", plain: "bg-ink-3" };

function StepLog({ steps }: { steps: LogStep[] }) {
  return (
    <div className="lp-screen-log min-w-0 p-4">
      <p className="text-xs font-medium text-ink-2">Steps</p>
      <ol className="mt-3 space-y-2.5">
        {steps.map((s, i) => (
          <li key={i} className="lp-step break-inside-avoid">
            <span aria-hidden className={cx("mt-[7px] size-1.5 rounded-full", DOT[s.tone])} />
            <div className="min-w-0">
              <p className="flex items-baseline justify-between gap-2 text-xs">
                <span className="min-w-0">{s.title}</span>
                <span className="num shrink-0 text-2xs text-ink-3">{s.at}</span>
              </p>
              {s.lookups.length > 0 && (
                <ul className="num mt-1 space-y-1 text-2xs">
                  {s.lookups.map((l) => (
                    <li key={l.call} className="max-sm:not-first:hidden">
                      <span className="block [overflow-wrap:anywhere] text-accent">{l.call}</span>
                      <span className="block text-ink-3">{l.result}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Failing requests over the outage, with every change on the same clock right below. */
function OutageChart({ chart }: { chart: HeroFacts["chart"] }) {
  const x = (at: number) => (at / chart.end) * 100;
  const top = Math.max(...chart.points.map((p) => p.rate)) * 1.12;
  const line = [{ at: 0, rate: 0 }, ...chart.points].map((p, i) => `${i ? "L" : "M"}${x(p.at).toFixed(2)} ${(100 - (p.rate / top) * 100).toFixed(2)}`).join("");
  return (
    <figure className="overflow-hidden rounded-lg border border-line-strong bg-panel">
      <figcaption className="flex min-h-9 items-center justify-between gap-3 border-b bg-raised/50 px-3 text-xs text-ink-2">
        <span className="min-w-0 truncate">Failing requests, all pages</span>
        <span className="num shrink-0 text-fail">peak {chart.peak}</span>
      </figcaption>
      <div className="px-3 pt-3 pb-2.5">
        <div className="relative h-24">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full overflow-visible">
            <path d="M0 100H100M0 50H100" className="stroke-line" vectorEffect="non-scaling-stroke" />
            <path d={`${line}L100 100Z`} className="fill-fail-soft" />
            <path d={line} fill="none" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="stroke-fail" />
          </svg>
          <span className="absolute inset-y-0 border-l border-dashed border-ink-3" style={{ left: `${x(chart.alarm)}%` }}>
            <span className="absolute top-0 right-2 text-2xs whitespace-nowrap text-ink-2">Alarm</span>
          </span>
        </div>
        <ul className="mt-1.5">
          {chart.changes.map((c) => {
            const late = x(c.at) > 45;
            return (
              <li key={c.name} className="lp-lane border-t text-2xs" style={{ "--at": `${x(c.at)}%` } as CSSProperties}>
                <span aria-hidden className={cx("lp-lane-mark", c.cause ? "bg-accent" : "bg-ink-3")} />
                <span className={cx("lp-lane-name num", late && "lp-lane-late", c.cause ? "text-ink" : "text-ink-3")}>
                  <span className="whitespace-nowrap">{c.name}</span>
                  {c.cause && <span className="font-sans tracking-normal text-accent">cause</span>}
                </span>
              </li>
            );
          })}
        </ul>
        <p aria-hidden className="num flex justify-between border-t pt-1.5 text-2xs text-ink-3">
          <span>0 s</span>
          <span>{chart.end / 1000} s of shop time</span>
        </p>
      </div>
    </figure>
  );
}

function Properties({ facts }: { facts: HeroFacts }) {
  const rows: [string, ReactNode][] = [
    ["Status", <span key="s" className="inline-flex items-center gap-1.5"><Check size={13} strokeWidth={2.6} aria-hidden className="text-ok" /> Resolved</span>],
    ["Alarm", <span key="a" className="text-fail">{facts.alarm}</span>],
    ["Error", <span key="e" className="num">{facts.error}</span>],
    ["Proven cause", <span key="c" className="num block space-y-1 whitespace-pre-line">{facts.causes.map((c) => <span key={c} className="block">{c.replace(/ (?=\d+ →)/, "\n")}</span>)}</span>],
    ["Copies run", <span key="r" className="num">{facts.copies}</span>],
    ["Requests replayed", <span key="q" className="num">{facts.requests}</span>],
    ["Alarm to closed", <span key="t"><span className="num">{facts.took}</span>, with saved AI answers</span>],
    ["Journal", <span key="j"><span className="num">{facts.rows}</span> rows, last hash <span className="num">{facts.lastHash}</span></span>],
  ];
  return (
    <dl className="lp-screen-side text-xs">
      {rows.map(([name, value]) => (
        <div key={name} className={name === "Proven cause" ? "max-md:col-span-2" : undefined}>
          <dt className="text-ink-3">{name}</dt>
          <dd className="mt-0.5 min-w-0 [overflow-wrap:anywhere] text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
