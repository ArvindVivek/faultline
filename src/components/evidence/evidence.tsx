import { Check, Database, FileCode2, GitPullRequest, LoaderCircle, Network, ScrollText, X } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import type { NodeId, ToolCall } from "@/core/types";
import { countDiff, readBuckets, readDiff, readLogs, readPlan, readSamples, readTrace, type Bucket, type FileChange, type Plan, type Samples, type Trace } from "@/lib/evidence";
import { NODE_LABEL } from "@/lib/format";
import { cx } from "../classes";

/**
 * How raw evidence looks everywhere: the incident, the live shop and the landing page. There is no
 * "use client" here on purpose, so server pages can use these too.
 */

const stagger = (i: number, step = 90): CSSProperties => ({ animationDelay: `${i * step}ms` });

export function Panel({ icon, title, meta, children, className }: { icon?: ReactNode; title: ReactNode; meta?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <figure className={cx("min-w-0 overflow-hidden rounded-lg border border-line-strong bg-panel", className)}>
      <figcaption className="flex min-h-9 items-center gap-2 border-b bg-raised/50 px-3 py-1.5 text-xs text-ink-2">
        {icon && <span className="shrink-0 text-ink-3">{icon}</span>}
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {meta && <span className="num shrink-0 text-ink-3">{meta}</span>}
      </figcaption>
      {children}
    </figure>
  );
}

// ---------------------------------------------------------------- traces

const SPAN: Record<NodeId, string> = { gateway: "bg-[#8b93a1]", cart: "bg-[#a78bfa]", inventory: "bg-[#5aa9e6]", payments: "bg-[#d0a5f0]", postgres: "bg-[#6f8cff]", bank: "bg-[#c9a46a]" };

/** One request, step by step. Every bar starts when its step started and is as long as it took. */
export function TraceView({ trace }: { trace: Trace }) {
  const total = Math.max(trace.ms, ...trace.spans.map((s) => s.start + s.ms), 1);
  const at = (ms: number) => `${(ms / total) * 100}%`;
  return (
    <Panel icon={<Network size={13} />} title={<>Request <span className="num text-ink">{trace.id}</span></>} meta={<span className={trace.ok ? undefined : "text-fail"}>{trace.ms} ms{trace.error && `, ${trace.error}`}</span>}>
      <ol className="px-3 py-2">
        <li aria-hidden className="num mb-1 grid grid-cols-[112px_1fr_52px] gap-3 text-2xs text-ink-3 sm:grid-cols-[190px_1fr_56px]">
          <span />
          <span className="flex justify-between"><span>0</span><span>{Math.round(total / 2)}</span><span>{Math.round(total)} ms</span></span>
          <span />
        </li>
        {trace.spans.map((s, i) => (
          <li key={i} className="line-in grid min-h-7 grid-cols-[112px_1fr_52px] items-center gap-3 text-xs sm:grid-cols-[190px_1fr_56px]" style={stagger(i)}>
            <span className="min-w-0 truncate"><span className="text-ink">{NODE_LABEL[s.node] ?? s.node}</span> <span className="text-ink-3">{s.op.replaceAll("_", " ")}</span></span>
            <span className="relative h-4 bg-[linear-gradient(90deg,var(--line)_1px,transparent_1px)] bg-[length:25%_100%]">
              <span className={cx("grow-x absolute inset-y-[3px] rounded-[2px]", s.error ? "bg-fail" : SPAN[s.node])} style={{ left: at(s.start), width: `max(3px, ${at(s.ms)})`, ...stagger(i) }} />
            </span>
            <span className={cx("num text-right", s.error ? "text-fail" : "text-ink-2")}>{s.ms} ms</span>
          </li>
        ))}
        {trace.spans.length === 0 && <li className="py-1 text-xs text-ink-2">It was turned away at the {trace.at ? (NODE_LABEL[trace.at as NodeId] ?? trace.at) : "door"}, so it has no steps.</li>}
        {trace.more && <li className="pt-1 text-xs text-ink-3">{trace.more}</li>}
      </ol>
    </Panel>
  );
}

// ---------------------------------------------------------------- database

const WORDS = /\b(SELECT|FROM|WHERE|AND|INSERT INTO|VALUES|CREATE INDEX|DROP INDEX|ON|INCLUDE|AS|JOIN|ORDER BY|LIMIT|UPDATE|SET|sum|count)\b/g;

export function Sql({ text }: { text: string }) {
  return <>{text.split(WORDS).map((p, i) => (i % 2 ? <span key={i} className="text-accent">{p}</span> : p))}</>;
}

