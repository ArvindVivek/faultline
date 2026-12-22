import { REAL_EXAMPLE } from "@/components/example/real";
import { Closing } from "@/components/landing/closing";
import { Hero, TopBar } from "@/components/landing/hero";
import { Proof, type ProofFacts } from "@/components/landing/proof";
import { Stage } from "@/components/landing/stage";
import { Story, type StoryFacts } from "@/components/landing/story";
import { TryIt, type Recording, type TryFacts } from "@/components/landing/try-it";
import type { SweepData } from "@/components/sweep";
import { FAULT_INFO } from "@/core/scenarios";
import type { ArmKind, IncidentView } from "@/core/types";
import sweepJson from "@/data/sweep.json";
import { pct } from "@/lib/format";
import "./landing.css";

/** The recording covers this much shop time. Healthy copies ran on for longer, which adds nothing here. */
function recording(view: IncidentView, arm: ArmKind, suspect?: string): Recording {
  const run = view.runs.find((r) => r.spec.arm === arm && (!suspect || r.spec.suspects[0] === suspect))?.result;
  if (!run) throw new Error(`The recorded example has no ${arm} copy for ${suspect ?? "the outage"}`);
  return { failed: run.failed, series: run.series.filter((s) => s.at <= view.facts.tapeEnd).map((s) => s.errorRate) };
}

function example(view: IncidentView): { story: StoryFacts; trial: TryFacts } {
  const before = (id: string) => {
    const at = view.facts.changes.find((c) => c.id === id)?.at;
    if (at === undefined) throw new Error(`The recorded example has no change ${id}`);
    return String((view.facts.detectedAt - at) / 1000);
  };
  return {
    story: { failing: pct(view.facts.fingerprint.errorRate) },
    trial: {
      untouched: recording(view, "untouched"),
      without: { coupon: recording(view, "fixed", "c1"), banner: recording(view, "fixed", "c2") },
      before: { coupon: before("c1"), banner: before("c2") },
    },
  };
}

function proof(data: SweepData): ProofFacts {
  const faults = Object.values(FAULT_INFO).map((f) => f.label);
  const cells = data.rows.map((r) => {
    const at = r.truth.map((t) => faults.indexOf(t)).sort((a, b) => a - b);
    const col = at[0] ?? -1;
    if (col < 0) throw new Error(`The sweep names a fault the shop does not have: ${r.title}`);
    return { row: at[1] ?? col, col, title: r.title, before: r.before === "right", after: r.after === "right" };
  });
  cells.sort((a, b) => a.row - b.row || a.col - b.col);
  return { faults, cells, before: data.before.right, after: data.after.right };
}

export default function Landing() {
  const real = REAL_EXAMPLE && example(REAL_EXAMPLE);
  return (
    <div className="lp">
      <Stage />
      <TopBar />
      <main>
        <Hero />
        {real && <Story facts={real.story} />}
        {real && <TryIt facts={real.trial} />}
        <Proof facts={proof(sweepJson as SweepData)} />
        <Closing />
      </main>
    </div>
  );
}
