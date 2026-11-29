// Where saves live: the browser's IndexedDB database (in the desktop app, its own profile on this computer).
//   worlds  one record per world: { id, name, seed, created, lastPlayed, ... } (see saves.js)
//   chunks  the player's changes to one chunk, keyed "worldId:cx,cz" (see saves.js for the format)
const DB_NAME = 'blockcraft', DB_VERSION = 1;
let opening = null;

function db() {
  opening ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('worlds', { keyPath: 'id' });
      r.result.createObjectStore('chunks');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return opening;
}

const done = request => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
const finished = tx => new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error); });
const chunkRange = worldId => IDBKeyRange.bound(`${worldId}:`, `${worldId}:￿`);

/** Every saved world, most recently played first. */
export async function listWorlds() {
  const all = await done((await db()).transaction('worlds').objectStore('worlds').getAll());
  return all.sort((a, b) => b.lastPlayed - a.lastPlayed);
}

/** All of one world's saved chunks: Map "cx,cz" -> record. */
export async function loadChunks(worldId) {
  const out = new Map(), prefix = `${worldId}:`.length;
  const store = (await db()).transaction('chunks').objectStore('chunks');
  await new Promise((resolve, reject) => {
    const r = store.openCursor(chunkRange(worldId));
    r.onsuccess = () => { const c = r.result; if (!c) return resolve(); out.set(c.key.slice(prefix), c.value); c.continue(); };
    r.onerror = () => reject(r.error);
  });
  return out;
}

/** Write a world's record and any changed chunks, all at once (either everything is written or nothing). */
export async function saveWorld(meta, chunks) {
  const tx = (await db()).transaction(['worlds', 'chunks'], 'readwrite');
  tx.objectStore('worlds').put(meta);
  const store = tx.objectStore('chunks');
  for (const [key, record] of chunks) store.put(record, `${meta.id}:${key}`);
  return finished(tx);
}

/** Delete a world and all its chunks. */
export async function deleteWorld(worldId) {
  const tx = (await db()).transaction(['worlds', 'chunks'], 'readwrite');
  tx.objectStore('worlds').delete(worldId);
  tx.objectStore('chunks').delete(chunkRange(worldId));
  return finished(tx);
}
