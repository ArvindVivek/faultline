/** Bundles the three workers into public/engine, next to the Postgres files they load. */
import { cpSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
mkdirSync(`${root}public/engine`, { recursive: true });
for (const f of ["pglite.wasm", "initdb.wasm", "pglite.data"]) {
  cpSync(`${root}node_modules/@electric-sql/pglite/dist/${f}`, `${root}public/engine/${f}`);
}
await build({
  absWorkingDir: root,
  entryPoints: ["shop", "lab", "engine"].map((n) => `src/workers/${n}.worker.ts`),
  entryNames: "[name]",
  outdir: "public/engine",
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  minify: true,
  sourcemap: false,
  tsconfig: "tsconfig.json",
  // PGlite only imports this when it runs in Node. Its package.json blanks out the other Node modules.
  external: ["node:module"],
  logLevel: "warning",
});
console.log("workers built");
