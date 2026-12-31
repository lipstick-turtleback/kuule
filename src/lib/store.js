// Keeps the big files on the device, in the browser's Cache Storage. A file is
// kept in pieces, so an interrupted download goes on where it stopped. Pieces
// are named after the file's SHA-256: a new version never mixes with an old.
export const pieceSize = 2 * 2 ** 20;
const root = "https://kept.invalid"; // Only a name; nothing is fetched there.
const pieceName = (file, i) => `${root}/${file.hash}/${i}`;
const pieces = (file) => Math.ceil(file.size / pieceSize);

export const openStore = () => caches.open("kuule-models");

// The names of everything kept, to look files up in without asking each time.
export const namesIn = async (store) =>
  new Set((await store.keys()).map((request) => request.url));

// Bytes of the file that are here, counted from its start without holes.
export function kept(names, file) {
  let i = 0;
  while (i < pieces(file) && names.has(pieceName(file, i))) i++;
  return Math.min(file.size, i * pieceSize);
}

export async function read(store, file, type = "application/octet-stream") {
  const parts = [];
  for (let i = 0; i < pieces(file); i++) {
    const piece = await store.match(pieceName(file, i));
    if (!piece) throw Error(`${file.name} is not complete`);
    parts.push(await piece.blob());
  }
  return new Blob(parts, { type });
}

const hex = (buffer) =>
  Array.from(new Uint8Array(buffer), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");

async function drop(store, file) {
  for (let i = 0; i < pieces(file); i++) await store.delete(pieceName(file, i));
}

// Downloads what is missing of a file. `onBytes` gets the size of each arrival.
export async function download(store, file, url, { signal, onBytes }) {
  const start = kept(await namesIn(store), file);
  if (start === file.size) return;
  const reply = await fetch(url, {
    signal,
    cache: "no-store",
    headers: start ? { Range: `bytes=${start}-` } : {},
  });
  if (!reply.ok)
    throw Object.assign(Error(`the server answered ${reply.status}`), {
      name: "ServerError",
    });
  // A server that can't continue sends everything again; pass over the start.
  let skip = reply.status === 206 ? 0 : start;
  let next = start / pieceSize;
  let room = Math.min(pieceSize, file.size - start);
  let piece = new Uint8Array(room);
  let filled = 0;
  let size = start;
  for await (const chunk of chunks(reply.body)) {
    let data = chunk;
    if (skip) {
      const passed = Math.min(skip, data.length);
      skip -= passed;
      data = data.subarray(passed);
    }
    size += data.length;
    if (size > file.size) break;
    if (data.length) onBytes(data.length);
    while (data.length) {
      const part = data.subarray(0, room - filled);
      piece.set(part, filled);
      filled += part.length;
      data = data.subarray(part.length);
      if (filled < room) break;
      signal?.throwIfAborted();
      await store.put(pieceName(file, next), new Response(piece));
      next++;
      room = Math.min(pieceSize, file.size - next * pieceSize);
      piece = new Uint8Array(Math.max(0, room));
      filled = 0;
    }
  }
  // A connection that closes early is not always an error to `fetch`.
  if (size < file.size)
    throw Object.assign(Error("the connection closed early"), {
      name: "NetworkError",
    });
  const bytes =
    size === file.size && (await (await read(store, file)).arrayBuffer());
  if (
    !bytes ||
    hex(await crypto.subtle.digest("SHA-256", bytes)) !== file.hash
  ) {
    await drop(store, file);
    throw Object.assign(Error(`${file.name} arrived damaged`), {
      name: "DamagedError",
    });
  }
}

// Safari can't loop over a stream directly.
async function* chunks(body) {
  const reader = body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      yield value;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}
