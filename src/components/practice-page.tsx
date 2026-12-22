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
import { Block, Facts, PAGE, PageTop } from "./page-top";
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
  right: { word: "Right", icon: Check, className: "text-ink" },
  wrong: { word: "Wrong", icon: X, className: "text-ink-3" },
  wrong_proof: { word: "Proved wrongly, repair failed", icon: ShieldX, className: "text-ink" },
  unsure: { word: "Did not say", icon: CircleHelp, className: "text-ink-3" },
};
const count = (d: BenchData, id: string, r: Result) => d.rows.filter((x) => x.results[id] === r).length;

const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);

function date(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function PracticePage() {
  const exams = [EXAM_1, EXAM_2, EXAM_3, BENCH];
  const solo = exams.map((d) => count(d, "solo", "right"));
  const ours = exams.map((d) => count(d, "faultline", "right"));
  const all = sum(exams.map((d) => d.rows.length));
  return (
    <div className={PAGE}>
      <PageTop title="Practice" line="The shop is broken on purpose, so every true cause is known. This is how often each method finds it." />
      <Facts
        items={[
          { name: "Every outage you can build", value: `${SWEEP.after.right} of ${SWEEP.rows.length} proven` },
          { name: "Newest exam, Faultline", value: `${ours.at(-1)} of ${BENCH.rows.length}` },
          { name: "Newest exam, one AI", value: `${solo.at(-1)} of ${BENCH.rows.length}` },
          { name: "All four exams, Faultline", value: `${sum(ours)} of ${all}` },
          { name: "All four exams, one AI", value: `${sum(solo)} of ${all}` },
        ]}
      />
      <SweepSection data={SWEEP} measured={date(SWEEP.generatedAt)} />
      <BenchSection data={BENCH} />
      <Exams latest={BENCH} />
      <PracticeSection data={PRACTICE} />
    </div>
  );
}

function More({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group/more border-t">
      <summary className="tap flex h-9 list-none items-center gap-2 px-4 text-xs font-medium text-ink-2 hover:bg-raised hover:text-ink focus-visible:-outline-offset-2 sm:px-6">
        <ChevronRight size={13} aria-hidden className="transition-transform duration-(--fast) group-open/more:rotate-90" />
        {title}
      </summary>
      <div className="border-t">{children}</div>
    </details>
  );
}

function Mark({ result }: { result: Result | undefined }) {
  if (!result) return <span className="text-ink-3">Not run</span>;
  const r = RESULT[result];
  return (
    <span className={cx("inline-flex items-center gap-1.5", r.className)}>
      <r.icon size={13} className="shrink-0" strokeWidth={result === "right" ? 2.8 : 2} aria-hidden />
      {r.word}
    </span>
  );
}

const HEAD = "h-8 px-3 text-left text-xs font-normal text-ink-3 first:pl-6 last:pr-6";

// ---------------------------------------------------------------- the newest exam

function BenchSection({ data }: { data: BenchData }) {
  const { rows, methods } = data;
  return (
    <Block id="bench" title="Who names the true cause?" line={`The newest exam: the same ${rows.length} outages for every method.`} meta={date(data.generatedAt)}>
      <ul className="border-t">
        {methods.map((m) => {
          const right = count(data, m.id, "right");
          const ours = m.id === "faultline";
          return (
            <li key={m.id} className={cx("grid grid-cols-[minmax(0,1fr)_64px] items-center gap-x-4 gap-y-1 border-b px-4 py-2 last:border-b-0 sm:px-6 lg:min-h-10 lg:grid-cols-[210px_minmax(0,1fr)_minmax(120px,280px)_64px]", ours && "bg-accent-soft")}>
              <span className="font-medium">{m.name}</span>
              <span className="text-ink-2 max-lg:col-span-2 max-lg:row-start-2">{m.what}</span>
              <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-press max-lg:col-span-2 max-lg:row-start-3">
                <span className={cx("block h-full", ours ? "bg-accent" : "bg-ink-3")} style={{ width: `${(right / rows.length) * 100}%` }} />
              </span>
              <span className="num text-right text-xs whitespace-nowrap max-lg:col-start-2 max-lg:row-start-1">
                {right} of {rows.length}
              </span>
            </li>
          );
        })}
      </ul>
      {/* Phones stack each drill with its answers under it. The roles keep it a table for screen readers. */}
      <table role="table" aria-label="Every drill and answer" className="w-full border-t text-left max-lg:block">
        <thead className="max-lg:sr-only">
          <tr role="row" className="border-b bg-panel">
            <th role="columnheader" scope="col" className={HEAD}>
              Outage and true cause
            </th>
            {methods.map((m) => (
              <th key={m.id} role="columnheader" scope="col" className={cx(HEAD, "py-1.5")}>
                {m.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-lg:block">
          {rows.map((r) => (
            <tr key={r.drillId} role="row" className="border-b transition-colors duration-(--fast) last:border-b-0 hover:bg-panel max-lg:grid max-lg:gap-x-8 max-lg:px-4 max-lg:py-3 sm:max-lg:grid-cols-2 sm:max-lg:px-6">
              <th scope="row" role="rowheader" className="font-normal max-lg:col-span-full max-lg:mb-1.5 max-lg:block lg:py-2 lg:pr-3 lg:pl-6">
                <span className="block font-medium">{r.title}</span>
                <span className="block text-xs text-ink-3">
                  <Explained text={r.truth.join(" + ")} />
                </span>
              </th>
              {methods.map((m) => (
                <td key={m.id} role="cell" className="text-xs max-lg:flex max-lg:items-center max-lg:justify-between max-lg:gap-4 max-lg:py-0.5 lg:px-3 lg:last:pr-6">
                  <span aria-hidden className="text-ink-2 lg:hidden">
                    {m.name}
                  </span>
                  <Mark result={r.results[m.id]} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t px-4 py-3 text-xs text-ink-2 sm:px-6 lg:pr-[calc(100%-92ch)]">
        {data.note} One strong AI is good at naming a cause in a shop this small, but it cannot show that it is right and it never tried a repair.
      </p>
    </Block>
  );
}

// ---------------------------------------------------------------- every exam

/** Exams that exposed flaws. They stay public, because a fix made after seeing them cannot be graded on them. */
const EXAMS: { data: BenchData; found: string }[] = [
  { data: EXAM_1, found: "One of our extra tests could reject a true cause by luck, and a slow bank was measured as faster than it was." },
  { data: EXAM_2, found: "Half of a two-part cause was proven once, and the failed repair exposed it. We also had no single repair for a bug and an outside failure together." },
  { data: EXAM_3, found: "One second fault showed in only two of three copies, so nothing was claimed. A review then found half proofs outside the exams, and copies now run much longer." },
];
const NEWEST = "The table above. Written after those fixes and before they were graded. It leans on outages with two causes, the kind just fixed, and its fault combinations are also in the 55 above.";

function Exams({ latest }: { latest: BenchData }) {
  const exams = [...EXAMS, { data: latest, found: NEWEST }];
  return (
    <Block id="exams" title="Every exam, also the bad ones" line="Outages found right, out of 12. Each exam showed a flaw, so we fixed it and wrote a new one.">
      <table role="table" aria-label="Every exam" className="w-full border-t text-left max-lg:block">
        <thead className="max-lg:sr-only">
          <tr role="row" className="border-b bg-panel">
            <th role="columnheader" scope="col" className={HEAD}>
              Exam
            </th>
            {latest.methods.map((m) => (
              <th key={m.id} role="columnheader" scope="col" className={cx(HEAD, "py-1.5")}>
                {m.name}
              </th>
            ))}
            <th role="columnheader" scope="col" className={HEAD}>
              What it taught us
            </th>
          </tr>
        </thead>
        <tbody className="max-lg:block">
          {exams.map(({ data, found }, i) => (
            <tr key={i} role="row" className="border-b align-top last:border-b-0 max-lg:block max-lg:px-4 max-lg:py-3 sm:max-lg:px-6">
              <th scope="row" role="rowheader" className="font-medium whitespace-nowrap max-lg:block lg:py-2.5 lg:pr-3 lg:pl-6">
                Exam {i + 1}
              </th>
              {data.methods.map((m) => (
                <td key={m.id} role="cell" className="num text-xs max-lg:flex max-lg:items-center max-lg:justify-between max-lg:py-0.5 lg:px-3 lg:py-3">
                  <span aria-hidden className="font-sans tracking-normal text-ink-2 lg:hidden">
                    {m.name}
                  </span>
                  <span className={cx("whitespace-nowrap", m.id === "faultline" && "text-accent")}>
                    {count(data, m.id, "right")} of {data.rows.length}
                  </span>
                </td>
              ))}
              <td role="cell" className="text-ink-2 max-lg:mt-1.5 max-lg:block lg:w-[42%] lg:py-2.5 lg:pr-6 lg:pl-3">
                {found}
                {count(data, "faultline", "wrong_proof") > 0 && " Faultline proved one cause wrongly in this one."}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Block>
  );
}

// ---------------------------------------------------------------- advice for the Lead

function PracticeSection({ data }: { data: PracticeData }) {
  const { versions, drills } = data;
  return (
    <Block id="tree" title="Advice has to earn its place" line="After a miss, an AI writes one piece of advice for the Lead. It stays only if it fixes outages and breaks none." meta={date(data.generatedAt)}>
      <ol className="border-t">
        {versions.map((v) => (
          <Version key={v.id} v={v} />
        ))}
      </ol>
      <More title={`The ${plural(drills.length, "outage")} it practiced on`}>
        <p className="max-w-[88ch] px-4 py-3 text-xs text-ink-2 sm:px-6">
          {data.note} Outages with no single right answer were thrown away. These were checked with the shorter copies used before the fix above, so some would pass today.
        </p>
        <ul className="border-t">
          {drills.map((d) => (
            <li key={d.id} className="grid grid-cols-[14px_minmax(0,1fr)] items-start gap-x-3 border-b px-4 py-2 last:border-b-0 sm:px-6 md:grid-cols-[14px_minmax(0,1fr)_72px_minmax(0,1.5fr)]">
              {d.accepted ? <Check size={14} strokeWidth={2.8} aria-hidden className="mt-[3px]" /> : <X size={14} aria-hidden className="mt-[3px] text-ink-3" />}
              <span className={d.accepted ? undefined : "text-ink-2"}>{d.title}</span>
              <span className="text-xs leading-5 text-ink-2 max-md:col-start-2">{d.accepted ? "Used" : "Not used"}</span>
              <span className="text-xs leading-5 text-ink-3 max-md:col-start-2">{d.why}</span>
            </li>
          ))}
        </ul>
      </More>
    </Block>
  );
}

function Version({ v }: { v: PracticeVersion }) {
  const first = v.parent === null;
  return (
    <li className="grid grid-cols-[32px_minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 border-b px-4 py-2.5 last:border-b-0 sm:px-6 lg:grid-cols-[32px_104px_84px_140px_minmax(0,1fr)] lg:gap-x-4">
      <span className="num text-xs text-ink-3">{v.id}</span>
      <span>
        <Tag solid={v.kept && !first}>{first ? "Starting point" : v.kept ? "Kept" : "Rejected"}</Tag>
      </span>
      <span className="num text-xs whitespace-nowrap">
        {v.score} of {v.total}
      </span>
      <span className="text-xs text-ink-2 max-lg:col-span-2 max-lg:col-start-2">{first ? "No advice yet" : `Fixed ${v.fixed}, broke ${v.broke}, from ${v.parent}`}</span>
      <span className="min-w-0 max-lg:col-span-2 max-lg:col-start-2">
        <span className={v.kept ? undefined : "text-ink-2"}>{v.reason}</span>
        {!first && (
          <details>
            <summary className="tap inline-flex list-none items-center text-xs text-ink-2 underline decoration-ink-3 underline-offset-[3px] hover:text-ink">Read the advice</summary>
            <p className="mt-1 max-w-[82ch] border-l-2 border-line-strong pl-3 text-ink-2">{v.lesson}</p>
          </details>
        )}
      </span>
    </li>
  );
}
