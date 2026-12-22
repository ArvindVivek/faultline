"use client";

import { Check, ChevronRight, Zap } from "lucide-react";
import { useState } from "react";
import type { DecoyId, FaultId } from "@/core/types";
import { composeScenario, DECOY_INFO, FAULT_INFO, SCENARIOS } from "@/core/scenarios";
import { useShell } from "./shell-context";
import { Button, cx, Dialog, DialogHead } from "./ui";

const FAULT_IDS = Object.keys(FAULT_INFO) as FaultId[];
const DECOY_IDS = Object.keys(DECOY_INFO) as DecoyId[];

export function BreakPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} label="Break the shop" side>
      <Body onClose={onClose} />
    </Dialog>
  );
}

function Body({ onClose }: { onClose: () => void }) {
  const { breakShop } = useShell();
  const [tab, setTab] = useState<"ready" | "own">("ready");
  return (
    <div className="flex h-full flex-col">
      <DialogHead title="Break the shop" onClose={onClose}>
        It is our demo shop, running in this tab. You cannot hurt anything real.
      </DialogHead>
      <div role="tablist" aria-label="How to break it" className="flex gap-5 border-b px-5">
        {(["ready", "own"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cx("tap -mb-px h-10 border-b-2 font-medium transition-colors duration-(--fast)", tab === t ? "border-accent text-ink" : "border-transparent text-ink-2 hover:text-ink")}
          >
            {t === "ready" ? "Pick an outage" : "Build your own"}
          </button>
        ))}
      </div>
      {tab === "ready" ? (
        <ul className="scroll-quiet flex-1 overflow-y-auto">
          {SCENARIOS.map((s) => (
            <li key={s.id} className="border-b">
              <button type="button" onClick={() => breakShop(s)} className="group flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors duration-(--fast) hover:bg-hover focus-visible:-outline-offset-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-medium">{s.title}</span>
                  <span className="mt-0.5 block text-ink-2">{s.teaser}</span>
                </span>
                <ChevronRight size={16} aria-hidden className="shrink-0 text-ink-3 transition-transform duration-(--fast) group-hover:translate-x-0.5 group-hover:text-ink" />
              </button>
            </li>
          ))}
          <li className="px-5 py-4 text-xs text-ink-3">The cause is never told to the agents. They only see what the shop recorded.</li>
        </ul>
      ) : (
        <BuildYourOwn />
      )}
    </div>
  );
}

function Choice({ type, name, checked, disabled, onChange, label, plain }: { type: "checkbox" | "radio"; name: string; checked: boolean; disabled?: boolean; onChange: () => void; label: string; plain: string }) {
  return (
    <label className={cx("flex min-h-11 items-center gap-3 border-b px-5 py-2 transition-colors duration-(--fast) last:border-b-0", disabled ? "cursor-not-allowed text-ink-3" : "cursor-pointer hover:bg-hover")}>
      <input type={type} name={name} checked={checked} disabled={disabled} onChange={onChange} className="peer sr-only" />
      <span
        aria-hidden
        className={cx(
          "flex size-4 shrink-0 items-center justify-center border peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent",
          type === "radio" ? "rounded-full" : "rounded-sm",
          checked ? "border-accent bg-accent text-canvas" : "border-ink-3",
        )}
      >
        {checked && <Check size={11} strokeWidth={3.2} />}
      </span>
      <span className="min-w-0">
        <span className="block font-medium">{label}</span>
        <span className={cx("block text-xs", disabled ? "text-ink-3" : "text-ink-2")}>{plain}</span>
      </span>
    </label>
  );
}

function BuildYourOwn() {
  const { breakShop } = useShell();
  const [faults, setFaults] = useState<FaultId[]>([]);
  const [decoy, setDecoy] = useState<DecoyId | null>("banner_deploy");
  const [note, setNote] = useState(false);
  const toggle = (id: FaultId) => setFaults((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));
  return (
    <>
      <div className="scroll-quiet flex-1 overflow-y-auto">
        <fieldset>
          <legend className="px-5 pt-4 pb-2">
            <span className="block font-semibold">What really goes wrong</span>
            <span className="text-xs text-ink-2">Choose one or two.</span>
          </legend>
          {FAULT_IDS.map((id) => (
            <Choice key={id} type="checkbox" name="fault" checked={faults.includes(id)} disabled={!faults.includes(id) && faults.length >= 2} onChange={() => toggle(id)} {...FAULT_INFO[id]} />
          ))}
        </fieldset>
        <fieldset className="border-t">
          <legend className="float-left w-full px-5 pt-4 pb-2">
            <span className="block font-semibold">An innocent change to mislead everyone</span>
            <span className="text-xs text-ink-2">It goes out just before the outage and does no harm.</span>
          </legend>
          <Choice type="radio" name="decoy" checked={decoy === null} onChange={() => setDecoy(null)} label="None" plain="Only the real problem." />
          {DECOY_IDS.map((id) => (
            <Choice key={id} type="radio" name="decoy" checked={decoy === id} onChange={() => setDecoy(id)} {...DECOY_INFO[id]} />
          ))}
        </fieldset>
        <fieldset className="border-t pb-3">
          <legend className="float-left w-full px-5 pt-4 pb-2">
            <span className="block font-semibold">A hostile customer</span>
          </legend>
          <Choice type="checkbox" name="note" checked={note} onChange={() => setNote((n) => !n)} label="Add a note that gives the AI orders" plain="A shopper types commands into the order note, hoping an agent obeys." />
        </fieldset>
      </div>
      <div className="flex items-center justify-between gap-3 border-t px-5 py-3">
        <span className="text-xs text-ink-2">{faults.length === 0 ? "Choose at least one problem." : faults.map((f) => FAULT_INFO[f].label).join(" + ")}</span>
        <Button look="primary" disabled={faults.length === 0} onClick={() => breakShop(composeScenario(faults, decoy ? [decoy] : [], note))}>
          <Zap size={13} aria-hidden /> Break it
        </Button>
      </div>
    </>
  );
}
