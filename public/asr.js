// Adapted from TinyASR web/index.html (Apache-2.0). One single-threaded model per worker.
let MEM, x, M, S;
const BEAM = 1;
const mem = () => new Uint8Array(MEM.buffer);
function str(p) {
  if (!p) return null;
  const m = mem();
  let e = p;
  while (m[e]) e++;
  return new TextDecoder().decode(m.slice(p, e));
}
function put(b) {
  const p = x.tinyasr_alloc(b.length);
  mem().set(b, p);
  return [p, b.length];
}
function cstr(s) {
  return put(new TextEncoder().encode(s + "\0"));
}
function free([p, n]) {
  x.tinyasr_dealloc(p, n);
}
function withPcm(a, f) {
  const p = x.tinyasr_alloc(a.length * 4);
  new Float32Array(MEM.buffer, p, a.length).set(a);
  try {
    return f(p);
  } finally {
    x.tinyasr_dealloc(p, a.length * 4);
  }
}
function create(make, lang) {
  const l = cstr(lang || ""),
    err = x.tinyasr_alloc(512);
  mem()[err] = 0;
  const p = make(l[0], err, 512),
    e = str(err);
  free(l);
  x.tinyasr_dealloc(err, 512);
  if (!p) throw new Error(e || "could not start recognition");
  return p;
}
const newSession = (lang) =>
  create(
    (l, err, n) =>
      x.tinyasr_session_new(M, l, x.tinyasr_clock(), BEAM, 0, err, n),
    lang,
  );
async function unpack(blob) {
  return new Response(
    blob.stream().pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
}
async function init({ model, vad }) {
  const wasm = await (await fetch("./tinyasr.wasm")).arrayBuffer();
  const { instance } = await WebAssembly.instantiate(wasm, {
    env: { now: () => performance.now() / 1000 },
  });
  x = instance.exports;
  MEM = x.memory;
  const a = put(new Uint8Array(await unpack(model)));
  const v = put(new Uint8Array(await unpack(vad)));
  const err = x.tinyasr_alloc(256);
  M = x.tinyasr_load(...a, ...v, err, 256);
  free(a);
  free(v);
  if (!M) throw Error(str(err) || "Cannot load language pack");
  x.tinyasr_dealloc(err, 256);
  postMessage({ type: "ready" });
}
self.onmessage = async ({ data }) => {
  try {
    switch (data.type) {
      case "init":
        await init(data);
        break;
      case "start":
        S = newSession(data.lang);
        break;
      case "audio": {
        const c = data.samples;
        const events = JSON.parse(
          str(withPcm(c, (p) => x.tinyasr_session_push(S, p, c.length))),
        );
        postMessage({ type: "audio", events });
        break;
      }
      case "stop": {
        const events = JSON.parse(str(x.tinyasr_session_finish(S)));
        x.tinyasr_session_free(S);
        S = 0;
        postMessage({ type: "stopped", events });
      }
    }
  } catch (e) {
    postMessage({ type: "error", message: e.message });
  }
};
