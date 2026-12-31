import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, globSync, rmSync } from "node:fs";

const hash = (data) => createHash("sha256").update(data).digest("hex");
const models = globSync("*.bin", { cwd: "public/models" }).map((name) => {
  const data = readFileSync("public/models/" + name);
  return { name, size: data.length, hash: hash(data) };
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
