#!/usr/bin/env node
// Add or redo a speaker's recorded lines (the `voices` skill). The table is tools/voices.mjs:
// SCRIPTS (style + lines), EVENTS, EL_VOICES (ElevenLabs voice), STRANGERS, PASSERS. Edit it there, then:
//   node tools/voice_add.mjs prompt <id> [--from N] [--to M] [--take K] [--tag "..."] [--no-pause]
//       the creative_generate_speech arguments (voice_id, model, prompt with direction tags and
//       [long pause]s), its character count, the take file names expected and the next commands.
//   node tools/voice_add.mjs fetch <id> <https url> --dir D [--take K]
//       download a take with curl (Node's fetch ignores the proxy) to D/<take>[.K].mp3
//   node tools/voice_add.mjs build <id> --dir D [--cut gaps|words] [--from N] [--take K] [--words W] [--dry-run]
//       cut the take (gaps: tools/voices_cut_gaps.mjs, on the pauses; words: tools/voices_align_el.mjs
//       with a real transcription W, needed for a continuation take --from N), build the sprite and merge
//       it into public/assets/voices/voices.json (tools/voices.mjs D <id>), copy the align / words files
//       to tools/data/voice_takes/, then check: every other speaker's entry unchanged, the speaker's old
//       lines not moved, sizes, and node tools/testsum.mjs chatter.
//       --dry-run prints all of that plan and the checks without running anything or spending credit.
import { readFileSync, existsSync, mkdirSync, copyFileSync, statSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCRIPTS, EL_VOICES, PASSERS, STRANGERS } from './voices.mjs';
import { parseVoice, defaultTag, buildPrompt, takeName, changedOthers, lineDiff, eventCounts } from './voicelib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = join(root, 'public/assets/voices/voices.json');
const SAVED = join(root, 'tools/data/voice_takes');

/** The take-file prefix of a speaker (voices.mjs TAKES: the Trooper's takes are named mannequin.* and so on). */
function takePrefix(id) {
  const m = /const TAKES = (\{[^}]*\})/.exec(readFileSync(join(root, 'tools/voices.mjs'), 'utf8'));
  const map = m ? Function(`return ${m[1]}`)() : {};
  return map[id] ?? id;
}

/** Which take a line range is: 1 for a whole script; a continuation (--from N) must say --take K. */
function takeNumber(id, from, take) {
  if (take) return +take;
  if (!from) return 1;
  const have = readdirSync(SAVED).filter((f) => f.startsWith(takePrefix(id) + '.') && f.endsWith('.align.json'));
  throw new Error(`--from ${from} is a continuation take: say which with --take K (one more than the highest take of ${takePrefix(id)}; ` +
    `the friends' 22-27 are .2, Rootbeer's catch phrase .3; saved here: ${have.join(', ') || 'none'})`);
}

function opts(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) o._.push(a);
    else if (['--dry-run', '--no-pause', '--help'].includes(a)) o[a.slice(2)] = true;
    else o[a.slice(2)] = argv[++i];
  }
  return o;
}

function speaker(id) {
  const s = SCRIPTS[id];
  if (!s) throw new Error(`${id}: not in SCRIPTS (tools/voices.mjs). Add it there first: style, lines, EL_VOICES entry.`);
  return s;
}

function prompt(o) {
  const id = o._[1];
  const s = speaker(id);
  const from = +(o.from || 0);
  const to = o.to ? +o.to : s.lines.length;
  const lines = s.lines.slice(from, to);
  const voice = parseVoice(EL_VOICES[id]);
  const tag = o.tag ?? defaultTag(s.style);
  const text = buildPrompt(lines, { tag, pause: o['no-pause'] ? '' : '[long pause]' });
  const k = takeNumber(id, from, o.take);
  const prefix = takePrefix(id);
  console.log(`speaker ${id}: lines ${from}..${to - 1} of ${s.lines.length}${PASSERS[id] ? ` (passer-by: ${PASSERS[id]})` : STRANGERS[id] ? ` (stranger: ${STRANGERS[id]})` : ''}`);
  if (!voice.id) console.log(`WARNING no ElevenLabs voice for ${id} in EL_VOICES: pick one with creative_list_voices, add "Name (id)" there`);
  console.log(`creative_generate_speech: model_id "eleven_v4", voice_id "${voice.id}" (${voice.name}), generations_count 1, prompt (${text.length} characters):`);
  console.log('-----\n' + text + '\n-----');
  console.log(`take file: <dir>/${takeName(prefix, k)}.mp3${k > 1 ? ` (a continuation: the earlier take(s) ${prefix}.mp3 ... and their .align.json must be in <dir> too)` : ''}`);
  console.log(`next: poll creative_get_flow_run_status; fetch: node tools/voice_add.mjs fetch ${id} <audio url> --dir <dir>${k > 1 ? ` --take ${k}` : ''}`);
  console.log(`then: node tools/voice_add.mjs build ${id} --dir <dir>${from ? ` --cut words --from ${from} --words <dir>/${takeName(prefix, k)}.words.json` : ''} [--dry-run]`);
}

