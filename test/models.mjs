// Exercise the shipped worker with a local TinyASR checkout, without a network or microphone.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import packs from "../src/lib/packs.json" with { type: "json" };
import { languages } from "../src/lib/languages.js";

const ids = packs.flatMap((pack) => pack.langs);
assert.deepEqual(ids.sort(), Object.keys(languages).sort());
const worker = readFileSync("public/asr.js", "utf8");
const wasm = readFileSync("public/tinyasr.wasm");
const vad = new Blob([readFileSync("public/models/silero_vad.onnx.bin")]);
for (const pack of packs) {
  const bytes = readFileSync(
    join(
      process.argv[2] ?? "../tinyasr/models",
      pack.name.replace(/\.bin$/, ".gz"),
    ),
  );
  assert.equal(bytes.length, pack.size);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), pack.hash);
  const self = {};
  runInNewContext(worker, {
    self,
    performance,
    TextDecoder,
    TextEncoder,
    Response,
    DecompressionStream,
    fetch: () => new Response(wasm),
    postMessage: (event) =>
      assert.notEqual(event.type, "error", pack.name + " " + event.message),
  });
  const send = (data) => self.onmessage({ data });
  await send({ type: "init", model: new Blob([bytes]), vad });
  for (const lang of pack.langs) {
    await send({ type: "start", lang });
    await send({ type: "stop" });
  }
  console.log(pack.name, pack.langs.join(", "));
}
console.log(ids.length, "sessions passed");
