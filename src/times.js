// The Times screen (index.html #times): the best and the last time through each segment ridden start to
// finish (segments.js keeps them, in tf-segment-bests). Opened by the Times button on the title screen's
// Ride step (so also from pause); Back, Esc, P, B or Start close it. The list scrolls inside the panel
// (a controller's D-pad up / down scrolls it: main.js). Details: docs/features/segments.md.
// The same panel is the Controls screen (showControls: padnav.js controlsHelp), from the Controls
// button beside Times: one overlay, one Back, one way to scroll (docs/features/menu.md).
import { formatTime } from './segments.js';

const $ = (id) => document.getElementById(id);
const span = (cls, text) => {
  const e = document.createElement('span');
  if (cls) e.className = cls;
  e.textContent = text;
  return e;
};

export class TimesPanel {
  /** @param onBack called by the Back button */
  constructor(onBack) {
    this.el = $('times');
    this.list = $('tmList');
    this.title = $('tmTitle');
    $('tmBack').addEventListener('click', (e) => {
      e.currentTarget.blur();
      if (this.open) onBack();
    });
    this.open = false;
  }

  /** @param rows SegmentTimer.table(): this course's first */
  show(rows) {
    this._mode('Segment <em>times</em>', false);
    const out = [];
    if (!rows.length) out.push(span('none', 'No times yet. Ride a stretch from its start to its end: each place on the trail (Meadow 1, Mountain 1, ...), a long steep, a grand hill, ruts, a boulder garden, a trail split, a long bridge or the Sidewinder. A fall only costs time; a restart inside one does not count.'));
    else out.push(span('h', 'Segment'), span('h best', 'Best'), span('h last', 'Last'));
    let course = rows.length ? rows[0].course : null;
    for (const r of rows) {
      if (r.course !== course) {
        course = r.course;
        out.push(span('h group', course === 'sidewinder' ? 'Sidewinder ride' : 'Endless trail'));
      }
      out.push(span('', r.label), span('best', formatTime(r.best)), span('last', formatTime(r.last)));
    }
    this._list(out);
  }

  /** @param groups padnav.js controlsHelp(): [{ title, rows: [[press, does], ...] }], the device in use first */
  showControls(groups) {
    this._mode('Ride <em>controls</em>', true);
    const out = [];
    for (const g of groups) {
      out.push(span('h group', g.title));
      for (const [press, does] of g.rows) out.push(span('key', press), span('', does));
    }
    this._list(out);
  }

  _mode(title, controls) {
    this.title.innerHTML = title;
    this.list.classList.toggle('ctl', controls);
  }

  _list(out) {
    this.list.replaceChildren(...out);
    this.list.scrollTop = 0;
    this.el.classList.remove('hidden');
    this.open = true;
  }

  hide() {
    this.el.classList.add('hidden');
    this.open = false;
  }

  /** A controller's D-pad: -1 up, 1 down. */
  scroll(dir) {
    this.list.scrollBy({ top: dir * 90 });
  }
}
