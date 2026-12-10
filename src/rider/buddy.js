// A friend riding with you. Not a race: buddies like to lead the way a little ahead, wait when
// you stop, ride back to you when you fall, and now and then take a tumble themselves. If you
// do not wait for one who is down, they get up, chase you and take the front again. If you
// simply ride past one ("if I send it and get in front for a bit that is fine"), they let you,
// follow a few metres behind, and only after a while drift gently back to the front. Unless the player taunts them (race
// mode, below: each rides its own pace, 22 to 25 mph (25.5 to 28.4 with a Skyline player), slower in the bends, with one burst per approach to hold off a
// player closing on it, and riding on through the player's fall: nobody comes back) until a second taunt makes them friendly again.
//
// A buddy is a real BoardSim on the same trail, steered by the rules below. No three.js
// here (tests/buddy.test.mjs rides it headless); main.js gives each one a board and a body.
//
//   lead     ride `lead` metres ahead of the player, matching their speed; stop and wait
//            if they stop or drop far behind
//
// Every distance here is metres of trail (trailLength, trailAhead), never a difference of the
// trail parameter: that is world z, and on a mountain's switchbacks a metre of z is up to 3.5
// metres of trail. Speeds are capped by trailSpeed (physics.js) for the hairpins ahead.
//   chase    behind the player after the buddy's OWN fall (`mustChase`), or left LEFT_BEHIND back (`left`:
//            a slow place held it while the player rode on): ride faster than them until back in front
//   follow   behind because the player passed them: ride `follow` metres behind at the player's
//            speed; after FOLLOW_GRACE s creep forward (a small capped surplus) to retake the front
//   return   the player is down: turn round, ride back along the trail, stop beside them
//   wait     a long way ahead of a slow player: pulled over beside the tread, waiting for them
//   down     wiped out; stays down DOWN_TIME, then gets back on where it fell
//   ponder   out in front and coming to a steep drop (land.js trailSteepDrops): pull up short of
//            the lip, to one side of the tread, and stand there thinking about it (see _ponder)

import { aimOffset, BoardSim, bendSpeed, laneOffset, noseSpeed, steerToward, trailAim, trailSpeed, V_HILL, V_ROLL } from './physics.js';
import { sectionRockNear, bermStrength, groundHeight, longDeckNear, nearestTrail, signLane, pumpCircuitAt, steepAhead, trailAhead, trailBridges, trailCurvature, trailDX, trailHeading, trailLength, trailX, waterAt } from '../world/land.js';
import { skillNear, skillSpec } from '../world/skillplan.js';
import { brushZone, brushStrength } from '../world/brushplan.js';
import { slowAhead, slowZone, fordNear, SKILLS_PICK } from '../world/slowplan.js';
import { clamp, hash2i, makeRng, smoothstep, wrapAngle } from '../util.js';
import { sideTrailAt } from '../world/sidetrailplan.js';
import { BOARD_HALF, PILE_V, RIDER_R, segDist } from '../pileup.js';

const DOWN_TIME = 3.6; // s on the ground after a fall
export const V_MAX = 12.2; // m/s (27 mph): a friend's ceiling wherever the nosedive speed is no higher than the flat's (up a climb, 28 mph, it is all there is) and in every special case below
// Keeping up with a fast player (the owner, 2026-12-04: "I am riding with Michelle and Pixie and they are not keeping up with me at
// all.  Even if I taunt them they can't catch up."). V_MAX alone left a friend behind for good once the player held 27 mph or more
// (Skyline goes to 30), and a racing friend behind the player rode RACE_CHASE, 25.5. So a friend's ceiling is its own board's:
// NOSE_MARGIN (1 mph) under the nosedive speed here and up the climb ahead (topSpeed: 29 mph on the flat, up to V_TOP down a
// descent, V_MAX up a climb), friendly and racing alike. It is a ceiling, not a pace: a friend's pace is still its own or the
// player's, so nothing changes below 27 mph. A player right at the nosedive speed still inches away (a friend never dives for
// them) and is caught the moment they ease off.
export const V_TOP = 13.86; // m/s (31 mph): the most a friend rides near the player, 1 mph under the nosedive speed down a 10% descent
// ... and LEFT a long way behind (a fall, a ponder at a lip, a slow place while the player held 27 mph) it rides harder than a
// board can: from FAR_BACK[0] m of trail behind the player the ceiling rises to V_FAR by FAR_BACK[1] (a friend's board never
// nosedives: _drive). That is behind the camera; within FAR_BACK[0] it is an honest board again. Without it a friend 60 m back
// closed on a 27 mph player at 1 mph, or not at all up a climb.
export const V_FAR = 14.75; // m/s (33 mph): more than any player can hold (the nosedive is 32 down a descent)
export const FAR_BACK = [15, 40];
const V_CHASE = 2.6; // m/s faster than the player while catching up
const A_CATCH = 3.0; // m/s^2 of turn the most a friend going faster than the player takes a bend with (v^2 * curvature)
const V_RETURN = 3.6; // m/s riding back to a fallen player
const V_RETURN_SLOW = 2.0; // ... in a boulder garden or a split
const V_TURN = 1.3; // m/s while turning round on the spot
const V_DECK_TURN = 0.7; // ... and on a long bridge's deck, between its rails (land.js railCollide)
const ASSIST = 3.2; // m/s^2 the buddy can add beyond what its motor gives (see _drive)
const FALL_EVERY = [80, 210]; // s of riding between a buddy's own wipe-outs
export const FALL_CLEAR = 2.5; // s: a planned fall waits while the player would reach the spot sooner (_fallFair) ...
export const FALL_DEFER = 20; // ... for this long at most ...
export const FALL_CLEAR_MIN = 1.5; // ... after which it needs only this much
const YIELD_EVERY = [22, 55]; // s of riding between a buddy easing off to let the player take the front
const YIELD_TIME = [3.2, 4.8]; // s it eases off for (it drops about 3 m/s behind, a few metres back)
const FOLLOW_GRACE = 10; // s behind a rider who passed us before we start drifting forward
const V_DRIFT = 1.5; // m/s faster than the player at most, when drifting back to the front. It was 0.8 until 2026-12-01, and the motor settles about 0.4 short of what is asked (_drive: ASSIST only past that), so it closed at 0.4 m/s: with closer at speed, 20 s and more behind after every pass
// Left behind, not passed (the owner, 2026-12-01: "other riders are not able to get in front of me anymore.  they are always way back."):
// a slow place holds a friend to V_BOULDER, V_SPLIT, V_HILL, V_RUT or a ponder at the lip while the player rides on through at their
// own speed, and `follow` only ever closed at V_DRIFT, so they stayed 100 m back for minutes. Once a friend is LEFT_BEHIND metres
// further back than its follow spot it chases (as after its own fall, but no "you didn't wait" line) until it is in front again.
const LEFT_BEHIND = 10;
const CHASE_DONE = 2.5; // m in front before a chase is over (at 1, a nose in front and then a dip in a bend made it a `follow`, 10 s behind)
const LEAD0 = 5; // m: the first friend's lead (the second's is 8.5)
const FILE_GAP = 2.5; // m of trail the second friend keeps behind the first's spot in a slow area, a brush run or on a long deck
const V_CATCH = 1.5; // m/s faster than the player at most, when rejoining the follow spot
// A friend has a pace of its own (the owner: "the other riders match my speed too well. If I slow
// down they should not slow right down. Fine for them to get ahead of me and then realize it and
// slow a bit for me to catch up. Or get way ahead and pull over and wait for slow poke"):
const PACE = [8.4, 7.6]; // m/s each friend likes to ride at when the player is slower (about 18 and 17 mph)
// --- more than two friends (the owner, 2026-12-05: "can you make it so I can select as many friends as I want to ride with me.  I
// want to see how it performs."). Friends 0 and 1 are exactly as they always were; from index 2 on each takes its place in a
// column behind them (COLUMN_STEP further ahead of the player than the one before, sides alternating), with a pace, a carve
// and a wander period of its own (slot(i) below). Nothing here changes for a ride with one or two friends.
export const COLUMN_STEP = 3.5; // m of trail between one friend's lead and the next one's, from the third on (60% of it at speed: 2.1 m, over RIDER_SPACE)
const PACE_MORE = [8.0, 8.2, 7.8, 8.6, 7.4, 8.1]; // m/s: friends 2 to 7's own paces (17 to 19 mph, as the first two)
const PACE_T_MORE = [31, 41, 43, 33, 47, 39]; // s: their pace's wander periods (friend 0: 29, friend 1: 37)
const RACE_PACE_T_MORE = [4.5, 3.7, 5.4, 4.2, 4.8, 3.9]; // their race pace's (RACE_PACE_T: 4 and 5)
/** Where friend `index` rides: { lead, side, stand, follow } (0 and 1 as ever; 2 on, a column behind them). */
export function slotOf(index) {
  if (index === 0) return { lead: LEAD0, side: -0.55, stand: 2.6, follow: 4 };
  if (index === 1) return { lead: 8.5, side: 0.55, stand: 4.2, follow: 6 };
  const k = index - 1;
  return { lead: 8.5 + COLUMN_STEP * k, side: index % 2 ? 0.55 : -0.55, stand: 4.2 + 1.6 * k, follow: 6 + 2 * k };
}
const more = (list, index) => list[(index - 2) % list.length];
const PACE_SWING = 1.0; // m/s the pace wanders by, slowly
const EASE_GAP = [34, 56]; // m ahead of the player at which a friend realises it has got ahead and eases off
const EASE_UNTIL = 20; // m: the player has caught up enough, back to its own pace
const P_OBLIVIOUS = 0.4; // chance it does not notice at all until it is far ahead, and then pulls over
const WAIT_GAP = [100, 150]; // m ahead at which a friend pulls over to wait
const WAIT_UNTIL = 16; // m: the player has arrived, off we go
const WAIT_SIDE = 2.4; // m off the centre line a waiting friend stands
// The start from a stop (the owner, 2026-12-05: "When we start riding from a stop have the riders all have a different delay in starting up to 5 seconds when in friendly mode"):
// each friend waits START_DELAY_MAX s at most, its own draw (uniform 0..START_DELAY_MAX) per start, counted from the moment the player pulls away. It
// stands at rest as at any stop (want 0) and then rides off as ever. Friendly only: a taunt (race mode) ends the wait at once; a fall of the player
// does too. Only a start (a new ride, a respawn): never a friend stopped mid-ride. Drawn from its own stream, `startRng`, by the ride's salt (place / restart).
export const START_DELAY_MAX = 5; // s
const TOO_FAR = 420; // m of trail from the player: put the buddy back where it belongs, out of sight ...
// ... which is BEHIND the player, never in front (the owner, 2026-12-10: "i was riding and the other riders suddenly appeared in
// front of me all stopped and I crashed into them"): place() stood them on the centre line `lead` m ahead at a standstill. Now
// a friend re-placed mid-ride (TOO_FAR, or picked while the player is moving) comes in REJOIN_BACK m of trail behind them, at
// their speed, and chases to the front as one left behind does (V_FAR from FAR_BACK). Behind the chase camera: never seen arriving.
export const REJOIN_BACK = 60;
// The player on a side trail (world/sidetrailplan.js): nearestTrail reads whichever main leg is nearest, and on the test trail
// (z 872 to 1024, a 188 m short cut across a 381 m loop) the gap a friend read jumped by about 300 m as the nearest leg changed:
// two friends chasing 130 m behind read -430, TOO_FAR, and were both put on the tread in front, stopped. So a friend reads the
// player there at the same share of the main trail between the two junctions as they are of the side trail (playerTrail).
const SIDE_OFF = 3; // m off the main centre line before a side trail counts (the forks: within it, the main trail's own reading)
const SIDE_EASE = 20; // m of side trail from either fork over which the share takes over from the main trail's own reading
const _st = {};
const _sideTab = new WeakMap();
/** The main trail parameter `share` of the way from a side trail's bottom junction to its top one, in metres of main trail (a table per trail, 1 m of z a row: trailAhead is no inverse of trailLength over 380 m). */
function shareOfMain(t, share) {
  let tab = _sideTab.get(t);
  if (!tab) {
    tab = [0];
    for (let z = t.a + 1; z < t.b; z++) tab.push(tab[tab.length - 1] + trailLength(z - 1, z));
    tab.push(tab[tab.length - 1] + trailLength(t.a + tab.length - 1, t.b));
    _sideTab.set(t, tab);
  }
  const want = clamp(share, 0, 1) * tab[tab.length - 1];
  let lo = 0;
  let hi = tab.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (tab[m] < want) lo = m;
    else hi = m;
  }
  const f = tab[hi] > tab[lo] ? (want - tab[lo]) / (tab[hi] - tab[lo]) : 0;
  return Math.min(t.b, t.a + lo + f * (Math.min(t.b, t.a + hi) - (t.a + lo)));
}
/** nearestTrail for the player ({ s, d } in out), but on a side trail the main trail parameter at the share of it they have ridden. */
export function playerTrail(x, z, out) {
  nearestTrail(x, z, out);
  if (Math.abs(out.d) <= SIDE_OFF) return out;
  const st = sideTrailAt(x, z, 2, _st);
  if (!st) return out;
  const share = shareOfMain(st.trail, st.u / st.L);
  // (eased in from the main trail's own reading over the first and last SIDE_EASE m of it, and from SIDE_OFF to 10 m off the main line: at a fork the two lines run side by side)
  out.s += (share - out.s) * smoothstep(0, SIDE_EASE, Math.min(st.u, st.L - st.u)) * smoothstep(SIDE_OFF, SIDE_OFF + 7, Math.abs(out.d));
  out.d = st.d;
  return out;
}
// --- steep drops: stopping at the lip to think about it (the owner: "there should be some spots
// where the other riders come to a stop at and contemplate going forward because the drop is so
// steep. Always a fun time.")
const PONDER_SEARCH = 70; // m of trail parameter before a lip that a leading friend starts to think about it
const PONDER_AHEAD = 22; // m further ahead of the player than usual it gets on the way there, to be standing when they arrive
const PONDER_BOOST = 3; // m/s faster than the player at most, getting there
const PONDER_HOLD = 2.6; // m of trail short of the lip that the first one stops
const PONDER_QUEUE = 3.6; // m behind that for one who finds a friend already standing there
const SIGN_DRIFT = 0.15; // m inside a sign's lane (land.js signLane) that a friend's board may come before it is steered back in ...
const SIGN_STEER = 3; // ... this many metres of aim per metre beyond that
const PONDER_SIDE = 0.9; // m off the centre line, on its own side: the player can ride between and past. (No further: a solid rock may
// reach to 1.25 m from the line and a trunk to 1.35, and a board is 0.2 m of collider)
// A skills feature on the tread (world/skillplan.js) is the player's to ride: a friend rides round
// it on its own side, this far clear of the timber's edge (what the trail wanders off the timber's
// line added on), from SKIRT_FROM metres of trail before it to as far after it.
const SKIRT = 0.42;
const BRUSH_LANE = 0.05; // m off the centre line at the most in a brush run, single file (the bushes' leaves begin at 0.95; at 20 mph a friend's line strays up to 0.75 m in a 35 m bend) ...
const BRUSH_AHEAD = 9; // ... and a quicker player this close behind (m of trail) is kept behind: nobody passes in there
const SKIRT_FROM = [8, 16];
// A long bridge (land.js "Long bridges"): a deck 2.5 m wide over a river, 200 m of it. Single file down
// the middle like a brush run, and nobody passes on it: pushed apart side by side (separate), a friend
// went over the edge. From DECK_IN m of trail parameter before the deck to DECK_OUT after it.
const DECK_IN = 20;
const DECK_OUT = 8;
/** 0..1: how much a long deck holds a friend to the middle at trail parameter s. */
function deckHold(s) {
  const br = longDeckNear(s, DECK_IN);
  if (!br) return 0;
  return s < br.sA ? smoothstep(br.sA - DECK_IN, br.sA - 6, s) : 1 - smoothstep(br.sB + 2, br.sB + DECK_OUT, s);
}
const LANE_EASE = 10; // m of trail parameter over which a friend moves from its side onto a slow area's lane (world/slowplan.js)
const PONDER_BRAKE = 2.4; // m/s^2 pulling up
const PONDER_TIME = [6, 10]; // s of standing at the front before rolling in alone
const PONDER_FRONT = 2.2; // s at the front at the least (one who queued does not go the moment the other has)
const PONDER_AFTER = [0.9, 2.3]; // s after the player has dropped in that the first, and the second, follow
const PONDER_STAGGER = 1.4; // s later again for each one further back in the queue than the second (three friends or more)
const PONDER_SEEN = 25; // m: the player is this close before the standing-about is timed
const P_SKIP = 0.5; // chance a leading friend simply rides a steep drop without stopping (the owner, 2026-12-05: all of them stopped at the first steep: "Just have that be a random thing riders do so they don't always stop."; again: "All the riders stopped at the first drop.  We wanted it to be a random thing for each rider to stop or just send it": an even toss, and a different one each ride, see place())
const P_BAIL = 0.12; // now and then one loses their nerve and stands there about twice as long

