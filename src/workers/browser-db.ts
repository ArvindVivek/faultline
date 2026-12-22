import { PGlite } from "@electric-sql/pglite";

const file = (name: string) => new URL(`./${name}`, self.location.href);

async function load() {
  const [pgliteWasmModule, initdbWasmModule, fsBundle, snapshot] = await Promise.all([
    WebAssembly.compileStreaming(fetch(file("pglite.wasm"))),
    WebAssembly.compileStreaming(fetch(file("initdb.wasm"))),
    fetch(file("pglite.data")).then((r) => r.blob()),
    fetch("/shop-snapshot.tar.gz").then((r) => r.blob()),
  ]);
  return { pgliteWasmModule, initdbWasmModule, fsBundle, snapshot };
}

let parts: ReturnType<typeof load> | null = null;

/** A fresh healthy database. Postgres is compiled once per worker, then each copy takes a moment. */
export async function freshDb(): Promise<PGlite> {
  parts ??= load();
  const { snapshot, ...rest } = await parts;
  const db = new PGlite({ ...rest, loadDataDir: snapshot });
  await db.waitReady;
  return db;
}
