import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Hard limits on what the live AI may cost, across all visitors. Change them here only. */
export const CAPS = { totalUsd: 5, dayUsd: 1, visitorCallsPerDay: 60, visitorUsdPerDay: 0.3 };

function connect() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { db: { schema: "faultline" }, auth: { persistSession: false, autoRefreshToken: false } });
}
let client: ReturnType<typeof connect> | undefined;
const db = () => (client ??= connect());

export async function savedAnswer(key: string): Promise<unknown> {
  const { data } = (await db()?.from("ai_answers").select("output").eq("key", key).maybeSingle()) ?? { data: null };
  return data?.output ?? null;
}

export async function saveAnswer(key: string, step: string, output: unknown): Promise<void> {
  await db()?.from("ai_answers").upsert({ key, step, output });
}

/** Without a store there is no way to hold the cap, so no live call is made. */
export async function reserve(visitor: string, usd: number): Promise<"ok" | "total_cap" | "day_cap" | "visitor_cap" | "unavailable"> {
  const res = await db()?.rpc("reserve_for", {
    p_visitor: visitor,
    p_usd: usd,
    p_total_cap: CAPS.totalUsd,
    p_day_cap: CAPS.dayUsd,
    p_visitor_cap: CAPS.visitorCallsPerDay,
    p_visitor_usd: CAPS.visitorUsdPerDay,
  });
  if (!res || res.error) return "unavailable";
  return res.data as "ok" | "total_cap" | "day_cap" | "visitor_cap";
}

export async function settle(visitor: string, reserved: number, actual: number): Promise<void> {
  await db()?.rpc("settle_for", { p_visitor: visitor, p_reserved: reserved, p_actual: actual });
}