// --- pile-ups (pileup.js, docs/features/pileups.md): someone is down on the trail ahead (the player while we are not coming
// back to them, or the other friend). A friend who sees it in time rides round it, slowly; one who does not, rides its usual
// line and may well go down on top of them. Seeing it is decided once per fall per friend, on its own stream (pileRng):
//   * too close to react: the fallen rider was under REACT_T s of its speed ahead (at least REACT_MIN m) when first seen
//   * or not looking: P_MISS of the time otherwise (chatting, admiring a tree)
// Seen: from AVOID_LOOK m ahead it steers its side out past them (the far side from where they lie, PASS_CLEAR beyond each
// shape) and from AVOID_SLOW m it creeps by at V_PAST, under pileup.js PILE_V: a nudge then is nothing.
const AVOID_LOOK = 30; // m ahead (on the ground, the way it is going) that a fallen rider is looked out for
const AVOID_SLOW = 12; // m ahead within which it slows to V_PAST
// Riders collide (pileup.js collide): a friend never rides into anyone who is up ahead within NORAM_LANE m of its line
// (pileup.js BUMP_GAP 0.46 between capsules: side by side, boards under 0.46 m apart touch; the lane is wider, to spare): _noRam.
const NORAM_LOOK = 20; // m ahead it looks, from NORAM_BESIDE (nearer, they are beside it: passing)
const NORAM_BESIDE = 1.0;
const NORAM_LANE = 0.55; // m either side of its line (where it is, or where it is steering to) ...
const NORAM_PER_V = 0.1; // ... and this much more per m/s it is closing on them (passing at 0.95 m: up to 4 m/s faster) ...
const NORAM_OUT = 0.95; // ... it moves out to this far from theirs, on its own side, where it can ...
const NORAM_EDGE = 1.25; // ... and no further than this off the centre line (the tread is 1.6 m)
const NORAM_GAP = 1.4; // m short of them it would have matched their speed (separate holds centres 1.25 apart)
const NORAM_BRAKE = 3; // m/s^2 it plans to brake at (and they at least, or as hard as they are) ...
const NORAM_SOFT = 0.5; // ... to close on them at no more than this (m/s: well under pileup.js BUMP_V 1.3, under which a contact is nothing), none at NORAM_GAP (no creeping into someone stopped)
// ... and friendly, it makes room for the player coming up behind or beside it (from NORAM_BEHIND m back, closing, or
// NORAM_LEVEL m and nearer either way): its own side, NORAM_OUT from the player's line, where it is free to and there is
// room. Separate no longer shoves it aside (pileup.js TOUCH_GAP), so a player passing down the middle would clip a friend on
// its 0.55 m side (a fall from pileup.js CRASH_V closing). Racing, not: the player finds a way past (RACE_BLOCK).
const NORAM_BEHIND = 8;
const NORAM_LEVEL = 2;
const NORAM_CLOSING = 0.3; // m/s faster than us: closing
const NORAM_HOLD = 1.2; // m: a yield in their line holds its speed while they are further back than this (nearer, nose by tail, it eases off and lets them by)
export const V_PAST = 2.4; // m/s creeping past someone who is down (well under PILE_V)
const PASS_CLEAR = 0.35; // m between its capsule (RIDER_R) and a hazard's edge when steering round
const REACT_T = 0.9; // s of its speed: nearer than that when first seen is too late to react
const REACT_MIN = 3; // m: ... and always within this
export const P_MISS = 0.2; // chance a friend who could react does not notice (seeded, once per fall)
if (V_PAST >= PILE_V) throw new Error('V_PAST must stay under pileup.js PILE_V');

// --- closer at speed (the owner, of the speed trial: "at the higher speed the other friends were closer and
// that was increasing the feeling as well, a little view blocking but that is ok"). Near things passing
// close are what makes speed felt (docs/features/speed-feel.md), so as the player's speed rises the leading
// friends come in: `closeness(v)` is 0 up to CLOSE_FROM and 1 from CLOSE_TO, and at 1 a friend keeps
// CLOSE_LEAD (60%) of its usual lead (never under CLOSE_FLOOR m), rides CLOSE_SIDE further out from the
// centre line (none now: wider put a friend off a deck's edge, see below), and does
// not ride faster than the player (its own pace, 17 to 19 mph, would carry it away at 20 mph).
export const CLOSE_FROM = 5.4; // m/s (12 mph): at or below, nothing changes
export const CLOSE_TO = 8.94; // m/s (20 mph): fully close
export const CLOSE_LEAD = 0.6;
export const CLOSE_FLOOR = 4.0; // m of trail: never closer than this (RIDER_SPACE is 1.25 on the ground)
export const CLOSE_SIDE = 0; // (a wider side was tried: 0.35 put a friend into a river at a bridge's edge at 25 mph, 0.15 too; the tread is 1.6 m and a deck 2.5 m)
const CLOSE_RATE = 0.5; // 1/s the friend follows the player's speed with (no lurch when the speed changes)
/** 0 (player at or under 12 mph) .. 1 (20 mph or more), smooth and monotonic in the player's speed. */
export function closeness(v) {
  return smoothstep(CLOSE_FROM, CLOSE_TO, Math.abs(v));
}
/** A friend's lead (m of trail ahead of the player) at closeness k. */
export function leadAt(lead, k) {
  return Math.max(Math.min(lead, CLOSE_FLOOR), lead * (1 - (1 - CLOSE_LEAD) * k));
}
/** A friend's side offset from the centre line at closeness k (same sign, a little further out). */
export function sideAt(side, k) {
  return side * (1 + CLOSE_SIDE * k);
}

