/** Runs a healthy minute of the shop and writes the readings everything is compared with. */
import { writeFileSync } from "node:fs";
import { LiveShop } from "../src/core/shop/live";
import { freshDb } from "./node-db";

const shop = new LiveShop(await freshDb(), null);
for (let i = 0; i < 60; i++) await shop.second();
const health = shop.health(50_000);
if (health.failing) throw new Error("the healthy shop is failing");
const nodes = Object.fromEntries(shop.nodes(50_000).map((n) => [n.node, n.p95]));
const pages = Object.fromEntries([...shop.world.queryCosts].map(([k, v]) => [k, v.pages]));
writeFileSync(new URL("../src/data/baseline.json", import.meta.url), JSON.stringify({ health, nodes, pages }, null, 1) + "\n");
console.log(JSON.stringify({ routes: health.routes.map((r) => [r.route, r.errorRate, r.p95, r.requests]), nodes, pages }));
process.exit(0);
