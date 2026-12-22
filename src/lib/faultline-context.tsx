"use client";

import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import type { IncidentView, LiveTick, RouteId } from "@/core/types";
import type { FaultlineClient } from "./client-types";
import { createRealStore } from "./real-client";
import { toldSoFar } from "./story";
import { storyStore, type StoryState } from "./story-store";

/**
 * A client is a plain store: one immutable FaultlineClient at a time, plus a way to hear about
 * the next one.
 */
export interface ClientStore {
  getSnapshot(): FaultlineClient;
  /** The first subscriber starts the work; the last one to leave stops it. */
  subscribe(onChange: () => void): () => void;
}

/** Reading of each route over the last minute, kept here because a tick only carries the present. */
export interface RoutePoint {
  at: number;
  routes: Partial<Record<RouteId, { errorRate: number; p95: number }>>;
}

const HISTORY = 240; // one minute at four readings a second

const nothing = () => {};
const BOOTING: FaultlineClient = {
  status: "booting",
  statusNote: "Starting",
  tick: null,
  active: null,
  incidents: [],
  memory: [],
  engine: "idle",
  breaking: false,
  breakShop: nothing,
  approve: nothing,
  decline: nothing,
  stopEngine: nothing,
  resumeEngine: nothing,
  recheck: () => Promise.reject(new Error("not ready")),
  verify: () => Promise.reject(new Error("not ready")),
  goAhead: nothing,
  reset: () => Promise.resolve(),
};

interface Shared {
  client: FaultlineClient;
  history: RoutePoint[];
}
interface SharedStore {
  getSnapshot(): Shared;
  subscribe(onChange: () => void): () => void;
}

function withHistory(store: ClientStore): SharedStore {
  let history: RoutePoint[] = [];
  let shared: Shared = { client: BOOTING, history };
  const read = (tick: LiveTick | null) => {
    const last = history.at(-1);
    if (!tick || last?.at === tick.now) return;
    // The shop clock goes back to zero when a new outage world boots.
    const kept = last && tick.now < last.at ? [] : history.slice(-HISTORY + 1);
    const routes: RoutePoint["routes"] = {};
    for (const r of tick.health.routes) routes[r.route] = { errorRate: r.errorRate, p95: r.p95 };
    history = [...kept, { at: tick.now, routes }];
  };
  return {
    getSnapshot() {
      const client = store.getSnapshot();
      if (client !== shared.client) {
        read(client.tick);
        shared = { client, history };
      }
      return shared;
    },
    subscribe: store.subscribe,
  };
}

const SERVER: Shared = { client: BOOTING, history: [] };
const NO_STORE: SharedStore = { getSnapshot: () => SERVER, subscribe: () => nothing };

// One store for the whole visit, so moving between pages never restarts the shop.
let browserStore: SharedStore | null = null;
function getBrowserStore(): SharedStore {
  if (typeof window === "undefined") return NO_STORE;
  return (browserStore ??= withHistory(createRealStore()));
}

interface ContextValue extends Shared {
  /** Every incident in full, for the page that tells its story. */
  full: IncidentView[];
  story: StoryState;
}
const Context = createContext<ContextValue | null>(null);
const NO_STORY: StoryState = { id: null, scene: 0, beat: 0, playing: false, live: false };

/** While a live story is being told, every other page knows only what the story has shown. */
function told(client: FaultlineClient, story: StoryState): FaultlineClient {
  if (!story.live) return client;
  const incidents = client.incidents.map((v) => (v.id === story.id ? toldSoFar(v, story.scene) : v));
  return { ...client, incidents, active: incidents.find((v) => v.outcome === "open") ?? null };
}

export default function FaultlineProvider({ children }: { children: ReactNode }) {
  const store = useMemo(() => getBrowserStore(), []);
  const shared = useSyncExternalStore(store.subscribe, store.getSnapshot, () => SERVER);
  const story = useSyncExternalStore(storyStore.subscribe, storyStore.get, () => NO_STORY);
  const incidents = shared.client.incidents;
  const cut = useMemo(() => told({ ...BOOTING, incidents }, story), [incidents, story]);
  const value = useMemo(() => {
    const client = story.live ? { ...shared.client, incidents: cut.incidents, active: cut.active } : shared.client;
    return { client, history: shared.history, full: shared.client.incidents, story };
  }, [shared, story, cut]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

function useShared(): ContextValue {
  const value = useContext(Context);
  if (!value) throw new Error("useFaultline needs a FaultlineProvider above it");
  return value;
}

export function useFaultline(): FaultlineClient {
  return useShared().client;
}

export function useRouteHistory(): RoutePoint[] {
  return useShared().history;
}

export function useStory(): { story: StoryState; full: IncidentView[] } {
  const { story, full } = useShared();
  return { story, full };
}
