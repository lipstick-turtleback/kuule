import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, globSync, rmSync } from "node:fs";

import packs from "./src/lib/packs.json" with { type: "json" };
import { languages } from "./src/lib/languages.js";
import assert from "node:assert/strict";

const hash = (data) => createHash("sha256").update(data).digest("hex");
const revision = "c2e03f26442ab2e4b9e14c3919a85eede2f86d84";
const upstream =
  "https://raw.githubusercontent.com/dkaraush/tinyasr/" + revision + "/models/";
assert.deepEqual(
  packs.flatMap((p) => p.langs).sort(),
  Object.keys(languages).sort(),
);
const local = globSync("*.bin", { cwd: "public/models" }).map((name) => {
  const data = readFileSync("public/models/" + name);
  return { name, size: data.length, hash: hash(data), url: "./models/" + name };
});
const vad = local.find((f) => f.name === "silero_vad.onnx.bin");
assert(vad, "Missing Silero VAD");
const models = packs.map((pack) => {
  const bundled = local.find((f) => f.name === pack.name);
  if (bundled) assert.equal(bundled.hash, pack.hash, pack.name);
  return {
    ...pack,
    url: bundled?.url ?? upstream + pack.name.replace(/\.bin$/, ".gz"),
  };
});
models.push(vad);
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