// --- race mode (docs/features/taunt.md; the owner: "And I want a way to taunt the friends. L1 on the controller should give
// them a verbal taunt and then they will ride more aggressively and it will feel more like a race. Press it again to verbally
// move back to a friendly pattern."). `mode` is 'friendly' (everything above, the default on every new ride) or 'race';
// `race` eases 0..1 toward it (RACE_RATE) so neither way is a lurch. While it is above 0 a friend RACES (the owner,
// 2026-12-03: "They just seem to match my speed. We were going 20 together and then I floored it and they just stayed right in
// front of me at the same distance. They need some racing logic if we can."):
//   * rides a pace of its OWN, as the trail allows, WHATEVER THE PLAYER'S SPEED: the target has no player's speed in it. In
//     front it holds racePace() (RACE_PACE, 22 to 25 mph, wandering over 25 to 31 s; RACE_PACE_OPEN with a Skyline player), not flat out (the owner, of flat out: "The race
//     a little to hard now. They seem to just go at max speed now. it is better, but I could not catch them at all."), so a
//     player at Redwood's cap closes on it, most in the bends (RACE_CORNER) and slow places; a 20 mph player still drops back. With the player in
//     front it chases at RACE_CHASE. No lead to hold, no FOLLOW_GRACE, no rubber band.
//   * defends: a player closing to within RACE_DEFEND m behind sets off a burst (RACE_BURST s toward V_RACE), then it settles
//     back to its pace; no other burst for RACE_REST s nor until the gap has reopened (RACE_REARM) or the player got by: one per approach
//   * never pulls over to wait, eases off for a slow player, yields, waits by a pump track, creeps past someone down, nor stops
//     to think at a steep drop; and of the slow places' speeds only what keeps it on its board (raceSlowSpeed: all out)
//   * V_MAX (27 mph) as ever, but in a burst up to V_RACE, and always NOSE_MARGIN under the nosedive speed of the steepest
//     climb in the next 20 m (its own board's pushback and nosedive figures: physics.js noseSpeed)
//   * takes a bermed bend RACE_BERM faster per metre of wall (bendSpeed's limit times 1 + RACE_BERM * height)
//   * defends: just in front of a player who is closing, it moves RACE_BLOCK toward their line (never off its own half)
// The player's speed still counts in four places, all of them local and none a pace: the burst (only that they are closing),
// coming by them round a bend (A_CATCH_RACE,
// RACE_PASS, within RACE_NEAR), the single file rules (a brush run, a deck, a boulder garden, roomToPass: nobody passes there), and far
// out of sight in front (RACE_AWAY: it sits up so as not to ride out of the world; it is never put back in front of you).
// Everything else is as friendly: slow places (trailSpeed's steep, rut and slow-area caps), single file, roomToPass,
// decks, brush runs, water, the planned falls and pile-ups. The player down does NOT pause it (the owner, 2026-12-10: "if we
// are in race mode and the rider goes down, the other racers should not stop, they should just keep going"): racers ride on
// through the fall and the respawn, and one behind rides round the heap (_avoid) or into it (a pile-up, pileup.js), never
// held to a downed player's speed by the single file rules. Only `raceHold` (main.js: the ambulance has the ride) eases it back
// to 0 (they come back to check on you as always) and it resumes after. Toggled back to friendly,
// a friend well up the trail eases down at RACE_COOL (coolV), not on the brake.
export const V_RACE = 13.0; // m/s (29.1 mph): a racing friend's ceiling in a burst. Over V_MAX's 27 mph, under the flat nosedive (30 mph) by NOSE_MARGIN
// A Redwood player flat out holds 24.0 mph on a straight (physics.js vCap: CAP_MARGIN, CAP_BAND), not 25: a pace of 24 to 26.5 was
// never slower than them there, and a 35 m gap held for minutes. 22 to 25 averages under them, well over a casual 20.
export const RACE_PACE = [9.83, 11.18]; // m/s (22 to 25 mph): a racing friend's own pace in front, wandering between the two (RACE_PACE_T)
// A Skyline player (no cap: physics.js vCap null) rides 25 to 28 mph and more, and against them those two were a pace to pass in
// seconds and a chase that parked 10 m behind (the owner, 2026-12-08: "in Race mode even with all the riders they are not keeping
// up.  I am going around 25-28 and staying out in front of them all."). So the pace is keyed on the player's BOARD, never their
// speed: Redwood (capped at 25, it holds 24.0) keeps RACE_PACE; against an uncapped board a friend in front holds RACE_PACE_OPEN, and one
// behind rides all its board has (topSpeed) from right behind, not RACE_CHASE rising over RACE_BACK (docs/features/taunt.md "Keeping up with Skyline").
export const RACE_PACE_OPEN = [11.4, 12.7]; // m/s (25.5 to 28.4 mph): a racing friend's own pace in front of an uncapped (Skyline) player
const RACE_PACE_T = [4, 5]; // s: the wander's sin(age / T): a cycle of 25 s (friend 0) and 31 s (friend 1), out of step with each other
// The motor settles about 0.4 m/s short of what a friend asks for (_drive: ASSIST only past that), so a racing friend asked for
// 29 mph rode 28.1. Racing, ASSIST makes up all but RACE_SETTLE of it: it rides what it means to (and never over: NOSE_MARGIN holds).
const RACE_SETTLE = 0.1; // m/s
export const RACE_CHASE = 11.4; // m/s (25.5 mph): its pace with the player just in front of it ...
export const RACE_BACK = [4, 14]; // ... rising, from this many metres of trail behind them to this many, to all its board has (topSpeed): by how far back it is, never by the player's speed. A player holding 28 mph is not gone for good (the owner: "Even if I taunt them they can't catch up")
export const RACE_DEFEND = 12; // m: a player closing to within this behind sets off a burst ...
export const RACE_BURST = 4; // ... s toward V_RACE ...
export const RACE_REST = 14; // ... and none again for this long after one ends ...
export const RACE_REARM = 25; // ... nor till the gap has opened past this again, or the player has got by: one burst per approach
export const NOSE_MARGIN = 0.45; // m/s (1 mph) a racing friend keeps under the nosedive speed (28 mph up a 10% climb: there V_MAX, 27.3, holds)
const RACE_PASS = 2.0; // m/s over the player's speed a racing friend comes by them at, at the least, round any bend RACE_GRIP allows
const A_CATCH_RACE = 4.2; // m/s^2: A_CATCH when racing (friendly 3)
const RACE_NEAR = 6; // m in front of the player (and follow + 4 behind) within which coming by them round a bend is held to A_CATCH
// Far in front and long out of sight, a racing friend sits up: from RACE_AWAY[0] m ahead its flat-out speed eases to no more than
// the player's by RACE_AWAY[1]. Not a rubber band (it is never brought back, and inside 250 m nothing changes): without it
// a friend at 29 mph is TOO_FAR from a 13 mph player in a minute, and that puts it back 5 m in front of them.
export const RACE_AWAY = [250, 400];
export const RACE_LOST = 300; // m behind the player a racing friend left TOO_FAR back is put, still chasing (never in front)
const RACE_BLOCK = 0.35; // m a racing friend moves toward the line of a player closing from just behind (RACE_BLOCK_GAP) ...
const RACE_BLOCK_GAP = [1.5, 8]; // ... m in front of them
const RACE_BLOCK_MAX = 0.5; // ... and never further across the centre line than this: the other half of the tread stays open
const RACE_COOL = 2.0; // m/s^2: toggled back, a racing friend's target speed falls no faster than this
const RACE_RATE = [0.8, 0.5]; // 1/s the race eases in (1.25 s) and out (2 s)
// A racing friend takes every bend it slows for at RACE_CORNER of what bendSpeed / raceBend allow: a rider racing on their
// own lines loses time in the bends, and that is where a player at the cap gains (with the slow places).
const RACE_CORNER = 0.85;
const RACE_BERM = 0.1; // a bermed bend's speed limit is this much higher per metre of wall (the walls are 0.75 to 1.4 m)
// A racing friend's own corner law. physics.js bendSpeed slows only for bends tighter than 15 m (BEND_TIGHT): enough for a
// friend at the player's speed, but flat out (28 mph round a 17 m bend is 9 m/s^2, the tread grips 6: A_LAT_TRAIL) one ran
// wide off a bridge's side and into a brush run's bushes. Every bend in the next RACE_SEARCH m is taken at RACE_GRIP of
// sideways pull at most, braked for at RACE_BRAKE.
const RACE_GRIP = 4.6; // m/s^2 (27 mph needs a 32 m bend, 20 mph a 17 m one)
const RACE_BRAKE = 2.0; // m/s^2
const RACE_SEARCH = 45; // m of trail
const _rb = new Map();
// Racing is all out (the owner, 2026-12-05: "Also, when we are in Race mode no one should stop for the steeps or anything.  It is
// all out."): the slow places' speeds (physics.js steepSpeed, rutSpeed, slowSpeed: V_ROLL 7 mph down a steep drop, V_HILL,
// V_RUT, V_BOULDER, V_SPLIT, V_FORD) are a friendly rider's. Racing, only what keeps a friend on its board is left, measured by
// riding two racing friends over every one on the trail (z 0 to 31200) with the cap gone (docs/features/taunt.md "All out"):
export const RACE_ROLL = 8.5; // m/s (19 mph) over a steep drop's lip and down its face: from 10 m/s a friend now and then landed off the lip and went down ('landing')
export const RACE_BOULDER = 6.0; // m/s (13.4 mph) through a boulder garden: from 9 m/s it went down on the boulders ('rock') again and again
// ... and none at all for a long steep, a grand hill, ruts, a split or a ford: flat out there, no friend fell (friends never bail
// in ruts or a ford: their rutFalls / slowFalls are off)
const capFrom = (v, dist) => Math.sqrt(v * v + 2 * RACE_BRAKE * Math.max(0, dist));
/** Racing: the slow places' speed limit at trail parameter s (Infinity: none here). */
export function raceSlowSpeed(s) {
  let v = Infinity;
  const d = steepAhead(s, RACE_SEARCH + 15);
  if (d && s <= d.end && d.kind !== 'hill' && d.kind !== 'long') v = capFrom(RACE_ROLL, s < d.s ? trailLength(s, d.s) - 1.5 : 0);
  const z = slowAhead(s, RACE_SEARCH);
  if (z && z.kind === 'boulders') v = Math.min(v, capFrom(RACE_BOULDER, s < z.a ? trailLength(s, z.a) - 1 : 0));
  return v;
}
/** The fastest a racing friend goes at s for the bends ahead (walked once per 0.1 m of s and kept, as physics.js bendsAhead). */
export function raceBend(s) {
  const q = Math.round(s * 10);
  let v = _rb.get(q);
  if (v !== undefined) return v;
  v = Infinity;
  let t = q / 10;
  let dx = trailDX(t);
  let h = Math.atan(dx);
  for (let d = 0; d < RACE_SEARCH; d += 1) {
    t += 1 / Math.sqrt(1 + dx * dx);
    dx = trailDX(t);
    const h1 = Math.atan(dx);
    const k = Math.abs(h1 - h); // curvature of this metre
    h = h1;
    if (k > 1e-3) v = Math.min(v, Math.sqrt(RACE_GRIP / k + 2 * RACE_BRAKE * d));
  }
  if (_rb.size > 4096) _rb.clear();
  _rb.set(q, v);
  return v;
}
// ... and over a short bridge (2.5 m of deck, no rails) it comes in to the middle, as on a long one (deckHold)
const SPAN_IN = 22; // m before a bridge it starts to come in
const SPAN_LANE = 0.3; // m off the centre line at most on it
const V_SPAN = 9.8; // m/s (22 mph) across it at most, braked for at RACE_BRAKE: several lie in a bend
const _span = { q: NaN, k: 0, v: Infinity };
function spanHold(s) {
  const q = Math.round(s);
  if (_span.q !== q) {
    _span.q = q;
    _span.k = 0;
    _span.v = Infinity;
    for (const b of trailBridges(q - 600, q + 600)) {
      if (b.long) continue;
      const k = q < b.sA ? smoothstep(b.sA - SPAN_IN, b.sA - 6, q) : 1 - smoothstep(b.sB + 1, b.sB + 6, q);
      if (k > _span.k) _span.k = k;
      if (q > b.sA - SPAN_IN - 4 && q < b.sB) _span.v = Math.min(_span.v, Math.sqrt(V_SPAN * V_SPAN + 2 * RACE_BRAKE * Math.max(0, b.sA - q - 2)));
    }
  }
  return _span.k;
}
const NOSE_LOOK = [5, 10, 20]; // m of trail ahead sampled for the steepest climb
/** The steepest grade (rise per metre) over the next 20 m of trail from s, at least the flat. */
function climbAhead(s) {
  const h0 = groundHeight(trailX(s), s);
  let g = 0;
  for (const d of NOSE_LOOK) {
    const q = trailAhead(s, d);
    g = Math.max(g, (groundHeight(trailX(q), q) - h0) / d);
  }
  return g;
}
export const TAUNT_DEBOUNCE = 0.5; // s: a second press sooner than this does nothing (a bouncing bumper, a double tap)
/**
 * The taunt toggle (main.js: gamepad L1 / LB, key G, while riding). Pure: no sound, no DOM.
 * press(now, riders): flips the mode and returns the new one ('race' | 'friendly'), or null when nobody rides along (Solo:
 * nothing at all) or the last press was under TAUNT_DEBOUNCE s ago. reset(): friendly again (a new ride). Never saved.
 */
export class Taunt {
  constructor() {
    this.reset();
  }
  reset() {
    this.mode = 'friendly';
    this.at = -Infinity;
  }
  press(now, riders) {
    if (!(riders > 0) || now - this.at < TAUNT_DEBOUNCE) return null;
    this.at = now;
    this.mode = this.mode === 'race' ? 'friendly' : 'race';
    return this.mode;
  }
}

const _b = { s: 0, d: 0 };
const _p = { s: 0, d: 0 };
/**
 * What a friend's spot on the tutorial's field keeps clear of ({ x, z, r }): the lesson's rocks, and the playground's
 * (tutorial.js playgroundDef: its rocks, slalom poles, sign posts and the length of each piece of timber).
 */
function fieldAvoid(field) {
  const out = field.rocks.map((q) => ({ x: q.x, z: q.z, r: FIELD_ROCK }));
  const p = field.play;
  if (!p) return out;
  for (const q of p.rocks) out.push({ x: q.x, z: q.z, r: FIELD_ROCK });
  for (const q of p.poles) out.push({ x: q.x, z: q.z, r: 1.6 });
  for (const q of p.signs) out.push({ x: q.x, z: q.z, r: 2.2 });
  for (const q of p.skills) {
    const L = skillSpec(q.kind).L;
    for (let u = -2; u <= L + 2; u += 1.5) out.push({ x: q.x0 + q.ux * u, z: q.z0 + q.uz * u, r: 1.8 });
  }
  return out;
}
// The tutorial's field (_fieldStep): no trail, so a friend rides beside the player
const FIELD_SIDE = -3; // m to the player's right (board -X: where she stood holding hands), clear of the lesson's line and its rocks
const FIELD_AHEAD = 1.5; // m ahead of them: in the chase camera's view
const FIELD_RACE = 14; // m ahead, racing (the taunt beat)
const FIELD_ROCK = 2.5; // m: her spot is never closer to a lesson rock than this
const FIELD_CATCH = 0.6; // m/s more per metre she is behind her spot
const FIELD_STOP = 1.2; // m short of her spot with the player stopped: she stops ...
const FIELD_NEAR = 7; // ... and anywhere this near it that is past it
const FIELD_TURN_V = 2.5; // m/s while she turns round toward it
const _f = { x: 0, z: 0, fx: 0, fz: 1 };
const _fa = { x: 0, z: 0, yaw: 0 };
const _w = { x: 0, z: 0 }; // where to wait while the player is in a pump circuit
const _hz = { s: 0, d: 0 }; // a hazard's place on the trail (_avoid)
const _mineQ = {}; // (_avoid: our own place on the trail)

/** No bridge from just behind s to 40 m of trail ahead: somewhere a friend can pull over and stop (not out at the side of a deck, over the river). */
function dryAhead(s) {
  const e = trailAhead(s, 40);
  if (fordNear(s, 50)) return false; // (nor in a ford, slowplan.js)
  return !trailBridges(s - 600, s + 600).some((b) => b.sB > s - 8 && b.sA < e);
}
/**
 * Which path of trail split z friend `index` takes (slowplan.js trailLane: > 0 the +x one, the left
 * riding up the trail): the plain one, both of them, single file. The other path holds the balance
 * beams (slowplan.js SKILLS_PICK, skillplan.js splitBeams): the timber is the player's, as at a skills
 * feature, and a friend never rides it.
 */
export function splitPick(z) {
  return -(z.skills ?? SKILLS_PICK);
}
/**
 * Room to pass a rider on side `sg` (+1: +x of the line) from s to PASS_LOOK m of trail on: the ground PASS_OUT m out
 * lies within PASS_STEP of the tread's and is dry. Passing a player on the centre line, `separate` holds a friend
 * RIDER_SPACE (1.25 m) out, past the edge of a 1.6 m tread: where a bank falls away there it went over the lip at 23 mph
 * and came down 1.2 m lower, cause 'landing'.
 */
function roomToPass(s, sg) {
  for (let k = 0; k <= PASS_LOOK; k += 3) {
    const q = trailAhead(s, k);
    const dx = trailDX(q);
    const inv = 1 / Math.sqrt(1 + dx * dx);
    const x0 = trailX(q);
    const x1 = x0 + inv * sg * PASS_OUT;
    const z1 = q - dx * inv * sg * PASS_OUT;
    if (Math.abs(groundHeight(x1, z1) - groundHeight(x0, q)) > PASS_STEP || waterAt(x1, z1) < 0.5) return false;
  }
  return true;
}
const PASS_LOOK = 15; // m of trail
const PASS_OUT = 1.45; // m off the centre line
const PASS_STEP = 0.25; // m
/** How much of a slow area's lane (slowplan.js) governs where a friend rides at s: 1 from where it begins to where it ends, easing in and out over LANE_EASE. */
function laneWeight(s) {
  const z = slowZone(s, LANE_EASE);
  if (!z) return { z: null, k: 0 };
  return { z, k: 1 - smoothstep(0, LANE_EASE, Math.max(z.a - s, s - z.b)) };
}

