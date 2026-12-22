"use client";

import { ArrowRight, CircleStop, CornerDownLeft, ListTree, Play, Search, Wrench, Zap, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, type KeyboardEvent } from "react";
import { useFaultline } from "@/lib/faultline-context";
import { phaseNow } from "@/lib/format";
import { SCENARIOS } from "@/core/scenarios";
import { NAV } from "./nav";
import { useShell } from "./shell-context";
import { cx, Dialog, Kbd } from "./ui";

interface Command {
  id: string;
  group: string;
  label: string;
  hint?: string;
  keys?: string[];
  icon: LucideIcon;
  run: () => void;
}

export function Palette({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} label="Search and commands" className="mt-[12vh] max-w-[580px] overflow-hidden">
      <Body onClose={onClose} />
    </Dialog>
  );
}

function Body({ onClose }: { onClose: () => void }) {
  const client = useFaultline();
  const { breakShop, openBreak } = useShell();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState(0);

  const { engine, incidents, status, breaking, active, stopEngine, resumeEngine } = client;
  const commands = useMemo(() => {
    const list: Command[] = [];
    if (engine === "stopped") list.push({ id: "resume", group: "Engine", label: "Resume the engine", icon: Play, run: resumeEngine });
    if (engine === "running") list.push({ id: "stop", group: "Engine", label: "Stop the engine", hint: "Finished steps are kept", icon: CircleStop, run: stopEngine });
    for (const n of NAV) list.push({ id: n.href, group: "Go to", label: n.label, icon: n.icon ?? ArrowRight, keys: ["G", n.key], run: () => router.push(n.href) });
    if (status === "ready" && !breaking && !active) {
      for (const s of SCENARIOS) list.push({ id: s.id, group: "Break the shop", label: s.title, hint: s.teaser, icon: Zap, run: () => breakShop(s) });
      list.push({ id: "own", group: "Break the shop", label: "Build your own outage", icon: Wrench, keys: ["B"], run: openBreak });
    }
    for (const i of incidents) list.push({ id: i.id, group: "Incidents", label: `${i.id}  ${i.facts.title}`, hint: phaseNow(i), icon: ListTree, run: () => router.push(`/app/incidents/${i.id}`) });
    return list;
  }, [engine, incidents, status, breaking, active, stopEngine, resumeEngine, breakShop, openBreak, router]);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = commands.filter((c) => words.every((w) => `${c.group} ${c.label} ${c.hint ?? ""}`.toLowerCase().includes(w)));
  const at = Math.min(picked, Math.max(0, found.length - 1));

  const run = (c: Command | undefined) => {
    if (!c) return;
    onClose();
    c.run();
  };
  const move = (to: number) => {
    const n = (to + found.length) % Math.max(1, found.length);
    setPicked(n);
    document.getElementById(`cmd-${n}`)?.scrollIntoView({ block: "nearest" });
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") move(at + 1);
    else if (e.key === "ArrowUp") move(at - 1);
    else if (e.key === "Enter") run(found[at]);
    else return;
    e.preventDefault();
  };

  return (
    <div onKeyDown={onKey}>
      <div className="flex items-center gap-3 border-b px-4">
        <Search size={15} aria-hidden className="shrink-0 text-ink-3" />
        <input
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPicked(0);
          }}
          placeholder="Search pages, outages and incidents"
          role="combobox"
          aria-expanded
          aria-controls="commands"
          aria-activedescendant={found.length ? `cmd-${at}` : undefined}
          aria-label="Search pages, outages and incidents"
          className="h-12 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-ink-3 sm:text-base"
        />
        <Kbd>Esc</Kbd>
      </div>
      <div id="commands" role="listbox" aria-label="Commands" className="scroll-quiet max-h-[min(52dvh,420px)] overflow-y-auto p-1.5">
        {found.length === 0 && <p className="px-3 py-8 text-center text-ink-2">Nothing matches &ldquo;{query}&rdquo;.</p>}
        {found.map((c, i) => (
          <div key={`${c.group}:${c.id}`}>
            {c.group !== found[i - 1]?.group && <div className="px-2.5 pt-2.5 pb-1 text-2xs font-medium text-ink-3">{c.group}</div>}
            <div
              id={`cmd-${i}`}
              role="option"
              aria-selected={i === at}
              onClick={() => run(c)}
              onPointerMove={() => {
                if (i !== at) setPicked(i);
              }}
              className={cx("flex min-h-10 items-center gap-3 rounded-md px-2.5", i === at && "bg-hover")}
            >
              <c.icon size={15} strokeWidth={1.9} aria-hidden className={cx("shrink-0", i === at ? "text-accent" : "text-ink-3")} />
              <span className="shrink-0 font-medium max-sm:shrink">{c.label}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-ink-2 max-sm:hidden">{c.hint}</span>
              {c.keys && (
                <span className="ml-auto hidden gap-0.5 md:flex" aria-hidden>
                  {c.keys.map((k) => (
                    <Kbd key={k}>{k}</Kbd>
                  ))}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="hidden items-center gap-4 border-t px-4 py-2 text-2xs text-ink-3 md:flex">
        <span className="flex items-center gap-1.5">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> move
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>
            <CornerDownLeft size={10} />
          </Kbd>
          choose
        </span>
      </div>
    </div>
  );
}
