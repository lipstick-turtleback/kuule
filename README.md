# Kuule

A mobile-first Svelte PWA for live, local conversation transcripts. Choose a language, download its pack and wait for **Ready offline**. Press **Start recording**, keep the app in the foreground and press **Stop recording** to finalize. Open History to search, copy, export timestamped UTF-8 text or delete a transcript.

## Local preview

Use Node 24.2+ and npm.

```sh
npm ci
npm run build
npm start
```

Open the localhost URL printed by Vite. Development mode (`npm run dev`) skips the offline service worker.

## Phone installation

Serve the contents of `dist/` on a static HTTPS origin. Keep the model files as binary downloads without automatic gzip decoding. The app can run under a subdirectory with a trailing slash. On iPhone, use Safari → Share → Add to Home Screen. On Android, use Chrome's Install app menu. Launch the installed copy before downloading a language, since its storage may differ from the browser's. Verify by closing and reopening in airplane mode.

English, Russian and Ukrainian share a 33.4 MB pack. Finnish, Hungarian and Estonian share a 37.8 MB pack. Both use a shared 1.94 MB voice activity detector. Select one language per conversation. No automatic speaker labels. A screen wake lock is requested when available. Backgrounding or locking the phone may interrupt microphone capture.

Audio goes from an AudioWorklet to a local WebAssembly worker and is discarded after processing. Committed phrases are saved in IndexedDB. Unfinished words can be lost on interruption. History is local to this browser profile and origin, with no account, sync or app-level encryption. Clearing site data or device storage eviction can erase it. Export important conversations.

## Browser test

After building, run `npx playwright install chromium` and `npm test`. Set CHROMIUM_PATH to use a local Chromium executable instead. The test serves the production build on loopback, uses Lausu's recorded English sample as a simulated microphone, and verifies offline startup, recognition, history, text export, deletion, a second language pack and microphone denial. It does not exercise a physical phone.

See [third-party notices](public/licences/NOTICE.txt) and the original [import plan](IMPORT-PLAN.md).
