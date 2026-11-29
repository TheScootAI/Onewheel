// DOM heads-up display + menus.

import { V_PUSHBACK } from './rider/physics.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor() {
    this.el = {
      hud: $('hud'), spd: $('spd'), unit: $('unit'), batt: $('batt'), battPct: $('battPct'), dist: $('dist'), warn: $('warn'),
      lean: $('leanDot'), hint: $('hint'), fps: $('fps'), menu: $('menu'), loading: $('loading'), loadBar: $('loadBar'), loadText: $('loadText'), loadDetail: $('loadDetail'), retry: $('retry'), air: $('air'),
      fade: $('fade'), sticks: [$('stickL'), $('stickR')], menuSub: $('menuSub'),
    };
    this.metric = false;
    try {
      this.metric = localStorage.getItem('tf-units') === 'metric';
    } catch { /* ignore */ }
    this.last = {};
    this.warnText = '';
    this.hintTimer = 14;
    this.showFps = false;
    this.fpsAcc = 0;
    this.fpsN = 0;
  }

  progress(f, text) {
    this.el.loadBar.style.width = Math.round(f * 100) + '%';
    if (text) this.el.loadText.textContent = text;
  }
  /** Small second line under the loading bar, e.g. "14 / 41 files". */
  loadDetail(text) {
    this.el.loadDetail.textContent = text;
  }
  loadFailed(message) {
    this.progress(0, 'Could not start: ' + message);
    this.loadDetail('');
    this.el.retry.hidden = false;
  }
  doneLoading() {
    this.el.loading.classList.add('hidden');
  }
  showMenu(on, sub) {
    this.el.menu.classList.toggle('hidden', !on);
    this.el.hud.classList.toggle('on', !on);
    if (sub) this.el.menuSub.textContent = sub;
  }
  fade(on) {
    this.el.fade.classList.toggle('on', on);
  }
  toggleUnits() {
    this.metric = !this.metric;
    try {
      localStorage.setItem('tf-units', this.metric ? 'metric' : 'imperial');
    } catch { /* ignore */ }
  }
  toggleFps() {
    this.showFps = !this.showFps;
    this.el.fps.style.display = this.showFps ? 'block' : 'none';
  }
  /** Brief centre-screen note ("Bonk!", "0.7 s air"). */
  toast(text, ms = 1100) {
    if (performance.now() < (this.sayUntil || 0)) return; // a spoken line's subtitle is showing: let it finish
    this._show(text, ms, false);
  }
  /** Subtitle for a spoken line (`Michelle: "Yard sale!"`): replaces any note and is not overwritten by one while it lasts. */
  say(text, ms) {
    this.sayUntil = performance.now() + ms;
    this._show(text, ms, true);
  }
  _show(text, ms, line) {
    const a = this.el.air;
    a.textContent = text;
    a.classList.toggle('say', line);
    a.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => a.classList.remove('on'), ms);
  }
  /** Draw on-screen stick i (0 left thumb, 1 right thumb). */
  stick(i, t) {
    const s = this.el.sticks[i];
    if (!t.active) {
      s.style.display = 'none';
      return;
    }
    s.style.display = 'block';
    s.style.left = t.x0 + 'px';
    s.style.top = t.y0 + 'px';
    // each knob only travels along the axis that does something: left = speed, right = steer
    const dx = i === 1 ? Math.max(-70, Math.min(70, t.x - t.x0)) : 0;
    const dy = i === 0 ? Math.max(-55, Math.min(55, t.y - t.y0)) : 0;
    s.firstElementChild.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  set(key, value, apply) {
    if (this.last[key] === value) return;
    this.last[key] = value;
    apply(value);
  }

  update(sim, dt, info) {
    const e = this.el;
    const spd = Math.round(this.metric ? sim.speedKph : sim.speedMph);
    this.set('spd', spd, (v) => (e.spd.textContent = v));
    this.set('unit', this.metric ? 'km/h' : 'mph', (v) => (e.unit.textContent = v));
    const b = Math.round(sim.battery * 100);
    this.set('batt', b, (v) => {
      e.batt.style.width = v + '%';
      e.battPct.textContent = v + '%';
    });
    const d = this.metric ? (sim.distance / 1000).toFixed(2) + ' km' : (sim.distance / 1609.344).toFixed(2) + ' mi';
    this.set('dist', d, (v) => (e.dist.textContent = v));
    this.set('lean', Math.round(sim.steer * 80), (v) => (e.lean.style.transform = `translateX(${v}px)`));

    let warn = '';
    let bad = false;
    if (sim.crashed) {
      warn = { nosedive: 'Nosedive — you out-leaned the motor', tree: 'Tree.', rock: 'Clipped an obstacle', landing: 'Hard landing', water: 'Splash!', cabin: 'Somebody lives there', sign: 'That sign was the warning', landmark: 'That was built to last' }[sim.crashCause] || 'Wipe-out';
      bad = true;
    } else if (sim.overload > 0.35) {
      warn = 'Ease off — nosedive risk';
      bad = true;
    } else if (sim.pushback > 0.25 || sim.v > V_PUSHBACK) warn = 'Pushback';
    else if (sim.onTrail < 0.2 && Math.abs(sim.v) > 1.5) warn = 'Off trail';
    if (warn !== this.warnText) {
      this.warnText = warn;
      if (warn) e.warn.textContent = warn;
      e.warn.classList.toggle('on', !!warn);
      e.warn.classList.toggle('bad', bad);
    }

    if (this.hintTimer > 0 && Math.abs(sim.v) > 1) {
      this.hintTimer -= dt;
      if (this.hintTimer <= 0) e.hint.style.opacity = 0;
    }

    if (this.showFps) {
      this.fpsAcc += dt;
      this.fpsN++;
      if (this.fpsAcc > 0.5) {
        e.fps.textContent = `${Math.round(this.fpsN / this.fpsAcc)} fps  ${info()}`;
        this.fpsAcc = 0;
        this.fpsN = 0;
      }
    }
  }
}
