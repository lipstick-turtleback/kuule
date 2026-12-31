<script>
  import { onMount, tick } from "svelte";
  import Shore from "./Shore.svelte";
  import { capture, prepare, missing } from "../lib/recorder.js";
  import { languages } from "../lib/languages.js";
  import {
    historyStore,
    time,
    date,
    textOf,
    exportText,
  } from "../lib/history.js";
  let lang = $state("en");
  let phase = $state("checking"),
    page = $state("home"),
    error = $state(""),
    offline = $state(false);
  let bytes = $state(0),
    remaining = $state(0),
    controller,
    worker,
    finish,
    scrollArea = $state();
  let entry = $state(null),
    items = $state([]),
    query = $state(""),
    partial = $state(""),
    levels = $state([]),
    copied = $state(false);
  let live = $derived(["recording", "stopping", "starting"].includes(phase));
  let busy = $derived(
    live || ["loading", "checking", "downloading"].includes(phase),
  );
  let progress = $derived(Math.floor(100 * (1 - remaining / (bytes || 1))));
  let filtered = $derived(
    items.filter((i) =>
      (date(i.id) + " " + textOf(i))
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    ),
  );
  let install = $state(null);
  let saved = $state(false);
  onMount(() => {
    try {
      const last = localStorage.getItem("kuule-language");
      if (Object.hasOwn(languages, last)) lang = last;
    } catch {}
    if (import.meta.env.PROD && navigator.serviceWorker) {
      navigator.serviceWorker
        .register("./sw.js")
        .then(() => navigator.serviceWorker.ready)
        .then(() => (offline = true))
        .catch(
          () =>
            (error = "Could not save the app offline. Reopen while connected."),
        );
    }
    check();
    refresh();
  });
  async function refresh() {
    try {
      items = (await historyStore("getAll")).reverse();
    } catch {
      error = "History is unavailable. Export your transcript before closing.";
    }
  }
  async function check() {
    worker?.terminate();
    worker = null;
    error = "";
    phase = "checking";
    try {
      if (!isSecureContext || !window.caches)
        throw Error(
          "Open the app over HTTPS or localhost to use offline storage and the microphone.",
        );
      bytes = remaining = await missing(lang);
      if (bytes) phase = "missing";
      else await load();
    } catch (e) {
      phase = "error";
      error = e.message;
    }
  }
  async function load() {
    error = "";
    phase = bytes ? "downloading" : "loading";
    controller = new AbortController();
    try {
      worker = await prepare(
        lang,
        (n) => {
          remaining -= n;
          if (remaining <= 0) phase = "loading";
        },
        controller.signal,
      );
      phase = "ready";
      navigator.storage?.persist?.().catch(() => {});
    } catch (e) {
      phase = "error";
      error =
        e.name === "AbortError"
          ? "Download paused."
          : "Could not load speech recognition. " + e.message;
      bytes = remaining = await missing(lang);
      if (bytes) phase = "missing";
    }
  }
  async function save() {
    if (!entry.lines.length) return;
    const snapshot = $state.snapshot(entry);
    try {
      await historyStore("put", snapshot);
      if (entry?.id === snapshot.id) saved = true;
    } catch {
      error = "Could not save history. Export the text before leaving.";
    }
  }
  function display(words) {
    return words.map((w, i) => (i && !w.join ? " " : "") + w.text).join("");
  }
  async function events(list, done) {
    let changed = false;
    for (const event of list) {
      if (event.type === "partial")
        partial = display([...event.open, ...event.tail]);
      if (event.type === "commit" && event.words.length) {
        entry.lines.push({
          start: event.words[0].start,
          text: display(event.words),
        });
        partial = "";
        changed = true;
      }
    }
    if (changed || done) save();
    if (done) {
      partial = "";
      phase = "ready";
      if (!entry.lines.length) {
        entry = null;
        error ||= "No speech detected. Try again closer to the microphone.";
      }
    }
    if (list.length) {
      await tick();
      if (scrollArea) scrollArea.scrollTop = scrollArea.scrollHeight;
    }
  }
  async function start() {
    saved = false;
    phase = "starting";
    error = "";
    partial = "";
    copied = false;
    levels = Array(100).fill(0);
    entry = { id: Date.now(), lang, lines: [], duration: 0 };
    try {
      finish = await capture(worker, lang, {
        level(value, count) {
          levels = [...levels.slice(1), value];
          entry.duration += count / 16000;
        },
        events,
        interrupt: stop,
        failed(message) {
          worker.terminate();
          worker = null;
          phase = "error";
          error = message;
          partial = "";
          if (!entry.lines.length) entry = null;
        },
      });
      phase = "recording";
    } catch (e) {
      phase = "ready";
      entry = null;
      error =
        e.name === "NotAllowedError"
          ? "Microphone access was denied. Allow it in your browser settings and try again."
          : e.message;
    }
  }
  function stop(message = "") {
    if (phase !== "recording") return;
    phase = "stopping";
    if (message) error = message;
    finish();
  }
  function home() {
    entry = null;
    page = "home";
    query = "";
    copied = false;
    if (phase === "ready") error = "";
  }
  async function history() {
    page = "history";
    query = "";
    copied = false;
    await refresh();
  }
  async function remove() {
    if (!confirm("Delete this transcript from this device?")) return;
    try {
      await historyStore("delete", entry.id);
      entry = null;
      await history();
    } catch {
      error = "Could not delete the transcript.";
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(textOf(entry));
      copied = true;
    } catch {
      error = "Copy unavailable. Select the text or export it instead.";
    }
  }
