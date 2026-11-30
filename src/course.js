// Which ride: the endless trail (default), the Sidewinder, a real downhill that the same
// endless trail then carries on from (world/land.js "Sidewinder"), or Redwood Shores, the
// flat Bay Trail round the sloughs and the lagoon, which the endless trail likewise carries
// on from (world/land.js "Redwood Shores"). The world is laid out from
// this at boot (land.js setCourse, before anything samples it), so a change reloads the page,
// like a detail preset. No three.js, no DOM beyond localStorage.
export const COURSE_KEY = 'tf-course';
export const COURSE_NAMES = { endless: 'Endless trail', sidewinder: 'Sidewinder (Downhill)', redwood: 'Redwood Shores (Bay Trail)' };

/** ?course=sidewinder or ?course=redwood forces it; otherwise the last pick, otherwise the endless trail. */
export function pickCourse(params) {
  let name = params.get('course');
  if (!name) {
    try {
      name = localStorage.getItem(COURSE_KEY);
    } catch {
      /* storage may be unavailable */
    }
  }
  return name in COURSE_NAMES ? name : 'endless';
}

/** Remember the pick. Returns false if it could not be stored (the caller then puts it in the URL). */
export function saveCourse(name) {
  try {
    localStorage.setItem(COURSE_KEY, name);
    return localStorage.getItem(COURSE_KEY) === name;
  } catch {
    return false;
  }
}
