/* The fixture server prefixes this worker with the versioned base URL and
 * shell file list. Scope is restricted to the specific /perf/ layout. */
const scope = self.registration.scope;
const base = scope + version + "/";
const nameFor = url => "svg-perf-shell:" + url;

self.addEventListener("install", event => event.waitUntil((async () => {
  const cache = await caches.open(nameFor(base));
  await cache.addAll(files.map(file => base + file));
  await self.skipWaiting();
})()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

async function navigate(request) {
  const meta = await caches.open("svg-perf-meta");
  const previous = await (await meta.match(scope + "complete"))?.text();
  let target = base;
  if (previous && previous !== base) {
    // While staging an update, keep a known-complete version for offline starts.
    try { return await fetch(request); } catch { target = previous; }
  }
  const cache = await caches.open(nameFor(target));
  return await cache.match(target + "index.html") || fetch(request);
}
self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET" || !req.url.startsWith(scope)) return;
  const relative = req.url.slice(scope.length);
  if (req.mode === "navigate" && (!relative || relative[0] === "?")) {
    event.respondWith(navigate(req));
  } else if (/^[a-f0-9]{16}\//.test(relative)) {
    const build = scope + relative.slice(0, 17);
    event.respondWith(caches.open(nameFor(build)).then(async c => await c.match(req) || fetch(req)));
  }
});
