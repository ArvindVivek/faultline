"use client";

import { Check, CircleHelp, ShieldX, X, type LucideIcon } from "lucide-react";
import benchJson from "@/data/bench.json";
import exam1Json from "@/data/exam-1.json";
import exam2Json from "@/data/exam-2.json";
import exam3Json from "@/data/exam-3.json";
import practiceJson from "@/data/practice.json";
import sweepJson from "@/data/sweep.json";
import type { BenchData, BenchRow, PracticeData, PracticeVersion } from "@/lib/client-types";
import { useIsMock } from "@/lib/faultline-context";
import { plural } from "@/lib/format";
import { MOCK_BENCH, MOCK_PRACTICE } from "@/lib/mock-client";
import { Explained } from "./explained";
import { SweepSection, type SweepData } from "./sweep";
import { cx, Empty, PageHead, Tag } from "./ui";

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
  // Made-up rows only ever fill a gap while the mock is on, and the shell labels them.
  const mock = useIsMock();
  const bench = mock && BENCH.rows.length === 0 ? MOCK_BENCH : BENCH;
  const practice = mock && PRACTICE.versions.length === 0 ? MOCK_PRACTICE : PRACTICE;
  return (
    <>
      <PageHead title="Practice">
        A drill is an outage where we already know the true cause, because we caused it. Drills show how often each method is right, and which advice makes the agents better.
      </PageHead>
      <SweepSection data={SWEEP} measured={date(SWEEP.generatedAt) && `Measured in ${date(SWEEP.generatedAt)}.`} />
      <BenchSection data={bench} />
      <EarlierExams latest={bench} />
      <PracticeSection data={practice} />
    </>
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
  if (rows.length === 0)
    return (
      <section className="border-b">
        <Empty title="Not measured yet">Each method will answer the same drills, and every answer will be listed here. No number is shown until it has been measured.</Empty>
      </section>
    );
  const count = (id: string, r: Result) => rows.filter((x) => x.results[id] === r).length;
  return (
    <section aria-labelledby="bench" className="border-b py-5">
      <div className="px-4 sm:px-6">
        <h2 id="bench" className="text-base">
          Who names the true cause?
        </h2>
        <p className="mt-0.5 max-w-[78ch] text-ink-2">
          The same {rows.length} drills for every method. &ldquo;Right&rdquo; means it named exactly the true cause. &ldquo;Did not say&rdquo; means it declined to answer, which is safer than a wrong answer.
        </p>
      </div>
      <dl className="mt-4 grid border-y sm:auto-cols-fr sm:grid-flow-col">
        {methods.map((m, i) => (
          <div key={m.id} className={cx("px-4 py-4 max-sm:border-b max-sm:last:border-b-0 sm:px-6", i > 0 && "sm:border-l")}>
            <dt className="font-medium">{m.name}</dt>
            <dd className="mt-1">
              <span className="text-2xl font-semibold tracking-[-0.02em]">{count(m.id, "right")}</span>
              <span className="text-ink-2"> of {rows.length} right</span>
              <span className="mt-0.5 block text-xs text-ink-2">
                {count(m.id, "wrong") + count(m.id, "wrong_proof")} wrong, {count(m.id, "unsure")} did not say
                {count(m.id, "wrong_proof") > 0 && <span className="block">{count(m.id, "wrong_proof")} of the wrong ones passed as proven, then the repair test failed</span>}
              </span>
              <span className="mt-1.5 block text-xs text-ink-3">{m.what}</span>
            </dd>
          </div>
        ))}
      </dl>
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
      <p className="border-t px-4 pt-3 text-xs text-ink-3 sm:px-6">
        {data.note} {date(data.generatedAt) && `Measured in ${date(data.generatedAt)}.`}
      </p>
    </section>
  );
}

/** Exams that exposed flaws. They stay public, because a fix made after seeing them cannot be graded on them. */
const EXAMS: { data: BenchData; found: string }[] = [
  { data: EXAM_1, found: "One of our extra tests could reject a true cause by luck, and a slow bank was measured as faster than it was." },
  { data: EXAM_2, found: "Half of a two-part cause was proven once, and the failed repair exposed it. We also had no single repair for a bug and an outside failure together." },
  { data: EXAM_3, found: "One second fault showed in only two of three copies, so nothing was claimed. A review then found half proofs outside the exams, and copies now run much longer." },
];
const NEWEST = "The table above. Written after those fixes and before they were graded. It leans on outages with two causes, the kind just fixed, and its fault combinations are also in the 55 above.";
const COUNT = ["No", "One", "Two", "Three", "Four"];