</script>

<svelte:window
  onbeforeinstallprompt={(e) => {
    e.preventDefault();
    install = e;
  }}
  onpagehide={() => stop("Recording interrupted.")}
/>
{#snippet icon(name)}
  <svg
    width="21"
    height="21"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.9"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    {#if name === "history"}<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2" />
    {:else if name === "mic"}<rect
        x="9"
        y="2"
        width="6"
        height="13"
        rx="3"
      /><path d="M5 11a7 7 0 0 0 14 0M12 18v4M9 22h6" />
    {:else if name === "download"}<path
        d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"
      />
    {:else if name === "back"}<path d="m11 5-7 7 7 7M4 12h16" />
    {:else if name === "stop"}<rect
        x="4"
        y="4"
        width="16"
        height="16"
        rx="3"
        fill="currentColor"
      />
    {:else}<path d="m9 6 6 6-6 6" />{/if}
  </svg>
{/snippet}
<div class="app">
  <header class="column row">
    <button class="plain brand" disabled={live} onclick={home}>Kuules</button>
    <div class="grow"></div>
    {#if page === "home" && !entry}
      <select
        aria-label="Spoken language"
        value={lang}
        disabled={busy}
        onchange={(e) => {
          lang = e.target.value;
          try {
            localStorage.setItem("kuule-language", lang);
          } catch {}
          check();
        }}
      >
        {#each Object.entries(languages) as [id, name]}<option
            dir="auto"
            value={id}
          >
            {name}
          </option>{/each}
      </select>
    {/if}
    {#if page === "history" || page === "detail"}
      <button onclick={page === "detail" ? history : home}>
        {@render icon("back")}{page === "detail" ? "History" : "Home"}
      </button>
    {:else}
      <button disabled={live} onclick={history}>
        {@render icon("history")}History
      </button>
    {/if}
  </header>
  {#if page === "history"}
    <main class="column stack archive rise">
      <h1>History</h1>
      <p>Transcripts stay on this device. Export the ones you want to keep.</p>
      {#if items.length}
        <input
          type="search"
          placeholder="Search transcripts"
          aria-label="Search transcripts"
          bind:value={query}
        />
        <div class="group">
          {#each filtered as item}
            <button
              class="item"
              onclick={() => {
                entry = item;
                page = "detail";
                copied = false;
              }}
            >
              <span class="grow">
                <small>
                  {date(item.id)} · {languages[item.lang]} · {time(
                    item.duration,
                  )}
                </small><b dir="auto">{textOf(item).slice(0, 125)}</b>
              </span>{@render icon("next")}
            </button>
          {:else}<p class="card">No matching transcripts.</p>{/each}
        </div>
      {:else}
        <div class="card stack">
          <h2>No transcripts yet</h2>
          <p>Your conversations will appear here after you record speech.</p>
          <button class="main" onclick={home}>New conversation</button>
        </div>
      {/if}
      {#if error}<p role="alert">{error}</p>{/if}
    </main>
  {:else}
    <main class="screen">
      {#if entry}
        <div class="column stack transcript">
          <div class="row">
            <h2 class="grow">
              {live
                ? phase === "starting"
                  ? "Opening microphone…"
                  : phase === "stopping"
                    ? "Finishing…"
                    : "Listening…"
                : date(entry.id)}
            </h2>
            <small>{languages[entry.lang]} · {time(entry.duration)}</small>
          </div>
          <div class="words" bind:this={scrollArea}>
            {#each entry.lines as line}
              <div dir="auto">
                <small>{time(line.start)}</small>
                {line.text}
              </div>
            {/each}
            {#if partial}<p dir="auto">
                {partial}
              </p>{:else if !entry.lines.length}<p>
                Your words will appear here.
              </p>{/if}
          </div>
        </div>
      {:else}
        <div class="intro column stack rise">
          <h1>Transcribe conversations</h1>
          <p>
            See your words as you speak. Audio stays on this device and is never
            saved.
          </p>
        </div>
      {/if}
      <Shore
        levels={live ? levels : undefined}
        played={live ? 1 : 0.39}
        speaking={live}
        height={entry ? 65 : 136}
      />
      <div class="lake">
        <div class="actions stack">
          {#if error}<p role="alert">{error}</p>{/if}
          {#if live}
            <button
              class="main big"
              disabled={phase !== "recording"}
              onclick={() => stop()}
            >
              {@render icon("stop")}Stop recording
            </button>
            <small>Keep Kuules open while recording.</small>
          {:else if entry}
            {#if page === "home" && saved && !error}<small role="status">
                Saved to history on this device
              </small>{/if}
            <div class="row">
              <button class="grow" onclick={copy}>
                {copied ? "Copied" : "Copy text"}
              </button><button class="grow" onclick={() => exportText(entry)}>
                {@render icon("download")}Export .txt
              </button>
            </div>
            <button class="main big" onclick={home}>New conversation</button>
            {#if page === "detail"}<button class="plain" onclick={remove}>
                Delete transcript
              </button>{/if}
          {:else if phase === "missing"}
            <button class="main big" onclick={load}>
              {@render icon("download")}Download {languages[lang]} · {Math.ceil(
                bytes / 1e6,
              )} MB
            </button>
            <small>Download once to transcribe offline.</small>
          {:else if phase === "downloading"}
            <progress value={progress} max="100"></progress>
            <button onclick={() => controller.abort()}>
              Pause download · {progress}%
            </button>
          {:else if phase === "ready"}
            <button class="main big" onclick={start}>
              {@render icon("mic")}Start recording
            </button>
            <small>
              {offline ? "Ready offline" : "Language ready"} · {languages[lang]}
            </small>
          {:else if phase === "error"}<button class="main big" onclick={check}>
              Try again
            </button>
          {:else}<button class="main big" disabled>
              Preparing {languages[lang]}…
            </button>{/if}
          {#if !entry}
            {#if install}<button
                class="plain"
                onclick={() => {
                  install.prompt();
                  install = null;
                }}
              >
                Install Kuules
              </button>
            {:else}<details>
                <summary>How to install</summary>
                <p>
                  On iPhone, open Safari’s Share menu and choose Add to Home
                  Screen. In Chrome, choose Install app or Add to Home screen.
                  Download your language inside the installed app.
                </p>
              </details>{/if}
            <details>
              <summary>About Kuules</summary>
              <p>
                Kuules uses <a href="https://github.com/dkaraush/tinyasr">
                  TinyASR
                </a> for offline transcription in 75 languages and script variants.
                Choose one language per conversation. All models download directly
                from this site. Audio stays on this device. Export important transcripts
                before clearing site data.
              </p>
              <a href="./licences/NOTICE.txt">Third-party notices</a>
            </details>
          {/if}
        </div>
      </div>
    </main>
  {/if}
</div>

<style>
  .app,
  .screen {
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
  }
  .screen {
    flex: 1;
    min-height: 0;
  }
  header {
    padding-top: max(18px, env(safe-area-inset-top));
    padding-bottom: 18px;
  }
  .brand {
    font-size: 1.75rem;
    font-weight: 700;
    letter-spacing: -0.05em;
    padding: 0;
  }
  select {
    font-weight: 600;
    min-height: 44px;
    border: 0;
    max-width: 38vw;
  }
  .intro {
    text-align: center;
    align-items: center;
    margin: auto;
    padding-block: clamp(28px, 10vh, 132px) clamp(28px, 7vh, 90px);
  }
  h1 {
    font-size: clamp(2.2rem, 5vw, 4rem);
    letter-spacing: -0.045em;
  }
  .intro p {
    font-size: 1.18rem;
    max-width: 39ch;
    text-wrap: balance;
  }
  .lake {
    flex: 1;
    padding-top: 24px;
  }
  .actions {
    max-width: 460px;
    margin: auto;
    text-align: center;
    gap: 12px;
  }
  .actions .row {
    flex-wrap: wrap;
  }
  .actions .row button {
    white-space: nowrap;
    min-width: 130px;
  }
  progress {
    width: 100%;
    accent-color: var(--amber);
  }
  .archive {
    padding-block: 32px var(--bottom);
  }
  .item b {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .transcript {
    flex: 1;
    padding-block: 16px;
    min-height: 150px;
  }
  .words {
    height: clamp(140px, calc(100dvh - 535px), 68vh);
    flex: 1 0 auto;
    overflow: auto;
    overflow-wrap: anywhere;
    font-size: 1.28rem;
    line-height: 1.55;
  }
  .words small {
    font-size: 0.85rem;
    margin-right: 8px;
    font-variant-numeric: tabular-nums;
  }
  .words div {
    margin-bottom: 10px;
  }
  summary {
    font-size: 0.92rem;
    text-decoration: underline;
    text-underline-offset: 3px;
    color: var(--muted);
    padding: 8px;
  }
  [role="alert"] {
    background: var(--soft);
    color: var(--soft-ink);
    padding: 12px;
    border-radius: 12px;
  }
  @media (max-width: 460px) {
    header {
      gap: 7px;
    }
    header button,
    select {
      padding-inline: 10px;
    }
    .brand {
      font-size: 1.5rem;
    }
    .intro {
      padding-top: 6vh;
    }
    .intro p {
      font-size: 1.06rem;
    }
  }
</style>
