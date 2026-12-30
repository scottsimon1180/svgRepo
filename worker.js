/* Static shell only. Linked Sheets use the app's verified release store.
 * No skipWaiting: an open client keeps its compatible module graph. */
importScripts("./js/generated/shell.js");
const scope = self.registration.scope;
const prefix = "svgRepo.shell:" + scope + "#";
const name = prefix + shell.id;
const paths = new Map(Object.entries(shell.files).map(([path, digest]) =>
  [new URL(path, scope).href, digest]));

async function valid(url, response) {
  if (!response?.ok) return false;
  const hash = await crypto.subtle.digest("SHA-256", await response.clone().arrayBuffer());
  return Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, "0")).join("") === paths.get(url);
}

async function asset(cache, url) {
  const stored = await cache.match(url);
  if (await valid(url, stored)) return stored;
  // Package the entry document with its hashes. Some development hosts
  // inject a different manifest and scripts into HTML responses.
  const fresh = url === scope + "index.html"
    ? new Response(shell.html, { headers: { "Content-Type": "text/html; charset=utf-8" } })
    : await fetch(url, { cache: "reload" });
  if (!await valid(url, fresh)) throw Error("Incompatible shell asset " + url);
  await cache.put(url, fresh.clone());
  return fresh;
}
async function check() {
  const cache = await caches.open(name);
  const queue = [...paths.keys()];
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (queue.length) await asset(cache, queue.pop());
  }));
  return true;
}

self.addEventListener("install", event => event.waitUntil(check()));
self.addEventListener("activate", event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix) && key !== name) await caches.delete(key);
  }
  await self.clients.claim();
})()));
self.addEventListener("message", event => {
  if (event.data === "check") event.waitUntil(check().catch(() => false)
    .then(ok => event.ports[0].postMessage(ok)));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  let url = request.url.split("?")[0];
  if (url === scope) url += "index.html";
  if (!paths.has(url)) return;
  event.respondWith(caches.open(name).then(cache => asset(cache, url)).catch(() => fetch(request)));
});
