// Service worker: keeps the game's files on the phone, so a repeat visit downloads almost
// nothing and a visit after a publish downloads only the files whose content changed.
//
// GitHub Pages lets a browser keep a file for ten minutes, and iOS Safari drops its HTTP
// cache freely, so without this every visit after a publish fetched all ~15 MB again.
//
// The build writes sw-manifest.json beside this file (tools/sw-manifest.mjs):
//   { build, files: { "assets/app.js": [hash, bytes], ... } }
// - A listed file is served from Cache Storage, stored under its path plus its hash. A new
//   hash simply misses; entries whose hash changed or whose file is gone are deleted.
//   Nothing is downloaded ahead of the game: files are stored as the game fetches them.
// - Bytes are hashed before they are stored. A miss can be answered by a stale HTTP cache
//   or CDN, and storing those bytes under the new hash would keep the old file for good.
// - The manifest is fetched (no-store) on every page load, in parallel with the page, and
//   swapped in before the page is answered, so the page and the files it asks for agree.
//   This file itself rarely changes, so install/activate are not where updates happen.
// - Pages (navigations) are network-first, falling back to the stored copy offline.
// - A request carrying ?v=<hash> (the entry script) that disagrees with the manifest comes
//   from another build: it goes to the network untouched.
// - Unknown files, other origins, non-GET and Range requests are not touched.
// - No fetch here has a time limit (see "Never put a time limit on a download").
// Debugging: open the page with ?nosw to unregister this worker and delete its cache.

const CACHE = 'trail-float-files';
const BASE = new URL('./', self.location).href; // the site root (the worker's scope)
const BASE_PATH = new URL(BASE).pathname;
const MANIFEST = 'sw-manifest.json';
const MANIFEST_KEY = BASE + '__sw/manifest';
const navKey = (url) => BASE + '__sw/page' + url.pathname;
const fileKey = (path, hash) => BASE + path + '?sw=' + hash;

let current = null; // the manifest; the worker can be stopped at any time, so it is also stored
let off = false; // set by a ?nosw page: pass everything through until this worker is gone

async function hashOf(buf) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-1', buf));
  let s = '';
  for (let i = 0; i < 5; i++) s += d[i].toString(16).padStart(2, '0');
  return s;
}

async function manifest() {
  if (current) return current;
  try {
    const res = await (await caches.open(CACHE)).match(MANIFEST_KEY);
    if (res) current = await res.json();
  } catch {}
  return current;
}

/** Fetch the manifest; keep the stored one if that fails (offline, mid-deploy). */
async function refreshManifest() {
  try {
    const res = await fetch(BASE + MANIFEST, { cache: 'no-store' });
    if (!res.ok) return;
    const text = await res.text();
    const m = JSON.parse(text);
    if (!m || typeof m.files !== 'object') return;
    current = m;
    const cache = await caches.open(CACHE);
    await cache.put(MANIFEST_KEY, new Response(text, { headers: { 'Content-Type': 'application/json' } }));
    await prune(cache, m);
  } catch {}
}

/** Delete every stored file whose hash is no longer the manifest's. */
async function prune(cache, m) {
  for (const req of await cache.keys()) {
    const u = new URL(req.url);
    const h = u.searchParams.get('sw');
    if (!h) continue; // the manifest and stored pages
    const path = decodeURIComponent(u.pathname.slice(BASE_PATH.length));
    const entry = m.files[path];
    if (!entry || entry[0] !== h) await cache.delete(req);
  }
}

const storable = (res) => res && res.status === 200 && res.type === 'basic' && !res.redirected;

/** Store a response under path+hash if its bytes really have that hash. */
async function store(cache, key, res, hash) {
  const buf = await res.arrayBuffer();
  if ((await hashOf(buf)) !== hash) return false;
  const headers = new Headers(res.headers);
  headers.delete('Content-Encoding'); // the body is stored decoded
  headers.delete('Content-Length');
  await cache.put(key, new Response(buf, { status: 200, statusText: res.statusText, headers }));
  return true;
}

