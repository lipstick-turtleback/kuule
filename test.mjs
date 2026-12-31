import { chromium } from "playwright";
import { preview } from "vite";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const server = await preview({ preview: { host: "127.0.0.1", port: 4191 } });
let browser, page;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--use-file-for-fake-audio-capture=" + resolve("test/english.wav"),
    ],
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
  });
  page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on("console", (m) => console.log(m.text()));
  page.on("pageerror", console.error);
  const click = (name) => page.getByRole("button", { name }).click();
  const base = server.resolvedUrls.local[0];
  const downloads = [];
  context.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.includes("/models/")) downloads.push(url.href);
  });
  await page.goto(base);
  await page.getByText(/Download English/).waitFor();
  assert.equal(await page.title(), "Kuules – Offline transcripts");
  await page.getByRole("button", { name: "Kuules", exact: true }).waitFor();
  const labels = await page.locator("option").allTextContents();
  assert.equal(labels.length, 94);
  assert.equal(new Set(labels).size, labels.length);
  assert.deepEqual(
    labels,
    labels.toSorted((a, b) => a.localeCompare(b, "en")),
  );
  const shot = async (name) => {
    if (process.env.SHOTS)
      await page.screenshot({
        path: "docs/" + name + ".png",
        animations: "disabled",
      });
  };
  await shot("download");
  assert.deepEqual(downloads, []);
  await click(/Download English/);
  await page.getByText(/Ready offline/).waitFor();
  await context.setOffline(true);
  await page.reload();
  await page.getByText(/Ready offline/).waitFor();
  await click("Start recording");
  await page.getByText(/hello/i).waitFor();
  await page.waitForTimeout(3300);
  await shot("listening");
  await click("Stop recording");
  await page.getByText("Export .txt").waitFor();
  await page.getByText(/Saved to history/).waitFor();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await shot("transcript");
  await page.reload();
  await click("History");
  await page.getByRole("searchbox").fill("hugh");
  await click(/Hello/i);
  const download = page.waitForEvent("download");
  await click("Export .txt");
  const exported = await download;
  assert.match(exported.suggestedFilename(), /^Kuules-.*\.txt$/);
  const text = readFileSync(await exported.path(), "utf8");
  console.log(text);
  assert.match(text, /\[00:0\d\] Hello.*Hugh.*text aloud/i);
  page.once("dialog", (d) => d.accept());
  await click("Delete transcript");
  await page.getByText("No transcripts yet").waitFor();
  await click("New conversation");
  await context.setOffline(false);

  await page.locator("select").selectOption({ label: "French" });
  await click(/Download French/);
  await page.getByText(/Ready offline.*French/).waitFor({ timeout: 90000 });
  await context.setOffline(true);
  await page.locator("select").selectOption({ label: "German" });
  await page.getByText(/Ready offline.*German/).waitFor();
  await page.reload();
  await page.getByText(/Ready offline.*German/).waitFor();
  await context.setOffline(false);
  await page.locator("select").selectOption({ label: "Finnish" });
  await click(/Download Finnish/);
  await page.getByText(/Ready offline/).waitFor();
  await context.setOffline(true);
  await page.reload();
  await page.getByText(/Ready offline.*Finnish/).waitFor();
  assert.deepEqual(
    downloads.sort(),
    [
      "en-ru-uk.tzf.bin",
      "fr-de.tzf.bin",
      "hu-fi-et.tzf.bin",
      "silero_vad.onnx.bin",
    ].map((name) => base + "models/" + name),
  );
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("Denied", "NotAllowedError"));
  });
  await page.reload();
  await click("Start recording");
  await page.getByText(/Microphone access was denied/).waitFor();
  console.log(
    "Offline recognition, history, export, deletion and language switching passed.",
  );
} catch (e) {
  if (page) console.log(await page.locator("body").innerText());
  throw e;
} finally {
  await browser?.close();
  server.httpServer.close();
}
