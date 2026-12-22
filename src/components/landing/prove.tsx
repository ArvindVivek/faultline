import { FileCode2 } from "lucide-react";
import Link from "next/link";
import { RunTrace } from "../charts";
import { cx } from "../classes";
import { Panel } from "../evidence/evidence";
import type { Cell, CodeLine, proofData } from "./data";
import { Caption, incidentPath, Section } from "./parts";

type Facts = ReturnType<typeof proofData>;
type Row = Facts["rows"][number];

const TESTS: { key: "without" | "alone" | "putBack" | "unrelated"; name: string; expect: string }[] = [
  { key: "without", name: "Left out", expect: "Should be healthy" },
  { key: "alone", name: "On its own", expect: "Should fail" },
  { key: "putBack", name: "Put back", expect: "Should fail again" },
  { key: "unrelated", name: "Unrelated change", expect: "Should still fail" },
];

export function Prove({ facts }: { facts: Facts }) {
  const { untouched } = facts;
  return (
    <Section id="prove" claim="Then every suspect stands trial." line="Throwaway copies of the shop replay the same requests on a real Postgres.">
      <div className="lp-frame">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b px-4 py-3 text-sm sm:px-5">
          <span>
            <Link href={incidentPath(facts.id)} className="lp-link">
              <span className="num">{facts.id}</span> {facts.title}
            </Link>
          </span>
          <span className="text-ink-2 md:ml-auto">
            First check: {untouched.failed} of {untouched.total} untouched copies fail like the live shop. <span className="num text-fail">{untouched.measured}</span>
          </span>
        </div>
        <div aria-hidden className="lp-trial lp-trial-head">
          <span>Suspect</span>
          {TESTS.map((t) => (
            <span key={t.key}>
              <span className="block text-ink">{t.name}</span>
              <span className="text-ink-3">{t.expect}</span>
            </span>
          ))}
        </div>
        <ul>
          {facts.rows.map((r) => (
            <TrialRow key={r.id} row={r} />
          ))}
        </ul>
      </div>

      <div className="mt-12 grid gap-x-10 gap-y-4 sm:grid-cols-2 lg:mt-16">
        <Caption lead="The easy answer was wrong.">
          The bad timeout breaks checkout by itself, so it looks like the answer. With it left out, checkout still slowed to {facts.rows[0]!.without.measured.replace(/^.*: /, "")}. Normal is {facts.normal} ms.
        </Caption>
        <Caption lead="No model is asked for the verdict.">This is the whole function that decides. A missing or mixed result can only end in &ldquo;not proven&rdquo;.</Caption>
      </div>
      <Verdict code={facts.code} />
    </Section>
  );
}

function TrialRow({ row }: { row: Row }) {
  return (
    <li className={cx("lp-trial border-t", row.proven && "bg-raised/60")}>
      <div className="lp-trial-name">
        <h3 className={cx("text-sm leading-5 font-medium", !row.parts.length && "num")}>{row.label}</h3>
        {row.parts.map((p) => (
          <p key={p} className="num mt-0.5 text-2xs text-ink-2">{p}</p>
        ))}
        <p className={cx("mt-2 inline-flex h-6 items-center rounded-sm border px-2 text-xs font-medium", row.proven ? "border-ink bg-ink text-canvas" : "border-dashed border-ink-3 text-ink-2")}>{row.proven ? "Proven" : "Not proven"}</p>
      </div>
      {TESTS.map((t) => {
        const cell = row[t.key];
        if (cell) return <Test key={t.key} name={t.name} cell={cell} midway={t.key === "putBack" || t.key === "unrelated"} />;
        // The two late tests share one note when the suspect never got that far.
        return t.key === "putBack" ? (
          <p key={t.key} className="lp-trial-stop text-xs text-ink-2">{row.reason}</p>
        ) : null;
      })}
    </li>
  );
}

function Test({ name, cell, midway }: { name: string; cell: Cell; midway: boolean }) {
  const fails = cell.failed === cell.total;
  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-xs text-ink-2 lg:hidden">{name}</p>
      <RunTrace run={cell.run} kind={cell.kind} max={cell.kind === "slow" ? 1300 : 0.35} className="h-9 w-full" />
      <p className={cx("mt-2 text-xs font-medium", fails ? "text-fail" : "text-ok")}>
        {fails ? "Fails" : "Healthy"} <span className="num font-normal">{fails ? cell.failed : cell.total - cell.failed}/{cell.total}</span>
      </p>
      <p className="text-2xs text-ink-2">{midway && fails ? `${cell.measured} after the change` : cell.measured}</p>
    </div>
  );
}

const TOKENS = /("[^"]*")|\b(export|function|return|if|const)\b/g;

function Code({ text }: { text: string }) {
  return <>{text.split(TOKENS).map((p, i) => (p === undefined ? null : i % 3 === 1 ? <span key={i} className="text-ink-3">{p}</span> : i % 3 === 2 ? <span key={i} className="text-accent">{p}</span> : p))}</>;
}

function Verdict({ code }: { code: CodeLine[] }) {
  return (
    <Panel className="mt-6" icon={<FileCode2 size={13} />} title={<span className="num text-ink">src/core/verdict.ts</span>} meta={`lines ${code[0]!.n} to ${code.at(-1)!.n}`}>
      {/* Long lines scroll inside the panel, as in an editor, so keyboards must be able to reach it. */}
      <div tabIndex={0} role="region" aria-label="The code that decides" className="scroll-quiet overflow-x-auto">
        <pre className="w-max min-w-full py-2.5 font-mono text-xs leading-5">
          {code.map((l) => (
            <div key={l.n} className={cx("lp-code", l.ended.length > 0 && "lp-code-hit")}>
              <span aria-hidden className="pr-4 text-right text-ink-3 select-none">{l.n}</span>
              <span className="text-ink-2">
                <Code text={l.text} />
                {l.ended.length > 0 && "\n"}
                {l.ended.length > 0 && <span className="text-accent">{l.text.replace(/\S.*$/, "")}{"  // "}{l.ended.join(" and ").replace(/(?<=and )[A-Z]/, (c) => c.toLowerCase())} ended here</span>}
              </span>
            </div>
          ))}
        </pre>
      </div>
    </Panel>
  );
}
