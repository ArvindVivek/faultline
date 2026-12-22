"use client";

import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import type { LiveTick, RouteId } from "@/core/types";
import type { FaultlineClient } from "./client-types";
import { createMockStore } from "./mock-client";
import { createRealStore } from "./real-client";

/**
 * A client is a plain store: one immutable FaultlineClient at a time, plus a way to hear about
 * the next one. The real client and the mock are both this shape.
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
  clearAll: () => Promise.resolve(),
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

/** True when the address asks for the mock, or the build was made for it. */
function wantsMock(): boolean {
  return process.env.NEXT_PUBLIC_MOCK === "1" || new URLSearchParams(window.location.search).get("mock") === "1";
}

function pickStore(mock: boolean): ClientStore {
  return mock ? createMockStore(window.location.search) : createRealStore();
}

const SERVER: Shared = { client: BOOTING, history: [] };
const NO_STORE: SharedStore = { getSnapshot: () => SERVER, subscribe: () => nothing };

// One store for the whole visit, so moving between pages never restarts the shop.
let browserStore: { store: SharedStore; mock: boolean } | null = null;
function getBrowserStore() {
  if (typeof window === "undefined") return { store: NO_STORE, mock: false };
  if (!browserStore) {
    const mock = wantsMock();
    browserStore = { store: withHistory(pickStore(mock)), mock };
  }
  return browserStore;
}

interface ContextValue extends Shared {
  mock: boolean;
}
const Context = createContext<ContextValue | null>(null);

export default function FaultlineProvider({ client, children }: { client?: ClientStore; children: ReactNode }) {
  const picked = useMemo(() => (client ? { store: withHistory(client), mock: false } : getBrowserStore()), [client]);
  const shared = useSyncExternalStore(picked.store.subscribe, picked.store.getSnapshot, () => SERVER);
  const mock = picked.mock && shared !== SERVER;
  const value = useMemo(() => ({ ...shared, mock }), [shared, mock]);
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

/** The mock is playing, so nothing on screen is real. The shell says so. */
export function useIsMock(): boolean {
  return useShared().mock;
}
