import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AGENTS } from "@/core/types";
import { Contents } from "@/components/docs/contents";
import { FlowDiagram } from "@/components/docs/flow-diagram";
import { REAL_EXAMPLE } from "@/components/example/real";
import { FourCopies } from "@/components/landing/four-copies";
import { AGENT_INFO, SOURCE_INFO } from "@/lib/format";

export const metadata: Metadata = { title: "How it works" };
export const dynamic = "force-static";

const TOPICS = [
  { id: "idea", title: "The idea" },
  { id: "flow", title: "From alarm to repair" },
  { id: "who", title: "Who does what" },
  { id: "proof", title: "The proof" },
  { id: "code", title: "The rule that decides" },
  { id: "journal", title: "The journal" },
  { id: "safety", title: "Safety" },
  { id: "real", title: "What is real" },
];

/** The Lead's second look is the same agent, so it has no row of its own. */
const ROWS = AGENTS.filter((a) => a !== "lead_revised");
const CANNOT: Record<(typeof ROWS)[number], string> = {
  traces: "Change anything, or read text typed by customers",
  data: "Change anything, or run its own queries",
  changes: "Change anything, or name a change that never happened",
  lead: "Say which theory is true",
  skeptic: "Invent a test that is not on the list",
  fixer: "Write its own repair, approve one or apply one",
};

/** Read from the real file while building, so this page can never show a different rule. */
async function decisionCode(): Promise<string> {
  const source = await readFile(path.join(process.cwd(), "src/core/verdict.ts"), "utf8");
  return /export function decideCause[\s\S]*?\n}\n/.exec(source)?.[0].trimEnd() ?? "";
}