function fetchTake(o) {
  const [, id, url] = o._;
  speaker(id);
  if (!/^https:\/\//.test(url || '')) throw new Error('fetch: give the take\'s https url');
  if (!o.dir) throw new Error('fetch: --dir <takes dir> (the scratchpad, not the repo)');
  mkdirSync(o.dir, { recursive: true });
  const file = join(o.dir, takeName(takePrefix(id), +(o.take || 1)) + '.mp3');
  const r = spawnSync('curl', ['-sSfL', '-o', file, url], { stdio: 'inherit' });
  if (r.status) throw new Error('curl failed');
  console.log(`${file}: ${statSync(file).size} bytes`);
}

function run(cmd, args, dry, cwd = root) {
  console.log(`$ ${cmd} ${args.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' ')}`);
  if (dry) return '';
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  process.stdout.write(r.stdout || '');
  process.stderr.write(r.stderr || '');
  if (r.status) throw new Error(`failed: ${cmd} ${args[0]}`);
  return r.stdout;
}

function build(o) {
  const id = o._[1];
  const s = speaker(id);
  const dir = o.dir;
  if (!dir) throw new Error('build: --dir <takes dir>');
  const dry = !!o['dry-run'];
  const from = +(o.from || 0);
  const cut = o.cut || (from ? 'words' : 'gaps');
  const prefix = takePrefix(id);
  const k = takeNumber(id, from, o.take);
  const take = join(dir, takeName(prefix, k));
  if (cut === 'gaps' && from) throw new Error('--cut gaps cuts the whole script; a continuation take (--from) needs --cut words and a transcription');
  const words = o.words || (existsSync(take + '.words.json') ? take + '.words.json' : null);
  const need = [take + '.mp3'];
  if (cut === 'words') need.push(words || `${take}.words.json`);
  for (let j = 1; j < k; j++) need.push(join(dir, takeName(prefix, j)) + '.mp3', join(dir, takeName(prefix, j)) + '.align.json');
  const missing = need.filter((f) => !existsSync(f));
  console.log(`build ${id}: ${s.lines.length} lines, cut on ${cut}, take ${take}.mp3`);
  if (missing.length) console.log(`${dry ? 'would need' : 'MISSING'}: ${missing.join(', ')}`);
  if (missing.length && !dry) throw new Error('files missing');

  const before = existsSync(INDEX) ? JSON.parse(readFileSync(INDEX, 'utf8')) : {};
  const sizeBefore = existsSync(join(root, 'public/assets/voices', id + '.mp3')) ? statSync(join(root, 'public/assets/voices', id + '.mp3')).size : 0;
  if (cut === 'gaps') run(process.execPath, ['tools/voices_cut_gaps.mjs', id, take + '.mp3', take + '.align.json', ...(words ? [words] : [])], dry);
  else run(process.execPath, ['tools/voices_align_el.mjs', id, words || `${take}.words.json`, take + '.align.json', String(from), take + '.mp3'], dry);
  run(process.execPath, ['tools/voices.mjs', dir, id], dry);
  for (const f of [take + '.align.json', cut === 'words' ? words || `${take}.words.json` : words].filter(Boolean)) {
    const to = join(SAVED, f.split('/').pop());
    console.log(`copy ${f} -> ${to}`);
    if (!dry) copyFileSync(f, to);
  }
  console.log('checks: every other speaker\'s voices.json entry unchanged; old lines of this one not moved; sizes; tests');
  if (dry) {
    console.log(`$ ${process.execPath} tools/testsum.mjs chatter`);
    console.log('dry run: nothing written, no credit spent');
    return;
  }
  const after = JSON.parse(readFileSync(INDEX, 'utf8'));
  const others = changedOthers(before, after, [id]);
  console.log(others.length ? `WARNING other entries changed: ${others.join(', ')} (restore with git checkout public/assets/voices/voices.json)` : 'other speakers: unchanged');
  const d = lineDiff(before[id], after[id]);
  console.log(`${id}: ${d.added} new lines, ${d.moved.length} moved, ${d.gone.length} gone; events ${JSON.stringify(eventCounts(after[id]))}`);
  for (const m of d.moved.slice(0, 10)) console.log('  moved ' + m);
  const sizeAfter = statSync(join(root, 'public/assets/voices', id + '.mp3')).size;
  console.log(`size ${id}.mp3: ${sizeBefore} -> ${sizeAfter} bytes`);
  run(process.execPath, ['tools/testsum.mjs', 'chatter'], false);
  console.log('wiring to check by hand: the voices skill, "Wiring"');
}

const o = opts(process.argv.slice(2));
const cmd = o._[0];
try {
  if (!cmd || o.help) {
    const src = readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1);
    console.log(src.slice(0, src.findIndex((l) => !l.startsWith('//'))).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  } else if (cmd === 'prompt') prompt(o);
  else if (cmd === 'fetch') fetchTake(o);
  else if (cmd === 'build') build(o);
  else throw new Error(`unknown command ${cmd} (prompt | fetch | build)`);
} catch (e) {
  console.error('voice_add: ' + e.message);
  process.exit(1);
}
