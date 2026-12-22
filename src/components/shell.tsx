"use client";

import { CircleStop, Play, Search, Zap } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Scenario } from "@/core/types";
import { useFaultline, useIsMock } from "@/lib/faultline-context";
import { phaseNow, plural, shopSentence, symptom } from "@/lib/format";
import { BreakPanel } from "./break-panel";
import { Logo, Mark } from "./logo";
import { NAV } from "./nav";
import { Palette } from "./palette";
import { ShellContext, useShell } from "./shell-context";
import { Button, cx, Kbd, Skeleton, StatusIcon, Tag, type Status } from "./ui";

function isHere(path: string, href: string): boolean {
  return href === "/app" ? path === "/app" : path.startsWith(href);
}

function typing(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

export function Shell({ children }: { children: ReactNode }) {
  const client = useFaultline();
  const router = useRouter();
  const path = usePathname();
  const [breakOpen, setBreakOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Set when this visitor breaks the shop. The next new incident is then opened for them.
  const waitingFor = useRef<{ before: string | null } | null>(null);
  const activeId = client.active?.id ?? null;
  const { breakShop: start } = client;
  const canBreak = client.status === "ready" && !client.breaking && !client.active;

  const breakShop = useCallback(
    (s: Scenario) => {
      waitingFor.current = { before: activeId };
      setBreakOpen(false);
      setPaletteOpen(false);
      start(s);
      router.push("/app");
    },
    [activeId, router, start],
  );

  useEffect(() => {
    if (!waitingFor.current || !activeId || activeId === waitingFor.current.before) return;
    waitingFor.current = null;
    router.push(`/app/incidents/${activeId}`);
  }, [activeId, router]);

  useEffect(() => {
    let goUntil = 0;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || document.querySelector("dialog[open]")) return;
      const key = e.key.toUpperCase();
      if (e.timeStamp < goUntil) {
        const item = NAV.find((n) => n.key === key);
        goUntil = 0;
        if (item) router.push(item.href);
        return;
      }
      if (key === "G") goUntil = e.timeStamp + 1200;
      if (key === "B" && canBreak) {
        e.preventDefault();
        setBreakOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, canBreak]);

  const actions = useMemo(
    () => ({ openBreak: () => setBreakOpen(true), openPalette: () => setPaletteOpen(true), breakShop }),
    [breakShop],
  );

  return (
    <ShellContext.Provider value={actions}>
      <a href="#main" className="sr-only z-50 rounded-md bg-ink px-3 py-2 text-canvas focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to content
      </a>
      <div className="flex min-h-dvh">
        <Sidebar path={path} />
        <div className="flex min-w-0 flex-1 flex-col pb-[calc(56px+env(safe-area-inset-bottom))] md:pb-0">
          <TopBar path={path} />
          <OpenIncidentBar path={path} />
          <main id="main" className="flex min-w-0 flex-1 flex-col">
            {client.status === "unsupported" && !path.startsWith("/app/how-it-works") ? <Unsupported note={client.statusNote} /> : children}
          </main>
        </div>
      </div>
      <BottomNav path={path} />
      <BreakPanel open={breakOpen} onClose={() => setBreakOpen(false)} />
      <Palette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </ShellContext.Provider>
  );
}

// ---------------------------------------------------------------- navigation

function liveStatus(client: ReturnType<typeof useFaultline>): Status {
  if (!client.tick) return client.status === "unsupported" ? "idle" : "running";
  return client.tick.health.failing ? "fail" : "ok";
}

function Sidebar({ path }: { path: string }) {
  const client = useFaultline();
  const open = client.incidents.filter((i) => i.outcome === "open").length;
  return (
    <aside className="sticky top-0 hidden h-dvh w-14 shrink-0 flex-col border-r bg-canvas md:flex lg:w-[220px]">
      <Link href="/" className="flex h-12 items-center px-[18px] lg:px-4" aria-label="Faultline home page">
        <Logo className="max-lg:hidden" />
        <Mark className="lg:hidden" />
      </Link>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5 px-2 pt-2">
        {NAV.map((n) => {
          const here = isHere(path, n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              title={n.label}
              aria-current={here ? "page" : undefined}
              className={cx(
                "group flex h-10 items-center gap-2.5 rounded-md px-[11px] font-medium transition-colors duration-(--fast) lg:h-8 lg:px-2.5",
                here ? "bg-hover text-ink" : "text-ink-2 hover:bg-raised hover:text-ink",
              )}
            >
              <n.icon size={16} strokeWidth={1.9} aria-hidden className={cx("shrink-0", here ? "text-accent" : "text-ink-3")} />
              <span className="hidden flex-1 lg:block">{n.label}</span>
              {n.href === "/app" && (
                <span className="hidden lg:block">
                  <StatusIcon status={liveStatus(client)} size={13} />
                  <span className="sr-only">{client.tick ? shopSentence(client.tick.health) : "Starting"}</span>
                </span>
              )}
              {n.href === "/app/incidents" && open > 0 && <span className="num hidden text-2xs text-fail lg:block">{open} open</span>}
              {n.href !== "/app" && !(n.href === "/app/incidents" && open > 0) && (
                <span className="hidden gap-0.5 opacity-0 transition-opacity duration-(--fast) group-hover:opacity-100 lg:group-hover:flex" aria-hidden>
                  <Kbd>G</Kbd>
                  <Kbd>{n.key}</Kbd>
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <EngineStatus />
    </aside>
  );
}

function EngineStatus() {
  const { engine, stopEngine, resumeEngine, status } = useFaultline();
  const text = status === "booting" ? "Starting" : status === "unsupported" ? "Not available" : engine === "running" ? "Working" : engine === "stopped" ? "Stopped" : "Idle";
  return (
    <div className="hidden border-t px-4 py-3 lg:block">
      <div className="flex h-7 items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs text-ink-2">
          <StatusIcon status={engine === "running" || status === "booting" ? "running" : engine === "stopped" ? "wait" : "idle"} size={13} />
          Engine: {text}
        </span>
        {engine === "running" && (
          <Button look="quiet" onClick={stopEngine} className="-mr-2 px-2">
            Stop
          </Button>
        )}
        {engine === "stopped" && (
          <Button onClick={resumeEngine} className="-mr-1 px-2">
            Resume
          </Button>
        )}
      </div>
    </div>
  );
}

function BottomNav({ path }: { path: string }) {
  const client = useFaultline();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-canvas pb-[env(safe-area-inset-bottom)] md:hidden">
      {NAV.map((n) => {
        const here = isHere(path, n.href);
        return (
          <Link key={n.href} href={n.href} aria-current={here ? "page" : undefined} className={cx("flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-2xs font-medium", here ? "text-ink" : "text-ink-3")}>
            <span className="relative">
              <n.icon size={18} strokeWidth={1.9} aria-hidden className={here ? "text-accent" : undefined} />
              {n.href === "/app" && client.tick?.health.failing && <span className="absolute -top-0.5 -right-1.5 size-2 rounded-full border border-canvas bg-fail" />}
            </span>
            {n.short}
          </Link>
        );
      })}
    </nav>
  );
}

// ---------------------------------------------------------------- top

function TopBar({ path }: { path: string }) {
  const { openBreak, openPalette } = useShell();
  const { status, breaking, active, engine, stopEngine, resumeEngine } = useFaultline();
  const mock = useIsMock();
  const here = NAV.find((n) => isHere(path, n.href));
  const id = path.startsWith("/app/incidents/") ? decodeURIComponent(path.split("/")[3] ?? "") : null;
  return (
    <div className="sticky top-0 z-20 flex h-12 items-center gap-3 border-b bg-canvas px-4 sm:px-6">
      <Link href="/" aria-label="Faultline home page" className="flex size-10 items-center justify-center -ml-3 md:hidden">
        <Mark />
      </Link>
      <nav aria-label="Where you are" className="flex min-w-0 flex-1 items-baseline gap-1.5 font-medium">
        {id ? (
          <>
            <Link href="/app/incidents" className="tap inline-flex items-center text-ink-2 hover:text-ink">
              Incidents
            </Link>
            <span className="text-ink-3" aria-hidden>
              /
            </span>
            <span className="num text-xs whitespace-nowrap">{id}</span>
          </>
        ) : (
          <span className="truncate">{here?.label}</span>
        )}
        {mock && (
          <Tag className="ml-2" title="Made-up data, used to build and check the screens">
            Mock<span className="max-sm:hidden">data</span>
          </Tag>
        )}
      </nav>
      {/* Tablets have no engine status in the side bar, so its switch lives here. */}
      {engine === "running" && (
        <Button look="quiet" onClick={stopEngine} className="max-md:hidden lg:hidden">
          <CircleStop size={14} aria-hidden /> Stop engine
        </Button>
      )}
      {engine === "stopped" && (
        <Button onClick={resumeEngine} className="max-md:hidden lg:hidden">
          <Play size={14} aria-hidden /> Resume
        </Button>
      )}
      <Button look="quiet" onClick={openPalette} aria-label="Search and commands" className="max-sm:px-0!">
        <Search size={14} aria-hidden />
        <span className="hidden sm:inline">Search</span>
        <span className="hidden gap-0.5 md:flex" aria-hidden>
          <Kbd>⌘</Kbd>
          <Kbd>K</Kbd>
        </span>
      </Button>
      {path !== "/app" && (
        <Button onClick={openBreak} disabled={status !== "ready" || breaking || active !== null} title={active ? "One outage at a time. Finish this incident first." : undefined}>
        <Zap size={13} aria-hidden />
        <span>
          Break<span className="hidden sm:inline"> the shop</span>
        </span>
      </Button>
      )}
    </div>
  );
}

/** Slim line on every page while an incident is open somewhere else. */
function OpenIncidentBar({ path }: { path: string }) {
  const { active, engine } = useFaultline();
  if (!active || active.outcome !== "open" || path === `/app/incidents/${active.id}`) return null;
  const waiting = active.approval === "waiting";
  return (
    <Link
      href={`/app/incidents/${active.id}`}
      className={cx("enter flex min-h-10 items-center gap-2.5 border-b px-4 py-2 transition-colors duration-(--fast) sm:px-6", waiting ? "bg-wait-soft hover:bg-wait-soft" : "bg-panel hover:bg-raised")}
    >
      <StatusIcon status={waiting || engine === "stopped" ? "wait" : "running"} />
      <span className="min-w-0 flex-1 truncate">
        <span className="num mr-2 text-xs text-ink-2">{active.id}</span>
        <span className="font-medium">{engine === "stopped" ? "Engine stopped" : phaseNow(active)}</span>
        <span className="ml-2 hidden text-ink-2 sm:inline">{symptom(active.facts.fingerprint)}</span>
      </span>
      <span className="shrink-0 font-medium text-accent">{waiting ? "Decide" : "Open incident"}</span>
    </Link>
  );
}

// ---------------------------------------------------------------- not ready

function Unsupported({ note }: { note: string }) {
  return (
    <div className="max-w-[62ch] px-4 py-16 sm:px-6">
      <h1 className="text-xl">This browser cannot run the shop</h1>
      <p className="mt-3 text-base text-ink-2">{note}</p>
      <p className="mt-3 text-base text-ink-2">
        Faultline runs a whole shop, with a real Postgres database, inside this page. A current version of Chrome, Edge, Firefox or Safari on a computer works best. Private windows sometimes block it.
      </p>
      <Link href="/app/how-it-works" className="tap mt-5 inline-flex items-center font-medium text-accent hover:underline">
        Read how it works instead
      </Link>
    </div>
  );
}

/** Shown in the shape of the page it replaces, so nothing jumps when the shop is up. */
export function BootNote() {
  const { status, statusNote } = useFaultline();
  if (status !== "booting") return null;
  return (
    <p role="status" className="flex items-center gap-2 text-ink-2">
      <StatusIcon status="running" />
      {statusNote || "Starting"}
    </p>
  );
}

export function RowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label={`Loading ${plural(rows, "row")}`}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-12 items-center gap-4 border-b px-4 sm:px-6">
          <Skeleton className="size-4 rounded-full" />
          <Skeleton className="h-3 w-12" />
          <Skeleton className="h-3 max-w-72 flex-1" />
        </div>
      ))}
    </div>
  );
}