export default async function HowItWorks() {
  const code = await decisionCode();
  return (
    <div className="flex justify-center gap-14 px-4 py-8 sm:px-6 sm:py-10">
      <article className="min-w-0 max-w-[760px] flex-1 text-base">
        <h1 className="text-2xl tracking-[-0.02em]">How Faultline works</h1>
        <p className="mt-2 text-lg text-ink-2">It breaks a small shop on purpose, then finds the cause by experiment.</p>

        <Topic id="idea" title="The idea">
          <p>When a website goes down, people look at what changed last. Often that change is innocent. It only happened at the wrong moment.</p>
          <p>Faultline does not guess. It rebuilds the same outage in throwaway copies of the shop, leaves one suspect out, and looks at what happens. If the copy is healthy without the suspect and fails again when it is put back, that is evidence no amount of reading logs can give.</p>
        </Topic>

        <Topic id="flow" title="From alarm to repair">
          <FlowDiagram />
        </Topic>

        <Topic id="who" title="Who does what">
          <p>Six AI agents each have one narrow job. If no first theory holds, the Lead gets a second look at the results. They answer with ids and short text, and code checks every id before it is used.</p>
          <div>
            <table role="table" aria-label="What each agent does" className="w-full text-left text-sm max-sm:block">
              <thead className="max-sm:sr-only">
                <tr role="row" className="border-b text-xs text-ink-3">
                  <th scope="col" className="py-2 pr-4 font-medium">
                    Agent
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    Job
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    What it cannot do
                  </th>
                </tr>
              </thead>
              <tbody className="max-sm:block">
                {ROWS.map((a) => (
                  <tr key={a} role="row" className="border-b align-top max-sm:block max-sm:py-3">
                    <th scope="row" role="rowheader" className="font-medium max-sm:block sm:py-2.5 sm:pr-4 sm:whitespace-nowrap">
                      {AGENT_INFO[a].name}
                    </th>
                    <td role="cell" className="text-ink-2 max-sm:mt-1 max-sm:block sm:py-2.5 sm:pr-4">{AGENT_INFO[a].job}</td>
                    <td role="cell" className="text-ink-2 max-sm:mt-1 max-sm:block sm:py-2.5">
                      <span className="font-medium text-ink sm:hidden">Cannot: </span>
                      {CANNOT[a]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>Every answer carries a label that says where it came from:</p>
          <dl className="space-y-1.5 text-sm">
            {Object.values(SOURCE_INFO).map((s) => (
              <div key={s.label} className="flex flex-col gap-x-4 sm:flex-row">
                <dt className="w-44 shrink-0 font-medium">{s.label}</dt>
                <dd className="text-ink-2">{s.plain}</dd>
              </div>
            ))}
          </dl>
        </Topic>

        <Topic id="proof" title="The proof">
          <p>For each suspect, the same recorded requests are sent to different copies of the shop, and new shoppers follow so a slower failure has time to show. Every test runs three times.</p>
          {REAL_EXAMPLE && <FourCopies view={REAL_EXAMPLE} />}
          <p>One more test asks if the suspect can break a healthy shop on its own. If it cannot, it needed help from something else, and code looks for two changes that only do harm together.</p>
        </Topic>

        <Topic id="code" title="The rule that decides">
          <p>This is the real function from the source code, not a drawing of it. There is no AI in it. The same results always give the same verdict, and a missing result can only end in &ldquo;not proven&rdquo;.</p>
          {code && (
            <pre className="rounded-md border bg-panel px-4 py-3.5 font-mono text-xs leading-[19px] break-words whitespace-pre-wrap text-ink-2">
              {code}
            </pre>
          )}
        </Topic>

        <Topic id="journal" title="The journal">
          <p>Every step is written down before the next one starts. Each row carries a short code, called a hash, made from its own content and the hash of the row before it. Changing an old row breaks every row after it, and the check on each incident page finds the exact place.</p>
          <p>The journal is also why you can stop the engine at any moment. A new engine reads it, skips what is done and carries on. No experiment or repair happens twice.</p>
        </Topic>

        <Topic id="safety" title="Safety">
          <ul className="list-disc space-y-2 pl-5 marker:text-ink-3">
            <li>Text typed by customers is never shown to an agent, so a hostile note has nobody to give orders to.</li>
            <li>Agents pick from fixed lists of lookups, tests and repairs. Anything else is blocked and shown on the incident.</li>
            <li>A repair must heal failing copies before it goes near the live shop.</li>
            <li>Risky repairs wait for a person. That includes any change to the database.</li>
            <li>Other repairs go to 10% of traffic, then 50%, then everyone. If the repaired part does worse, everyone goes back.</li>
          </ul>
        </Topic>

        <Topic id="real" title="What is real, and what is not">
          <div className="grid gap-x-8 gap-y-6 text-sm sm:grid-cols-2">
            <div>
              <h3 className="mb-2 text-base">Real</h3>
              <ul className="space-y-2 text-ink-2">
                <li>The database is Postgres, running inside your browser with PGlite.</li>
                <li>Every request runs real queries, and every failure on screen comes out of the shop, not out of a script.</li>
                <li>The experiments, the stop button and the undo really do what they say.</li>
              </ul>
            </div>
            <div>
              <h3 className="mb-2 text-base">Simulated</h3>
              <ul className="space-y-2 text-ink-2">
                <li>The shop is small and we wrote it. The shoppers and the bank are made up.</li>
                <li>It runs on its own clock. Query time is worked out from the number of pages Postgres says it read.</li>
                <li>You choose the outage, so we know the true cause. The agents are never told.</li>
              </ul>
            </div>
          </div>
          <p>An experiment proves what caused the rebuilt outage. A copy is never exactly the live shop, so the gradual rollout is the check that the answer holds there too.</p>
        </Topic>
      </article>
      <Contents items={TOPICS} />
    </div>
  );
}

function Topic({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-14 pt-10">
      <h2 id={`${id}-title`} className="text-xl">
        {title}
      </h2>
      <div className="mt-3 space-y-4 [&>p]:max-w-[68ch] [&>p]:text-ink-2">{children}</div>
    </section>
  );
}
