let connection;
function database() {
  return (connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("kuule", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("sessions", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));
}
export async function historyStore(method, value) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      "sessions",
      method === "getAll" ? "readonly" : "readwrite",
    );
    const store = tx.objectStore("sessions");
    const request = store[method](value);
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}
export function time(seconds) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export const date = (id) =>
  new Date(id).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
export const textOf = (entry) =>
  entry.lines.map((line) => line.text).join("\n");
export function exportText(entry) {
  const content = entry.lines
    .map((line) => "[" + time(line.start) + "] " + line.text)
    .join("\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([content + "\n"], { type: "text/plain;charset=utf-8" }),
  );
  link.download =
    "Kuules-" +
    new Date(entry.id).toISOString().slice(0, 19).replaceAll(":", "-") +
    ".txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