/** A miss asks the server (a 304 when unchanged): the HTTP cache can hold the last build's
 *  copy for ten minutes after a publish, and that is the reload this worker is for. */
function revalidate(req) {
  try {
    return fetch(new Request(req, { cache: 'no-cache' }));
  } catch {
    return fetch(req);
  }
}

async function file(event, url, path) {
  const req = event.request;
  const m = await manifest();
  const entry = m && m.files[path];
  if (!entry) return fetch(req);
  const hash = entry[0];
  const v = url.searchParams.get('v');
  if (v && v !== hash) return fetch(req); // the page is from another build than the manifest
  const key = fileKey(path, hash);
  let cache = null;
  try {
    cache = await caches.open(CACHE);
    const hit = await cache.match(key);
    if (hit) return hit;
  } catch {
    return fetch(req); // storage refused or broken: behave as if there were no worker
  }
  const res = await revalidate(req);
  if (storable(res)) {
    const copy = res.clone();
    event.waitUntil(
      (async () => {
        // stale bytes (HTTP cache, CDN): fetch once more past the HTTP cache, then give up
        if (await store(cache, key, copy, hash)) return;
        const again = await fetch(url.href, { cache: 'reload' });
        if (storable(again)) await store(cache, key, again, hash);
      })().catch(() => {}),
    );
  }
  return res;
}

async function page(event, url) {
  const cache = await caches.open(CACHE).catch(() => null);
  if (!cache) return fetch(event.request);
  const updated = refreshManifest();
  let res;
  try {
    // ask the server every time (a 304 when unchanged), so a new build shows up at once
    res = await fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' });
  } catch (err) {
    await updated;
    const hit = await cache.match(navKey(url)).catch(() => null);
    if (hit) return hit;
    throw err;
  }
  if (res.redirected) return fetch(event.request); // let the browser follow it itself
  await updated;
  if (storable(res)) await cache.put(navKey(url), res.clone()).catch(() => {});
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (off || !url.href.startsWith(BASE)) return;
  if (req.mode === 'navigate') {
    if (url.searchParams.has('nosw')) {
      // debugging: leave, and take the stored files along (src/offline.js unregisters too)
      off = true;
      event.waitUntil(Promise.all([caches.delete(CACHE), self.registration.unregister()]).catch(() => {}));
      return;
    }
    return event.respondWith(page(event, url));
  }
  if (req.headers.has('range')) return;
  const path = decodeURIComponent(url.pathname.slice(BASE_PATH.length));
  if (path === MANIFEST || path === 'sw.js') return;
  event.respondWith(file(event, url, path));
});

// Files the page downloaded before this worker controlled it (the first visit): store
// them from the HTTP cache. only-if-cached: this never downloads anything; a file that is
// not there any more is stored the next time the game asks for it.
async function backfill(urls) {
  const m = await manifest();
  if (!m) return;
  const cache = await caches.open(CACHE);
  for (const href of urls) {
    try {
      const url = new URL(href);
      if (!url.href.startsWith(BASE)) continue;
      const path = decodeURIComponent(url.pathname.slice(BASE_PATH.length));
      const entry = m.files[path];
      if (!entry) continue;
      const v = url.searchParams.get('v');
      if (v && v !== entry[0]) continue;
      const key = fileKey(path, entry[0]);
      if (await cache.match(key)) continue;
      const res = await fetch(url.href, { cache: 'only-if-cached', mode: 'same-origin' });
      if (storable(res)) await store(cache, key, res, entry[0]);
    } catch {}
  }
}

self.addEventListener('message', (event) => {
  const d = event.data;
  if (d && d.type === 'seen' && Array.isArray(d.urls)) event.waitUntil(backfill(d.urls));
});

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(refreshManifest());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith('trail-float-') && name !== CACHE) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});
