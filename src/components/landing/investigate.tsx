import { BucketsView, CodeDiff, LogsView, PlanView, SamplesView, TraceView } from "../evidence/evidence";
import type { evidenceData } from "./data";
import { Caption, Section } from "./parts";

/** Real lookups. Each one is drawn from the text an agent got back. */
export function Investigate({ facts }: { facts: ReturnType<typeof evidenceData> }) {
  const { plan, pool, time, logs } = facts;
  const lines = logs.reduce((n, l) => n + l.count, 0);
  const windows = [time[0]!, time.at(-1)!];
  return (
    <Section id="investigate" claim="Every suspect starts with evidence." line="Three agents query the traces, the database and the change log.">
      <div className="lp-grid">
        <div className="lp-cell lg:col-span-7">
          <TraceView trace={facts.trace} />
          <Caption lead="Traces." source={facts.loop}>
            One page view asks Postgres for stock again and again, once per product. No single query is slow, but the page takes {facts.trace.ms} ms.
          </Caption>
        </div>
        <div className="lp-cell lg:col-span-5">
          <CodeDiff change={facts.change} />
          <PlanView plan={plan} name="units_sold" />
          <SamplesView samples={pool} title="Inventory database connections" unit="" />
          <Caption lead="Database." source={facts.index}>
            A migration dropped an index, so one query reads {plan.pages} pages where {plan.normal} would do. Slow queries then hold all {Math.max(...pool.values)} connections.
          </Caption>
        </div>
        <div className="lp-cell lg:col-span-5">
          <LogsView rows={logs} title="Inventory log, warnings and errors" />
          <Caption lead="Logs." source={facts.index}>
            The last {lines} warnings and errors all say the same: the request got no database connection in time.
          </Caption>
        </div>
        <div className="lp-cell lg:col-span-7">
          <BucketsView rows={time} title="Requests to Browse" />
          <Caption lead="Impact." source={facts.index}>
            Failing page views go from {windows[0]!.errors}% to {windows[1]!.errors}% in {time.length * 3} seconds of shop time.
          </Caption>
        </div>
      </div>
    </Section>
  );
}
