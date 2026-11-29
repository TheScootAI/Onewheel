// The friends you ride with: up to two buddies (buddy.js decides how they ride), each with
// a board, a body and a character of their own. They exist on the title screen too, waiting
// a little way up the trail.

import { Buddy, separate } from './buddy.js';
import { makeBoard, poseBoard, setGuardColor } from './board.js';
import { GOOFY, Rider } from './rider.js';

const JACKETS = [0x2f7f96, 0x7d9a2e]; // mannequin stand-ins: teal and moss, never the player's orange
const GET_UP = 0.8; // s a friend takes to get from the ground back onto the board

export class Friends {
  /**
   * @param colliders what a board or a tumbling body can hit (the player's list)
   * @param loadSkin (name, slot) => Promise<Skin>: a character instance for that slot alone
   */
  constructor(scene, colliders, loadSkin) {
    this.loadSkin = loadSkin;
    this.colliders = colliders;
    this.onFall = null; // (name, sim, cause, slot index)
    this.slots = [0, 1].map((i) => {
      const slot = { name: '', buddy: new Buddy(i, colliders), board: makeBoard(), rider: new Rider({ jacket: JACKETS[i] }) };
      slot.board.visible = slot.rider.root.visible = false;
      // a friend's board is small on screen and sits in its rider's shadow: eleven shadow draws saved each
      slot.board.traverse((o) => (o.castShadow = false));
      scene.add(slot.board, slot.rider.root);
      slot.buddy.onFall = (cause) => {
        slot.rider.startFall(slot.buddy.sim, cause);
        if (this.onFall) this.onFall(slot.name, slot.buddy.sim, cause, i);
      };
      slot.buddy.onUp = () => slot.rider.endFall(GET_UP);
      return slot;
    });
    // each knows the other, to queue behind at the lip of a steep drop (only the riding ones count: see step)
    for (const slot of this.slots) slot.buddy.mates = this.slots.filter((o) => o !== slot).map((o) => o.buddy);
  }

  /** The riding ones. */
  get active() {
    return this.slots.filter((s) => s.name);
  }

  /**
   * Choose who rides along: up to two rider ids ('' or missing = nobody in that slot).
   * @returns a promise that settles when their characters have arrived
   */
  set(names, player) {
    return Promise.all(
      this.slots.map((slot, i) => {
        const name = names[i] || '';
        if (name === slot.name) return null;
        slot.name = name;
        slot.board.visible = slot.rider.root.visible = !!name;
        slot.buddy.ponder = null; // (nobody queues behind an empty slot at a steep drop)
        if (!name) return null;
        slot.buddy.place(player);
        slot.rider.endFall();
        slot.rider.goofy = GOOFY.has(name);
        setGuardColor(slot.board, name);
        slot.rider.setSkin(null); // the mannequin rides until the character arrives
        if (name === 'mannequin') return null;
        return this.loadSkin(name, i).then(
          (skin) => slot.name === name && slot.rider.setSkin(skin), // a later pick may have overtaken this download
          (err) => console.warn('friend character unavailable, using the mannequin:', err),
        );
      }),
    );
  }

  /** Put everybody back in their places ahead of the player. */
  place(player) {
    for (const slot of this.active) {
      slot.buddy.place(player);
      slot.rider.endFall();
    }
  }

  /** One physics step. @param body where the player is: their board, or where they lie after a fall */
  step(dt, player, body) {
    for (const slot of this.slots) if (slot.name) slot.buddy.step(dt, player, body);
    separate(player, this.active.map((s) => s.buddy.sim));
  }

  /** Once per frame, after the steps: pose boards and bodies. */
  update(dt) {
    for (const slot of this.slots) {
      if (!slot.name) continue;
      poseBoard(slot.board, slot.buddy.sim);
      slot.rider.peer = slot.buddy.ponder && slot.buddy.ponder.phase === 'wait' ? 1 : 0; // looking down a steep drop
      slot.rider.update(slot.buddy.sim, slot.board, dt, this.colliders);
    }
  }
}
