// PURE: rule checks over a section document. May import ../src/world/land.js (read only).
// Returns [{ severity: 'error'|'warn', featureId, rule, message }]. See handoff section 3 for the rules
// and their sources. Export every threshold as a named constant with a comment saying where it comes from;
// mark anything you could not find in land.js with `// TODO verify against land.js`.
//
// TODO(step 5): implement checks:
//   - feature outside the zone                       - features closer than a minimum spacing
//   - feature too close to a zone end                - overlapping the footprint of a real game feature
//   - berm height/grow-length limits (BERM_RATE, 9 m)  - nothing solid within 3 m of the centre line
export const RULES = []; // TODO: list of { id, severity, check(doc, ctx) }

export function validate(doc) {
  throw new Error('validate not implemented yet (step 5)');
}
