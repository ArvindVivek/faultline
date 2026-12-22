import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const snapshot = new Blob([readFileSync(new URL("../public/shop-snapshot.tar.gz", import.meta.url))]);

/** A fresh healthy database, the same file the browser loads. */
export async function freshDb(): Promise<PGlite> {
  const db = new PGlite({ loadDataDir: snapshot });
  await db.waitReady;
  return db;
}
