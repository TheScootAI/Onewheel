// Switching riders without the wait (src/riderload.js): what is fetched ahead and in what order,
// when that is allowed, the last pick winning, and how many built characters a body keeps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUILT_IN, Built, Picks, keepSlots, prefetchAllowed, prefetchOrder } from '../src/riderload.js';
import { toggleFriend } from '../src/menuflow.js';

test('friends: whoever stays keeps their slot, newcomers take the free one', () => {
  assert.deepEqual(keepSlots(['', ''], ['gent', 'bolt']), ['gent', 'bolt']);
  // past the most allowed a newcomer replaces the first chosen (toggleFriend with max 2: there is no limit of two now): Bolt stays in slot 1
  const names = toggleFriend(['gent', 'bolt'], 'pixie', 2);
  assert.deepEqual(names, ['bolt', 'pixie']);
  assert.deepEqual(toggleFriend(['gent', 'bolt'], 'pixie'), ['gent', 'bolt', 'pixie'], 'any number of friends (menuflow.js MAX_FRIENDS)');
  assert.deepEqual(keepSlots(['gent', 'bolt'], names), ['pixie', 'bolt']);
  assert.deepEqual(keepSlots(['gent', 'bolt'], ['bolt']), ['', 'bolt']);
  assert.deepEqual(keepSlots(['gent', 'bolt'], []), ['', '']);
  assert.deepEqual(keepSlots(['', 'bolt'], ['bolt', 'gent']), ['gent', 'bolt']);
  assert.deepEqual(keepSlots(['gent', ''], ['a', 'b', 'c']), ['a', 'b']);
});

const IDS = ['rootbeer', 'howlau', 'michelle', 'trooper', 'gent', 'bolt', 'ranger', 'pixie', 'mannequin'];

