"use client";

import { Check, ChevronRight, CircleHelp, ShieldX, X, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import benchJson from "@/data/bench.json";
import exam1Json from "@/data/exam-1.json";
import exam2Json from "@/data/exam-2.json";
import exam3Json from "@/data/exam-3.json";
import practiceJson from "@/data/practice.json";
import sweepJson from "@/data/sweep.json";
import type { BenchData, BenchRow, PracticeData, PracticeVersion } from "@/lib/client-types";
import { plural } from "@/lib/format";
import { Explained } from "./explained";
import { SweepSection, type SweepData } from "./sweep";
import { PAGE, PageTop } from "./page-top";
import { cx, Tag } from "./ui";

const BENCH = benchJson as unknown as BenchData;
const EXAM_1 = exam1Json as unknown as BenchData;
const EXAM_2 = exam2Json as unknown as BenchData;
const EXAM_3 = exam3Json as unknown as BenchData;
const PRACTICE = practiceJson as unknown as PracticeData;
const SWEEP = sweepJson as unknown as SweepData;

/** "wrong_proof": a wrong cause passed as proven, and testing the repair caught it. */
type Result = BenchRow["results"][string];
const RESULT: Record<Result, { word: string; icon: LucideIcon; className: string }> = {
  right: { word: "Right", icon: Check, className: "text-ink font-medium" },
  wrong: { word: "Wrong", icon: X, className: "text-ink-2" },
  wrong_proof: { word: "Proved wrongly, repair failed", icon: ShieldX, className: "text-ink font-medium" },
  unsure: { word: "Did not say", icon: CircleHelp, className: "text-ink-3" },
};

function date(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function PracticePage() {
  return (
    <div className={PAGE}>
      <PageTop title="Practice" line="We broke the shop on purpose, so we know every true cause. How often is each method right?" />
      <SweepSection data={SWEEP} measured={date(SWEEP.generatedAt) && `Measured in ${date(SWEEP.generatedAt)}.`} />
      <BenchSection data={BENCH} />
      <Exams latest={BENCH} />
      <PracticeSection data={PRACTICE} />
    </div>
  );
}

function Block({ id, title, line, children }: { id: string; title: string; line: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-20">
      <h2 id={id} className="font-display text-[28px] leading-tight tracking-tight">
        {title}
      </h2>
      <p className="mt-1.5 max-w-[60ch] text-base text-ink-2">{line}</p>
      <div className="mt-7">{children}</div>
    </section>
  );
}

function More({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group/more mt-4 rounded-2xl border bg-panel">
      <summary className="flex min-h-12 list-none items-center justify-between px-5 font-medium text-ink-2 hover:text-ink">
        {title}
        <ChevronRight size={15} aria-hidden className="transition-transform duration-200 group-open/more:rotate-90" />
      </summary>
      <div className="border-t">{children}</div>
    </details>
  );
}

function Mark({ result }: { result: Result | undefined }) {
  if (!result) return <span className="text-ink-3">Not run</span>;
  const r = RESULT[result];
  return (
    <span className={cx("inline-flex gap-1.5", result === "wrong_proof" ? "max-w-32 items-start" : "items-center whitespace-nowrap", r.className)}>
      <r.icon size={13} className={cx("shrink-0", result === "wrong_proof" && "mt-px")} strokeWidth={result === "right" ? 3 : 2} aria-hidden />
      {r.word}
    </span>
  );
}

function BenchSection({ data }: { data: BenchData }) {
  const { rows, methods } = data;
  const count = (id: string, r: Result) => rows.filter((x) => x.results[id] === r).length;
  return (
    <Block id="bench" title="Who names the true cause?" line={`The newest exam: the same ${rows.length} outages for every method. One dot is one outage.`}>
      <ul className="space-y-2.5">
        {methods.map((m) => {
          const right = count(m.id, "right");
          const ours = m.id === "faultline";
          return (
            <li key={m.id} className={cx("grid items-center gap-x-6 gap-y-3 rounded-2xl border bg-panel px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto_92px]", ours && "border-ember/50")}>
              <span>
                <span className="block text-lg font-medium">{m.name}</span>
                <span className="text-ink-2">{m.what}</span>
              </span>
              <span aria-hidden className="flex gap-1.5">
                {rows.map((r, i) => (
                  <span key={r.drillId} className={cx("arrive size-3.5 rounded-full", i < right ? (ours ? "bg-ember" : "bg-ink-2") : "border-2 border-press")} style={{ animationDelay: `${i * 45}ms` }} />
                ))}
              </span>
              <span className="font-display text-2xl font-semibold sm:text-right">
                {right} <span className="text-base font-normal text-ink-2">of {rows.length}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 max-w-[70ch] text-ink-2">One strong AI is good at naming a cause in a shop this small. It cannot show that it is right, and it never tried a repair. Faultline does both.</p>
      <More title="Every outage and every answer">
        <div className="py-2">
      {/* Phones stack each drill with its answers under it. The roles keep it a table for screen readers. */}
          <div>
            <table role="table" aria-label="Every drill and answer" className="w-full text-left max-sm:block">
              <thead className="max-sm:sr-only">
                <tr role="row" className="border-b text-xs text-ink-3">
                  <th scope="col" className="px-4 py-2 font-medium sm:px-6">
                    Drill and true cause
                  </th>
                  {methods.map((m) => (
                    <th key={m.id} scope="col" className="px-3 py-2 font-medium last:pr-6">
                      {m.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="max-sm:block">
                {rows.map((r) => (
                  <tr key={r.drillId} role="row" className="border-b last:border-b-0 max-sm:block max-sm:px-4 max-sm:py-3">
                    <th scope="row" role="rowheader" className="min-w-44 font-normal max-sm:mb-2 max-sm:block sm:px-6 sm:py-2.5">
                      <span className="mr-2 font-medium">{r.title}</span>
                      {r.combined && <Tag>Two causes</Tag>}
                      <span className="block text-xs text-ink-2">
                        <Explained text={r.truth.join(" + ")} />
                      </span>
                    </th>
                    {methods.map((m) => (
                      <td key={m.id} role="cell" className="text-xs max-sm:flex max-sm:items-center max-sm:justify-between max-sm:gap-4 max-sm:py-1 sm:px-3 sm:py-2.5 sm:last:pr-6">
                        <span aria-hidden className="text-ink-2 sm:hidden">
                          {m.name}
                        </span>
                        <Mark result={r.results[m.id]} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t px-4 pt-3 pb-2 text-xs text-ink-3 sm:px-6">
            {data.note} {date(data.generatedAt) && `Measured in ${date(data.generatedAt)}.`}
          </p>
        </div>
      </More>
    </Block>
  );
}

/** Exams that exposed flaws. They stay public, because a fix made after seeing them cannot be graded on them. */
const EXAMS: { data: BenchData; found: string }[] = [
  { data: EXAM_1, found: "One of our extra tests could reject a true cause by luck, and a slow bank was measured as faster than it was." },
  { data: EXAM_2, found: "Half of a two-part cause was proven once, and the failed repair exposed it. We also had no single repair for a bug and an outside failure together." },
  { data: EXAM_3, found: "One second fault showed in only two of three copies, so nothing was claimed. A review then found half proofs outside the exams, and copies now run much longer." },
];
const NEWEST = "The table above. Written after those fixes and before they were graded. It leans on outages with two causes, the kind just fixed, and its fault combinations are also in the 55 above.";

function Exams({ latest }: { latest: BenchData }) {
  const exams = [...EXAMS, { data: latest, found: NEWEST }];
  const count = (d: BenchData, id: string) => d.rows.filter((x) => x.results[id] === "right").length;
  return (
    <Block id="exams" title="Every exam, also the bad ones" line="Each exam showed us a flaw. We fixed it and wrote a new one.">
      <ol className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {exams.map(({ data }, i) => (
          <li key={i} className="rounded-2xl border bg-panel p-5">
            <span className="text-ink-2">Exam {i + 1}</span>
            <span aria-hidden className="mt-4 flex h-28 items-end gap-3">
              {(["faultline", "solo"] as const).map((id) => (
                <span key={id} className={cx("w-9 rounded-t-md", id === "faultline" ? "bg-ember" : "bg-press")} style={{ height: `${(count(data, id) / data.rows.length) * 100}%` }} />
              ))}
            </span>
            <span className="mt-3 block">
              <span className="font-medium text-ember">Faultline {count(data, "faultline")}</span>
              <span className="block text-ink-2">One AI {count(data, "solo")}</span>
              <span className="block text-ink-3">of {data.rows.length}</span>
            </span>
          </li>
        ))}
      </ol>
      <More title="What each exam taught us">
        <ol className="divide-y">
          {exams.map(({ data, found }, i) => (
            <li key={i} className="px-5 py-3.5 text-ink-2">
              <span className="font-medium text-ink">Exam {i + 1}.</span> {found}
              {data.rows.some((r) => r.results.faultline === "wrong_proof") && " Faultline proved one cause wrongly in this one."}
            </li>
          ))}
        </ol>
      </More>
    </Block>
  );
}

function PracticeSection({ data }: { data: PracticeData }) {
  const { versions, drills } = data;
  return (
    <Block id="tree" title="Advice has to earn its place" line="After a miss, an AI writes one piece of advice for the Lead. It stays only if it fixes outages and breaks none.">
      <Tree versions={versions} />
      <More title={`The ${plural(drills.length, "outage")} it practiced on`}>
        <p className="px-5 pt-4 text-ink-2">
          {data.note} Outages with no single right answer were thrown away. These were checked with the shorter copies used before the fix above, so some would pass today.
        </p>
        <ul className="divide-y px-5 pb-2">
          {drills.map((d) => (
            <li key={d.id} className="flex items-start gap-3 py-3">
              {d.accepted ? <Check size={15} strokeWidth={3} aria-label="Used" className="mt-0.5 shrink-0" /> : <X size={15} aria-label="Thrown away" className="mt-0.5 shrink-0 text-ink-3" />}
              <span className={d.accepted ? undefined : "text-ink-3"}>
                {d.title}
                {!d.accepted && <span className="block">{d.why}</span>}
              </span>
            </li>
          ))}
        </ul>
      </More>
    </Block>
  );
}

/** Kept advice runs down the trunk. Rejected advice is a side branch that ends. */
function Tree({ versions }: { versions: PracticeVersion[] }) {
  const lastKept = versions.reduce((n, v, i) => (v.kept ? i : n), 0);
  return (
    <ol className="mt-4">
      {versions.map((v, i) => (
        <li key={v.id} className="relative flex gap-4">
          <svg width="44" aria-hidden className="absolute inset-y-0 left-0 h-full overflow-visible text-ink-3">
            {i > 0 && i <= lastKept && <line x1="9" x2="9" y1="0" y2="100%" stroke="currentColor" strokeWidth="1.5" className={i === lastKept ? "hidden" : ""} />}
            {i === 0 && lastKept > 0 && <line x1="9" x2="9" y1="22" y2="100%" stroke="currentColor" strokeWidth="1.5" />}
            {i === lastKept && i > 0 && <line x1="9" x2="9" y1="0" y2="22" stroke="currentColor" strokeWidth="1.5" />}
            {v.kept ? (
              <circle cx="9" cy="22" r="4.5" className="fill-ink stroke-canvas" strokeWidth="3" />
            ) : (
              <>
                <path d="M9 4C9 22 16 22 28 22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
                <circle cx="32" cy="22" r="4" fill="var(--canvas)" stroke="currentColor" strokeWidth="1.5" />
              </>
            )}
          </svg>
          <div className="min-w-0 flex-1 border-b py-3 pl-14">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="num text-xs text-ink-3">{v.id}</span>
              <span className={cx("text-xs font-semibold", v.kept ? "text-ink" : "text-ink-3")}>{v.parent === null ? "Starting point" : v.kept ? "Kept" : "Rejected"}</span>
              <span className="text-xs text-ink-2">
                <span className="num text-ink">
                  {v.score} of {v.total}
                </span>{" "}
                drills right
                {v.parent !== null && `. Fixed ${v.fixed}, broke ${v.broke}`}
              </span>
            </div>
            {v.parent !== null && <p className={cx("mt-1", v.kept ? "text-ink" : "text-ink-2")}>{v.reason}</p>}
            {v.parent !== null && (
              <details>
                <summary className="tap inline-flex list-none items-center text-ink-3 underline decoration-ink-3 underline-offset-[3px] hover:text-ink">Read the advice</summary>
                <p className="mt-1 max-w-[82ch] text-ink-2">{v.lesson}</p>
              </details>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