export class Buddy {
  /** @param index 0, 1, ...: sets how far ahead and which side of the tread this buddy keeps (slotOf) */
  constructor(index, colliders = []) {
    // Close enough, and far enough to either side of the tread, to be seen past the player's own
    // rider: the chase camera looks straight up the trail, so anything further ahead on the centre
    // line is hidden behind them.
    this.index = index;
    const at = slotOf(index); // (friends 0 and 1: 5 and 8.5 m ahead, either side; more: a column behind them)
    this.lead = at.lead;
    this.side = at.side;
    this.phase = index * 2.4; // they carve a little, out of step with each other
    this.stand = at.stand; // m from a fallen player to pull up at
    this.sim = new BoardSim(colliders, 0);
    this.sim.obstacles = false; // friends float over the small stuff: it keeps the group together (so no knock, wobble or speed wobble either: physics.js "Consequence")
    this.sim.wobbleFalls = false; // (and should they ever meet one, never a speed wobble)
    this.sim.slowFalls = false; // (they take a ford, a boulder garden or a split at V_FORD, V_BOULDER, V_SPLIT: never thrown for SLOW_CRASH)
    this.sim.sideFalls = false; // (they ride round a skills feature, SKIRT: should one ever touch its side, the older wall rules only)
    this.sim.rutFalls = false; // and ride ruts slowly (trailSpeed: V_RUT); a crossing may rock them, never throw them
    this.close = 0; // 0..1, closeness(player speed) smoothed: how far in the friend has come for the player's speed
    this.follow = at.follow; // m behind the player when following
    this.mustChase = false; // true from our own fall until we are back in front
    this.left = false; // true from falling LEFT_BEHIND behind the follow spot until we are back in front
    this.behindT = 0; // s spent following
    this.yieldT = 0; // s left of easing off on purpose, to let the player get in front
    this.age = 0; // s of riding (the pace wanders with it)
    this.easing = false; // got ahead of a slow player: slowing for them
    this.oblivious = false; // got ahead and has not noticed (yet)
    this.waitedAt = -Infinity; // when it was last pulled over (it rejoins the tread for a few seconds after)
    this.waiting = false; // pulled over a long way ahead
    this.easeGap = EASE_GAP[0]; // (re-picked below, once the rng exists)
    this.waitGap = WAIT_GAP[0];
    this.yieldIn = 0; // s of riding until the next time (set below, once the rng exists)
    this.state = 'lead';
    this.down = 0;
    this.gap = this.lead; // metres ahead of the player along the trail (negative = behind)
    this.rng = makeRng(977 + index * 131);
    this.nextFall = this._fallIn();
    this.fallWait = 0; // s a due planned fall has waited for the player to be far enough back (_fallFair)
    this.yieldIn = this._yieldEvery();
    // steep drops (see _ponder): null, or { drop, phase: 'approach' | 'wait' | 'go', t, why, ... }
    this.ponder = null;
    this.skipped = null; // the drop this friend last rolled for (_ponder), and whether they ride it without stopping
    this.skips = false;
    this.skipOdds = P_SKIP; // (tests of stopping set 0)
    this.thinks = true; // false: rides every steep drop without stopping (tests of other things)
    this.mates = []; // the other buddies on the ride, to queue behind at a lip (friends.js sets it)
    this.collide = false; // riders who are up are solid (pileup.js collide, the Workshop's "Riders collide"): _noRam (friends.js sets it)
    this._near = []; // (_noRam's riders ahead, reused)
    this.index = index;
    this.s = 0; // trail parameter, as of the last step
    this.prng = makeRng(4441 + index * 77); // its own stream: thinking must not move the falls and the easing off
    this.easeGap = this._pick(EASE_GAP);
    this.waitGap = this._pick(WAIT_GAP);
    this.input = { thr: 0, steer: 0, jump: false };
    this.hazards = []; // where riders lie who are down, other than us (pileup.js hazardsFor; friends.js sets it each step)
    this.startRng = makeRng(9173 + index * 59); // its own stream: the start's delay must not move any other draw (_startDelay)
    this.startWait = 0; // s of waiting still to do at a start from a stop (START_DELAY_MAX); 0: none
    this.startGo = false; // the player has pulled away: the wait counts down
    this.pileRng = makeRng(6151 + index * 53); // its own stream: noticing a fall must not move the planned falls or the easing off
    this.seen = new Map(); // who is down -> true (seen in time: rides round) / false (did not see them)
    this.mode = 'friendly'; // or 'race' (the player's taunt: friends.js setMode); kept by place(), a respawn and Resume
    this.race = 0; // 0..1: how far the race has eased in (see "race mode" above)
    this.coolV = 0; // m/s: toggled back from a race, the speed it is easing down from (RACE_COOL); 0 none
    this.open = false; // racing an uncapped (Skyline) player: RACE_PACE_OPEN (set each racing step from player.vCap)
    this.block = 0; // 0..1: closing the door on a player coming up behind (racing only)
    this.raceHold = false; // true: race mode pauses (main.js: while the ambulance has the ride)
    this.burst = 0; // s left of a defending burst (racing only: RACE_BURST)
    this.burstRest = 0; // s until it may burst again (RACE_REST)
    this.armed = true; // a burst may go off (re-armed at RACE_REARM, or once the player has got by)
    this.onFall = null; // (cause): the body should ragdoll
    this.onUp = null; // back on the board
    // the tutorial's field (friends.js field: { x, z, flat, rocks }), where there is no trail to lead along: rides
    // beside the player instead (_fieldStep). null in every other ride, and then nothing here changes.
    this.field = null;
    this.sim.onCrash = (cause) => {
      this.state = 'down';
      this.down = DOWN_TIME;
      if (this.onFall) this.onFall(cause);
    };
  }
  _pick([a, b]) {
    return a + this.rng() * (b - a);
  }
  /** Racing, in front of the player: the pace this friend holds on its own (RACE_PACE), wandering slowly. */
  racePace(open = false) {
    const [a, b] = open ? RACE_PACE_OPEN : RACE_PACE;
    return a + (b - a) * (0.5 + 0.5 * Math.sin(this.age / (this.index > 1 ? more(RACE_PACE_T_MORE, this.index) : RACE_PACE_T[this.index ? 1 : 0]) + this.phase + 1.3));
  }
  /** The speed this friend likes to ride at. */
  pace() {
    if (this.index > 1) return more(PACE_MORE, this.index) + PACE_SWING * Math.sin(this.age / more(PACE_T_MORE, this.index) + this.phase);
    return PACE[this.index] + PACE_SWING * Math.sin(this.age / (this.index ? 37 : 29) + this.phase);
  }
  _yieldEvery() {
    return YIELD_EVERY[0] + this.rng() * (YIELD_EVERY[1] - YIELD_EVERY[0]);
  }
  _fallIn() {
    return FALL_EVERY[0] + this.rng() * (FALL_EVERY[1] - FALL_EVERY[0]);
  }

  /**
   * A new ride (friends.js setMode(..., { fresh: true }), main.js resetTaunt): friendly at once, nothing of an old race
   * left to ease out of. Not place(): a mid-ride re-place (TOO_FAR) keeps the mode and how far it has eased.
   */
  calm() {
    this.mode = 'friendly';
    this.race = 0;
    this.coolV = 0;
    this.burst = this.burstRest = 0;
    this.block = 0;
    this.armed = true;
  }

  /**
   * This friend's wait at a start from a stop: a fresh uniform draw 0..START_DELAY_MAX from the start's own stream, reseeded by the ride's `salt`
   * (as place() reseeds the steep-drop tosses). No salt (tests, a mid-ride re-place): no wait. main.js respawn() calls friends.restart(salt).
   */
  _startDelay(salt = 0) {
    this.startGo = false;
    if (!salt) return (this.startWait = 0);
    this.startRng = makeRng(((9173 + this.index * 59) ^ salt) >>> 0 || 1);
    this.startRng(); // (the first draw of nearby seeds is alike)
    this.startWait = this.startRng() * START_DELAY_MAX;
  }

  /** The player is back on the board after a fall (a respawn): a new start from a stop, a new wait. */
  restart(salt = 0) {
    this._startDelay(salt);
  }

  /** true: waiting to set off at a start (the chatter does not take it for being passed). */
  get starting() {
    return this.startWait > 0;
  }

  /** Reset the board at trail parameter s, at its own edge of the tread (PONDER_SIDE), facing up the trail. */
  _edgeReset(s) {
    const dx = trailDX(s);
    const inv = 1 / Math.sqrt(1 + dx * dx);
    const off = Math.sign(this.side) * PONDER_SIDE;
    _fa.x = trailX(s) + inv * off;
    _fa.z = s - dx * inv * off;
    _fa.yaw = trailHeading(s);
    this.sim.reset(_fa.z, _fa);
  }

  /** Stand the buddy on the trail at its place ahead of the player (on the tutorial's field: beside them). */
  place(player, salt = 0) {
    // a new ride: its own stream of stop-or-send tosses (the stream was the same every ride, so the first drop always went the same way). The live
    // game passes a random salt; tests pass none, so a seed is a seed (docs/features/steep-drops.md)
    if (salt) {
      this.prng = makeRng(((4441 + this.index * 77) ^ salt) >>> 0 || 1);
      this.skipped = null;
      this.skips = false;
    }
    this._startDelay(salt); // (a re-place mid-ride, with no salt: no wait)
    if (this.field) return this._fieldPlace(player);
    playerTrail(player.x, player.z, _p);
    const at = trailAhead(_p.s, this.lead);
    const moving = !salt && Math.abs(player.v || 0) > 1; // (picked while the player is moving: the title screen's backdrop, or the pause menu mid-ride)
    if (this.startWait > 0 || moving) {
      // waiting to set off (START_DELAY_MAX), or picked mid-ride: at the edge of the tread on its own side (PONDER_SIDE), so a player pulling away rides past, not into it
      this._edgeReset(at);
      // (and moving, at the player's speed: never a standstill on the tread in front of someone riding, see REJOIN_BACK)
      if (moving) this.sim.v = Math.min(Math.abs(player.v), V_MAX);
    } else this.sim.reset(at);
    this.state = 'lead';
    this.mustChase = false;
    this.left = false;
    this.behindT = 0;
    this.easing = false;
    this.oblivious = false;
    this.waiting = false;
    this.gap = this.lead;
    this.ponder = null;
    if (this.onUp) this.onUp();
  }

  /**
   * Mid-ride, put back REJOIN_BACK m of trail behind the player (the way they are going), at their speed, chasing: out of
   * the chase camera's view, and never on the tread in front of them at a standstill (TOO_FAR, a friend picked mid-ride).
   */
  _rejoin(player) {
    playerTrail(player.x, player.z, _p);
    const yaw = player.moveYaw ?? player.yaw ?? 0;
    const dx = trailDX(_p.s);
    const along = (Math.sin(yaw) * dx + Math.cos(yaw)) * (player.v || 0); // (the player's speed up the trail: < 0 riding it backwards)
    const z = trailAhead(_p.s, along < -0.5 ? REJOIN_BACK : -REJOIN_BACK);
    this.sim.reset(z);
    if (along < -0.5) {
      _fa.x = this.sim.x;
      _fa.z = this.sim.z;
      _fa.yaw = this.sim.yaw + Math.PI;
      this.sim.reset(z, _fa);
    }
    this.sim.v = Math.min(Math.abs(player.v || 0), V_MAX);
    this.state = 'chase';
    this.left = true;
    this.mustChase = false;
    this.behindT = 0;
    this.easing = this.oblivious = this.waiting = false;
    this.gap = -REJOIN_BACK;
    this.ponder = null;
    if (this.onUp) this.onUp();
  }

