import type { ArmKind } from "@/core/types";
import { RunTrace } from "../charts";
import { EXAMPLE } from "../example/frozen";
import { StatusText } from "../ui";

const COPIES: { arm: ArmKind; name: string; what: string; result: string; ok: boolean; why: string }[] = [
  { arm: "untouched", name: "Untouched", what: "Nothing is removed.", result: "Fails", ok: false, why: "The copy breaks the way the live shop did, so it can be trusted." },
  { arm: "fixed", name: "Without it", what: "The suspect never happens.", result: "Healthy", ok: true, why: "The outage does not happen without the suspect." },
  { arm: "putback", name: "Put back", what: "Healthy first, then the suspect is added.", result: "Fails again", ok: false, why: "The outage follows the suspect back in." },
  { arm: "unrelated", name: "Unrelated change", what: "A harmless change and a restart.", result: "Still fails", ok: false, why: "It was not the restart, or just any change, that helped." },
];

/** The four copies side by side, drawn with the same small lines the app uses. */
export function FourCopies() {
  return (
    <ol className="grid overflow-hidden rounded-lg border bg-panel sm:grid-cols-2 lg:grid-cols-4">
      {COPIES.map((c) => {
        const run = EXAMPLE.runs.find((r) => r.spec.arm === c.arm && (r.spec.suspects.length === 0 || r.spec.suspects[0] === "c1"))?.result;
        return (
          <li key={c.arm} className="-mt-px -ml-px border-t border-l p-4">
            <h3 className="text-base font-semibold">{c.name}</h3>
            <p className="mt-0.5 min-h-10 text-sm text-ink-2">{c.what}</p>
            {run && <RunTrace run={run} kind="errors" max={0.6} className="mt-3 h-14 w-full" />}
            <StatusText status={c.ok ? "ok" : "fail"} className="mt-3 text-sm">
              {c.result}
            </StatusText>
            <p className="mt-1 text-sm text-ink-2">{c.why}</p>
          </li>
        );
      })}
    </ol>
  );
}