export function PlanView({ plan, name }: { plan: Plan; name?: string }) {
  const heavy = plan.pages > plan.normal * 3;
  const most = Math.max(plan.pages, plan.normal, 1);
  return (
    <Panel icon={<Database size={13} />} title={name ? <>EXPLAIN ANALYZE <span className="num text-ink">{name}</span></> : "Postgres"} meta={<span className={heavy ? "text-fail" : undefined}>{plan.pages} pages</span>}>
      <pre className="border-b px-3 py-2.5 font-mono text-xs leading-5 whitespace-pre-wrap"><Sql text={plan.sql} /></pre>
      <div className="px-3 py-2.5 text-xs">
        <p className={cx("num", heavy ? "text-fail" : "text-ink-2")}>{plan.plan}</p>
        <dl className="mt-2.5 grid grid-cols-[64px_1fr_72px] items-center gap-x-3 gap-y-1.5 text-ink-2">
          {([["This run", plan.pages, heavy ? "bg-fail" : "bg-ink-2"], ["Normal", plan.normal, "bg-ink-3"]] as const).map(([k, v, c]) => (
            <div key={k} className="contents">
              <dt>{k}</dt>
              <dd aria-hidden className="h-1.5 rounded-full bg-press"><span className={cx("grow-x block h-full rounded-full", c)} style={{ width: `max(3px, ${(v / most) * 100}%)` }} /></dd>
              <dd className="num text-right">{v} pages</dd>
            </div>
          ))}
        </dl>
      </div>
    </Panel>
  );
}

