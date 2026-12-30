/* Prototype implementation of js/store/offline.js. One scheduler handles
 * interactive and background work so the same sheet never races itself. */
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
const order = ["copy", "preview", "grid", "sidebar", "related", "nearby"];
const scope = new URL("../", document.baseURI).href;
const shell = "svg-perf-shell:" + document.baseURI;
const intent = "svg-perf-download:" + scope;
const stores = "svg-perf-art-v1";
const query = new URLSearchParams(location.search);
const limit = [2, 4, 6, 8, 12, 16].find(n => n === Number(query.get("limit"))) || 12;
const background = [1, 2, 4].find(n => n === Number(query.get("background"))) || 2;
const stats = { hits: 0, network: 0, peak: 0, errors: 0, evictions: 0, events: [] };
export const diagnostics = () => stats;

async function verify(buffer, hash) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", buffer));
  return Array.from(bytes, v => v.toString(16).padStart(2, "0")).join("") === hash;
}

export function connectSheets(hashes, text, lengths, deliver, linked = false, directories = null) {
  const folder = linked ? "data/artwork/" : "../sheets/";
  const urls = hashes.map((hash,i) => new URL(folder + (directories?.[i] || "") +
    hash + (text ? ".txt" : ".json"), scope).href);
  const views = new Map(), active = new Map(), loaded = new Set(), failed = new Set();
  const done = new Set(), waiting = [];
  let full = false, scheduled = false, verifying = false, downloading = 0;
  let cacheOnly = false;
  const art = Promise.resolve().then(() => caches.open(stores)).catch(() => null);
  const total = urls.length;
  const record = (name, n) => {
    if (stats.events.length < 5000) stats.events.push([name, n, Math.round(performance.now())]);
  };

  async function prepare() {
    if (!await art) throw Error("No cache");
    const registration = await navigator.serviceWorker.register(scope + "worker.js", { scope })
      .catch(() => navigator.serviceWorker.getRegistration(scope));
    if (!registration || registration.scope !== scope) throw Error("Missing registration");
    await navigator.serviceWorker.ready;
    const metadata = await caches.open("svg-perf-meta");
    // A page can belong to an older, pinned build during an update.
    const cache = await caches.open(shell);
    if (!(await cache.match(document.baseURI + "index.json"))) {
      const worker = registration.installing || registration.waiting;
      if (worker && worker.state === "installing") await new Promise(resolve => {
        worker.addEventListener("statechange", () => {
          if (worker.state !== "installing") resolve();
        });
      });
    }
    const manifest = await (await cache.match(document.baseURI + "shell.json")).json();
    const entries = new Set((await cache.keys()).map(r => r.url));
    if (manifest.some(file => !entries.has(document.baseURI + file))) throw Error("Incomplete shell");
    return metadata;
  }
  const setup = prepare().catch(() => {
    publish("unavailable", { reason: "Could not cache the application." });
    return null;
  });

  async function obtain(n) {
    const cache = await art;
    const cached = cache && await cache.match(urls[n]).catch(() => null);
    let bytes = cached && await cached.arrayBuffer();
    if (bytes && await verify(bytes, hashes[n])) stats.hits++;
    else {
      if (cached) await cache.delete(urls[n]).catch(() => {});
      if (cacheOnly && !wanted(n)) {
        // A tab may share a completed standalone cache. Never fill holes
        // in the background without an explicit tab download request.
        full = false;
        publish("none");
        return;
      }
      stats.network++;
      const response = await fetch(urls[n], { cache: "no-store",
        priority: wanted(n) ? "high" : "low", signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw Error("HTTP " + response.status);
      bytes = await response.arrayBuffer();
      if (!await verify(bytes, hashes[n])) throw Error("Wrong sheet");
      if (cache) {
        try {
          await cache.put(urls[n], new Response(bytes));
        } catch {
          full = false;
          publish("unavailable", { reason: "Offline storage is full." });
        }
      }
    }
    if (cache && state.status !== "unavailable") done.add(n);
    if (!wanted(n)) return; // Never expand a whole offline library in memory.
    const body = new TextDecoder().decode(bytes);
    const drawings = text ? body.split("\0") : JSON.parse(body);
    if (drawings.length !== lengths[n]) throw Error("Missing drawings");
    loaded.add(n);
    deliver(n, drawings);
  }

  const wanted = n => order.some(key => views.get(key)?.has(n));
  function launch(n, name) {
    const bg = name === "download";
    if (bg) downloading++;
    active.set(n, name);
    stats.peak = Math.max(stats.peak, active.size);
    record(name, n);
    obtain(n).catch(() => {
      stats.errors++;
      failed.add(n);
      done.delete(n);
      if (full) {
        full = false;
        publish("none");
      }
    }).finally(() => {
      active.delete(n);
      if (bg) downloading--;
      if (full) publish("downloading", { done: done.size, total });
      record("end", n);
      schedule();
    });
  }
  async function finish() {
    verifying = true;
    try {
      const metadata = await setup;
      const cache = await art;
      if (!metadata || !cache) return;
      const existing = new Set((await cache.keys()).map(r => r.url));
      if (!urls.every(url => existing.has(url))) throw Error("Eviction");
      // Commit only after the shell and all content-addressed keys are present.
      await metadata.put(scope + "complete", new Response(document.baseURI));
      full = false;
      publish("ready");
    } catch {
      full = false;
      publish("unavailable", { reason: "Could not verify offline storage." });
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
    const metadata = await setup;
    if (full || !metadata) return;
    let requested = manual;
    try {
      if (manual) localStorage.setItem(intent, "yes");
      requested ||= localStorage.getItem(intent) === "yes";
    } catch { /* session only */ }
    cacheOnly = !isStandalone() && !requested;
    if (cacheOnly) {
      const complete = await metadata.match(scope + "complete");
      if (!complete || await complete.text() !== document.baseURI) return;
    }
    full = true;
    failed.clear();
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