  /**
   * Advance one physics step.
   * @param player the player's BoardSim
   * @param body where the player is ({x, z}): their board, or after a fall wherever they ended up lying
   */
  step(dt, player, body = player) {
    const sim = this.sim;
    const inp = this.input;
    if (this.state === 'down') {
      this.ponder = null;
      inp.thr = inp.steer = 0;
      sim.step(dt, inp);
      this.down -= dt;
      if (this.down <= 0 && this.field) {
        // (no trail to respawn on: up again where she lies, facing as she was)
        _fa.x = sim.x;
        _fa.z = sim.z;
        _fa.yaw = sim.yaw;
        sim.reset(sim.z, _fa);
        this.state = 'lead';
        if (this.onUp) this.onUp();
        return;
      }
      if (this.down <= 0) {
        sim.respawn();
        // (up again at its own edge of the tread (PONDER_SIDE), not stood on the centre line: a player arriving at speed
        // found it there, stopped, 6 to 50 m ahead. Facing the way on, it rides off from there)
        nearestTrail(sim.x, sim.z, _b);
        if (!slowZone(_b.s, 2)) this._edgeReset(_b.s);
        this.state = 'chase';
        this.mustChase = true;
        if (this.onUp) this.onUp();
      }
      return;
    }
    if (this.field) return this._fieldStep(dt, player, body);
    this.age += dt;
    nearestTrail(sim.x, sim.z, _b);
    playerTrail(player.x, player.z, _p); // (on a side trail: their share of the main trail's loop, see SIDE_OFF)
    this.s = _b.s;
    const gap = (this.gap = trailLength(_p.s, _b.s));
    // Racing (the taunt, and the ambulance not holding the ride) goes on through the player's fall and their respawn (the owner,
    // 2026-12-10: "if we are in race mode and the rider goes down, the other racers should not stop, they should just keep
    // going"): nobody comes back to check, the player has to catch up. Friendly (and once the ambulance holds): `return` as ever.
    const racing = this.mode === 'race' && !this.raceHold;
    // (racing and left that far behind: not handed the front, put RACE_LOST back to go on chasing; the player down or not)
    if (gap < -TOO_FAR && racing) {
      sim.reset(trailAhead(_p.s, -RACE_LOST));
      this.ponder = null;
      return;
    }
    if (Math.abs(gap) > TOO_FAR) return this._rejoin(player); // (behind the player, moving: never put in front of them, stopped)
    const pv = Math.abs(player.v);
    this.close += (closeness(pv) - this.close) * Math.min(1, dt * CLOSE_RATE);
    // race mode eases in and out; it pauses only while the ambulance has the ride (the player down: it races on, `racing`)
    const raceTo = racing ? 1 : 0;
    if (this.race !== raceTo) this.race = raceTo > this.race ? Math.min(1, this.race + dt * RACE_RATE[0]) : Math.max(0, this.race - dt * RACE_RATE[1]);
    const race = this.race;
    if (race === 0) {
      this.burst = this.burstRest = 0;
      this.armed = true;
    }

    let aimS; // the trail parameter to steer at
    let cut = 0; // ... and how far outward of our line to put it, so as not to cut a bend (aimOffset)
    let want; // target speed
    // The player has ridden off into a pump track's circuit: a friend cannot follow there (it rides
    // the trail), so it pulls up on the trail by the spur and waits until they come back out.
    // (racing, not: nobody waits, they ride on; the race picks up when the player is back on the trail)
    const circuit = !player.crashed && Math.abs(_p.d) > 4 && !(this.race > 0) ? pumpCircuitAt(player.x, player.z) : null;
    if (circuit) {
      _w.z = trailAhead(circuit.wait, this.lead - 5);
      _w.x = trailX(_w.z);
      body = _w;
    }
    if ((player.crashed && !racing) || circuit) {
      // come to them: back down the trail (or up it, if we were behind) and stop alongside
      this.state = circuit ? 'pit' : 'return';
      this.startWait = 0; // (the player is down: they come to them, no wait)
      this.ponder = null;
      this.coolV = 0; // (toggled back from a race: that ease-down is over, they come to you)
      // (measured in metres on the ground: the trail parameter is z, which under-reads on a diagonal)
      // The fallen rider is rarely where the board stopped: go to the rider, and never over them.
      const far = Math.hypot(sim.x - body.x, sim.z - body.z);
      const along = trailLength(playerTrail(body.x, body.z, _p).s, _b.s);
      const dir = along > 0 ? -1 : 1;
      aimS = trailAhead(_b.s, dir * 4);
      const stand = circuit ? 0.8 : this.stand;
      want = far > stand && Math.abs(along) > 1.5 ? Math.min(V_RETURN, 0.8 + (far - stand) * 0.8) : 0;
      // (coming back through a boulder garden or down a split's path, turning round among the boulders: under physics.js
      // CRASH_ROCK 2.4 m/s, so a brush with one bounces, never throws. At V_RETURN one went down, cause 'rock')
      const sz = slowZone(_b.s, 4);
      if (sz && sz.kind !== 'ford') want = Math.min(want, V_RETURN_SLOW);
    } else {
      // (single file where the tread is narrow: closer at speed brings the two leads within 1.1 m of each other, so
      // they rode abreast, and in a boulder garden's corridor `separate` pushed one sideways into a boulder)
      const single = slowZone(_b.s, 20) || brushZone(_b.s, 20) || deckHold(_b.s) > 0;
      const narrow = this.index > 0 && single;
      const near = this.close;
      const lead = Math.max(leadAt(this.lead, near), narrow ? leadAt(LEAD0, near) + FILE_GAP * this.index : 0); // (single file: one FILE_GAP behind the one before)
      const err = gap - lead; // > 0: further ahead than we mean to be
      if (gap >= 1) this.behindT = 0;
      if (gap >= CHASE_DONE) this.mustChase = this.left = false;
      else if (gap < -(this.follow + LEFT_BEHIND) && this.yieldT <= 0) this.left = true;
      // Now and then a friend just eases off, a few metres, so you can get in front for a while ("the
      // other riders should just slow a bit here and there to let me get in front"): it is the follow
      // behaviour below, started on purpose while still ahead.
      // (never in single file: a brush run, a slow area, a long deck. There the player could not get by anyway, and
      // easing off in a brush run's bend, a friend ran out into the bushes)
      if (single || race > 0) this.yieldT = 0; // (nor in a race)
      if (this.yieldT > 0) this.yieldT -= dt;
      else if (this.state === 'lead' && pv > 4 && gap > 1 && gap < 25 && !this.ponder && !single && !(race > 0)) {
        this.yieldIn -= dt;
        if (this.yieldIn <= 0) {
          this.yieldIn = this._yieldEvery();
          this.yieldT = YIELD_TIME[0] + this.rng() * (YIELD_TIME[1] - YIELD_TIME[0]);
        }
      }
      this.state = gap >= 1 && this.yieldT <= 0 ? 'lead' : this.mustChase || this.left ? 'chase' : 'follow';
      if (this.state !== 'lead' || race > 0) this.easing = this.waiting = this.oblivious = false; // (racing: nobody is waited for)
      // far ahead of a slower player: pull over and wait; a little ahead: realise it and ease off
      const own = this.pace();
      if (this.state === 'lead' && !(race > 0)) {
        if (this.waiting) {
          if (gap < WAIT_UNTIL) this.waiting = false;
        } else if (gap > this.waitGap && pv < own - 1) {
          this.waiting = true;
          this.waitGap = this._pick(WAIT_GAP);
        }
        if (this.easing) {
          if (gap < EASE_UNTIL || pv >= own) this.easing = false;
        } else if (!this.waiting && !this.oblivious && gap > this.easeGap && pv < own - 0.5) {
          if (this.rng() < P_OBLIVIOUS) this.oblivious = true;
          else this.easing = true;
          this.easeGap = this._pick(EASE_GAP);
        }
        if (this.oblivious && (gap < EASE_UNTIL || pv >= own)) this.oblivious = false;
        if (this.waiting && !brushZone(_b.s) && !slowZone(_b.s, 30) && dryAhead(_b.s)) {
          // (not in a brush run: there is nowhere to pull over, so ride on out of it first; nor where
          // it would roll to a stop on a bridge, out at the side over the river: past it first)
          this.state = 'wait';
          this.waitedAt = this.age;
        }
      }
      const aim = trailAim(_b.s, sim.v);
      aimS = trailAhead(_b.s, aim);
      cut = aimOffset(_b.s, aimS, sim.v, aim);
      // its own pace unless the player is quicker (then keep station a little ahead); slowing for
      // them when it has got ahead; stopped when pulled over
      // (at speed it does not out-ride the player: its pace is capped toward theirs as `close` rises)
      want = Math.max(own + this.close * (Math.min(own, pv) - own), pv - err * 0.55);
      if (this.easing) want = Math.max(0.8, pv * 0.45);
      if (this.state === 'wait') want = 0;
      if (this.state === 'chase') want = Math.max(want, pv + V_CHASE);
      if (want > pv && gap > -this.follow - 4) {
        // coming up on the player (to pass, or just in front), faster than them only as fast as it holds its line: at
        // 21 mph round a bend a chasing friend ran 1.6 m wide beside them, and into the bushes in a brush run
        const k = Math.max(trailCurvature(_b.s), trailCurvature(aimS));
        let cap = k > 0 ? Math.sqrt(A_CATCH / k) : Infinity;
        if (brushStrength(_b.s) > 0) cap = Math.min(cap, pv + 0.5);
        want = Math.min(want, Math.max(pv + (brushStrength(_b.s) > 0 ? 0.5 : 1), cap)); // (never under a metre a second more: it still gets by)
      }
      if (this.state === 'follow') {
        // Passed, not left: keep station behind at their speed, and only once we have been there
        // a while (and they are really moving) edge forward. A buddy 5 m behind would otherwise
        // want +5 m/s: the surplus is capped.
        this.behindT += dt;
        const drifting = this.behindT > FOLLOW_GRACE && pv > 2;
        const e = drifting ? err : gap + this.follow; // metres ahead of where we mean to be
        const surge = drifting ? V_DRIFT : V_CATCH;
        want = pv + clamp(-e * 0.55, -3, surge);
        if (pv < 0.4 && gap > -this.follow - 1.5) want = 0; // they stopped: so do we
      } else if (pv < 0.4 && err > -1.5) want = 0; // a stopped player is waited for
      // Racing: none of the above. Its own pace, whatever the player does (see "race mode" at the top): `want` no longer
      // has the player's speed in it, so a friend ahead pulls away from a slower player and is caught by a faster one.
      if (race > 0) {
        // (an uncapped player's board, Skyline: RACE_PACE_OPEN, all out behind them, RACE_SETTLE. Not in single file, a split, a
        // boulder garden, a ford, a brush run or on a long deck: all out was measured there at RACE_PACE, and at 26 mph one went down
        // on a split's path)
        const open = (this.open = player.vCap == null && !single);
        // its own pace in front, RACE_CHASE behind, a burst toward V_RACE when a closing player gets within RACE_DEFEND
        if (gap > RACE_REARM || gap < -2) this.armed = true;
        if (this.burst > 0) this.burst -= dt;
        else if (this.burstRest > 0) this.burstRest -= dt;
        else if (this.armed && this.state === 'lead' && gap > 0 && gap < RACE_DEFEND && pv > Math.abs(sim.v) && race >= 1) {
          this.burst = RACE_BURST;
          this.burstRest = RACE_REST;
          this.armed = false;
        }
        const back = gap < 0 ? (open ? 1 : smoothstep(RACE_BACK[0], RACE_BACK[1], -gap)) : 0; // (left behind: see RACE_BACK)
        let fast = this.burst > 0 ? this._raceMax(_b.s, race) : gap < 0 ? RACE_CHASE + back * (Math.max(RACE_CHASE, this.topSpeed(_b.s, -gap)) - RACE_CHASE) : open ? Math.min(this.topSpeed(_b.s), this.racePace(true)) : Math.min(V_MAX, this.racePace());
        // (beside the player, coming by faster than them round a bend: only as fast as it holds its line, as friendly above)
        if (fast > pv && gap > -this.follow - 4 && gap < RACE_NEAR) {
          const k = Math.max(trailCurvature(_b.s), trailCurvature(aimS));
          if (k > 0) fast = Math.min(fast, Math.max(pv + RACE_PASS, Math.sqrt(A_CATCH_RACE / k)));
        }
        // (far out of sight in front it sits up: see RACE_AWAY)
        if (gap > RACE_AWAY[0]) fast += smoothstep(RACE_AWAY[0], RACE_AWAY[1], gap) * (Math.min(fast, pv) - fast);
        want = race >= 1 ? fast : want + race * (fast - want); // (exactly `fast` once eased in: nothing of the player's speed left, to the last bit)
      }
      // in a brush run there is no room to pass: a friend just ahead of a quicker player keeps ahead of them
      if (gap > 0 && gap < BRUSH_AHEAD && pv > want && brushStrength(trailAhead(_b.s, -gap)) + brushStrength(_b.s) > 0) want = pv + 0.5;
      // ... nor on a long bridge's deck: a friend ahead keeps ahead, one behind stays behind
      const deck = deckHold(_b.s) + deckHold(trailAhead(_b.s, -gap)) > 0;
      if (deck && gap > 0 && gap < BRUSH_AHEAD && pv > want) want = pv + 0.5;
      const held = !(player.crashed && racing); // (racing past a player who is down: nobody to wait behind, _avoid has the heap)
      if (held && deck && (this.state === 'follow' || this.state === 'chase') && gap > -this.follow - 1) want = Math.min(want, pv * 0.97); // (a chase waits for the far end)
      // (and nobody falls on it or just before it: deckHold, below)
      // ... nor in a boulder garden's slalom or down a split's plain path (slowplan.js): single file
      const bz = slowZone(_b.s, 10);
      if (bz && (bz.kind === 'boulders' || bz.kind === 'split') && gap > 0 && gap < BRUSH_AHEAD && pv > want) want = pv + 0.5;
      // ... and one coming up from behind (chasing, or drifting back to the front) does not squeeze past in there: it waits for the end
      if (held && gap < 0 && gap > -this.follow - 1 && this.state !== 'lead' && (bz || brushStrength(_b.s) + brushStrength(_p.s) > 0)) want = Math.min(want, pv * 0.97);
      // ... nor where there is no room beside the tread on its side (roomToPass): one behind waits for somewhere there
      // is, and one alongside gets clear quickly, not alongside, pushed out over the edge: on, if a nose ahead, else back
      if (held && gap < 1.5 && gap > -this.follow - 2 && pv > 1 && (want > pv || gap > -1.5) && !roomToPass(_b.s, Math.sign(this.side))) {
        if (gap > 0) want = Math.max(want, pv + 1.5);
        else want = Math.min(want, gap > -1.5 ? pv - 2 : pv * 0.97);
      }
      want = race > 0 ? clamp(Math.min(want, this._raceSpeed(_b.s, race, gap < 0 ? (this.open ? 1 : smoothstep(RACE_BACK[0], RACE_BACK[1], -gap)) : 0)), 0, this.burst > 0 ? this._raceMax(_b.s, race) : gap < 0 ? this.topSpeed(_b.s, single ? 0 : -gap) : this.open ? this.topSpeed(_b.s) : V_MAX) : clamp(Math.min(want, trailSpeed(_b.s), this.state === 'chase' || (want > V_MAX && !single) ? this._chaseSpeed(_b.s) : Infinity), 0, this.topSpeed(_b.s, single ? 0 : -gap)); // slow for the hairpins ahead (single file: no V_FAR in a brush run, a slow area, on a deck)
      // (racing a Skyline player, in a brush run just ahead of them: kept ahead as friendly is, up to trailSpeed, not held back by
      // the race's bend laws: held to raceBend there, a friend was caught and shoved into the bushes by the player riding by)
      if (race > 0 && player.vCap == null && gap > 0 && gap < BRUSH_AHEAD && pv > want && brushStrength(trailAhead(_b.s, -gap)) + brushStrength(_b.s) > 0) want = Math.max(want, Math.min(pv + 0.5, trailSpeed(_b.s)));
      want = this._ponder(dt, gap, pv, want); // ... and stop to look at a steep drop
      // toggled back to friendly from a race: the target falls no faster than RACE_COOL (from flat out, way ahead, friendly
      // pulls over to wait: without this it stood on the brake), never over what the trail allows here (trailSpeed)
      // (only well clear in front of the player, and only ever softening a brake: never faster than it is going; next to the
      // player every friendly rule, the single file ones and a stopped player, has its way at once)
      if (this.mode !== 'race' && gap > RACE_NEAR && (this.race > 0 || this.coolV > 0)) {
        this.coolV = this.race > 0 ? Math.max(Math.abs(sim.v), this.coolV - RACE_COOL * dt) : Math.max(0, this.coolV - RACE_COOL * dt);
        if (this.race === 0 && this.coolV <= want) this.coolV = 0;
        else want = Math.max(want, Math.min(this.coolV, Math.abs(sim.v), trailSpeed(_b.s)));
      } else this.coolV = 0;
      // the start from a stop (START_DELAY_MAX): at rest until its own delay is up, counted from the player's pulling away; a taunt ends it at once
      if (this.startWait > 0) {
        // (a respawn's wait, friends.restart: a friend that came back to the fallen player stands where it pulled up, on the
        // tread in front of them, often facing back. Held there up to 5 s it was ridden into: one not at its own edge
        // (PONDER_SIDE, where place() stands a waiting friend) and not behind the player sets off at once)
        if (this.mode === 'race' || race > 0 || (gap > -1 && Math.abs(_b.d) < PONDER_SIDE - 0.2)) this.startWait = 0;
        else {
          if (pv > 0.5) this.startGo = true;
          if (this.startGo) this.startWait = Math.max(0, this.startWait - dt);
          if (this.startWait > 0) want = 0;
        }
      }
    }
    // steer at the aim point, keeping to our side of the tread
    const dx = trailDX(aimS);
    const inv = 1 / Math.sqrt(1 + dx * dx);
    // (in a hairpin they close in on the centre line: the tread is narrow and the bend is tight)
    let side = this.state === 'wait' ? Math.sign(this.side) * WAIT_SIDE : (sideAt(this.side, Math.max(this.close, race)) + 0.2 * Math.sin(aimS / 7 + this.phase)) * (1 - 0.7 * smoothstep(1 / 22, 1 / 9, Math.max(trailCurvature(_b.s), trailCurvature(aimS))));
    // racing, just in front of a player who is closing: toward their line, to make them work for it (never across to their
    // edge: RACE_BLOCK_MAX leaves the other half of the tread; riders are solid, so it is a door closing, not a wall)
    const blockTo = race > 0 && this.state === 'lead' && gap > RACE_BLOCK_GAP[0] && gap < RACE_BLOCK_GAP[1] && pv > Math.abs(sim.v) + 0.3 ? 1 : 0;
    if (this.block !== blockTo) this.block += clamp(blockTo - this.block, -dt * 1.5, dt * 1.5);
    if (this.block > 0) {
      const to = clamp(_p.d, -RACE_BLOCK_MAX, RACE_BLOCK_MAX);
      side += clamp(to - side, -RACE_BLOCK, RACE_BLOCK) * this.block * race;
    }
    // pulling up at a steep drop: over to our own edge of the tread, out of the player's way
    if (this.ponder && this.ponder.phase !== 'go') side += (Math.sign(this.side) * PONDER_SIDE - side) * this.ponder.aside;
    // a skills feature on the tread: round it, beside the timber (either way along the trail)
    const sk = this.state !== 'wait' && (skillNear(_b.s) || skillNear(aimS));
    if (sk) {
      const along = Math.min(Math.abs(trailLength(sk.s, _b.s)), Math.abs(trailLength(sk.s, aimS)));
      const k = 1 - smoothstep(sk.L / 2 + SKIRT_FROM[0], sk.L / 2 + SKIRT_FROM[1], along);
      const sg = Math.sign(this.side);
      if (k > 0) side += (sg * Math.max(sg * side, sk.hw + sk.dev + SKIRT) - side) * k;
    }
    // a boulder an editor section stands in the tread (land.js "Sections"): round it, on whichever side is nearer and has the room
    const rk = this.state !== 'wait' && (sectionRockNear(_b.s) || sectionRockNear(aimS));
    if (rk && side > rk.lo && side < rk.hi) {
      const k = 1 - smoothstep(5, 12, Math.min(Math.abs(trailLength(rk.s, _b.s)), Math.abs(trailLength(rk.s, aimS))));
      const left = rk.lo < -1.3 || (rk.hi <= 1.3 && rk.hi - side < side - rk.lo); // (+x is the rider's left: over the top side unless that is off the tread's shoulder)
      if (k > 0) side += ((left ? rk.hi : rk.lo) - side) * k;
    }
    // a brush run (world/brushplan.js): single file down the middle of the tread, never out into the bushes
    // (the side only: `cut` is what keeps the board from cutting the inside of a bend, so it stays)
    const br = Math.max(brushStrength(_b.s), brushStrength(aimS));
    if (br > 0) side += (clamp(side, -BRUSH_LANE, BRUSH_LANE) - side) * br;
    // ... and so on a long bridge's deck
    const dk = Math.max(deckHold(_b.s), deckHold(aimS));
    if (dk > 0) side += (clamp(side, -BRUSH_LANE, BRUSH_LANE) - side) * dk;
    // (racing: and over a short bridge, which a friend flat out would otherwise cross at its own edge)
    // (and chasing, friendly: it rides faster than the player then, up to topSpeed; at 23 mph one went off a bridge's side)
    const hard = Math.max(race, this.state === 'chase' || want > V_MAX ? 1 : 0); // (... or leading over V_MAX: the same care)
    const sp = hard > 0 ? hard * Math.max(spanHold(_b.s), spanHold(aimS)) : 0;
    if (sp > 0) side += (clamp(side, -SPAN_LANE, SPAN_LANE) - side) * sp;
    // a boulder garden or a trail split (world/slowplan.js): the corridor, or our own path of the split
    const lw = this.state !== 'wait' ? laneWeight(Math.min(_b.s, aimS)) : null;
    const lw2 = lw ? laneWeight(Math.max(_b.s, aimS)) : null;
    if (lw && (lw.k > 0 || lw2.k > 0)) {
      const zl = lw.k >= lw2.k ? lw.z : lw2.z;
      const k = Math.max(lw.k, lw2.k);
      const pick = zl.kind === 'split' ? splitPick(zl) : 1;
      side += (laneOffset(_b.s, aimS, sim.v, trailLength(_b.s, aimS), pick) - side) * k;
    }
    // never into a sign's panel (land.js signLane: pulled over at a steep drop, a friend's own edge is where the signs stand)
    // (from 6 m behind to 16 m ahead: a board takes a few metres to move across, and one aiming far ahead
    // round a bend cuts toward its inside, so where the board itself drifts out toward a panel it is steered in)
    // someone down on the trail ahead (pileup.js): round them, slowly, if we saw them in time
    // (racing, round someone down at speed only out on the open tread: in a brush run, on a deck, down a boulder garden's
    // corridor or a split's path, steering round the heap at 22 mph put a racing friend into the boulders: there it creeps)
    const av = this._avoid(side, want, this.race > 0 && br === 0 && dk === 0 && sp === 0 && !(lw && (lw.k > 0 || lw2.k > 0)));
    side = av.side;
    want = av.want;
    // riders collide (pileup.js collide): never into anyone who is up, ahead in our line: out of it where we are free to
    // pick our side, else held to their speed
    if (this.collide) {
      const free = br === 0 && dk === 0 && sp === 0 && !(lw && (lw.k > 0 || lw2.k > 0)) && !sk && !(this.ponder && this.ponder.phase !== 'go') && this.state !== 'wait';
      const nr = this._noRam(player, side, want, cut * (1 - sp), free, _b.s);
      side = nr.side;
      want = nr.want;
    }
    let lat = side + cut * (1 - sp); // (and aimed at the line itself: flat out, aimOffset puts the aim 0.8 m outward of it)
    const sg = Math.sign(_b.d) || Math.sign(lat);
    const near = sg ? Math.min(signLane(_b.s, sg), signLane(_b.s + 5, sg)) : Infinity;
    const room = sg ? Math.min(near, signLane(_b.s + 10, sg), signLane(aimS, sg)) : Infinity;
    // (pulling over to wait by a sign: on its near side, at the tread's edge, not out at WAIT_SIDE through it)
    if (room < Infinity && (this.state !== 'wait' || sg * _b.d < room + SIGN_DRIFT)) {
      if (sg * lat > room) lat = sg * Math.max(0, room);
      const over = sg * _b.d - (near - SIGN_DRIFT);
      if (over > 0) lat -= sg * SIGN_STEER * over;
    }
    const ax = trailX(aimS) + inv * lat;
    const az = aimS - dx * inv * lat;
    const yawErr = wrapAngle(Math.atan2(ax - sim.x, az - sim.z) - sim.yaw);
    // waiting, but facing back down the trail (they came to help): roll round to face the way on
    if (want === 0 && this.state !== 'return' && this.state !== 'pit' && Math.abs(yawErr) > 0.5) want = V_TURN;
    inp.steer = want > 0.05 || Math.abs(sim.v) > 0.3 ? steerToward(yawErr) : 0;
    // turning round is done slowly, and never carried into the water beside the trail
    want = Math.max(Math.min(want, V_TURN), want * clamp(1.35 - Math.abs(yawErr), 0.12, 1));
    // (on a long bridge's deck there are 2 m between the rails: a turn round there is tighter, and slower)
    if (dk > 0 && Math.abs(yawErr) > 0.4) want = Math.min(want, V_DECK_TURN);
    if (Math.abs(_b.d) > 1.4 && !fordNear(_b.s, 6) && waterAt(sim.x + Math.sin(sim.yaw) * 1.5, sim.z + Math.cos(sim.yaw) * 1.5) < 0.6) want = 0; // (a ford is crossed through the water)
    this._drive(dt, want);

    // everybody comes off sometimes
    if (this.state !== 'return' && this.state !== 'pit' && !this.ponder && sim.grounded && sim.v > 4.5) {
      this.nextFall -= dt;
      if (this.nextFall <= 0 && this._fallFair(dt, gap, pv)) {
        this.nextFall = this._fallIn();
        if (waterAt(sim.x, sim.z) > 8 && !slowZone(_b.s, 30) && !deckHold(_b.s)) sim.crash(this.rng() < 0.5 ? 'nosedive' : 'rock'); // (not in a boulder garden or a split: a fall there is not for a friend)
      }
    }
  }

