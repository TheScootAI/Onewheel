// Download progress for everything three.js loads (textures, rider models).
// ez-tree starts all of its bark and leaf photos through three's default loading manager
// the moment it is imported, so this watches that manager rather than each loader.
//
// A first visit downloads about 22 MB. Nothing here or in the boot sequence may give up
// because a download is slow: only a download that actually failed is an error.

import { DefaultLoadingManager } from 'three';

export const downloads = {
  loaded: 0,
  total: 0,
  idle: false, // true once nothing is in flight
  failed: [], // URLs that errored
  onChange: null, // (downloads) => void
};

function update(idle, loaded, total) {
  downloads.idle = idle;
  if (total != null) {
    downloads.loaded = loaded;
    downloads.total = total;
  }
  if (downloads.onChange) downloads.onChange(downloads);
}

DefaultLoadingManager.onStart = (url, loaded, total) => update(false, loaded, total);
DefaultLoadingManager.onProgress = (url, loaded, total) => update(false, loaded, total);
DefaultLoadingManager.onLoad = () => update(true);
DefaultLoadingManager.onError = (url) => downloads.failed.push(url);

/** "…/assets/oak_color.png?x" -> "oak_color.png" */
export const fileName = (url) => String(url).split(/[?#]/)[0].split('/').pop();
