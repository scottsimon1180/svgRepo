const version="743175d192bb9342", files=["js/ICONS_linked.js","js/version.js","js/main.js","css/style.css","css/themes/index.css","css/themes/desktop/ipados.css","css/themes/mobile/ios18.css","js/ui/collection-list.js","js/ui/detail-modal.js","js/ui/glyphs.js","js/ui/grid-pinch.js","js/ui/grid.js","js/ui/info-dialog.js","js/ui/layout.js","js/ui/navigator.js","js/ui/overlay-scrollbar.js","js/ui/press.js","js/ui/related-list.js","js/ui/router.js","js/ui/settings-menu.js","js/ui/system-bars.js","js/ui/words-dialog.js","js/lib/clipboard.js","js/lib/dom.js","js/lib/save-file.js","js/data/catalog.js","js/data/collections.js","js/data/icon-model.js","js/data/weights.js","js/search/related.js","js/search/search-index.js","js/search/search.js","js/theme/bootstrap.js","js/store/appearance.js","js/store/favorites.js","js/store/history.js","js/store/offline.js","js/store/view-prefs.js","js/store/weight-edits.js","css/components/artwork.css","css/components/boot.css","css/components/category-list.css","css/components/detail.css","css/components/dialogs.css","css/components/grid.css","css/components/navigation.css","css/components/search.css","css/components/system-bars.css","css/components/views.css","css/components/weight.css","css/components/zoom.css","css/layouts/desktop.css","css/layouts/mobile.css","css/foundation/base.css","css/foundation/tokens.css","index.json","manifest.json","collections.json","js/data/linked.js","index.html","shell.json"];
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