  /**
   * Steep drops. A friend who is leading (the player is behind and coming) does not just ride
   * off one: from PONDER_SEARCH back it gets a little further ahead, pulls up PONDER_HOLD short
   * of the lip at its own edge of the tread, and stands there (state 'ponder', phase 'wait').
   * One who arrives to find a friend already standing queues PONDER_QUEUE behind. Then:
   *   * the player rides past and over the lip: they follow, the first after PONDER_AFTER[0] s,
   *     the second after PONDER_AFTER[1] (why = 'after');
   *   * nobody goes: after PONDER_TIME s at the front (about twice that for one in P_BAIL who
   *     has lost their nerve) it rolls in alone at V_ROLL and waits at the bottom as it would
   *     anywhere (why = 'alone'); the one behind moves up and does the same;
   *   * the player pulls up beside them: nothing changes, everybody stands and looks at it.
   * A friend who is behind the player, chasing, or coming back to them never stops: it rolls
   * the drop at V_ROLL like the autopilot (physics.js steepSpeed). No planned falls and no
   * easing off while any of this is going on. Racing, none of it (not even a roll in already begun):
   * it rides the drop at RACE_ROLL (raceSlowSpeed). Returns the speed to ride at.
   */
  _ponder(dt, gap, pv, want) {
    let p = this.ponder;
    const d = this.thinks ? steepAhead(_b.s, PONDER_SEARCH) : null;
    if (!d || (p && p.drop !== d)) p = this.ponder = null;
    // taunted while pulling up to a lip, standing at one or rolling in: racing, nobody stops or holds back for a drop (the owner,
    // 2026-12-05: "Also, when we are in Race mode no one should stop for the steeps or anything.  It is all out.")
    if (p && this.race > 0) p = this.ponder = null;
    if (!d) return want;
    const toLip = _b.s <= d.s ? trailLength(_b.s, d.s) : -trailLength(d.s, _b.s);
    if (!p) {
      // only one who is out in front of a rider who is coming, and still short of the lip
      // (and not in a race: all out, see _raceSpeed)
      if (!(this.state === 'lead' && gap > 0 && toLip > PONDER_HOLD + 4) || this.race > 0) return want;
      const r = this.prng;
      if (this.skipped !== d) {
        this.skipped = d; // one roll per drop per friend: stop, or roll straight in
        this.skips = r() < this.skipOdds;
      }
      if (this.skips) return want;
      p = this.ponder = { drop: d, phase: 'approach', t: 0, front: 0, after: 0, aside: 0, straight: 0, second: false, why: '', bail: r() < P_BAIL, wait: PONDER_TIME[0] + r() * (PONDER_TIME[1] - PONDER_TIME[0]) };
      if (p.bail) p.wait *= 1.8;
    }
    // (one that has pulled over to wait for a slow player, far behind, stays pulled over: `wait` wins until they arrive)
    if (this.waiting && p.phase === 'approach') return want;
    this.state = 'ponder';
    if (p.phase === 'go') {
      if (toLip < -(d.len + 5)) this.ponder = null; // down and clear of the landing: an ordinary friend again
      const roll = d.kind === 'hill' ? V_HILL : V_ROLL; // (a grand hill is ridden, not rolled: land.js)
      return Math.max(Math.min(want, roll + 1), roll);
    }
    // a friend already thinking about it, further on than us: queue behind
    // (more than two friends: one PONDER_QUEUE behind each that is already there in front of us)
    let ahead = 0;
    for (const m of this.mates) if (m.ponder && m.ponder.drop === d && m.ponder.phase !== 'go' && m.s > _b.s) ahead++;
    const queued = ahead > 0;
    const toStop = toLip - PONDER_HOLD - ahead * PONDER_QUEUE;
    p.aside = 1 - smoothstep(4, 22, toStop);
    const playerPast = _p.s > d.s;
    if (p.phase === 'approach') {
      // the player came by before we had even stopped: no scene, just follow them down
      if (gap < 0) {
        this.ponder = null;
        this.state = 'follow';
        return want;
      }
      // (on the straights only: faster through a bend, or out of one, runs wide)
      p.straight = trailCurvature(_b.s) < 1 / 18 ? p.straight + dt : 0;
      if (pv > 1 && p.straight > 1) want = Math.max(want, Math.min(V_MAX, trailSpeed(_b.s), pv + clamp((this.lead + PONDER_AHEAD - gap) * 0.55, 0, PONDER_BOOST)));
      want = Math.min(want, Math.sqrt(2 * PONDER_BRAKE * Math.max(0, toStop - 0.25)));
      if (toStop < 0.6 && Math.abs(this.sim.v) < 0.5) p.phase = 'wait';
      return want;
    }
    // standing there. (Creep up if the one in front has gone.)
    // (the clock runs only once the player is near enough to see it: a friend with a pace of its own
    // may be standing here long before a slow player comes round the bend, and waits for them)
    if (gap < PONDER_SEEN || playerPast) p.t += dt;
    if (!queued && toStop < 1) p.front += dt;
    if (queued) p.second = true; // (it stays the second to go after the one in front has gone)
    if (ahead > (p.rank || 0)) p.rank = ahead; // (third, fourth ... in the queue: each follows PONDER_STAGGER later)
    if (playerPast) {
      p.after += dt;
      if (p.after > PONDER_AFTER[p.second ? 1 : 0] + PONDER_STAGGER * Math.max(0, (p.rank || 0) - 1)) p.why = 'after';
    } else if (!queued && p.front > PONDER_FRONT && p.t > p.wait) p.why = 'alone';
    if (p.why) {
      p.phase = 'go';
      return d.kind === 'hill' ? V_HILL : V_ROLL;
    }
    return toStop > 0.5 ? Math.min(1.6, Math.sqrt(2 * PONDER_BRAKE * (toStop - 0.25))) : 0;
  }

