// Writes what native/test/door.cpp writes, from the TypeScript itself, or says where two such files differ (scripts/native.ts asks for both):
//   door.mjs > node.txt
//   door.mjs node.txt cpp.txt
//   door.mjs speed      how long it takes, as `door speed` says of the C++
// A mesh, a picture and a pose are told as a mark of their bytes, all else as JSON.
import '../../src/node';
import fs from 'node:fs';
import { anyone, bones, clips, expressions, faceShapes, Figure, make, type Making, type Person, type Pose, preset, presets, themes, worlds } from './flexoid';
import type { Piece } from './tight';

const mark = (...all: (ArrayBufferView | undefined)[]): string => {
  let h = 2166136261;
  for (const a of all) if (a) for (const b of new Uint8Array(a.buffer, a.byteOffset, a.byteLength)) h = Math.imul(h ^ b, 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
};
const none = { at: [], look: [], index: [] } as unknown as Partial<Piece>;
const ofPiece = (p: Piece): string => {
  const s = p.shapes, m = `${mark(p.at)} ${mark(p.look)} ${mark(p.index)}${s ? ` ${mark(s.at)} ${mark(s.turn)} ${mark(s.tint)}` : ''}`;
  Object.assign(p, none);
  if (s) Object.assign(s, { at: [], turn: [], tint: [] });
  return m;
};
const ofPerson = (p: Person): string[] => {
  const out: string[] = [];
  for (const l of p.levels) {
    out.push(`level ${l.level}: ${mark(l.atlas)} ${mark(l.made)} ${mark(l.glow)} ${mark(l.relief)} ${mark(l.stuff)}`);
    for (const x of [...l.pieces, ...l.things.map((t) => t.piece)]) out.push(`${x.kind} ${ofPiece(x)}`);
    Object.assign(l, { atlas: [], made: [], glow: [], relief: [], stuff: [] });
  }
  out.push(`kept ${mark(p.kept)}`);
  out.push(JSON.stringify({ ...p, kept: [] }));
  return out;
};
const ofPose = (p: Pose): string => {
  const m = `${mark(p.bones)} ${mark(p.face)} ${[...p.things.map((t) => mark(t.at)), mark(p.grips)].join(' ')}`;
  return `${m} ${JSON.stringify({ ...p, bones: [], face: [], grips: [], things: p.things.map((t) => ({ ...t, at: [] })) })}`;
};
/** Without what is empty or missing, and its names in order: a struct has every field, and tells none from empty no more. */
const plain = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(plain);
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)] as const).filter(([, x]) => x !== null && x !== undefined && x !== false && !(typeof x === 'object' && !Object.keys(x as object).length)).sort(([a], [b]) => (a < b ? -1 : 1)));
};
const said = (f: () => unknown): string => { try { return JSON.stringify(f()) ?? 'done'; } catch (e) { return `refused: ${(e as Error).message}`; } };

