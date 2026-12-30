/* Shared tab/standalone storage. One verified index snapshot per cache entry,
 * content-addressed artwork shared across releases, independent shell worker. */
const listeners = new Set();
let state = { status: "none" }, start;
export const isStandalone = () => navigator.standalone === true ||
  matchMedia("(display-mode: standalone)").matches;
export const offlineState = () => state;
export const startOfflineDownload = () => start?.(true);
export function onOfflineChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function publish(status, fields = {}) {
  state = { status, ...fields };
  for (const fn of listeners) fn(state);
}
const order = ["copy", "preview", "grid", "sidebar", "related", "nearby", "keywords"];
export const keywordFile = "keywords/keywords.json";
const scope = new URL("./", document.baseURI).href;
const root = new URL("SVG Collections [OFFICIAL]/Linked Sheets/", scope).href;
const intent = "svgRepo.download:" + scope;
const limit = 12, background = 2;
const stats = { hits: 0, network: 0, peak: 0, backgroundPeak: 0, errors: 0, evictions: 0 };
export const diagnostics = () => ({ ...stats });
const open = name => Promise.resolve().then(() => caches.open("svgRepo." + name + ":" + scope))
  .catch(() => null);
const snapshots = open("index");
const art = open("art");
const latest = scope + "latest", complete = scope + "complete";
const encoder = new TextEncoder();
const decode = bytes => new TextDecoder("utf-8", { fatal: true }).decode(bytes);
const lock = (name, fn) => navigator.locks ? navigator.locks.request(scope + name, fn) : fn();

async function verify(buffer, [hash, size = buffer.byteLength]) {
  if (buffer.byteLength !== size) return false;
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", buffer));
  return Array.from(bytes, v => v.toString(16).padStart(2, "0")).join("") === hash;
}

async function get(url, priority = "high") {
  const response = await fetch(url, { cache: "no-cache", priority, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw Error("HTTP " + response.status);
  return response.arrayBuffer();
}
async function parseManifest(text) {
  const manifest = JSON.parse(text);
  const { release, ...content } = manifest;
  if (manifest.schema !== 1 || manifest.encoding !== "paths" || manifest.layout !== "global32" ||
      !manifest.sheets.every(([hash, size, length]) =>
        /^[a-f0-9]{64}$/.test(hash) && size > 0 && Number.isInteger(length) && length > 0) ||
      !await verify(encoder.encode(JSON.stringify(content)), [release])) throw Error("Invalid Linked Sheets manifest");
  return manifest;
}

async function snapshot(manifest, cached) {
  const texts = await Promise.all(["catalog.json", "collections.json"].map(async (file, i) => {
    const body = cached ? encoder.encode(cached[i]) : await get(root + file);
    if (!await verify(body, manifest.files[file])) throw Error("Invalid " + file);
    return decode(body);
  }));
  return { manifest, index: JSON.parse(texts[0]), meta: JSON.parse(texts[1]),
    payload: JSON.stringify([manifest, ...texts]) };
}

async function readSnapshot(key, expected) {
  try {
    const entry = await (await snapshots)?.match(key);
    if (!entry) return;
    const [manifest, ...texts] = await entry.json();
    if (expected && expected !== manifest.release) return;
    return await snapshot(await parseManifest(JSON.stringify(manifest)), texts);
  } catch { /* Missing, corrupt or incompatible. */ }
}

export async function loadRelease() {
  try {
    const manifest = await parseManifest(decode(await get(root + "manifest.json")));
    const cached = await readSnapshot(latest, manifest.release);
    if (cached) return cached;
    const result = await snapshot(manifest);
    try {
      await lock("commit", async () => (await snapshots).put(latest, new Response(result.payload)));
    } catch { publish("unavailable", { reason: "Could not store the catalog." }); }
    return result;
  } catch (error) {
    const previous = await readSnapshot(complete) || await readSnapshot(latest);
    if (previous) return previous;
    throw error;
  }
}

// Check the active worker, not an installing update. Failed installs must
// leave both the current shell and previously completed library usable.
async function checkShell() {
  const registration = await navigator.serviceWorker.register(scope + "worker.js",
    { scope, updateViaCache: "none" }).catch(() => navigator.serviceWorker.getRegistration(scope));
  if (!registration || registration.scope !== scope) throw Error("Missing worker");
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Offline shell unavailable")), 30000);
    const channel = new MessageChannel();
    channel.port1.onmessage = e => {
      clearTimeout(timer);
      channel.port1.close();
      if (e.data) resolve();
      else reject(Error("Incomplete shell"));
    };
    navigator.serviceWorker.ready.then(reg => reg.active.postMessage("check", [channel.port2])).catch(reject);
  });
}

