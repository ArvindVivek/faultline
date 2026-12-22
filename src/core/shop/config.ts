import type { ServiceId, ShopConfig } from "../types";

export const HEALTHY: ShopConfig = {
  settings: {
    gateway: { workers: 64, timeoutMs: 3000, shedBrowsePct: 0, logLevel: "info" },
    cart: { poolSize: 10, poolWaitMs: 1000, logLevel: "info" },
    inventory: { poolSize: 6, poolWaitMs: 1000, logLevel: "info" },
    payments: {
      poolSize: 6,
      poolWaitMs: 1000,
      bankTimeoutMs: 1500,
      bankRetries: 1,
      payLater: false,
      logLevel: "info",
    },
  },
  commits: { gateway: [], cart: [], inventory: [], payments: [] },
};

export const cloneConfig = (c: ShopConfig): ShopConfig => structuredClone(c);

export interface Commit {
  service: ServiceId;
  title: string;
  /** The real difference in behavior. `world.ts` runs the same logic this shows. */
  diff: string;
}

/** Every deploy that can ship. The harmful ones look as ordinary as the harmless ones. */
export const COMMITS: Record<string, Commit> = {
  "coupon-check": {
    service: "cart",
    title: "Check coupon codes when adding to cart",
    diff: `cart/add.ts
   const conn = await pool.take();
+  if (request.coupon) {
+    const ok = await conn.query(couponIsValid, [request.coupon]);
+    if (!ok) return { added: true, coupon: "not valid" };
+  }
   await conn.query(insertCartItem, [shopper, item]);
   pool.release(conn);`,
  },
  "page-cache": {
    service: "gateway",
    title: "Keep rendered product pages in memory",
    diff: `gateway/browse.ts
+const pages = new Map<string, Page>();
 export async function browse(request) {
   const page = await render(request);
+  pages.set(request.shopper + ":" + request.id, page);
   return page;
 }`,
  },
  "round-totals": {
    service: "payments",
    title: "Round order totals to whole cents",
    diff: `payments/charge.ts
-  const total = lines.reduce((sum, l) => sum + l.cents, 0);
+  const total = lines.reduce((sum, l) => sum + Math.round(l.cents / 10) * 10, 0);
   if (total !== expectedCents) throw new TotalMismatch();`,
  },
  "stock-loop": {
    service: "inventory",
    title: "Show exact stock on every product card",
    diff: `inventory/list.ts
   const items = await conn.query(itemsInCategory, [category]);
+  for (const item of items) {
+    item.stock = await conn.query(stockForItem, [item.id]);
+  }
   return items;`,
  },
  "holiday-banner": {
    service: "gateway",
    title: "Add the holiday banner to the home page",
    diff: `gateway/home.tsx
+  <Banner text="Free delivery until Friday" />`,
  },
  "receipt-wording": {
    service: "payments",
    title: "Clearer wording on receipts",
    diff: `payments/receipt.ts
-  "Transaction complete"
+  "Thank you. Your order is paid."`,
  },
  "stock-labels": {
    service: "inventory",
    title: "Rename stock labels",
    diff: `inventory/labels.ts
-  low: "Low stock"
+  low: "Only a few left"`,
  },
};
