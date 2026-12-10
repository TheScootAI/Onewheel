// Riding a trail editor section (docs/features/editor.md, docs/handoff/editor-section-contract.md):
//   /?section=draft           the editor's working document, localStorage['tf-editor-draft']
//   /?section=<url of .json>  a saved document, fetched (same origin, or a host that allows it)
// loadSection() finds the text, lays it over the world (land.js setSection, through sectioncheck.js so
// the same verdict the editor shows comes with it) and says what happened. It never throws: a missing
// or broken document is { error }, and the game goes on as the normal ride. No three.js, no DOM: the
// storage and the fetch are handed in (tests/sections.test.mjs).
import { SECTION_DRAFT_KEY, parseSection, hillEditsOf } from './world/sections.js';
import { sectionRidable } from './world/sectioncheck.js';
import { trailAhead, setGrandHillEdits } from './world/land.js';
import { LEAD, clearBefore } from './checkpoints.js';

/** The text of the document `param` names, or throws an Error that says what was not there. */
async function sectionText(param, { storage, fetch }) {
  if (param === 'draft') {
    let text = null;
    try {
      text = storage.getItem(SECTION_DRAFT_KEY);
    } catch {
      throw new Error('this browser will not let the page read its storage, so the editor\'s draft cannot be read');
    }
    if (!text) throw new Error(`there is no draft: open the editor on this same address and press Test ride (it writes ${SECTION_DRAFT_KEY})`);
    return text;
  }
  if (!param) throw new Error('?section= needs "draft" or the address of a section\'s .json file');
  let res;
  try {
    res = await fetch(param);
  } catch (e) {
    throw new Error(`${param} could not be fetched (${e.message})`);
  }
  if (!res.ok) throw new Error(`${param} could not be fetched (${res.status})`);
  return res.text();
}

/**
 * Lay the section `param` names (?section='s value) over the world. Resolves to
 * { name, zone, start (trail parameter to begin a ride at: LEAD m of trail before the zone, or further back where the board can be put down), report
 * (land.js setSection's), ok, reasons (sectioncheck.js sectionRidable's), summary, warnings: [text] } or to
 * { error: text } with the world left as it was. Call it before anything samples the world.
 */
export async function loadSection(param, { storage = globalThis.localStorage, fetch = globalThis.fetch } = {}) {
  let text;
  try {
    text = await sectionText(param, { storage, fetch });
  } catch (e) {
    return { error: `Section not loaded: ${e.message}. Riding the normal trail.` };
  }
  let check;
  try {
    // a grand hill edit is laid first, before anything samples the world (land.js setGrandHillEdits: its fall is the datum)
    setGrandHillEdits(hillEditsOf(parseSection(text)));
  } catch (e) {
    return { error: `Section not loaded: ${e.message.replace(/\n/g, ' ')}. Riding the normal trail.` };
  }
  try {
    check = sectionRidable(text, { keep: true });
  } catch (e) {
    return { error: `Section not loaded: ${e.message}. Riding the normal trail.` };
  }
  if (!check.report) return { error: `Section not loaded: ${check.reasons[0].message.replace(/\n/g, ' ')}. Riding the normal trail.` };
  const { report } = check;
  const n = report.applied.curve + report.applied.height + report.applied.terrain + report.applied.features + (report.applied.world ?? 0);
  const warnings = check.reasons.map((r) => `${r.severity === 'error' ? 'NOT RIDABLE' : 'note'}: ${r.message}`);
  return {
    name: report.name,
    zone: report.zone,
    start: clearBefore(trailAhead(report.zone.a, -LEAD)), // (slid back off a skills feature, a ford ..., as a Start at checkpoint is)
    report,
    ok: check.ok,
    reasons: check.reasons,
    summary: `section "${report.name}" · ${n} laid${report.dropped.length ? `, ${report.dropped.length} left out` : ''}${(report.world ?? []).filter((w) => !w.same).map((w) => (w.kind === 'grandHill' ? ` · grand hill ${w.k} reshaped (${w.stats ? `${w.stats.h.toFixed(1)} m drop` : 'not found'})` : ` · pump circuits ${w.fit}/${w.of} edited`)).join('')}${check.ok ? '' : ' · may not be ridable'}`,
    warnings,
  };
}