  /**
   * A planned fall (FALL_EVERY) only where the player has time to see it (pile-ups, docs/features/pileups.md): at 20 mph a
   * friend leads by 4 to 5 m, and one that fell there was ridden into 0.6 s later, under anyone's reaction time. So while
   * the player is behind and would reach this spot in under FALL_CLEAR s at their speed, a due fall waits (nextFall
   * stays due). After FALL_DEFER s of waiting it goes as soon as the player is FALL_CLEAR_MIN s away, never nearer.
   * Only the scripted falls: a friend's other falls (and every pile-up) are as before.
   */
  _fallFair(dt, gap, pv) {
    const reach = gap > -1 ? Math.max(0, gap) / Math.max(pv, 0.1) : Infinity; // s until the player is here (not behind us: never)
    this.fallWait += dt;
    if (reach < FALL_CLEAR && (this.fallWait < FALL_DEFER || reach < FALL_CLEAR_MIN)) return false;
    this.fallWait = 0;
    return true;
  }

  /**
   * Steer round and slow past anyone down ahead (this.hazards: points with a radius, the board's and the body's, of
   * riders other than us). Returns { side, want }: the side offset to ride at (m off the centre line, + to the
   * trail's +x) and the speed to ride at. A fallen rider not seen in time (REACT_T, P_MISS) changes nothing.
   */
  _avoid(side, want, open = false) {
    const sim = this.sim;
    const out = { side, want };
    // forget the ones who are up again
    for (const who of this.seen.keys()) if (!this.hazards.some((h) => h.who === who)) this.seen.delete(who);
    if (!this.hazards.length) return out;
    const sp = Math.abs(sim.v);
    const yaw = sim.moveYaw ?? sim.yaw;
    const sg = sim.v < 0 ? -1 : 1;
    const fx = Math.sin(yaw) * sg;
    const fz = Math.cos(yaw) * sg;
    // (coming back to a fallen player: `return` slows by itself and stops short, and never misses them by not looking; but
    // one following right behind when they went down may still be too close to stop)
    const coming = this.state === 'return' || this.state === 'pit';
    let lo = -Infinity; // the side must be at least this ...
    let hi = Infinity; // ... and at most this (round every shape on its far side)
    let right = -Infinity; // (racing: round the lot of them, past every shape's right edge ...
    let left = Infinity; // ... or every shape's left)
    for (const h of this.hazards) {
      const dx = h.x - sim.x;
      const dz = h.z - sim.z;
      const ahead = dx * fx + dz * fz;
      const dist = Math.hypot(dx, dz);
      if (dist > AVOID_LOOK || ahead < -1) continue;
      if (!this.seen.has(h.who)) this.seen.set(h.who, dist > Math.max(REACT_MIN, sp * REACT_T) && (coming || this.pileRng() >= P_MISS));
      if (!this.seen.get(h.who)) continue;
      if (ahead < AVOID_SLOW && dist < AVOID_SLOW && !open) out.want = Math.min(out.want, V_PAST); // (racing on the open tread: round them at speed, no creeping)
      if (coming) continue;
      const q = nearestTrail(h.x, h.z, _hz);
      const clear = h.r + RIDER_R + PASS_CLEAR;
      // (racing round them, but our board not out past them yet that close: it creeps after all. A heap dead centre seen
      // 22 m out at 22 mph, the board got only half way across and rode in)
      if (open && ahead < AVOID_SLOW && dist < AVOID_SLOW && Math.abs(nearestTrail(sim.x, sim.z, _mineQ).d - q.d) < clear - PASS_CLEAR) out.want = Math.min(out.want, V_PAST);
      right = Math.max(right, q.d + clear);
      left = Math.min(left, q.d - clear);
      // pass on the side of the line away from them (by the board's own side of the tread when they lie dead centre)
      if (q.d > 0 || (q.d === 0 && this.side < 0)) hi = Math.min(hi, q.d - clear);
      else lo = Math.max(lo, q.d + clear);
    }
    if (lo > -Infinity || hi < Infinity) {
      // both limits at once (one shape each side of the line): squeeze between if there is room, else keep the side and creep
      if (lo <= hi) out.side = clamp(side, lo, hi);
      else if (open) out.side = Math.abs(side - right) <= Math.abs(side - left) ? right : left; // racing: round the whole heap by its nearer end at speed, no creeping
      else out.want = Math.min(out.want, V_PAST);
    }
    return out;
  }

  /**
   * Riders collide (pileup.js collide; off, never called): for anyone up ahead of us within NORAM_LOOK, in our line
   * (NORAM_LANE, NORAM_PER_V more per m/s closing: where we are, or where we are steering to, `side` plus the bend's `cut`), out of it to NORAM_OUT on the
   * side we are already on when `free` and there is room (roomToPass); and while still in it, `want` capped so we could stop
   * at NORAM_BRAKE in the room to NORAM_GAP and REACT_T of our speed short of them plus the room they would need to stop (at
   * NORAM_BRAKE, or as hard as they are braking now), plus NORAM_SOFT. Returns { side, want }.
   */
  _noRam(player, side, want, cut, free, s) {
    const sim = this.sim;
    const out = { side, want };
    const yaw = sim.moveYaw ?? sim.yaw;
    const sg = sim.v < 0 ? -1 : 1;
    const fx = Math.sin(yaw) * sg;
    const fz = Math.cos(yaw) * sg;
    const near = this._near;
    near.length = 0;
    const look = (o) => {
      if (!o || o === sim || o.crashed) return;
      const dx = o.x - sim.x;
      const dz = o.z - sim.z;
      const ahead = dx * fx + dz * fz;
      if (ahead < NORAM_BESIDE || ahead > NORAM_LOOK) return; // (beside us: passing, not riding into them; held there, separate pushes us out over the edge)
      const oy = o.moveYaw ?? o.yaw;
      // (their side of the line; their speed our way; how hard they are braking)
      near.push({ d: nearestTrail(o.x, o.z, _hz).d, ahead, vo: (Math.sin(oy) * fx + Math.cos(oy) * fz) * o.v, dec: Math.max(0, -(o.accel || 0) * Math.sign(o.v)) });
    };
    look(player);
    for (const m of this.mates) look(m.sim);
    if (free && this.race === 0) this._makeRoom(player, out, cut, s, fx, fz);
    if (!near.length) return out;
    const myD = nearestTrail(sim.x, sim.z, _hz).d; // (our own side of the line now: in a bend the board cuts inside of its aim)
    const myV = Math.abs(sim.v);
    const clear = (sd) => near.every((n) => Math.abs(sd + cut - n.d) >= NORAM_LANE);
    if (free && !clear(side)) {
      // the nearest side clear of everyone ahead: NORAM_OUT either side of each of them, on the tread, with room beside it
      let best = side;
      let bestD = Infinity;
      for (const n of near)
        for (const to of [-1, 1]) {
          const c = n.d + to * NORAM_OUT;
          if (Math.abs(c) > NORAM_EDGE || Math.abs(c - side) >= bestD || !clear(c)) continue;
          if (Math.abs(c) > 0.6 && !roomToPass(s, Math.sign(c))) continue;
          best = c;
          bestD = Math.abs(c - side);
        }
      out.side = best;
    }
    for (const n of near) {
      // in their line: where we are (along our way, or across the trail) or where we are steering, with more room the faster we close
      const lane = NORAM_LANE + NORAM_PER_V * Math.max(0, myV - n.vo);
      // (across the trail, not across our way: in a bend that swings from side to side, and held back by it a friend
      // lingered beside the player and separate pushed it out over the tread's edge)
      if (Math.min(Math.abs(myD - n.d), Math.abs(out.side + cut - n.d)) >= lane) continue; // (out of it: on past)
      // able to stop in the room there is plus the room they need to stop in, braking as hard as they are now (a player
      // pulling up hard in front of a friend chasing at 20 mph: it rode into them at 11 mph)
      // (and REACT_T of our speed further back: close enough behind that, a fall of theirs is too late to see, _avoid)
      const vo = Math.max(0, n.vo);
      const room = Math.max(0, n.ahead - NORAM_GAP - REACT_T * myV);
      const cap = NORAM_SOFT * clamp(room / 2, 0, 1) + Math.sqrt(2 * NORAM_BRAKE * room + (vo * vo * NORAM_BRAKE) / Math.max(NORAM_BRAKE, n.dec));
      if (cap < out.want) out.want = Math.max(0, cap);
    }
    return out;
  }

  /**
   * Riders collide, friendly (_noRam): the player coming up behind us (closing by NORAM_CLOSING, from NORAM_BEHIND m back) or
   * level with us (within NORAM_LEVEL m): `out.side` moved to NORAM_OUT from their line on our own side of it, no further
   * than NORAM_EDGE off the centre line, and past 0.6 m only where there is room beside the tread (roomToPass). Never across
   * their line: a player who steers into us still meets us.
   */
  _makeRoom(player, out, cut, s, fx, fz) {
    if (player.crashed) return;
    const ahead = (player.x - this.sim.x) * fx + (player.z - this.sim.z) * fz; // (negative: behind us)
    if (ahead > NORAM_LEVEL || ahead < -NORAM_BEHIND) return;
    if (ahead < -NORAM_LEVEL && Math.abs(player.v) < Math.abs(this.sim.v) + NORAM_CLOSING) return;
    const myD = nearestTrail(this.sim.x, this.sim.z, _hz).d; // (where our board is now)
    const pd = nearestTrail(player.x, player.z, _hz).d;
    const mine = out.side + cut;
    // our side of their line: the one our board is on (a friend pushed or put on the far side stays there: steering for its
    // own side it crossed the player's nose), else the one we are steering for
    const sg = Math.sign(myD - pd) || Math.sign(mine - pd) || Math.sign(this.side) || 1;
    let to = clamp(pd + sg * NORAM_OUT, -NORAM_EDGE, NORAM_EDGE);
    if (Math.abs(to) > 0.6 && !roomToPass(s, Math.sign(to))) to = Math.sign(to) * 0.6;
    // (and, while they are level, never in toward their line from where our board is now)
    if (ahead > -NORAM_LEVEL) to = pd + sg * Math.max(sg * (to - pd), Math.min(NORAM_OUT, sg * (myD - pd)));
    // easing off to let them by (a yield: `follow` while still in front) only once out of their line: braking in front of
    // a player 2.5 m behind, it was ridden into at 20 mph. Till then it holds its speed (never faster for it)
    if (ahead < -NORAM_HOLD && this.state === 'follow' && !this.hazards.length && sg * (myD - pd) < NORAM_OUT - 0.1) out.want = Math.max(out.want, Math.min(Math.abs(player.v), Math.abs(this.sim.v)));
    if (sg * (mine - pd) >= NORAM_OUT || sg * (to - pd) <= 0) return; // (clear of them already; or no room on our side of them at all: as we were)
    out.side = to - cut;
  }

