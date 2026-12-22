import { cx } from "../classes";
import type { resultsData } from "./data";
import { Section } from "./parts";

type Facts = ReturnType<typeof resultsData>;
type Result = Facts["cells"][number]["before"];

const FIRST: Record<Result, string> = { right: "proven in the first run", half: "incomplete or wrong in the first run", none: "not proven in the first run" };
const FILL: Record<Result, string> = { right: "lp-fill-right", half: "lp-fill-half", none: "lp-fill-none" };
const ROWS: [Result, string][] = [
  ["right", "Full cause proven"],
  ["half", "Proof incomplete or wrong"],
  ["none", "Nothing proven"],
];

export function Results({ facts }: { facts: Facts }) {
  return (
    <Section id="results" claim={`${facts.after.right} of ${facts.total} outages, fully proven.`} line="Every fault the demo shop can have, alone and in every pair, solved with no AI.">
      <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[auto_1fr]">
        <figure>
          <div className="lp-matrix" role="img" aria-label={`${facts.before.right} of ${facts.total} outages were fully proven in the first run, and ${facts.after.right} of ${facts.total} after a fix.`}>
            {facts.faults.map((f, i) => (
              <span key={f} className="lp-matrix-name" style={{ gridRow: i + 1 }}>
                <span className="truncate">{f}</span>
                <span className="num text-ink-3">{i + 1}</span>
              </span>
            ))}
            {facts.cells.map((c) => (
              <span key={c.title} title={`${c.title}: ${FIRST[c.before]}, proven after our fix`} className={cx("lp-tile", FILL[c.before])} style={{ gridRow: c.row + 1, gridColumn: c.col + 2 }} />
            ))}
            {facts.faults.map((f, i) => (
              <span key={f} className="num pt-1 text-center text-2xs text-ink-3" style={{ gridRow: facts.faults.length + 1, gridColumn: i + 2 }}>
                {i + 1}
              </span>
            ))}
          </div>
          <figcaption className="mt-4 max-w-[52ch] text-sm text-ink-2">Each square is one outage, drawn as it went in the first run. The last square of a row is that fault alone.</figcaption>
        </figure>
        <div className="min-w-0">
          <table className="w-full text-base">
            <thead>
              <tr className="text-left text-sm text-ink-3">
                <th scope="col" className="pb-3 font-normal">Outcome</th>
                <th scope="col" className="pb-3 pl-4 text-right font-normal">First run</th>
                <th scope="col" className="pb-3 pl-4 text-right font-normal">After our fix</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([key, name]) => (
                <tr key={key} className="border-t">
                  <th scope="row" className="py-3.5 text-left font-normal">
                    <span className="flex items-center gap-3">
                      <span aria-hidden className={cx("lp-tile lp-tile-key", FILL[key])} />
                      {name}
                    </span>
                  </th>
                  <td className="num py-3.5 pl-4 text-right text-ink-2">{facts.before[key]}</td>
                  <td className="num py-3.5 pl-4 text-right">{facts.after[key]}</td>
                </tr>
              ))}
              <tr className="border-t text-ink-3">
                <th scope="row" className="py-3.5 text-left font-normal">Outages run</th>
                <td className="num py-3.5 pl-4 text-right">{facts.total}</td>
                <td className="num py-3.5 pl-4 text-right">{facts.total}</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-6 max-w-[56ch] border-l-2 border-line-strong pl-4 text-base text-ink-2">
            <span className="text-ink">Read this with care.</span> We found and fixed a flaw with this same set, so it shows coverage, not a score on new problems.
          </p>
          <p className="mt-5 max-w-[56ch] text-base text-ink-2">The flaw: copies stopped too early, so a second, slower failure could stay hidden. Healthy copies now run 45 seconds of shop time longer.</p>
        </div>
      </div>
    </Section>
  );
}