function EarlierExams({ latest }: { latest: BenchData }) {
  if (latest.rows.length === 0) return null;
  // Until the newest exam is graded, the table above still holds the one before it.
  const graded = EXAMS.every((e) => e.data.generatedAt !== latest.generatedAt);
  const exams = graded ? [...EXAMS, { data: latest, found: NEWEST }] : EXAMS;
  const count = (d: BenchData, id: string, r: Result) => d.rows.filter((x) => x.results[id] === r).length;
  return (
    <section aria-labelledby="exams" className="border-b px-4 py-5 sm:px-6">
      <h2 id="exams" className="text-base">
        All {(COUNT[exams.length] ?? String(exams.length)).toLowerCase()} exams, including the ones we did worse on
      </h2>
      <p className="mt-0.5 max-w-[78ch] text-ink-2">
        In a shop this small, one strong AI that reads everything is very good at naming the cause. It cannot show that it is right, and it has not tested a repair. Faultline does both, and says so when it cannot. Each time an exam exposed a flaw, we fixed it and wrote a new exam.
      </p>
      <ol className="mt-4 divide-y border-y">
        {exams.map(({ data, found }, i) => (
          <li key={i} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[80px_200px_1fr]">
            <span className="font-medium">Exam {i + 1}</span>
            <span className="text-ink-2">
              Faultline {count(data, "faultline", "right")} of {data.rows.length}
              {count(data, "faultline", "wrong_proof") > 0 && <span className="block text-xs">{count(data, "faultline", "wrong_proof")} proved wrongly</span>}
              <span className="block">
                One AI {count(data, "solo", "right")} of {data.rows.length}
              </span>
            </span>
            <span className="text-ink-2">{found}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function PracticeSection({ data }: { data: PracticeData }) {
  const { versions, drills } = data;
  if (versions.length === 0 && drills.length === 0)
    return (
      <section>
        <Empty title="No practice yet">Practice invents new drills, tries one piece of advice at a time, and keeps it only if it fixes drills without breaking others.</Empty>
      </section>
    );
  const good = drills.filter((d) => d.accepted).length;
  return (
    <>
      <section aria-labelledby="tree" className="border-b px-4 py-5 sm:px-6">
        <h2 id="tree" className="text-base">
          What practice taught the agents
        </h2>
        <p className="mt-0.5 max-w-[78ch] text-ink-2">
          After failing drills, an AI writes one piece of advice for the Lead. The advice is kept only if it fixes drills and breaks none. {data.note}
        </p>
        <Tree versions={versions} />
        {date(data.generatedAt) && <p className="mt-3 text-xs text-ink-3">Measured in {date(data.generatedAt)}.</p>}
      </section>
      {drills.length > 0 && (
        <section aria-labelledby="drills" className="px-4 py-5 sm:px-6">
          <h2 id="drills" className="text-base">
            Drills it invented
          </h2>
          <p className="mt-0.5 max-w-[78ch] text-ink-2">
            {good} of {plural(drills.length, "invented drill")} could be used. The rest had no single right answer, so they were thrown away. These were checked with the shorter copies used before the fix above, so some would pass today.
          </p>
          <ul className="mt-4 divide-y border-y">
            {drills.map((d) => (
              <li key={d.id} className="grid gap-x-6 gap-y-0.5 py-2.5 md:grid-cols-[104px_minmax(0,1fr)_minmax(0,1.3fr)]">
                <span className={cx("inline-flex items-center gap-1.5 self-start text-xs leading-5", d.accepted ? "font-medium text-ink" : "text-ink-3")}>
                  {d.accepted ? <Check size={13} strokeWidth={3} aria-hidden /> : <X size={13} aria-hidden />}
                  {d.accepted ? "Used" : "Thrown away"}
                </span>
                <span className="min-w-0">
                  <span className={cx("font-medium", !d.accepted && "text-ink-2")}>{d.title}</span>
                  {d.decoys.length > 0 && <span className="block text-xs text-ink-3">Misleading: {d.decoys.join(", ")}</span>}
                </span>
                <span className="text-xs text-ink-2">{d.why}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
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
            <p className={cx("mt-1 max-w-[82ch]", v.kept ? "text-ink" : "text-ink-2")}>{v.lesson}</p>
            {v.parent !== null && <p className="mt-0.5 text-xs text-ink-3">{v.reason}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
