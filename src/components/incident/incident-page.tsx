"use client";

import { ArrowDown, Brain, Play } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { IncidentView, Phase } from "@/core/types";
import { useFaultline } from "@/lib/faultline-context";
import { causeTitle, clock, day, phaseNow, plural, provenTheory, speed, symptom } from "@/lib/format";
import { useShell } from "../shell-context";
import { Button, buttonClass, cx, Empty, Skeleton, StatusIcon, StatusText } from "../ui";
import { ExperimentGrid } from "./experiment-grid";
import { BlockedRows, Investigators, SourceTag } from "./investigators";
import { Journal } from "./journal";
import { incidentStatus, Properties, Stepper } from "./properties";
import { Approval, DecisionButtons, RepairSection, Rollout } from "./repair";
import { Later, Section } from "./section";
import { Skeptic } from "./skeptic";
import { Timeline } from "./timeline";

const PLACE: Record<Phase, string> = {
  investigate: "investigators",
  theorize: "experiments",
  experiment: "experiments",
  challenge: "skeptic",
  repair: "repair",
  approve: "approval",
  rollout: "rollout",
  closed: "outcome",
};

export function IncidentPage({ id }: { id: string }) {
  const { incidents, status } = useFaultline();
  const view = incidents.find((i) => i.id === id);
  if (view) return <Loaded key={view.id} view={view} />;
  if (status === "booting") return <Waiting />;
  return (
    <Empty title={`There is no ${id} in this browser`} action={<Link href="/app/incidents" className={buttonClass()}>See all incidents</Link>}>
      Incidents are kept only in the browser that ran them. This one was cleared, or it happened somewhere else.
    </Empty>
  );
}

