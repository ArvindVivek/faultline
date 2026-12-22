import { FlaskConical, Split } from "lucide-react";
import { Checks, Panel, PullRequest } from "../evidence/evidence";
import type { fixData, RolloutSide } from "./data";
import { Caption, Section } from "./parts";

type Facts = ReturnType<typeof fixData>;

export function Fix({ facts }: { facts: Facts }) {
  return (
    <Section id="fix" claim="The fix has to pass too." line="It is tried on failing copies, then on 10% of shoppers, before it reaches everyone.">
      <div className="grid gap-x-6 gap-y-10 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <PullRequest
            id={facts.id}
            title={facts.title}
            why={facts.why}
            state="merged"
            files={facts.files}
            checks={facts.checks.map((c) => ({
              name: c.exact ? "Heals the failing copy, exact traffic" : "Heals the failing copy, shifted arrivals",
              state: c.ok ? "ok" : "fail",
              detail: `${c.requests} requests`,
            }))}
            footer={<span className="text-ink-2"><span className="text-ink">To undo:</span> {facts.undo}</span>}
          />
        </div>
        <div className="min-w-0 space-y-6">
          <Panel icon={<FlaskConical size={13} />} title="Fixes tried on failing copies">
            <Checks
              rows={facts.tried.map((t) => ({
                name: (
                  <>
                    <span className="block">{t.title}</span>
                    {t.note && <span className="block text-xs text-ink-2">Still failing. {t.note}</span>}
                  </>
                ),
                state: t.healed === t.total ? "ok" : "fail",
                detail: `${t.healed}/${t.total} healed`,
              }))}
            />
          </Panel>
          <Rollout steps={facts.rollout} />
          <Caption lead="A person still has the last word." source={facts.declined}>
            Low-risk fixes go ahead alone, and go back if the fixed side is not healthy. A fix that changes the database waits for approval. In {facts.declined.id} it was declined.
          </Caption>
        </div>
      </div>
    </Section>
  );
}

function Rollout({ steps }: { steps: Facts["rollout"] }) {
  return (
    <Panel icon={<Split size={13} />} title="Rollout, measured at checkout">
      <div className="grid grid-cols-[56px_1fr_1fr] gap-x-4 px-3.5 pt-3 pb-1 text-xs text-ink-3">
        <span>Traffic</span>
        <span>With the fix</span>
        <span>Everyone else</span>
      </div>
      <ol>
        {steps.map((s, i) => (
          <li key={s.percent} className="border-t px-3.5 py-3 first:border-t-0">
            <div className="grid grid-cols-[56px_1fr_1fr] items-baseline gap-x-4">
              <span className="num text-lg">{s.percent}%</span>
              <Side side={s.repaired} />
              {s.others ? <Side side={s.others} /> : <span className="text-xs text-ink-3">Nobody left on the old version</span>}
            </div>
            <div aria-hidden className="mt-2.5 flex h-1.5 gap-0.5">
              <span className="grow-x rounded-full bg-accent" style={{ width: `${s.percent}%`, animationDelay: `${i * 200}ms` }} />
              {s.percent < 100 && <span className="flex-1 rounded-full bg-press" />}
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function Side({ side }: { side: RolloutSide }) {
  return (
    <span className="num min-w-0 text-xs">
      <span className={side.bad ? "block text-fail" : "block text-ink"}>{side.failing} failing</span>
      <span className="block text-ink-2">{side.p95} ms</span>
      <span className="block text-ink-3">{side.requests} checkouts</span>
    </span>
  );
}
