// The Workshop's board style: palette, saved JSON, and the colours the board is given.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PALETTE, DEFAULT_STYLE, CHARACTER, GUARD_COLORS, GUARD_FALLBACK, normaliseStyle, parseStyle, serialiseStyle, railColor, bumperColor, colorName } from '../src/boardstyle.js';

test('the palette is a dozen distinct lower-case hex colours, and the default bumper is in it', () => {
  assert.ok(PALETTE.length >= 10 && PALETTE.length <= 16);
  const hexes = PALETTE.map((p) => p.hex);
  assert.equal(new Set(hexes).size, hexes.length);
  for (const h of hexes) assert.match(h, /^#[0-9a-f]{6}$/);
  assert.ok(hexes.includes(DEFAULT_STYLE.bumper));
  assert.equal(DEFAULT_STYLE.rail, CHARACTER);
});

test('nothing saved, bad JSON or the wrong shape gives the default', () => {
  for (const text of [null, undefined, '', '{', 'null', '42', '"red"', '[]', 'true', '{"rail":', 'NaN']) {
    assert.deepEqual(parseStyle(text), { ...DEFAULT_STYLE }, String(text));
  }
});

test('unknown colours fall back part by part', () => {
  assert.deepEqual(parseStyle('{"rail":"#123456","bumper":"#ff4fa3"}'), { rail: CHARACTER, bumper: '#ff4fa3' });
  assert.deepEqual(parseStyle('{"rail":"#d42a2a","bumper":"chartreuse"}'), { rail: '#d42a2a', bumper: DEFAULT_STYLE.bumper });
  assert.deepEqual(parseStyle('{"rail":7,"bumper":{}}'), { ...DEFAULT_STYLE });
  assert.deepEqual(normaliseStyle({ rail: '#D42A2A' }), { rail: '#d42a2a', bumper: DEFAULT_STYLE.bumper }, 'case does not matter');
  assert.equal(normaliseStyle({ bumper: CHARACTER }).bumper, DEFAULT_STYLE.bumper, 'bumpers have no character colour');
});

test('a style survives a save and a load', () => {
  const s = { rail: '#2b6fe8', bumper: '#ffd21f' };
  assert.deepEqual(parseStyle(serialiseStyle(s)), s);
  assert.deepEqual(parseStyle(serialiseStyle({ ...s, extra: 1 })), s, 'extra fields are dropped');
});

test('Character rail guards follow the rider; a picked colour does not', () => {
  const def = { ...DEFAULT_STYLE };
  for (const [rider, hex] of Object.entries(GUARD_COLORS)) assert.equal(railColor(def, rider), hex);
  assert.equal(railColor(def, 'nobody'), GUARD_FALLBACK);
  const red = { rail: '#d42a2a', bumper: DEFAULT_STYLE.bumper };
  assert.equal(railColor(red, 'michelle'), 0xd42a2a);
  assert.equal(railColor(red, 'bolt'), 0xd42a2a);
  assert.equal(railColor({ rail: '#bad' }, 'bolt'), GUARD_COLORS.bolt, 'an invalid choice is the character colour');
});

test('bumper colour and names', () => {
  assert.equal(bumperColor(DEFAULT_STYLE), parseInt(DEFAULT_STYLE.bumper.slice(1), 16));
  assert.equal(bumperColor({ bumper: '#ff7a1a' }), 0xff7a1a);
  assert.equal(colorName(CHARACTER), 'Character');
  assert.equal(colorName('#FF7A1A'), 'Orange');
  assert.equal(colorName('#000001'), '');
});
