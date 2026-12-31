import { openStore, namesIn, kept, download, read } from "./store.js";
export const languages = {
  en: "English",
  ru: "Русский",
  uk: "Українська",
  fi: "Suomi",
  hu: "Magyar",
  et: "Eesti",
};
const filesFor = (lang) =>
  __MODELS__.filter(
    (file) =>
      file.name.startsWith("silero") ||
      file.name.split(".")[0].split("-").includes(lang),
  );
export async function missing(lang) {
  const names = await namesIn(await openStore());
  return filesFor(lang).reduce((n, f) => n + f.size - kept(names, f), 0);
}
export async function prepare(lang, progress, signal) {
  const store = await openStore();
  const files = filesFor(lang);
  for (const file of files)
    await download(store, file, "./models/" + file.name, {
      signal,
      onBytes: progress,
    });
  const [model, vad] = await Promise.all(
    [".tzf.", ".onnx."].map((ext) =>
      read(
        store,
        files.find((f) => f.name.includes(ext)),
      ),
    ),
  );
  return new Promise((resolve, reject) => {
    const worker = new Worker("./asr.js");
    function fail(message) {
      worker.terminate();
      reject(Error(message));
    }
    worker.onerror = (e) => fail(e.message);
    worker.onmessage = ({ data }) =>
      data.type === "ready" ? resolve(worker) : fail(data.message);
    worker.postMessage({ type: "init", model, vad });
  });
}

export async function capture(
  worker,
  lang,
  { level, events, interrupt, failed },
) {
  const ctx = new AudioContext();
  let stream,
    node,
    source,
    wakeLock,
    flushing,
    timeout,
    pending = 0,
    stopping = false;
  function close() {
    stopping = true;
    clearTimeout(timeout);
    if (node) node.port.onmessage = null;
    ctx.onstatechange = null;
    stream?.getTracks().forEach((track) => track.stop());
    if (ctx.state !== "closed") ctx.close().catch(() => {});
    wakeLock?.release().catch(() => {});
  }
  try {
    const resumed = ctx.resume().catch(() => {});
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1 },
    });
    await resumed;
    if (ctx.state !== "running")
      throw Error("Audio is suspended. Return to the app and try again.");
    await ctx.audioWorklet.addModule("./mic.js");
    source = ctx.createMediaStreamSource(stream);
    node = new AudioWorkletNode(ctx, "microphone", {
      channelCount: 1,
      channelCountMode: "explicit",
    });
    worker.onerror = (e) => {
      close();
      failed(e.message);
    };
    worker.onmessage = ({ data }) => {
      if (data.type === "error") {
        close();
        failed(data.message);
        return;
      }
      if (data.type === "audio") pending--;
      events(data.events, data.type === "stopped");
    };
    worker.postMessage({ type: "start", lang });
    node.port.onmessage = ({ data }) => {
      if (!data) {
        flushing?.();
        return;
      }
      if (pending >= 100) {
        if (!stopping)
          interrupt(
            "This device could not keep up with speech. Some audio was lost.",
          );
        return;
      }
      pending++;
      level(
        Math.min(
          1,
          Math.sqrt(data.reduce((s, n) => s + n * n, 0) / data.length) * 6,
        ),
        data.length,
      );
      worker.postMessage({ type: "audio", samples: data }, [data.buffer]);
    };
    source.connect(node).connect(ctx.destination);
    stream.getAudioTracks()[0].onended = () =>
      interrupt("Microphone disconnected.");
    node.onprocessorerror = () => interrupt("Audio capture interrupted.");
    ctx.onstatechange = () => {
      if (ctx.state !== "running") interrupt("Recording interrupted.");
    };
    navigator.wakeLock
      ?.request("screen")
      .then((lock) => {
        if (stopping) lock.release();
        else wakeLock = lock;
      })
      .catch(() => {});
    return async () => {
      stopping = true;
      source.disconnect();
      await new Promise((resolve) => {
        flushing = resolve;
        timeout = setTimeout(resolve, 300);
        node.port.postMessage("flush");
      });
      close();
      worker.postMessage({ type: "stop" });
    };
  } catch (e) {
    close();
    throw e;
  }
}
