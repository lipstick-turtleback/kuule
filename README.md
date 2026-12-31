<p align="center">
  <img src="public/icon-192.png" width="84" alt="">
</p>
<h1 align="center">Kuules</h1>
<p align="center">
  <strong>Live, offline speech-to-text in 75 languages and script variants.</strong><br>
  Powered by <a href="https://github.com/dkaraush/tinyasr">TinyASR</a>. Audio stays on your device.
</p>
<p align="center">
  <a href="https://kuules.vercel.app/"><strong>Open kuules.vercel.app</strong></a> ·
  <a href="#record-a-conversation">Get started</a> ·
  <a href="#languages">Languages</a> ·
  <a href="#technical-specifications">Specs</a> ·
  <a href="#deploy-to-vercel">Deploy</a>
</p>

<p align="center">
  <img src="docs/download.png" width="30%" alt="Select a language and download the English pack">
  <img src="docs/listening.png" width="30%" alt="Live speech recognition with a waveform and timestamp">
  <img src="docs/transcript.png" width="30%" alt="Saved transcript with copy and text export controls">
</p>

Kuules is an installable web app for transcribing conversations on a phone or computer. Download a language pack once, then record in airplane mode. Search your transcripts, copy the words or export a timestamped text file. No account or API key is required.

## Record a conversation