export function SamplesView({ samples, title, unit }: { samples: Samples; title: ReactNode; unit: string }) {
  const max = Math.max(...samples.values, 1);
  return (
    <Panel icon={<Database size={13} />} title={title} meta={`peak ${Math.max(...samples.values)}${unit}`}>
      <div className="px-3 pt-3 pb-2">
        <div className="flex h-16 items-end gap-1">
          {samples.values.map((v, i) => (
            <span key={i} className="flex h-full min-w-0 flex-1 flex-col justify-end">
              <span className="num text-center text-2xs text-ink-3 max-sm:hidden">{v}</span>
              <span className="grow-y mt-0.5 rounded-[2px] bg-[#6f8cff]" style={{ height: `max(2px, ${(v / max) * 72}%)`, ...stagger(i, 50) }} />
            </span>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink-3">{samples.note.charAt(0).toUpperCase() + samples.note.slice(1)}</p>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- numbers over time, logs

export function BucketsView({ rows, title }: { rows: Bucket[]; title: ReactNode }) {
  return (
    <Panel icon={<Network size={13} />} title={title}>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-ink-3">
            {["Window", "Requests", "Errors", "Slowest 5%"].map((h, i) => (
              <th key={h} className={cx("px-3 pt-2 pb-1 font-normal", i > 0 && "text-right")}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="num">
          {rows.map((r, i) => (
            <tr key={r.label} className="line-in border-t" style={stagger(i, 70)}>
              <td className="px-3 py-1 text-ink-2">{r.label}</td>
              <td className="px-3 py-1 text-right text-ink-2">{r.requests}</td>
              <td className={cx("px-3 py-1 text-right", r.errors > 5 ? "text-fail" : "text-ink-2")}>{r.errors}%</td>
              <td className="px-3 py-1 text-right text-ink-2">{r.p95} ms</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

export function LogsView({ rows, title }: { rows: { count: number; text: string }[]; title: ReactNode }) {
  return (
    <Panel icon={<ScrollText size={13} />} title={title} meta={`${rows.reduce((n, r) => n + r.count, 0)} lines`}>
      <ol className="num py-1.5 text-xs">
        {rows.map((r, i) => (
          <li key={i} className="line-in flex gap-3 px-3 py-0.5" style={stagger(i, 70)}>
            <span className="w-10 shrink-0 text-right text-ink-3">{r.count}x</span>
            <span className={cx("min-w-0 [overflow-wrap:anywhere]", /fail|refused|crash|timeout/i.test(r.text) ? "text-fail" : "text-ink-2")}>{r.text}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

// ---------------------------------------------------------------- code

/** A code change with line numbers. `typed` writes it line by line, the way a repair is built. */
export function CodeDiff({ change, typed = false, meta }: { change: FileChange; typed?: boolean; meta?: ReactNode }) {
  const n = countDiff(change.lines.join("\n"));
  return (
    <Panel icon={<FileCode2 size={13} />} title={<span className="num text-ink">{change.file || "Change"}</span>} meta={meta ?? <><span className="text-ok">+{n.added}</span> <span className="text-fail">-{n.removed}</span></>}>
      <pre className="scroll-quiet py-1.5 font-mono text-xs leading-5 whitespace-pre-wrap [overflow-wrap:anywhere]">
        {change.lines.map((l, i) => {
          const sign = l[0] === "+" || l[0] === "-" ? l[0] : " ";
          const line = change.lines.slice(0, i + 1).filter((x) => !x.startsWith("-")).length;
          return (
            <div key={i} className={cx("grid grid-cols-[36px_18px_1fr] pr-3", typed && "line-in", sign === "+" ? "bg-ok-soft" : sign === "-" ? "bg-fail-soft" : "")} style={typed ? stagger(i, 260) : undefined}>
              <span aria-hidden className="pr-2 text-right text-ink-3 select-none">{sign === "-" ? "" : line}</span>
              <span className={sign === "+" ? "text-ok" : sign === "-" ? "text-fail" : ""}>{sign}</span>
              <span className={sign === " " ? "text-ink-2" : "text-ink"}>{l.slice(1) || " "}</span>
            </div>
          );
        })}
      </pre>
    </Panel>
  );
}

export interface CheckRow {
  name: ReactNode;
  state: "ok" | "fail" | "running" | "waiting";
  detail?: ReactNode;
}

export function Checks({ rows }: { rows: CheckRow[] }) {
  return (
    <ul className="divide-y">
      {rows.map((r, i) => (
        <li key={i} className="flex min-h-10 items-center gap-3 px-3.5 py-2 text-sm">
          {r.state === "ok" ? <Check size={14} strokeWidth={2.6} aria-label="Passed" className="shrink-0 text-ok" /> : r.state === "fail" ? <X size={14} strokeWidth={2.6} aria-label="Failed" className="shrink-0 text-fail" /> : r.state === "running" ? <LoaderCircle size={14} aria-label="Running" className="shrink-0 text-ink-2 motion-safe:animate-spin" /> : <span aria-label="Waiting" className="mx-1 size-1.5 shrink-0 rounded-full bg-ink-3" />}
          <span className={cx("min-w-0 flex-1", r.state === "waiting" && "text-ink-3")}>{r.name}</span>
          {r.detail && <span className="num shrink-0 text-xs text-ink-2">{r.detail}</span>}
        </li>
      ))}
    </ul>
  );
}

/** The repair as a reviewer sees it: what it is, the exact lines, and the tests it passed. */
export function PullRequest({ id, title, why, state, files, checks, typed = false, footer }: { id: string; title: ReactNode; why: ReactNode; state: "draft" | "open" | "merged" | "closed"; files: FileChange[]; checks: CheckRow[]; typed?: boolean; footer?: ReactNode }) {
  const n = countDiff(files.flatMap((f) => f.lines).join("\n"));
  const passed = checks.filter((c) => c.state === "ok").length;
  return (
    <article aria-label="Pull request" className="min-w-0 overflow-hidden rounded-lg border border-line-strong bg-canvas">
      <header className="border-b bg-panel px-4 py-3.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-ink-2">
          <span className={cx("inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 font-medium", state === "merged" ? "border-accent/40 bg-accent-soft text-accent" : state === "open" ? "border-ok/40 bg-ok-soft text-ok" : "border-line-strong text-ink-2")}>
            <GitPullRequest size={13} aria-hidden /> {{ draft: "Draft", open: "Open", merged: "Merged", closed: "Closed" }[state]}
          </span>
          <span className="num">fix/{id.toLowerCase()}</span>
          <span className="num ml-auto"><span className="text-ok">+{n.added}</span> <span className="text-fail">-{n.removed}</span></span>
          <span>{files.length} {files.length === 1 ? "file" : "files"}</span>
        </div>
        <h3 className="mt-2.5 text-lg leading-6">{title}</h3>
        <p className="mt-1 text-sm text-ink-2">{why}</p>
      </header>
      <div className="space-y-2.5 p-3">
        {files.map((f) => <CodeDiff key={f.file} change={f} typed={typed} />)}
      </div>
      <section aria-label="Checks" className="border-t bg-panel">
        <h4 className="flex items-center justify-between px-3.5 pt-3 pb-1 text-xs font-medium text-ink-2">Checks <span className="num font-normal text-ink-3">{passed} of {checks.length} passed</span></h4>
        <Checks rows={checks} />
      </section>
      {footer && <footer className="border-t bg-panel px-4 py-3 text-sm">{footer}</footer>}
    </article>
  );
}

// ---------------------------------------------------------------- any lookup

/** What an investigator's lookup returned, drawn when its text can be read and shown as text when not. */
export function ToolResult({ call }: { call: ToolCall }) {
  const { tool, result } = call;
  const target = String(call.args.target ?? "");
  const name = (NODE_LABEL as Record<string, string>)[target] ?? target.replaceAll("_", " ");
  switch (tool) {
    case "failing_request": {
      const t = readTrace(result);
      if (t) return <TraceView trace={t} />;
      break;
    }
    case "over_time":
    case "around_change": {
      const rows = readBuckets(result);
      if (rows) return <BucketsView rows={rows} title={tool === "over_time" ? <>Requests to {name}</> : <>Before and after change {target.replace("c", "")}</>} />;
      break;
    }
    case "logs": {
      const rows = readLogs(result);
      if (rows) return <LogsView rows={rows} title={<>{name} log, warnings and errors</>} />;
      break;
    }
    case "query_plan": {
      const p = readPlan(result);
      if (p) return <PlanView plan={p} name={target} />;
      break;
    }
    case "connections":
    case "memory": {
      const s = readSamples(result);
      if (s) return <SamplesView samples={s} title={tool === "memory" ? <>{name} memory</> : <>{name} database connections</>} unit={tool === "memory" ? " MB" : ""} />;
      break;
    }
    case "read_change":
      return <CodeDiff change={readDiff(result)} />;
  }
  return <pre className="rounded-lg border border-line-strong bg-panel px-3 py-2.5 font-mono text-xs leading-5 whitespace-pre-wrap text-ink-2">{result}</pre>;
}