  /** Racing (`race` > 0): trailSpeed with the bends at RACE_CORNER, a bermed one RACE_BERM faster; of the slow places only raceSlowSpeed (all out). */
  _raceSpeed(s, race, back = 0) {
    // (`back` 0..1, left behind the player by RACE_BACK: the bends as fast as they go, no longer RACE_CORNER of it)
    const bend = Math.min(bendSpeed(s), raceBend(s)) * (1 - race * (1 - RACE_CORNER) * (1 - back)) * (1 + race * RACE_BERM * Math.min(1.4, Math.abs(bermStrength(s))));
    spanHold(s);
    return Math.min(bend, _span.v, raceSlowSpeed(s));
  }
  /** Chasing, friendly: a racing friend's care with the bends ahead (raceBend, at RACE_GRIP) and a short bridge (V_SPAN), without RACE_CORNER. */
  _chaseSpeed(s) {
    spanHold(s);
    return Math.min(raceBend(s), _span.v);
  }
  /** A friend's ceiling at trail parameter s: NOSE_MARGIN under the nosedive speed here and up the climb ahead, V_MAX at the least, V_TOP at the most. */
  topSpeed(s, behind = 0) {
    const top = clamp(Math.min(this.sim.noseV, noseSpeed(climbAhead(s))) - NOSE_MARGIN, V_MAX, V_TOP);
    return top + smoothstep(FAR_BACK[0], FAR_BACK[1], behind) * (V_FAR - top); // (left far behind: see V_FAR)
  }
  /** Racing: the ceiling, from V_MAX toward V_RACE, never within NOSE_MARGIN of the nosedive speed here or up the climb ahead. */
  _raceMax(s, race) {
    const nose = Math.min(this.sim.noseV, noseSpeed(climbAhead(s))) - NOSE_MARGIN;
    return V_MAX + race * (clamp(nose, V_MAX, V_RACE) - V_MAX);
  }

  /** The tutorial's field: where this friend wants to be, beside the player ({ x, z } in _f, and the way they face, fx fz). */
  _fieldSpot(player, body) {
    const down = player.crashed;
    const yaw = player.travelSign < 0 ? player.moveYaw + Math.PI : player.moveYaw;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    // beside them on their right (board +X is (cos, -sin): FIELD_SIDE < 0), a little ahead (racing: well ahead); a fallen one, stood by
    const ahead = down ? 0 : FIELD_AHEAD + this.race * (FIELD_RACE - FIELD_AHEAD);
    const side = Math.sign(FIELD_SIDE) * (down ? this.stand : Math.abs(FIELD_SIDE)); // (her own side, down or up: never across the body)
    const at = down ? body : player;
    _f.x = at.x + fx * ahead + fz * side;
    _f.z = at.z + fz * ahead - fx * side;
    // never on a lesson rock (nor, in the playground, on its rocks, poles, sign posts or timber): stepped out from it
    for (const r of this.field.avoid || (this.field.avoid = fieldAvoid(this.field))) {
      const dx = _f.x - r.x;
      const dz = _f.z - r.z;
      const d = Math.hypot(dx, dz);
      if (d < r.r) {
        const k = (r.r - d) / (d || 1);
        _f.x += (d ? dx : 1) * k;
        _f.z += d ? dz * k : 0;
      }
    }
    _f.fx = fx;
    _f.fz = fz;
    return _f;
  }
  _fieldPlace(player) {
    const t = this._fieldSpot(player, player);
    _fa.x = t.x - t.fx * FIELD_AHEAD; // (stood level with the player, facing as they do)
    _fa.z = t.z - t.fz * FIELD_AHEAD;
    _fa.yaw = Math.atan2(t.fx, t.fz);
    this.sim.reset(_fa.z, _fa);
    this.state = 'lead';
    this.mustChase = this.left = this.easing = this.oblivious = this.waiting = false;
    this.behindT = 0;
    this.gap = 0;
    this.ponder = null;
    if (this.onUp) this.onUp();
  }
  /** One step on the tutorial's field: ride to the spot beside the player, at their pace, and stop there when they stop. */
  _fieldStep(dt, player, body) {
    const sim = this.sim;
    const inp = this.input;
    this.age += dt;
    this.ponder = null;
    const raceTo = this.mode === 'race' && !this.raceHold && !player.crashed ? 1 : 0;
    if (this.race !== raceTo) this.race = raceTo > this.race ? Math.min(1, this.race + dt * RACE_RATE[0]) : Math.max(0, this.race - dt * RACE_RATE[1]);
    const t = this._fieldSpot(player, body);
    const ex = t.x - sim.x;
    const ez = t.z - sim.z;
    const far = Math.hypot(ex, ez);
    const along = ex * t.fx + ez * t.fz; // m the spot is ahead of us, the way the player goes
    this.gap = (sim.x - player.x) * t.fx + (sim.z - player.z) * t.fz; // m ahead of the player (negative: behind), as on the trail
    this.s = sim.z;
    this.state = along > 1 ? 'follow' : 'lead';
    const pv = player.crashed ? 0 : Math.abs(player.v);
    // the pace: the player's, plus what closes the gap to the spot (none past it), stopping there when they stop
    let want = clamp(pv + FIELD_CATCH * along, 0, V_MAX);
    // (the player stopped: near enough, she pulls up where she is, or creeps up to her spot if it is still ahead; far off, she rides back)
    if (pv < 0.5) want = far < FIELD_NEAR ? (along > FIELD_STOP ? Math.min(V_RETURN, FIELD_CATCH * along) : 0) : Math.min(V_RETURN, FIELD_CATCH * far);
    // steer at a point ahead of the spot, so she comes alongside and rides parallel; far off, at the spot itself
    const look = far > 12 ? 0 : Math.max(3, pv * 0.8);
    const err = wrapAngle(Math.atan2(t.x + t.fx * look - sim.x, t.z + t.fz * look - sim.z) - sim.yaw);
    inp.steer = want === 0 && sim.v < 0.5 ? 0 : steerToward(err);
    inp.jump = false;
    // (pointed well away from where she must go: go slowly, and turn)
    if (Math.abs(err) > 1.2) want = Math.min(want, FIELD_TURN_V);
    this._drive(dt, want);
  }

  /** Lean for a target speed, and step. */
  _drive(dt, want) {
    const sim = this.sim;
    const inp = this.input;
    inp.thr = clamp((want - sim.v) * 0.7, -1, 0.85);
    sim.step(dt, inp);
    if (sim.crashed) return;
    // A buddy is a better rider than its motor: it gets ASSIST on top of what the motor gives (or it
    // could never get back in front of a fast player), and it never nosedives.
    sim.overload = 0;
    // (racing a Skyline player, ASSIST makes up all but RACE_SETTLE, and never past NOSE_MARGIN under this board's nosedive speed:
    // topSpeed's floor, V_MAX, is over that up a 28 mph climb, where the 0.4 short kept it under)
    const settle = this.race > 0 && this.open;
    const to = settle ? Math.min(want, sim.noseV - NOSE_MARGIN) : want;
    if (sim.grounded && to > sim.v + (settle ? RACE_SETTLE : 0.4)) sim.v += Math.min(to - sim.v, ASSIST * dt);
  }
}

/** Riders who are up are solid to each other (the owner: "Don't let riders clip through each other"); one who is down is a pile-up (pileup.js). */
export const RIDER_SPACE = 1.25; // m between two riders' centres, on the ground
const SPACE_STEP = 0.2; // the most a friend is moved in one step (m): a pass at 12 m/s closing is 0.2 m a 60 Hz step
export const SEP_EASE = 1; // m/s: riders collide, a friend the player pressed in close eases back out to RIDER_SPACE this fast (separate)
const _sep = { s: 0, d: 0 };
const _cap = { ax: 0, az: 0, bx: 0, bz: 0 };

/** How fast `a` (a BoardSim) is going toward `b` along the line between their centres, m/s (a plain {x, z}: 0). */
function closingOn(a, b) {
  if (a.v === undefined) return 0;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dz) || 1;
  const yaw = a.moveYaw ?? a.yaw ?? 0;
  return (a.v * (Math.sin(yaw) * dx + Math.cos(yaw) * dz)) / d;
}

/**
 * Push friends' boards apart from the player (who is never moved: their physics is theirs) and from
 * each other, when they are closer than `min`. Ground distance only, so a rider jumping over is still "there".
 * @param player a BoardSim (or {x, z}); @param sims friends' BoardSims
 * @param touch riders collide (pileup.js collide, TOUCH_GAP): while the player is the one closing, a friend is held off
 *   them only this far between their board capsules, not `min` between centres, so the player can reach a friend and ride
 *   into them (pileup.js _collide), from behind, at an angle or beside. 0 (the switch off): as ever.
 * @param dt the step (s): how far a friend's held room (sepHold) eases back out, riders collide only
 */
export function separate(player, sims, min = RIDER_SPACE, touch = 0, dt = 1 / 120) {
  if (touch > 0) for (const s of sims) if (s.sepHold !== undefined) s.sepHold = Math.min(min, s.sepHold + SEP_EASE * dt); // (once a step, not per push)
  const push = (a, b, share) => {
    // moves a away from b by `share` of the overlap (a is a BoardSim; b only needs x, z)
    let dx = a.x - b.x;
    let dz = a.z - b.z;
    let d = Math.hypot(dx, dz);
    if (d >= min) return;
    // (between riders who are up only: someone who is down is pileup.js's, not pushed aside. Riding into them is a pile-up)
    if (a.crashed || b.crashed) return;
    let short = -1; // riders collide: how far short of what holds them apart (else by centres, below)
    if (touch > 0 && b === player) {
      // riders collide. The player riding into the friend (closing on it at least as fast as it on them, pileup.js
      // _collide's rule): by the boards' capsules, apart along the line between their nearest points. A friend closing on
      // the player (passing, drifting across) is held off `min` between centres: friends never ride into anyone. Where
      // the two meet, never a jump: a friend the player had pressed in close keeps that much room (a.sepHold) as the rule
      // flips, and it only eases back out to `min` at SEP_EASE (abreast, who is "closing" is noise either way: it flipped
      // every few steps and the friend was thrown 0.4 m sideways in one step, 48 m/s, the owner, 2026-12-05: "It just
      // causes the riders to go flying in a direction.")
      const ax = Math.sin(a.yaw) * BOARD_HALF;
      const az = Math.cos(a.yaw) * BOARD_HALF;
      const bx = Math.sin(b.yaw ?? 0) * BOARD_HALF;
      const bz = Math.cos(b.yaw ?? 0) * BOARD_HALF;
      const c = segDist(a.x - ax, a.z - az, a.x + ax, a.z + az, b.x - bx, b.z - bz, b.x + bx, b.z + bz, _cap);
      const playerIn = closingOn(b, a) >= closingOn(a, b);
      if (playerIn) a.sepHold = Math.min(a.sepHold ?? min, d);
      const cenShort = playerIn ? 0 : Math.min(min, a.sepHold ?? min) - d; // (by centres: the room it is held at)
      const capShort = touch - c; // (by the boards: never closer than touching)
      if (capShort <= 0 && cenShort <= 0) return;
      if (capShort >= cenShort) {
        short = capShort;
        if (c > 1e-4) {
          dx = _cap.ax - _cap.bx;
          dz = _cap.az - _cap.bz;
          d = c;
        }
      } else short = cenShort;
    }
    // in a boulder garden's corridor or down a split's path (slowplan.js) a sideways push puts a friend into a boulder:
    // there it is moved along the trail instead, the way it is from the other (a player holding 18 mph rode up on
    // a friend held to V_BOULDER, and it went down, cause 'rock')
    const q = nearestTrail(a.x, a.z, _sep);
    const zn = slowZone(q.s, 2);
    // (riders collide: and in a brush run, where a sideways push puts a friend into the bushes: one squeezed by the player
    // coming by went down, cause 'brush')
    if ((zn && zn.kind !== 'ford') || (touch > 0 && brushStrength(q.s) > 0)) {
      const inv = 1 / Math.sqrt(1 + trailDX(q.s) ** 2);
      const ru = (dz + dx * trailDX(q.s)) * inv; // how far a is up the trail from b
      const along = Math.sign(ru) || 1; // (further up: forward)
      // the distance t along the trail that puts a `min` from b: |r + t u| = min (riders collide: the capsules' shortfall)
      const t = short >= 0 ? short : -Math.abs(ru) + Math.sqrt(ru * ru + min * min - d * d);
      const m = Math.min(SPACE_STEP, t * share);
      a.x += along * trailDX(q.s) * inv * m;
      a.z += along * inv * m;
      return;
    }
    if (d < 1e-4) {
      dx = Math.cos(a.yaw ?? 0); // exactly on top: sideways of the way it faces
      dz = -Math.sin(a.yaw ?? 0);
      d = 1;
    }
    const m = Math.min(SPACE_STEP, (short >= 0 ? short : min - (d === 1 ? 0 : d)) * share);
    a.x += (dx / d) * m;
    a.z += (dz / d) * m;
  };
  for (let i = 0; i < sims.length; i++) {
    push(sims[i], player, 1);
    for (let j = i + 1; j < sims.length; j++) {
      push(sims[i], sims[j], 0.5);
      push(sims[j], sims[i], 0.5);
    }
  }
  for (const s of sims) push(s, player, 1); // (again: a friend pushed back off the other must not end up inside the player, as in single file down a corridor)
}
