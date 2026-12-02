// Which ride: the endless trail (default), or the Sidewinder, a real downhill that the same
// endless trail then carries on from (world/land.js "Sidewinder"). The world is laid out from
// this at boot (land.js setCourse, before anything samples it), so a change reloads the page,
// like a detail preset. No three.js, no DOM beyond localStorage.
export const COURSE_NAMES = { endless: 'Endless trail', sidewinder: 'Sidewinder (Downhill)' };

/** Always the endless trail (the owner: "Remove the option for endless ride and sidewinder.  It is always endless trail"): no menu pick, an old saved `tf-course` is ignored. Only a developer's ?course=sidewinder still forces the downhill start. */
export function pickCourse(params) {
  const name = params.get('course');
  return name && Object.hasOwn(COURSE_NAMES, name) ? name : 'endless'; // (own keys only: `in` takes ?course=constructor)
}