1. Open [kuules.vercel.app](https://kuules.vercel.app/). To install it on iPhone, choose **Share → Add to Home Screen** in Safari. In Chrome on Android, choose **Install app** or **Add to Home screen**.
2. Open the installed app, select the spoken language and tap **Download**. Wait for **Ready offline**. To verify, close and reopen Kuules in airplane mode.
3. Tap **Start recording**, allow microphone access and keep Kuules in the foreground. Tap **Stop recording** to finish the transcript.
4. Open **History** to search, copy, export or delete a conversation.

Choose one language per conversation. Kuules does not identify speakers. Locking the screen or switching apps may interrupt capture and lose unfinished words.

## Languages

[The TinyASR catalog](https://github.com/dkaraush/tinyasr/tree/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/models) covers 75 languages and script variants. Kuules offers **94 selections across 37 packs**, including Arabic dialects, both Chinese scripts and Japanese kana modes. Languages in the same pack share a download.

<details>
<summary>Browse languages and writing systems</summary>

- **A–D** · Afrikaans, Albanian, Amharic, Arabic (standard and 11 dialects), Armenian, Assamese, Azerbaijani, Bashkir, Belarusian, Bengali, Bosnian, Bulgarian, Burmese, Cantonese, Chinese (Simplified and Traditional), Croatian, Czech, Danish, Dutch
- **E–K** · English, Estonian, Finnish, French, Georgian, German, Greek, Gujarati, Hebrew, Hindi (mixed or Devanagari), Hungarian, Icelandic, Indonesian, Italian, Japanese (standard, Hiragana and Katakana), Kannada, Kazakh, Khmer, Korean, Kurdish (Kurmanji and Sorani), Kyrgyz
- **L–R** · Lao, Latvian, Lithuanian, Macedonian, Malay, Malayalam, Marathi (mixed or Devanagari), Mongolian, Norwegian (Bokmål and Nynorsk), Odia, Persian, Polish, Portuguese, Punjabi, Romanian, Russian
- **S–Z** · Serbian (Cyrillic and Latin), Sinhala, Slovak, Slovenian, Spanish, Swedish, Tajik, Tamil, Tatar, Telugu, Thai, Turkish, Turkmen, Ukrainian, Urdu, Uzbek (Latin, Latin with Russian and Cyrillic), Vietnamese

See the [picker labels](src/lib/languages.js) and [pack sizes, language IDs and checksums](src/lib/packs.json).

</details>

## Privacy and storage

Kuules processes microphone audio in memory and discards it after recognition. It stores completed phrases in this browser’s IndexedDB. History has no cloud sync or app-level encryption. **Export important transcripts** before clearing site data, changing domains or moving devices. Browsers can evict stored data, and an installed app may have separate storage.

All 41 model files are [stored in this repository](public/models) and served from the same origin as Kuules. The browser only requests the selected speech pack and the shared voice detector. The host can see the requested filenames and network metadata. Audio and transcripts stay on the device.

## Deploy to Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Flipstick-turtleback%2Fkuule)

**Use Vercel’s Git integration.** Push the repository to GitHub, import it in Vercel and leave the repository root selected. The models total 1.36 GB, which exceeds the [CLI source upload limits](https://vercel.com/docs/limits#static-file-uploads) for Hobby and Pro. Git deployments build directly from the repository.

[vercel.json](vercel.json) configures Vite, `npm ci`, `npm run build` and the static output directory `dist/`. No environment variables, functions or database are needed.

The production site is [kuules.vercel.app](https://kuules.vercel.app/). For your own deployment, open the HTTPS domain assigned by Vercel and test a pack in airplane mode. Keep using the same domain for recordings. Each preview or custom domain has separate transcripts and model downloads.

For other static hosts, serve all of `dist/` over HTTPS at the root or a subdirectory ending in `/`. Preserve the compressed bytes of `models/*.bin` without setting `Content-Encoding: gzip`. The worker decompresses them itself.

## Technical specifications

| Component | Implementation |
| --- | --- |
| App | Svelte 5, Vite 8, installable PWA |
| Input | Live microphone, 16 kHz mono Float32 PCM via AudioWorklet |
| Recognition | TinyASR in a single WebAssembly worker, Silero voice activity detection |
| Downloads | 30.1–39.7 MB per pack plus a shared 1.94 MB detector |
| Offline storage | Service worker for the app, Cache Storage for resumable 2 MiB model chunks, SHA-256 verification |
| Output | Searchable local history, plain text copy, UTF-8 `.txt` with elapsed timestamps such as `[00:04]` |
| Browser | HTTPS or localhost, microphone permission, WebAssembly SIMD, AudioWorklet, DecompressionStream, service workers, Cache Storage and IndexedDB |

## Develop and test

Use Node.js 26 and npm. Node.js 24 is also supported.

```sh
npm ci
npm run dev
```

Development mode skips the service worker. For offline testing, run `npm run build` followed by `npm start` and open the localhost URL.

```sh
npx playwright install chromium
npm run check
```

The check builds Kuules and runs Chromium with a simulated microphone using [Lausu’s English sample](test/english.wav). It checks offline recognition, search, export, deletion, language switching and microphone denial. Set `CHROMIUM_PATH` to use an installed Chromium executable.

- The browser test checks that all requested models come from the preview server and that French and German share a single download.
- `SHOTS=1 npm test` refreshes the README screenshots from the production build.
- `npm run test:models` verifies all 41 bundled files and opens each of the 94 recognition modes. This checks compatibility, not recognition accuracy.

### Model inventory

The [catalog](src/lib/packs.json) maps language IDs to 37 speech packs. The remaining files are the shared Silero detector, the alternate English/Persian pack, TinyLID and TinyPar. Kuules uses the dedicated Persian model. The alternate pack, language identification and paragraph formatting models are available on the host but unused by the current UI.

Model files retain their original compressed bytes with the final `.gz` suffix changed to `.bin`. The build verifies each size and SHA-256 digest before copying the files to `dist/models/`. The service worker excludes this directory from the initial app download.

## Credits

[TinyASR](https://github.com/dkaraush/tinyasr) supplies the recognition engine and models. [Silero VAD](https://github.com/snakers4/silero-vad) detects speech. [Lausu](https://github.com/lipstick-turtleback/lausu) contributed the visual components, icons, offline patterns and test audio. The typeface is Familjen Grotesk. See [third-party notices and licenses](public/licences/NOTICE.txt).