export function connectSheets({ manifest, payload }, deliver) {
  const entries = manifest.sheets.slice();
  const urls = entries.map(([hash]) => root + "artwork/" + hash + ".json");
  // Keywords follow the sheets as one more download. The hash in the address
  // keeps the copy belonging to an older completed release apart.
  const keywords = manifest.files[keywordFile];
  if (keywords) {
    entries.push(keywords);
    urls.push(root + keywordFile + "?" + keywords[0]);
  }
  const views = new Map(), active = new Map(), loaded = new Set(), failed = new Set();
  const done = new Set(), waiting = [];
  let full = false, scheduled = false, verifying = false, downloading = 0;
  let cacheOnly = false;
  const total = urls.length;
  const setup = (async () => {
    if (!await art || !await snapshots || state.status === "unavailable") throw Error();
    await checkShell();
    return true;
  })().catch(() => {
    publish("unavailable", { reason: "Could not cache the application. Check site storage and reload." });
    return false;
  });

  async function obtain(n) {
    const cache = await art;
    const entry = entries[n];
    const url = urls[n];
    const bytes = await lock(entry[0], async () => {
      const cached = await cache?.match(url).catch(() => null);
      const saved = await cached?.arrayBuffer().catch(() => null);
      if (saved && await verify(saved, entry)) {
        stats.hits++;
        return saved;
      }
      if (cached) await cache.delete(url).catch(() => {});
      if (!wanted(n) && (!full || cacheOnly)) {
        if (cacheOnly && full) {
          full = false;
          publish("none");
        }
        return;
      }
      stats.network++;
      const fresh = await get(url, wanted(n) && n < manifest.sheets.length ? "high" : "low");
      if (!await verify(fresh, entry)) throw Error("Wrong sheet");
      if (cache) {
        try {
          await cache.put(url, new Response(fresh));
        } catch {
          full = false;
          publish("unavailable", { reason: "Offline storage is full. Free space and reload." });
        }
      }
      return fresh;
    });
    if (!bytes) return;
    if (cache && state.status !== "unavailable") done.add(n);
    if (!wanted(n)) return;
    const body = JSON.parse(decode(bytes));
    if (n < manifest.sheets.length && body.length !== entry[2]) throw Error("Missing drawings");
    loaded.add(n);
    deliver(n, body);
  }

  const wanted = n => order.some(key => views.get(key)?.has(n));
  function launch(n, name) {
    const bg = name === "download";
    if (bg) downloading++;
    active.set(n, name);
    stats.peak = Math.max(stats.peak, active.size);
    stats.backgroundPeak = Math.max(stats.backgroundPeak, downloading);
    obtain(n).catch(() => {
      stats.errors++;
      failed.add(n);
      done.delete(n);
      if (full || state.status === "ready") {
        full = false;
        publish("paused");
      }
    }).finally(() => {
      active.delete(n);
      if (bg) downloading--;
      if (full) publish("downloading", { done: done.size, total });
      schedule();
    });
  }
  async function finish() {
    verifying = true;
    try {
      // Re-read every stored body, including early downloads that could
      // have been evicted or damaged while the rest were in progress.
      const cache = await art;
      for (let i = 0; i < total; i += background) {
        if (!full) return;
        await Promise.all(urls.slice(i, i + background).map(async (url, j) => {
          const saved = await cache.match(url);
          if (!saved || !await verify(await saved.arrayBuffer(), entries[i+j]))
            throw Error("Incomplete download");
        }));
      }
      await checkShell();
      await lock("commit", async () => {
        const id = manifest.release;
        if (!full) return;
        if (await readSnapshot(latest, id)) {
          await (await snapshots).put(complete, new Response(payload));
        } else if (!await readSnapshot(complete, id)) throw Error("Superseded release");
        full = false;
        publish("ready");
      });
    } catch {
      full = false;
      done.clear();
      publish("paused");
    } finally {
      verifying = false;
    }
  }
  function pump() {
    scheduled = false;
    for (const resolve of waiting.splice(0)) resolve();
    // Bound *unneeded* parsed sheets. A sparse viewport can itself exceed 24.
    for (const n of loaded) {
      if (loaded.size <= 24) break;
      if (wanted(n)) continue;
      loaded.delete(n);
      deliver(n, null);
      stats.evictions++;
    }
    stats.resident = loaded.size;
    for (const name of order) {
      for (const n of views.get(name) || []) {
        if (loaded.has(n) || failed.has(n)) continue;
        if (active.size >= limit) return;
        if (!active.has(n)) launch(n, name);
      }
    }
    if (!full || verifying || [...active.keys()].some(wanted)) return;
    if (done.size === total && !active.size) return void finish();
    for (let n = 0; n < total && active.size < limit && downloading < background; n++) {
      if (!active.has(n) && !done.has(n)) launch(n, "download");
    }
  }
  function schedule() {
    if (!scheduled) queueMicrotask(pump);
    scheduled = true;
  }
  start = async (manual = false) => {
    if (!await setup || state.status === "unavailable" || verifying) return;
    let requested = manual;
    try {
      if (manual) localStorage.setItem(intent, "yes");
      requested ||= localStorage.getItem(intent) === "yes";
    } catch { /* session only */ }
    const checking = !isStandalone() && !requested;
    if (checking && !await readSnapshot(complete, manifest.release)) return;
    if (full && (!cacheOnly || checking)) return;
    cacheOnly = checking;
    failed.clear();
    full = true;
    publish("downloading", { done: done.size, total });
    schedule();
  };
  function resume() {
    failed.clear();
    schedule();
    start();
  }
  window.addEventListener("online", resume);
  // Let main.js populate the sidebar and first grid window before auto-download.
  requestAnimationFrame(() => requestAnimationFrame(resume));
  return {
    async request(name, indices, nearby) {
      const previous = views.get(name);
      for (const n of indices) if (!previous?.has(n) || name === "copy") failed.delete(n);
      views.set(name, new Set(indices));
      if (name === "grid") views.set("nearby", new Set(nearby));
      schedule();
      if (name === "copy") {
        while (indices.some(n => !loaded.has(n) && !failed.has(n) && views.get(name).has(n))) {
          await new Promise(resolve => waiting.push(resolve));
        }
      }
    },
  };
}