test('the chips in index.html are the ids these tests use', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const chips = [...html.match(/<div class="chips" id="riderPick">([\s\S]*?)<\/div>/)[1].matchAll(/data-r="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(chips, IDS);
});

test('prefetch: the arrows’ neighbours first (next, then previous), then outwards', () => {
  assert.deepEqual(prefetchOrder(IDS, 'gent'), ['bolt', 'trooper', 'ranger', 'michelle', 'pixie', 'howlau', 'rootbeer']);
  // wraps round like the arrows do; the mannequin has nothing to fetch
  assert.deepEqual(prefetchOrder(IDS, 'michelle').slice(0, 3), ['trooper', 'howlau', 'gent']);
  assert.deepEqual(prefetchOrder(IDS, 'mannequin').slice(0, 2), ['rootbeer', 'pixie']);
  assert.ok(BUILT_IN.has('mannequin'));
});

test('prefetch: never the current pick, nothing twice, nothing already fetched', () => {
  for (const cur of IDS) {
    const order = prefetchOrder(IDS, cur);
    assert.ok(!order.includes(cur), cur);
    assert.ok(!order.includes('mannequin'), cur);
    assert.equal(new Set(order).size, order.length, cur);
    assert.equal(order.length, IDS.length - 1 - (cur === 'mannequin' ? 0 : 1), cur);
  }
  assert.deepEqual(prefetchOrder(IDS, 'gent', new Set(['bolt', 'trooper', 'michelle'])), ['ranger', 'pixie', 'howlau', 'rootbeer']);
  assert.deepEqual(prefetchOrder(IDS, 'gent', new Set(IDS)), []);
  assert.deepEqual(prefetchOrder(IDS, 'nobody').slice(0, 2), ['rootbeer', 'howlau']); // an unknown pick counts as the first chip, which is fetched too
});

test('prefetch is allowed unless the browser says Save-Data or 2G; no API (iPhone Safari) is a yes', () => {
  assert.equal(prefetchAllowed(undefined), true);
  assert.equal(prefetchAllowed(null), true);
  assert.equal(prefetchAllowed({}), true);
  assert.equal(prefetchAllowed({ effectiveType: '4g' }), true);
  assert.equal(prefetchAllowed({ effectiveType: '3g' }), true);
  assert.equal(prefetchAllowed({ effectiveType: '2g' }), false);
  assert.equal(prefetchAllowed({ effectiveType: 'slow-2g' }), false);
  assert.equal(prefetchAllowed({ effectiveType: '4g', saveData: true }), false);
});

test('picks: tap tap tap ends on the last pick, and the Ride button waits for that one alone', () => {
  const p = new Picks();
  const a = p.begin('player', 'gent');
  const b = p.begin('player', 'bolt');
  const c = p.begin('player', 'pixie');
  assert.equal(p.pending, 1);
  assert.equal(p.waiting('player'), 'pixie');
  // the downloads land in any order: only the last pick is current
  assert.equal(p.settle(b), false);
  assert.equal(p.settle(a), false);
  assert.equal(p.pending, 1, 'stale loads do not release the button');
  assert.equal(p.settle(c), true);
  assert.equal(p.pending, 0);
  assert.equal(p.waiting('player'), null);
});

test('picks: a pick of something with nothing to wait for overtakes a download', () => {
  const p = new Picks();
  const a = p.begin('player', 'gent');
  p.none('player', 'mannequin');
  assert.equal(p.pending, 0);
  assert.equal(p.settle(a), false);
  // gent, mannequin, gent again: the first gent's download is stale, the second is waited for
  const g1 = p.begin('player', 'gent');
  p.none('player', 'mannequin');
  const g2 = p.begin('player', 'gent');
  assert.equal(p.current(g1), false);
  assert.equal(p.settle(g1), false);
  assert.equal(p.pending, 1);
  assert.equal(p.settle(g2), true);
});

test('picks: each body counts on its own (the player and both friends)', () => {
  const p = new Picks();
  const me = p.begin('player', 'gent');
  const f0 = p.begin('friend0', 'bolt');
  p.begin('friend1', 'pixie');
  assert.equal(p.pending, 3);
  p.none('friend1'); // that slot emptied
  assert.equal(p.pending, 2);
  p.settle(me);
  assert.equal(p.pending, 1);
  assert.equal(p.waiting('friend0'), 'bolt');
  p.settle(f0);
  assert.equal(p.pending, 0);
});

test('built: at most `cap` characters kept, the oldest disposed, never the one worn', () => {
  const gone = [];
  const b = new Built(3, (v) => gone.push(v));
  b.put('gent', 'G');
  b.wear('gent');
  b.put('bolt', 'B');
  b.put('pixie', 'P');
  assert.deepEqual(gone, []);
  b.put('ranger', 'R'); // four: the oldest that is not worn goes
  assert.deepEqual(gone, ['B']);
  assert.deepEqual(b.names.sort(), ['gent', 'pixie', 'ranger']);
  assert.equal(b.has('bolt'), false, 'a disposed character is forgotten: a later pick builds it afresh');
  b.put('trooper', 'T');
  assert.deepEqual(gone, ['B', 'P']);
  assert.ok(b.has('gent'), 'worn: kept although it is the oldest');
});

test('built: flipping between two riders keeps both (no rebuild)', () => {
  const gone = [];
  const b = new Built(3, (v) => gone.push(v));
  b.put('gent', 'G');
  b.wear('gent');
  b.put('bolt', 'B');
  b.wear('bolt');
  for (let i = 0; i < 10; i++) {
    b.wear(i % 2 ? 'bolt' : 'gent');
    assert.ok(b.get('gent') && b.get('bolt'));
  }
  b.put('pixie', 'P');
  b.wear('pixie');
  assert.deepEqual(gone, []);
  b.put('ranger', 'R'); // gent was used before bolt last: gent goes
  b.wear('ranger');
  assert.equal(gone.length, 1);
});

test('built: get refreshes, and replacing an entry disposes the old instance', () => {
  const gone = [];
  const b = new Built(2, (v) => gone.push(v));
  b.put('a', 1);
  b.put('b', 2);
  b.get('a'); // a is now the most recent
  b.put('c', 3);
  assert.deepEqual(gone, [2]);
  b.put('a', 4);
  assert.deepEqual(gone, [2, 1]);
  assert.equal(b.get('a'), 4);
  assert.equal(b.get('zzz'), null);
});

test('built: a cap under one still keeps the worn character', () => {
  const gone = [];
  const b = new Built(0, (v) => gone.push(v));
  b.put('a', 1);
  b.wear('a');
  b.put('b', 2);
  assert.deepEqual(gone, [2]);
  assert.ok(b.has('a'));
});
