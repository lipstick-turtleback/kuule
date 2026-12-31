# Kuules — original import plan

[Open Kuules](https://kuules.vercel.app/) · [Current setup and model inventory](README.md)

Use Lausu's Svelte/Vite PWA structure and TinyASR's prebuilt browser engine. Start with foreground microphone recording, live text, a local transcript history and text export. Keep audio only in the processing queue by default.

## Import from ../tinyasr

| Source | Destination or use |
| --- | --- |
| web/tinyasr.wasm | Ship with the app shell. Start with one worker and the single-thread SIMD build. |
| web/index.html | Extract the single-thread path of threads-src and the session code from worker-src into an ASR worker. Adapt openMic into a separate AudioWorklet and capture controller. Reuse gunzip and the event handling from onWorker. |
| models/silero_vad.onnx.gz | Shared voice activity detector. TinyASR loads it directly. |
| models/en-ru-uk.tzf.gz | Example pack for English, Russian and Ukrainian. Choose one language per session. For Finnish use hu-fi-et.tzf.gz with fi. |
| LICENSE and README.md license section | Preserve Apache 2.0 and attribution. Include the Silero MIT notice and identify modified files when distributing. |

The example model plus VAD totals 35,337,796 compressed bytes (33.7 MiB), separate from the shell. Keep the WASM and model versions together. Defer tinypar.tpar.gz for paragraph formatting and tinylid.bin.gz for language selection. Language detection does not identify speakers. Skip Rust builds, threaded variants, the demo UI, and the demo sw.js, which adds isolation headers without caching the app.

## Adapt from ../lausu

- Use src/web/lib/store.js for resumable, hash-checked Cache Storage downloads. Generate a catalog with each compressed file's name, size and SHA-256. Serve gzip files as binary assets without HTTP content encoding so the stored bytes match the catalog. Decompress once in the worker before loading. Keep shared VAD while any pack needs it.
- Pair src/web/service-worker.js with build/offline-page.js. Remove phonon and enginePackage references. Precache the HTML, JS, CSS, worker, worklet, WASM, icons and manifest. Exclude models from the shell list. Keep the original `kuule-` cache prefix for compatibility.
- Adapt src/web/public/manifest.webmanifest, components/InstallOffer.svelte, Download.svelte, Settings.svelte and state/downloads.svelte.js under src/web. Replace voice and playback state with recording and history. Retain Lausu's MIT notice. Skip its TTS engine, API, CLI and generated site.
- Show offline readiness only after the shell is installed and the selected files load from local storage. Check again at startup and offer repair for missing files.

## Recording contract

1. Serve over HTTPS. Request microphone access on Record. Send 16 kHz mono Float32 PCM in bounded chunks to the worker. Flush the last worklet buffer before stop. Avoid the demo's full-session audio arrays.
2. Render partial text separately. Append commit words with timestamps to IndexedDB under the session ID. If paragraph formatting is enabled, replace the session's words atomically on replace. Wait for stopped before marking complete.
3. Treat end-of-turn events as possible breaks. Speaker names or automatic Speaker 1/2 labels require separate handling. Start with editable labels.
4. Release microphone tracks on stop and errors. Surface interruptions and preserve committed text. Test lock screen, app switching and incoming calls on target phones before promising background capture.

## Verification

A local Node smoke test ran the demo worker with tinyasr.wasm, Silero and en-ru-uk, without tinypar or tinylid. FFmpeg decoded Lausu's src/web/public/hear/en.m4a into 100 ms PCM chunks. The worker returned nine partial events and one timestamped commit reading “Hello, I'm Hugh and I read your text aloud.”

Still to test on actual phones: install, download once, close, enable airplane mode, reopen, record a long two-person conversation, stop, reopen history and export. Check memory, latency, microphone interruptions and recovery from incomplete downloads. Confirm no audio or transcript leaves the device.
