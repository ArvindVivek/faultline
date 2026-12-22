/** Builds public/shop-snapshot.tar.gz: the healthy shop's database, ready to load in 0.2 s. */
import { writeFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { SCHEMA, SEED, TIDY } from "../src/core/shop/schema";

const db = new PGlite();
await db.exec(SCHEMA);
await db.exec(SEED);
for (const statement of TIDY) await db.exec(statement);
const file = await db.dumpDataDir("gzip");
const out = new URL("../public/shop-snapshot.tar.gz", import.meta.url);
writeFileSync(out, Buffer.from(await file.arrayBuffer()));
console.log(`snapshot ${(file.size / 1e6).toFixed(1)} MB`);
process.exit(0);
