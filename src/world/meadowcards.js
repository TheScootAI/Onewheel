// The Valley meadow cards (docs/features/valley-cards.md): which baked plant a flower card shows.
// The atlas and its manifest (public/assets/valley_cards.webp / .json) are made by
// tools/bake_valley_cards.mjs from the Valley catalog's plants. No three.js, no DOM (tested).
//
// Switched off by VALLEY_CARDS = false here or `?cards=old`: then nothing is downloaded and the
// flower cards are the procedural daisies exactly as before (the same draws from the cell's rng).

export const VALLEY_CARDS = true;
export const MAX_TILES = 32; // the shader's uniform array (groundcover.js cardMaterial)
export const CARD_SCALE = 1.1; // of a flower's baked size in metres (true size read as bare ground from the chase camera)
export const GRASS_SCALE = 0.8; // of a grass's: the biggest quads, and the least colour
export const DAISY_W = [0.75, 1.1]; // the old daisy tile's card width, m (it is half as tall)

/** Is the switch on for this page's URL parameters? */
export function valleyCardsOn(params) {
  return VALLEY_CARDS && params.get('cards') !== 'old';
}

/** Check a manifest and return its tiles split by kind: { flower: [indices], grass: [indices], daisy: [indices] }. Throws if malformed. */
export function meadowKinds(manifest) {
  const { tiles, cols, rows } = manifest;
  if (!Array.isArray(tiles) || !tiles.length || tiles.length > MAX_TILES || tiles.length > cols * rows) throw new Error('valley cards: bad tile count');
  const kinds = { flower: [], grass: [], daisy: [] };
  tiles.forEach((t, i) => {
    const [u0, v0, u1, v1] = t.uv;
    const col = i % cols;
    const row = rows - 1 - Math.floor(i / cols); // (v up)
    const inside = (a, lo) => a >= lo / cols - 1e-6 && a <= (lo + 1) / cols + 1e-6;
    const insideV = (a, lo) => a >= lo / rows - 1e-6 && a <= (lo + 1) / rows + 1e-6;
    if (!(u1 > u0 && v1 > v0 && inside(u0, col) && inside(u1, col) && insideV(v0, row) && insideV(v1, row))) throw new Error('valley cards: tile ' + t.name + ' outside its cell');
    if (!(t.size[0] > 0 && t.size[1] > 0)) throw new Error('valley cards: tile ' + t.name + ' has no size');
    if (!kinds[t.kind]) throw new Error('valley cards: tile ' + t.name + ' has kind ' + t.kind);
    kinds[t.kind].push(i);
  });
  return kinds;
}

/**
 * A cell's mix: three species dominate it (plants grow in drifts), drawn from its own `rng`.
 * `rich`: a meadow place (meadow, great lake): mostly flowers; elsewhere open ground is mostly grass.
 */
export function cellMix(rng, kinds, rich) {
  const share = rich ? 0.8 : 0.4; // flowers, of the scanned plants
  // the old procedural daisies stay as a share of the cards: they are what reads best from the chase camera
  const daisy = kinds.daisy.length ? (rich ? 0.3 : 0.2) : 0;
  const pick = () => {
    const list = rng() < share ? kinds.flower : kinds.grass;
    return list[Math.floor(rng() * list.length)];
  };
  return { share, daisy, main: [pick(), pick(), pick()], pick, daisies: kinds.daisy };
}

/** One plant's tile: now and then the daisies, else a drift species most of the time, anything else now and then. */
export function plantTile(rng, mix) {
  if (rng() < mix.daisy) return mix.daisies[0];
  return rng() < 0.7 ? mix.main[Math.floor(rng() * 3)] : mix.pick();
}