function Waiting() {
  return (
    <div role="status" aria-label="Loading the incident" className="space-y-4 px-4 py-6 sm:px-6">
      <Skeleton className="h-6 w-64" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <Skeleton className="h-36 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

function Loaded({ view }: { view: IncidentView }) {
  const { engine, resumeEngine, approve, decline, tick, incidents } = useFaultline();
  const [tab, setTab] = useState<"story" | "journal">("story");
  const isOpen = view.outcome === "open";
  const stopped = isOpen && engine === "stopped";
  const waiting = view.approval === "waiting" && isOpen;
  const current = incidents[0]?.id === view.id && tick?.scenarioId === view.facts.scenarioId;
  const follow = useFollow(view.phase, isOpen && !stopped && tab === "story");
  const decisionInView = useInView("approval", waiting && tab === "story");
  const { fingerprint, baseline } = view.facts;
  const usual = baseline.routes.find((r) => r.route === fingerprint.route);
  const proven = provenTheory(view);
  const lead = view.agents.lead;

  return (
    <div className="grid flex-1 grid-cols-1 xl:grid-cols-[minmax(0,1fr)_256px] 2xl:grid-cols-[minmax(0,1fr)_288px]">
      <div className="flex min-w-0 flex-col xl:border-r">
        <header className="px-4 pt-5 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
            <StatusText status={incidentStatus(view, stopped)}>{stopped ? "Engine stopped" : phaseNow(view)}</StatusText>
            <span>
              {day(view.facts.openedAtWall)}, <span className="num">{clock(view.facts.openedAtWall)}</span>
            </span>
          </div>
          <h1 className="mt-1.5 text-2xl tracking-[-0.02em]">{view.facts.title}</h1>
          <p className="mt-1 text-base text-ink-2">
            <span className="font-medium text-fail">{symptom(fingerprint)}.</span> {usual && `Normally ${usual.errorRate < 0.01 ? "none fail" : `${Math.round(usual.errorRate * 100)}% fail`} and the slowest take ${speed(usual.p95)}.`}
          </p>
          {/* Wide screens show this in the side panel. */}
          {proven && (
            <p className="mt-1 text-base xl:hidden">
              <span className="text-ink-2">Proven cause:</span> <span className="font-medium">{causeTitle(view)}</span>
            </p>
          )}
          <div className="mt-4 xl:hidden">
            <Stepper view={view} stopped={stopped} across />
          </div>
          <div role="tablist" aria-label="Incident views" className="mt-4 flex gap-5">
            {(["story", "journal"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={cx("tap -mb-px flex h-9 items-center gap-1.5 border-b-2 font-medium transition-colors duration-(--fast)", tab === t ? "border-accent text-ink" : "border-transparent text-ink-2 hover:text-ink")}
              >
                {t === "story" ? "Investigation" : "Journal"}
                {t === "journal" && <span className="num text-2xs text-ink-3">{view.rows.length}</span>}
              </button>
            ))}
          </div>
        </header>
        <div className="border-t" />

        {stopped && (
          <div role="status" className="enter flex flex-wrap items-center justify-between gap-3 border-b bg-wait-soft px-4 py-3 sm:px-6">
            <p className="min-w-0">
              <span className="font-medium">The engine was stopped.</span> Everything up to step {view.rows.length} is saved.
            </p>
            <Button look="primary" onClick={resumeEngine}>
              <Play size={13} aria-hidden /> Resume
            </Button>
          </div>
        )}

        {tab === "journal" ? (
          <Journal view={view} />
        ) : (
          <>
            <Section id="timeline" title="What changed before it broke" note="A change right before an outage looks guilty. That is a reason to test it, not proof.">
              <Timeline view={view} live={current ? tick.series : undefined} />
            </Section>

            {view.memoryMatch && (
              <div className="enter flex items-start gap-3 border-b px-4 py-4 sm:px-6">
                <Brain size={16} aria-hidden className="mt-0.5 shrink-0 text-accent" />
                <p>
                  <span className="font-medium">
                    Seen before in{" "}
                    <Link href={`/app/incidents/${view.memoryMatch.incidentId}`} className="text-accent hover:underline">
                      {view.memoryMatch.incidentId}
                    </Link>
                    .
                  </span>{" "}
                  Tested first, not trusted.
                </p>
              </div>
            )}

            <Section id="investigators" title="What the investigators found" note="Three AI agents read the evidence. They can look things up, but they cannot change anything.">
              {!view.agents.traces && view.theories.length > 0 ? <Later>Not needed. The remembered cause was tested first.</Later> : <Investigators view={view} />}
              <BlockedRows view={view} />
            </Section>

            <Section
              id="experiments"
              title="Theories, tested by experiment"
              note="The same outage is rebuilt in throwaway copies of the shop. A theory is true only if every copy does what it predicts."
              aside={lead?.answer && <SourceTag source={lead.answer.source} />}
            >
              {view.theories.length > 0 ? (
                <>
                  {view.rebuild && !view.rebuild.matches && <p className="mb-3 rounded-md border border-wait-line px-3 py-2.5">{view.rebuild.note} No theory can be tested on a copy that does not match.</p>}
                  <ExperimentGrid view={view} paused={stopped} />
                </>
              ) : lead ? (
                <div className="space-y-3">
                  <p className="flex items-center gap-2 text-ink-2">
                    <StatusIcon status={stopped ? "wait" : "running"} /> The Lead is turning the findings into theories.
                  </p>
                  <Skeleton className="h-64 w-full" />
                </div>
              ) : (
                <Later>Starts when the investigators are done.</Later>
              )}
            </Section>

            <Section id="skeptic" title="The Skeptic tries to break the answer" note={proven || view.agents.skeptic ? "Extra tests, picked to catch a wrong answer before anything is repaired." : undefined}>
              <Skeptic view={view} />
            </Section>

            <Section id="repair" title="The repair">
              <RepairSection view={view} />
            </Section>

            <Section id="approval" title="Approval">
              {view.repair && view.approval !== null ? (
                <Approval view={view} repair={view.repair} stopped={stopped} onApprove={() => approve(view.id)} onDecline={() => decline(view.id)} />
              ) : (
                <Later>{isOpen ? "Waits for a repair that works on a copy." : "There was nothing to approve."}</Later>
              )}
            </Section>

            <Section id="rollout" title="Rollout to the live shop" note={view.rollout.length > 0 && view.repair?.gradual ? "The repaired part is compared with everyone else on live traffic." : undefined}>
              <Rollout view={view} running={isOpen && !stopped} />
            </Section>

            {!isOpen && view.summary && (
              <Section id="outcome" title={view.outcome === "resolved" ? "Resolved" : "Needs a person"}>
                <div className="flex items-start gap-2.5">
                  <StatusIcon status={view.outcome === "resolved" ? "ok" : "wait"} size={16} className="mt-[3px]" />
                  <div className="min-w-0">
                    <p className="max-w-[70ch] text-base">{view.summary}</p>
                    <p className="mt-1 text-ink-2">{plural(view.rows.length, "step")} in the journal, and every one can be checked.</p>
                    <NextSteps />
                  </div>
                </div>
              </Section>
            )}
          </>
        )}

        {waiting && !decisionInView && (
          <div className="enter sticky bottom-[calc(56px+env(safe-area-inset-bottom))] z-10 mt-auto flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t-2 border-wait bg-raised px-4 py-3 md:bottom-0 sm:px-6">
            <a href="#approval" onClick={() => setTab("story")} className="min-w-0 flex-1 basis-52">
              <span className="block font-semibold text-wait">Your approval is needed</span>
              <span className="block truncate text-ink">{view.repair?.title}</span>
            </a>
            <DecisionButtons onApprove={() => approve(view.id)} onDecline={() => decline(view.id)} disabled={stopped} />
          </div>
        )}
        {follow.paused && (
          <div className="pointer-events-none sticky bottom-[calc(68px+env(safe-area-inset-bottom))] z-10 flex justify-center md:bottom-4">
            <Button onClick={follow.resume} className="enter pointer-events-auto shadow-[0_6px_20px_rgb(0_0_0/0.5)]">
              <ArrowDown size={13} aria-hidden /> Follow the engine
            </Button>
          </div>
        )}
      </div>
      <aside aria-label="Incident facts" className="scroll-quiet border-t xl:sticky xl:top-12 xl:h-[calc(100dvh-48px)] xl:overflow-y-auto xl:border-t-0">
        <Properties view={view} />
      </aside>
    </div>
  );
}

function NextSteps() {
  const { openBreak } = useShell();
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <Button onClick={openBreak}>Break it another way</Button>
      <Link href="/app/memory" className={buttonClass("quiet")}>
        See what it learned
      </Link>
    </div>
  );
}

/** Keeps the working step on screen until the reader scrolls by themselves. */
function useFollow(phase: Phase, active: boolean) {
  const [following, setFollowing] = useState(true);
  const seen = useRef(phase);

  useEffect(() => {
    if (!active) return;
    const stop = () => setFollowing(false);
    const onKey = (e: KeyboardEvent) => {
      if (["PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End", " "].includes(e.key) && !document.querySelector("dialog[open]")) stop();
    };
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchmove", stop, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchmove", stop);
      window.removeEventListener("keydown", onKey);
    };
  }, [active]);

  useEffect(() => {
    if (seen.current === phase) return;
    seen.current = phase;
    if (following) document.getElementById(PLACE[phase])?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [phase, following]);

  return {
    paused: active && !following,
    resume() {
      setFollowing(true);
      document.getElementById(PLACE[phase])?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
  };
}

function useInView(id: string, active: boolean): boolean {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = active ? document.getElementById(id) : null;
    if (!el) return;
    const watch = new IntersectionObserver(([e]) => setInView(e?.isIntersecting ?? false), { threshold: 0.5 });
    watch.observe(el);
    return () => watch.disconnect();
  }, [id, active]);
  return active && inView;
}
