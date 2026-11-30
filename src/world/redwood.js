// Redwood Shores: the Redwood Shores Loop, a segment of the San Francisco Bay Trail in
// Redwood City, California — a flat levee trail round the sloughs and the lagoon. What is in
// this file is what was taken from the real loop and the numbers its zone is laid out with;
// land.js builds the ground.
//
// The game's trail is x = f(z) and cannot double back, so the loop's plan is NOT copied and
// the ride cannot close the loop (the same limit the Sidewinder documents). What is copied is
// the order of the loop's stretches, the waters each stretch runs beside, and its flatness:
// the real loop is 11.4 km (7.1 mi) with only 19 m (61 ft) of elevation gain, paved, gravel
// and dirt levee trail round Belmont Slough, Steinberger Slough and the Redwood Shores
// Lagoon, past the Oracle campus. Built at reduced scale: the zone is eight slots of the
// place rotation (one segment a slot), 4,695 m of trail from the start line to the end of
// the last segment (measured with trailLength; see docs/features/redwood-shores.md), each
// segment a long lens of water beside
// the tread in the lake's shape, on the side the real water lies. See CLAUDE.md,
// "Redwood Shores".
// No imports from land.js: land.js imports this.

export const RW_FIRST = 1; // the first slot of the zone (the Redwood Shores ride starts here)
export const RW_SLOTS = 8; // one slot per segment
export const RW_LENGTH = 11400; // the real loop, in metres
export const RW_GAIN = 19; // the real loop's whole elevation gain, in metres

// The loop's stretches in order, starting at the Oracle Parkway trailhead and riding the
// Bay Trail round: { name (the stretch), water (what lies beside it), side (+1: the water
// is on the +x side of the trail), width (m across the water at its widest), depth (m) }.
export const RW_SEGMENTS = [
  { name: 'Oracle Parkway Trailhead', water: 'Oracle Lagoon', side: -1, width: 46, depth: 1.8 },
  { name: 'Belmont Slough — North Shore', water: 'Belmont Slough', side: 1, width: 34, depth: 1.4 },
  { name: 'San Francisco Bay', water: 'San Francisco Bay', side: 1, width: 140, depth: 2.6 },
  // (the south shore passes the Redwood Shores Branch Library, back from the trail)
  { name: 'Belmont Slough — South Shore', water: 'Belmont Slough', side: -1, width: 34, depth: 1.4 },
  { name: 'Redwood Shores Lagoon', water: 'Redwood Shores Lagoon', side: -1, width: 58, depth: 1.8 },
  // (Radio Point: by Preserve Park and the Shore Dogs Park, on the landward side)
  { name: 'Radio Point', water: 'Steinberger Slough', side: 1, width: 40, depth: 1.5 },
  { name: 'Steinberger Slough', water: 'Steinberger Slough', side: 1, width: 36, depth: 1.5 },
  // (the Oracle campus across Marine Parkway: its glass towers ring the lagoon — land.js
  // redwoodBuildings places them, and the library, houses, masts and hotel of the other slots)
  { name: 'Oracle Campus', water: 'Oracle Lagoon', side: -1, width: 46, depth: 1.8 },
];
