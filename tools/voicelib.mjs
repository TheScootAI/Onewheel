// Pure helpers for tools/voice_add.mjs (no imports from src/, no ffmpeg, no files): the prompt for an
// ElevenLabs take, merging a speaker into voices.json and checking nobody else's entry moved.
// Tested by tests/tools.test.mjs.

/** "Name - Desc (id)" from EL_VOICES -> { name, id }. */
export function parseVoice(s) {
  const m = /^(.*)\(([A-Za-z0-9]{16,})\)\s*$/.exec(s || '');
  return m ? { name: m[1].trim(), id: m[2] } : { name: s || '', id: null };
}

/** The default direction tag from a SCRIPTS style: the words before any "(" note. */
export function defaultTag(style) {
  return (style || '').replace(/\(.*$/, '').trim().replace(/[\[\]]/g, '');
}

/**
 * The text to paste into creative_generate_speech (eleven_v4): every line preceded by its direction tag
 * and followed by a pause, one line a paragraph. `tags` (optional) overrides the tag per line index.
 * `pause`: '[long pause]' by default (tools/voices_cut_gaps.mjs cuts on it); '' for none.
 */
export function buildPrompt(lines, { tag, tags = {}, pause = '[long pause]' } = {}) {
  return lines
    .map((line, i) => {
      const t = tags[i] ?? tag;
      return [t ? `[${t}]` : '', line, pause].filter(Boolean).join(' ');
    })
    .join('\n\n');
}

/** Take file prefix for a line range: `<take>` for the first take, `<take>.<k>` for the k-th (k >= 2). */
export function takeName(prefix, k = 1) {
  return k > 1 ? `${prefix}.${k}` : prefix;
}

/** Old voices.json + the freshly built one -> the entries other than `only` that differ (should be none). */
export function changedOthers(before, after, only) {
  const keep = new Set(only);
  const ids = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...ids].filter((id) => !keep.has(id) && JSON.stringify(before[id]) !== JSON.stringify(after[id])).sort();
}

/**
 * For a speaker that was rebuilt: which of its old lines moved in the sprite (t / d / text) and how many
 * lines are new. A continuation take must leave every old line where it was.
 */
export function lineDiff(oldEntry, newEntry) {
  const flat = (e) => Object.entries(e?.lines || {}).flatMap(([ev, list]) => list.map((l, i) => ({ key: `${ev}#${i}`, ...l })));
  const was = new Map(flat(oldEntry).map((l) => [l.key, l]));
  const now = flat(newEntry);
  const moved = [];
  let added = 0;
  for (const l of now) {
    const o = was.get(l.key);
    if (!o) added++;
    else if (o.t !== l.t || o.d !== l.d || o.text !== l.text) moved.push(`${l.key}: ${o.t}+${o.d} "${o.text}" -> ${l.t}+${l.d} "${l.text}"`);
  }
  const gone = [...was.keys()].filter((k) => !now.some((l) => l.key === k));
  return { moved, added, gone };
}

/** Every event the speaker's lines cover, with counts: { event: n }. */
export function eventCounts(entry) {
  return Object.fromEntries(Object.entries(entry?.lines || {}).map(([ev, list]) => [ev, list.length]));
}