const [one, two] = process.argv.slice(2);
/** `door.mjs speed`: what `door speed` measures of the C++, of Node. */
function speed(): void {
  let t = performance.now(), last!: Person;
  const since = (): number => performance.now() - t;
  for (let l = 0; l < 4; l++) t = performance.now(), last = make(preset('Knight')!, { levels: [l], clips: ['Walk'] }), console.log(`level ${l}: ${since().toFixed(0)} ms`);
  t = performance.now();
  const crowd = Array.from({ length: 100 }, (_, i) => new Figure(last.kept, i));
  console.log(`100 figures of one: ${(since() / 100).toFixed(1)} ms each`);
  t = performance.now(), crowd[0].play('Run');
  console.log(`a clip that was not baked with it: ${since().toFixed(1)} ms`);
  crowd.forEach((f, i) => f.play('Walk', { at: i * 0.01 }));
  t = performance.now();
  for (let i = 0; i < 60; i++) for (const f of crowd) f.update(1 / 60), f.pose();
  console.log(`a frame of 100 that walk: ${(since() / 60).toFixed(2)} ms`);
}
if (one === 'speed') speed();
else if (two) {
  const read = (f: string): string[] => fs.readFileSync(f, 'utf8').replaceAll('\r\n', '\n').trimEnd().split('\n').map((l) => { const i = l.indexOf('{'); return i < 0 || !l.endsWith('}') ? l : l.slice(0, i) + JSON.stringify(plain(JSON.parse(l.slice(i)))); }), a = read(one), b = read(two);
  let wrong = 0;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === b[i]) continue;
    let k = 0;
    while (a[i]?.[k] === b[i]?.[k] && k < 1e7) k++;
    if (wrong++ < 8) console.log(`line ${i + 1}, letter ${k}:\n  ${a[i]?.slice(Math.max(0, k - 120), k + 80)}\n  ${b[i]?.slice(Math.max(0, k - 120), k + 80)}`);
  }
  console.log(`door: ${a.length} lines, ${wrong} not the same`);
  process.exitCode = wrong ? 1 : 0;
} else {
  const say = (s: string): void => void process.stdout.write(`${s}\n`);
  for (const [name, list] of Object.entries({ presets, worlds, themes, expressions, faceShapes, bones })) say(`${name} ${list().join()}`);
  for (const c of clips()) say(`clip ${JSON.stringify(c)}`);
  say(said(() => preset('nobody')));
  // one with armour, one with a gun at the hip and goggles, one by chance, and one far off without a face
  const asked: [string, string, Making][] = [
    ['Knight', preset('Knight'), {}],
    ['armed', '{"parts":{"belt":"gunbelt","glasses":"goggles","hat":"none"},"body":{"height":1.62}}', { levels: [0, 2], clips: ['Walk'], atlas: 512 }],
    ['anyone', anyone(7, { world: 'classical' }), { levels: [3], things: false }],
    ['still', anyone(12), { levels: [2], face: false }],
  ];
  for (const [name, config, how] of asked) {
    const p = make(config, how), kept = p.kept;
    say(`${name} ${config}`);
    for (const l of ofPerson(p)) say(l);
    const f = new Figure(kept, 5), step = (n: number): void => { for (let i = 1; i <= n; i++) { const m = f.update(1 / 30); if (m.length) say(`marks ${JSON.stringify({ m })}`); if (i % 10 === 0) say(`pose ${ofPose(f.pose())}`); } };
    say(`pose ${ofPose(f.pose())}`);
    say(said(() => f.play('Walk'))), step(20);
    say(said(() => f.gesture('Wave', { fade: 0.1 }))), step(20);
    say(said(() => f.express('angry', 0.8, true))), say(said(() => f.lookAt([1, 1.5, 2]))), step(10);
    say(said(() => f.say('Good morning to you all'))), say(said(() => f.play('Idle', { fade: 0.4, mirror: true }))), step(30);
    say(said(() => f.atEase())), say(said(() => f.lookAway())), say(said(() => f.letGo())), say(said(() => f.talk(true)));
    for (const t of f.pose().things.slice(0, 1)) say(said(() => f.take(t.id))), step(10), say(said(() => f.putBack('R', t.id)));
    say(said(() => f.play('Run', { speed: 1.2, at: 0.1 }))), step(20), say(said(() => f.time()));
    say(said(() => f.take('nowhere'))), say(said(() => f.play('Nothing'))), say(said(() => f.express('nohow')));
    // a blow whose speed is changed at its mark, one that waits, and gestures that do both
    say(said(() => f.pace(2))), say(said(() => f.pause())), say(said(() => f.resume())), say(said(() => f.paceGesture(2)));
    say(said(() => f.play('Attack', { speed: 0.5 }))), step(35), say(said(() => f.pace(2))), step(5), say(said(() => f.time())), step(10);
    say(said(() => f.play('Smash'))), say(said(() => f.pause(0.9))), step(40), say(said(() => f.time())), say(said(() => f.pace(0.5))), say(said(() => f.resume())), step(10), say(said(() => f.pause())), step(10), say(said(() => f.resume())), step(50);
    say(said(() => f.play('Run'))), say(said(() => f.pause(0.05))), step(30), say(said(() => f.time())), say(said(() => f.resume())), step(10);
    say(said(() => f.gesture('Throw', { hold: 0.57, speed: 1.5 }))), step(20), say(said(() => f.letGo('L'))), say(said(() => f.paceGesture(0.5, 'R'))), step(20), say(said(() => f.gesture('Wave'))), say(said(() => f.letGo('L'))), step(10), say(said(() => f.letGo('R'))), step(10);
    say(said(() => f.pace(-1))), say(said(() => f.paceGesture(-1))), say(said(() => f.paceGesture(1, 'leg' as 'L')));
    // something of the game's own in a hand, and in both
    say(said(() => f.grasp('R'))), say(said(() => f.play('Attack'))), step(20), say(said(() => f.grasp('L', [0.05, 0.03]))), step(10), say(said(() => f.open('R'))), step(10), say(said(() => f.open('L'))), say(said(() => f.open('L'))), say(said(() => f.grasp('R', [0, 1])));
    for (const t of f.pose().things.slice(0, 1)) say(said(() => f.take(t.id))), say(said(() => f.grasp('R'))), step(10), say(said(() => f.take(t.id))), say(said(() => f.open('R'))), step(10);
    f.stop(), step(10);
  }
}
