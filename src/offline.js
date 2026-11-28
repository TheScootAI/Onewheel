// Registers the service worker (public/sw.js) that keeps the game's files on the device.
// Built pages only, over http(s). Anything that goes wrong here (no support, a sandboxed
// frame such as an artifact host, a refused registration) is silent: the game then loads
// exactly as it does without a worker. Nothing here is awaited by the boot sequence.
// ?nosw unregisters the worker and deletes its cache, for debugging.

const noop = () => {};

/** Returns a function to call when downloads settle: it hands the worker the files the
 *  page fetched before the worker took control (the first visit), so it can store them. */
export function registerServiceWorker(params) {
  try {
    if (!import.meta.env.PROD || !/^https?:$/.test(location.protocol) || !('serviceWorker' in navigator)) return noop;
    const sw = navigator.serviceWorker;
    if (params.has('nosw')) {
      sw.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(noop);
      if (self.caches) caches.keys().then((ks) => ks.forEach((k) => k.startsWith('trail-float-') && caches.delete(k))).catch(noop);
      return noop;
    }
    // the game asks for well over the default 250 files; the back-fill reads this list
    if (performance.setResourceTimingBufferSize) performance.setResourceTimingBufferSize(2000);
    sw.register(import.meta.env.BASE_URL + 'sw.js').catch(noop);
    const seen = () => {
      try {
        if (!sw.controller) return;
        const urls = performance.getEntriesByType('resource').map((e) => e.name);
        sw.controller.postMessage({ type: 'seen', urls });
      } catch {}
    };
    sw.addEventListener('controllerchange', seen);
    return seen;
  } catch {
    return noop;
  }
}
