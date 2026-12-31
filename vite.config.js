import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, globSync, rmSync } from "node:fs";

import packs from "./src/lib/packs.json" with { type: "json" };
import { languages } from "./src/lib/languages.js";
import assert from "node:assert/strict";

const hash = (data) => createHash("sha256").update(data).digest("hex");
assert.deepEqual(
  packs.flatMap((p) => p.langs).sort(),
  Object.keys(languages).sort(),
);
const models = packs.map((pack) => {
  const data = readFileSync("public/models/" + pack.name);
  assert.equal(data.length, pack.size, pack.name);
  assert.equal(hash(data), pack.hash, pack.name);
  return { ...pack, url: "./models/" + pack.name };
});
export default defineConfig({
  base: "./",
  define: { __MODELS__: JSON.stringify(models) },
  plugins: [
    svelte(),
    {
      name: "offline-shell",
      apply: "build",
      closeBundle() {
        rmSync("dist/.DS_Store", { force: true });
        const files = globSync("**/*.*", { cwd: "dist" })
          .filter((f) => !f.startsWith("models/") && f !== "sw.js")
          .sort();
        const source = readFileSync("src/sw.js", "utf8");
        const version = hash(
          source +
            files.map((f) => f + hash(readFileSync("dist/" + f))).join(""),
        );
        writeFileSync(
          "dist/sw.js",
          source
            .replace("__FILES__", JSON.stringify(files))
            .replace("__VERSION__", version),
        );
      },
    },
  ],
});
