import { readFile } from "node:fs/promises";
import path from "node:path";
import { Database, GitCompareArrows, Lightbulb, Network, Swords, Wrench, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { REAL_EXAMPLE } from "@/components/example/real";
import { FourCopies } from "@/components/landing/four-copies";
import { PAGE, PageTop } from "@/components/page-top";
import { Crowd, Orb } from "@/components/story/parts";

export const metadata: Metadata = { title: "How it works" };
export const dynamic = "force-static";

const AGENTS: { icon: LucideIcon; name: string; does: string; cannot: string }[] = [
  { icon: Network, name: "Request investigator", does: "Follows broken requests", cannot: "Cannot read what customers type" },
  { icon: Database, name: "Database investigator", does: "Checks queries and connections", cannot: "Cannot run its own queries" },
  { icon: GitCompareArrows, name: "Change investigator", does: "Reads every change", cannot: "Cannot invent a change" },
  { icon: Lightbulb, name: "Lead", does: "Names up to three suspects", cannot: "Cannot say which is true" },
  { icon: Swords, name: "Skeptic", does: "Picks tests to break the answer", cannot: "Cannot invent a test" },
  { icon: Wrench, name: "Fixer", does: "Ranks the known repairs", cannot: "Cannot apply one" },
];

/** Read from the real file while building, so this page can never show a different rule. */
async function decisionCode(): Promise<string> {
  const source = await readFile(path.join(process.cwd(), "src/core/verdict.ts"), "utf8");
  return /export function decideCause[\s\S]*?\n}\n/.exec(source)?.[0].trimEnd() ?? "";
}

export default async function HowItWorks() {
  const code = await decisionCode();
  return (
    <div className={PAGE}>
      <PageTop title="How it works" line="Agents suggest. Experiments test. Code decides." />

      <Part n={1} title="Agents suggest" line="Six AI agents, one small job each. None of them can touch the shop.">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {AGENTS.map((a) => (
            <li key={a.name} className="flex flex-col items-center rounded-2xl border bg-panel px-5 pt-7 pb-6 text-center">
              <Orb icon={a.icon} busy size={92} />
              <span className="mt-5 text-lg font-medium">{a.name}</span>
              <span className="mt-0.5 text-base text-ink-2">{a.does}</span>
              <span className="mt-3 text-ink-3">{a.cannot}</span>
            </li>
          ))}
        </ul>
      </Part>

      <Part n={2} title="Experiments test" line="The outage is rebuilt in copies. Take a suspect out, put it back, and watch.">
        {REAL_EXAMPLE && <FourCopies view={REAL_EXAMPLE} />}
      </Part>

      <Part n={3} title="Code decides" line="This is the real rule, straight from the source. There is no AI in it.">
        {code && <pre className="max-h-[420px] overflow-y-auto rounded-2xl border bg-panel px-5 py-5 font-mono text-xs leading-5 break-words whitespace-pre-wrap text-ink-2 sm:px-7">{code}</pre>}
      </Part>

      <Part n={4} title="Then the shop heals, slowly" line="10% of shoppers, then half, then everyone. If it does not help, it is undone.">
        <div className="grid gap-3 sm:grid-cols-3">
          {[10, 50, 100].map((p) => (
            <div key={p} className="rounded-2xl border bg-panel p-6">
              <span className="font-display text-3xl font-semibold">{p}%</span>
              <Crowd percent={p} className="mt-5" />
            </div>
          ))}
        </div>
        <p className="mt-4 max-w-[64ch] text-base text-ink-2">Risky repairs, such as any database change, wait for a person. A database change reaches everyone at once, so it cannot be tried on a few.</p>
      </Part>

      <section aria-labelledby="real" className="mt-20">
        <h2 id="real" className="font-display text-[28px] tracking-tight">What is real here</h2>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <List title="Real" tone="bg-ok" items={["Postgres, running in your browser", "Every request, failure and experiment", "The AI answers. Ready-made outages play back saved ones", "The stop button, the undo and the journal"]} />
          <List title="Made up" tone="bg-ink-3" items={["The shop, its shoppers and the bank", "The clock. The shop runs on its own time", "The outage. You pick it, the agents are never told", "The dates on the sample incidents"]} />
        </div>
        <p className="mt-4 max-w-[64ch] text-base text-ink-2">The engine works in seconds. The app shows each step slower, so you can follow it. An experiment proves the cause in a copy, and the slow rollout checks it in the live shop.</p>
      </section>
    </div>
  );
}

function Part({ n, title, line, children }: { n: number; title: string; line: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`part-${n}`} className="mt-6 [&+section]:mt-20">
      <div className="mb-7 flex items-start gap-5">
        <span aria-hidden className="font-display text-5xl leading-none font-semibold text-ember">{n}</span>
        <div>
          <h2 id={`part-${n}`} className="font-display text-[28px] leading-tight tracking-tight">{title}</h2>
          <p className="mt-1 max-w-[60ch] text-base text-ink-2">{line}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function List({ title, tone, items }: { title: string; tone: string; items: string[] }) {
  return (
    <div className="rounded-2xl border bg-panel p-6">
      <h3 className="text-lg">{title}</h3>
      <ul className="mt-3 space-y-2.5 text-base text-ink-2">
        {items.map((x) => (
          <li key={x} className="flex gap-3">
            <span aria-hidden className={`mt-2 size-2 shrink-0 rounded-full ${tone}`} /> {x}
          </li>
        ))}
      </ul>
    </div>
  );
}
