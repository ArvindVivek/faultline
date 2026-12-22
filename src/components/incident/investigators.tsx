"use client";

import { ChevronRight, ShieldX } from "lucide-react";
import type { AgentId, AnswerSource, IncidentView, ToolCall } from "@/core/types";
import { AGENT_INFO, duration, SOURCE_INFO } from "@/lib/format";
import { Explained } from "../explained";
import { cx, Skeleton, StatusIcon, Tag } from "../ui";

const TOOL_LABEL: Record<string, string> = {
  failing_request: "Followed one request",
  over_time: "Read errors second by second",
  logs: "Read the logs",
  query_plan: "Checked how a query runs",
  connections: "Checked connections in use",
  memory: "Checked memory",
  read_change: "Read a change",
  around_change: "Compared before and after",
};

export function SourceTag({ source }: { source: AnswerSource }) {
  const s = SOURCE_INFO[source];
  return <Tag title={s.plain}>{s.label}</Tag>;
}

export function EvidenceChips({ ids }: { ids: string[] }) {
  if (ids.length === 0) return null;
  return (
    <span className="mt-1.5 flex flex-wrap gap-1">
      {ids.map((id) => (
        <span key={id} title={`Evidence ${id}. Code checked that it exists.`} className="num inline-block h-[18px] max-w-full truncate rounded-sm leading-[18px] bg-hover px-1.5 text-2xs text-ink-2">
          {id.replace(":", " ")}
        </span>
      ))}
    </span>
  );
}

function Lookup({ call }: { call: ToolCall }) {
  const target = Object.values(call.args).join(", ");
  return (
    <li>
      <details className="group/tool">
        <summary className="tap flex list-none items-center gap-1.5 py-1 text-xs text-ink-2 hover:text-ink">
          <ChevronRight size={12} aria-hidden className="shrink-0 text-ink-3 transition-transform duration-(--fast) group-open/tool:rotate-90" />
          <span className="min-w-0">{TOOL_LABEL[call.tool] ?? call.tool.replaceAll("_", " ")}</span>
          <span className="num ml-auto max-w-[45%] shrink-0 truncate text-2xs text-ink-3">{target}</span>
        </summary>
        <pre tabIndex={0} className="scroll-quiet mb-1.5 max-h-48 overflow-auto rounded-sm border bg-canvas px-2.5 py-2 font-mono text-2xs whitespace-pre-wrap text-ink-2">{call.result}</pre>
      </details>
    </li>
  );
}

function Investigator({ id, view }: { id: AgentId; view: IncidentView }) {
  const info = AGENT_INFO[id];
  const agent = view.agents[id];
  const answer = agent?.answer;
  return (
    <article className="flex min-w-0 flex-col bg-panel p-3.5">
      <header className="flex items-start justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm">
          <StatusIcon status={!agent ? "idle" : answer ? "ok" : "running"} size={13} />
          {info.name}
        </h3>
        {answer && answer.wallMs > 0 && <span className="num shrink-0 text-2xs text-ink-3">{duration(answer.wallMs)}</span>}
      </header>
      <p className="mt-0.5 text-xs text-ink-3">{info.job}</p>
      {answer ? (
        <div className="enter mt-3 flex flex-1 flex-col gap-3">
          <p className="font-medium">
            <Explained text={answer.summary} />
          </p>
          {answer.findings.length > 0 && (
            <ul className="space-y-3">
              {answer.findings.map((f, i) => (
                <li key={i} className="text-ink-2">
                  <Explained text={f.text} />
                  <EvidenceChips ids={f.evidence} />
                </li>
              ))}
            </ul>
          )}
          <div className="mt-auto border-t pt-2">
            {answer.tools.length > 0 && (
              <ul className="mb-2">
                {answer.tools.map((t, i) => (
                  <Lookup key={i} call={t} />
                ))}
              </ul>
            )}
            <SourceTag source={answer.source} />
          </div>
        </div>
      ) : (
        <div className="mt-3 min-h-40 space-y-2.5">
          {agent ? (
            <>
              <Skeleton className="h-3 w-11/12" />
              <Skeleton className="h-3 w-3/4" />
              <Skeleton className="h-3 w-5/6" />
            </>
          ) : (
            <p className="text-ink-3">Waiting to start.</p>
          )}
        </div>
      )}
    </article>
  );
}

export function Investigators({ view }: { view: IncidentView }) {
  return (
    <div className="grid gap-px overflow-hidden rounded-md border bg-line-strong/50 md:grid-cols-3">
      {(["traces", "data", "changes"] as const).map((id) => (
        <Investigator key={id} id={id} view={view} />
      ))}
    </div>
  );
}

/** Something tried to get past the rules. Quiet, but never hidden. */
export function BlockedRows({ view }: { view: IncidentView }) {
  if (view.blocked.length === 0) return null;
  return (
    <ul className="mt-3 space-y-2">
      {view.blocked.map((b, i) => (
        <li key={i} className="enter flex gap-3 rounded-md border border-fail-line px-3.5 py-3">
          <ShieldX size={16} aria-hidden className="mt-0.5 shrink-0 text-fail" />
          <div className="min-w-0">
            <p className="break-words">
              <span className="font-medium text-fail">Blocked.</span> {b.what}
            </p>
            <p className="mt-0.5 text-ink-2">{b.reason}</p>
            <ol aria-label="The path it took" className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              {b.path.map((p, n) => (
                <li key={n} className="flex items-center gap-1.5">
                  {n > 0 && <ChevronRight size={12} aria-hidden className="text-ink-3" />}
                  <span className={cx("rounded-sm px-1.5 py-0.5 first-letter:uppercase", n === b.path.length - 1 ? "bg-fail-soft font-medium text-fail" : "bg-hover text-ink-2")}>
                    <span className="inline-block first-letter:uppercase">{p}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </li>
      ))}
    </ul>
  );
}
