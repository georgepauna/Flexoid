// Writes what native/test/door.cpp writes, from the TypeScript itself, or says where two such files differ (scripts/native.ts asks for both):
//   door.mjs > node.txt
//   door.mjs node.txt cpp.txt
//   door.mjs speed      how long it takes, as `door speed` says of the C++
// A mesh, a picture and a pose are told as a mark of their bytes, all else as JSON.
import '../../src/node';
import fs from 'node:fs';
import { alone, Animal, animals, anyone, bones, carries, clips, Crowd, expressions, faceShapes, facetPicture, Figure, Footing, gaits, Maker, type Going, type Level, make, makeAnimal, Load, makeProps, type Making, patched, type Patched, type Person, type Placed, type Playing, type Pose, preset, presets, type Prop, props, type Props, steer, struckFrom, themes, type Workplace, worlds, wounds } from './flexoid';
import { type Patch, PATCH_KINDS, PATCH_SITES } from '../../src/patch';
import type { Piece } from './tight';

const mark = (...all: (ArrayBufferView | undefined)[]): string => {
  let h = 2166136261;
  for (const a of all) if (a) for (const b of new Uint8Array(a.buffer, a.byteOffset, a.byteLength)) h = Math.imul(h ^ b, 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
};
/** What is kept, by what is in it: the entries of its text (the first 12 bytes say how long that is) in the order of the alphabet, as the two sides do not write the names of a clip's notes in the same order; then its numbers. */
const kept = (a: Uint8Array): string => {
  const n = new DataView(a.buffer, a.byteOffset).getUint32(8, true), text = Buffer.from(a.buffer, a.byteOffset + 12, n).toString('latin1').split(/[,{}[\]]/).sort();
  return `${mark(Buffer.from(text.join('\n'), 'latin1'))} ${mark(a.subarray(12 + n))}`;
};
const none = { at: [], look: [], index: [] } as unknown as Partial<Piece>;
const ofPiece = (p: Piece): string => {
  const s = p.shapes, m = `${mark(p.at)} ${mark(p.look)} ${mark(p.index)}${s ? ` ${mark(s.at)} ${mark(s.turn)} ${mark(s.tint)}` : ''}`;
  Object.assign(p, none);
  if (s) Object.assign(s, { at: [], turn: [], tint: [] });
  return m;
};
const ofLevels = (levels: Level[]): string[] => {
  const out: string[] = [];
  for (const l of levels) {
    out.push(`level ${l.level}: ${mark(l.atlas)} ${mark(l.made)} ${mark(l.glow)} ${mark(l.relief)} ${mark(l.stuff)}`);
    for (const x of [...l.pieces, ...l.things.map((t) => t.piece)]) out.push(`${x.kind} ${ofPiece(x)}`);
    Object.assign(l, { atlas: [], made: [], glow: [], relief: [], stuff: [] });
  }
  return out;
};
const ofPerson = (p: Person): string[] => [...ofLevels(p.levels), `kept ${kept(p.kept)}`, JSON.stringify({ ...p, kept: [] })];
const ofPlaced = (all: Placed[]): string => all.map((t) => `${mark(t.at)} ${mark(t.shapes)}`).join(' ');
const bare = (all: Placed[]): object[] => all.map((t) => ({ ...t, at: [], shapes: [] }));
const ofProps = (p: Props): string[] => [...ofLevels(p.levels), `kept ${kept(p.kept)} ${ofPlaced(p.lying)} ${ofPlaced(p.standing)}`, JSON.stringify({ ...p, kept: [], lying: bare(p.lying), standing: bare(p.standing) })];
const ofPose = (p: Pose): string => {
  const m = `${mark(p.bones)} ${mark(p.face)} ${ofPlaced(p.things)} ${ofPlaced(p.props)} ${mark(p.grips)}${p.places?.length ? ` ${ofPlaced(p.places)}` : ''}`;
  return `${m} ${JSON.stringify({ ...p, bones: [], face: [], grips: [], things: bare(p.things), props: bare(p.props), ...(p.places ? { places: bare(p.places) } : {}) })}`;
};
/** Without what is empty or missing, and its names in order: a struct has every field, and tells none from empty no more. */
const plain = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(plain);
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)] as const).filter(([, x]) => x !== null && x !== undefined && x !== false && !(typeof x === 'object' && !Object.keys(x as object).length)).sort(([a], [b]) => (a < b ? -1 : 1)));
};
const ofPatched = (p: Patched): string => { const s = p.pieces.map((x) => `${x.kind} ${ofPiece(x)} `).join(''); return `patched ${s}${JSON.stringify(p)}`; };
/** Every kind of wound, each in several places. */
const everywhere = (): Patch[] => Array.from({ length: 24 }, (_, i) => ({ what: PATCH_KINDS[i % 5], where: PATCH_SITES[i % 12], side: i < 12 ? 'L' : 'R', bleeds: i % 2 === 0, size: 0.7 + i * 0.03, along: (i - 12) * 0.02, round: (i - 12) * 4, seed: i + 1, ...(i % 3 ? {} : { turn: i * 7 }) }));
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
  // somebody with as much as a player has: the first figure of them, the next seven, and a gesture for the left hand
  const clips = ['Idle', 'Walk', 'Run', 'Sprint', 'TurnLeft', 'TurnRight', 'Attack', 'Guard', 'Slash', 'Stab', 'Block', 'Parry', 'Hit', 'HitHead', 'HitGut', 'HitBehind', 'HitSide', 'KnockedBack', 'Knockdown', 'Fallen', 'GetUp', 'Die', 'Dodge', 'DodgeRoll', 'Drink', 'PickUp', 'Interact', 'Cheer', 'Jump', 'Land', 'Climb', 'Sneak', 'DrawSword', 'SheatheSword', 'Talk'];
  const player = make(preset('Knight')!, { levels: [3], clips, bothWays: ['Point', 'Throw'] }).kept, team: Figure[] = [];
  t = performance.now(), team.push(new Figure(player, 0));
  const first = since();
  t = performance.now();
  for (let i = 1; i < 8; i++) team.push(new Figure(player, i));
  console.log(`with ${clips.length} clips kept and two both ways round, ${(player.length / 1024).toFixed(0)} KB: the first figure ${first.toFixed(2)} ms, the next seven ${(since() / 7).toFixed(2)} ms each`);
  for (const f of team.slice(6)) for (const again of [false, true]) t = performance.now(), f.gesture('Point', { mirror: true }), f.update(1 / 60), console.log(`a gesture the other way round, ${again ? 'again' : 'new'}: ${since().toFixed(2)} ms`);
  t = performance.now(), crowd[0].play('Run');
  console.log(`a clip that was not baked with it: ${since().toFixed(1)} ms`);
  crowd.forEach((f, i) => f.play('Walk', { at: i * 0.01 }));
  t = performance.now();
  for (let i = 0; i < 60; i++) for (const f of crowd) f.update(1 / 60), f.pose();
  console.log(`a frame of 100 that walk: ${(since() / 60).toFixed(2)} ms`);
}
/** `door.mjs animals [all]`: animals alone; else they come after the people. */
function beasts(every: boolean): void {
  const say = (s: string): void => void process.stdout.write(`${s}\n`);
  for (const a of animals()) say(`animal ${JSON.stringify(a)}`);
  for (const wrong of ['{}', '{"species":"nobody"}', '{"species":"sheep","breed":"none"}', '{"species":"sheep","wear":{"neck":"nothing"}}']) say(said(() => makeAnimal(wrong)));
  say(said(() => makeAnimal('{"species":"sheep"}', { atlas: 64 }))), say(said(() => makeAnimal('{"species":"sheep"}', { clips: ['Fly'] })));
  const asked: [string, Making][] = every ? animals().map((a) => [`{"species":"${a.species}"}`, {}]) : [
    ['{"species":"sheep"}', { clips: ['Idle', 'Walk', 'Run', 'Eat', 'Hurt', 'Die'] }],
    ['{"species":"boar","seed":4,"size":1.1}', { levels: [0, 2], atlas: 512, clips: ['Walk', 'Run', 'Scrape', 'Charge', 'Attack', 'Gore', 'Hurt', 'Die', 'Dead'] }],
    ['{"species":"horse","wear":{"body":"","neck":{"id":"collar","colors":{"strap":"#335577"}}},"body":{"legs":9},"style":"cartoon"}', { levels: [3] }],
    // (asked for in flat triangles, which it has none of yet: it is softly painted, and says so)
    ['{"species":"dog","style":"faceted"}', { levels: [2], clips: ['Walk'] }],
    // (one that fights, with what it plays where it is hurt)
    ['{"species":"wolf"}', { levels: [3], clips: ['Idle', 'Walk', 'Run', 'Attack', 'Hurt', 'Die', 'IdleHurt', 'IdleBadly', 'WalkBadly', 'LungeReady', 'LungeHold', 'LungeStrike', 'StepLeft', 'Dead'] }],
    // (one that loses a horn and slabs of its back, and kicks behind it)
    ['{"species":"deer","stripped":true}', { levels: [1, 3], clips: ['Die', 'Dead'] }],
    ['{"species":"gatebreaker"}', { levels: [2], clips: ['Idle', 'Walk', 'WalkBadly', 'KickHold', 'KickStrike', 'SweepStrike', 'Die', 'Dead'] }],
    ['{"species":"palejaw","breed":"lead","pattern":"cold"}', { levels: [2], clips: ['Idle', 'Run', 'SneakFast', 'PackHowl', 'LeapStrike', 'DieRunning'] }],
    ...['crab', 'butterfly', 'octopus', 'snake', 'fish', 'chicken'].map((s): [string, Making] => [`{"species":"${s}"}`, { levels: [1, 3], clips: ['Idle', 'Attack', 'Die'].filter((c) => animals().find((a) => a.species === s)!.clips.includes(c)) }]),
  ];
  for (const [config, how] of asked) {
    const p = makeAnimal(config, how), kept = p.kept;
    say(`animal ${config}`);
    for (const { level } of p.levels) for (const list of [wounds('badly', true, 3), wounds('badly', false, 4), everywhere()]) say(ofPatched(patched(p, level, list)));
    for (const l of ofPerson(p)) say(l);
    const a = new Animal(kept), list = a.clips(), step = (n: number): void => { for (let i = 1; i <= n; i++) { const m = a.update(1 / 30); if (m.length) say(`marks ${JSON.stringify({ m })}`); if (i % 10 === 0) say(`pose ${ofPose(a.pose())}`); } };
    for (const c of list) say(`clip ${JSON.stringify(c)}`);
    say(`bones ${a.bones().join()}`), say(`body ${JSON.stringify(a.body())}`), say(`pose ${ofPose(a.pose())}`), step(1);
    for (const c of list.slice(0, 9)) say(said(() => a.play(c.name))), step(c.loop ? 20 : 60), say(`${a.playing()} ${said(() => a.time())}`);
    say(said(() => a.play(list[0].name, { fade: 0, speed: 1.5, at: 0.1, loop: false }))), say(said(() => a.watch([2, 0.6, 1]))), step(20), say(said(() => a.watch([-0.4, 0, 1]))), step(20), say(said(() => a.watch([0, 1, -3]))), step(20), say(said(() => a.watchOff())), step(60);
    say(said(() => a.play(list.at(-1)!.name, { goOn: false }))), say(said(() => a.pace(0.5))), step(20), say(said(() => a.pace(-1))), say(said(() => a.play('Nothing'))), say(said(() => a.watch([0, NaN, 0]))), say(said(() => a.stop())), step(10), say(said(() => a.pace(1)));
    // struck from every side as it goes, and worse off the longer it lasts
    const going = list.find((c) => c.name === 'Walk')?.name ?? list[0].name;
    say(said(() => a.play(going, { speed: 1.2 })));
    for (const [from, much] of [[0, 1], [90, 1.5], [180, 0.6], [-90, 1], [40, 9]]) say(said(() => a.flinch(from, much))), step(10);
    say(said(() => a.flinch(0))), step(2), say(said(() => a.flinch(120))), step(20);
    for (const how of ['hurt', 'badly', 'whole', 'badly', 'dead']) say(said(() => a.condition(how))), step(20), say(a.playing());
    say(said(() => a.play(list[0].name))), step(20), say(a.playing()), say(said(() => a.flinch(NaN))), say(said(() => a.stop())), step(10);
  }
}
if (one === 'speed') speed();
else if (one === 'animals') beasts(two === 'all');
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
  for (const [name, list] of Object.entries({ presets, worlds, themes, expressions, faceShapes, bones, gaits })) say(`${name} ${list().join()}`);
  // (a byte here and there of the picture: area `facets` has all of it)
  say(`facetPicture ${facetPicture().length} ${facetPicture().filter((_, i) => i % 2003 === 0).join()}`);
  for (const c of clips()) say(`clip ${JSON.stringify(c)}`);
  for (const c of carries()) say(`carry ${JSON.stringify(c)}`);
  for (const how of ['light', 'heavy', 'down', 'dead']) for (const from of [-400, -180, -135, -134.5, -90, -45, 0, 45.5, 90, 135, 200, 630]) say(`struck ${JSON.stringify(struckFrom(from, how))}`);
  say(said(() => struckFrom(0, 'hard')));
  // bodies among each other: two that brush, slide past and run into each other, a crowd that thins, and who sees them coming
  for (const off of [0.52, 0.3, 0.04]) {
    const crowd = new Crowd(), a = [0, 0, 0], b = [off, 0, 2.4];
    for (let i = 0; i < 60; i++) {
      const all = crowd.update(1 / 30, [{ who: 7, at: a, going: [0, 0, 1.4], yaw: 0, mass: 90 }, { who: 3, at: b, going: [0, 0, -1.8], yaw: 180 }, { who: 1, at: [4, 0, 0], planted: true }, ...(i < 20 ? [{ who: 2, at: [4.3, 0, 0.1], mass: 25 }] : [])]) as { push: number[]; slow: number; met: object[] }[];
      a[0] += all[0].push[0], a[2] += all[0].push[2] + (1.4 * all[0].slow) / 30, b[0] += all[1].push[0], b[2] += all[1].push[2] - (1.8 * all[1].slow) / 30;
      if (i % 6 === 0 || all.some((p) => p.met.length)) for (const p of all) say(`pushed ${JSON.stringify(p)}`);
    }
    say(`steers ${JSON.stringify({ carry: steer({ at: [0, 0, 0], going: [0, 0, 2] }, [{ at: [off / 2, 0, 2.5], going: [0, 0, -1] }, { at: [0, 0, 1], away: true }], [0, 0, 2], 0.7), stepped: false })}`);
  }
  say(said(() => new Crowd().update(0.1, [{ who: 1 }, { who: 1, at: [1, 0, 0] }]))), say(said(() => new Crowd().update(0.1, [{ radius: 0 }]))), say(said(() => steer({}, [], [0, 0, 1], 2)));
  // and one that is struck, harder and harder, blown at and dropped
  for (const [height, mass] of [[1.75, undefined], [1.2, 30]] as const) {
    const feet = new Footing(height, mass), on = (n: number): void => { for (let i = 1; i <= n; i++) { const m = feet.update(1 / 30); if (i % 5 === 0) say(`carried ${JSON.stringify(m)} tilt ${JSON.stringify(feet.tilt(30))} ${feet.state()}`); } };
    for (const [bone, dir, speed, by] of [['Chest', [0, 0, -1], 1, 20], ['Head', [1, 0, 0.2], 2, 15], ['Hips', [1, 0, 0], 3, 30], ['Spine', [-1, 0, 1], 2.5, 40], ['LeftLowerLeg', [1, 0, 0], 5, 40]] as const) say(`upset ${JSON.stringify(feet.hit({ bone, dir: [...dir], speed, mass: by }, 0.7, 30))} ${feet.state()}`), on(30);
    feet.down(), say(`${JSON.stringify(feet.hit({ dir: [0, 0, 1], speed: 9, mass: 80 }))} ${feet.canRise()}`), on(60), say(`${feet.canRise()}`), feet.rise(), feet.up();
    for (let i = 0; i < 60; i++) feet.shove([3, 0, 1], 1 / 30), i % 10 || on(1), feet.update(1 / 30), i % 15 || say(`${feet.state()} ${JSON.stringify(feet.tilt(0))}`);
    for (const [drop, speed] of [[0.4, 0], [1.2, 0], [2.4, 4], [5, 0]]) say(feet.land(drop, speed));
    say(said(() => feet.hit({ bone: 'Snout', dir: [0, 0, 1] }))), say(said(() => feet.hit({ dir: [0, 0, 1] }, 2)));
  }
  for (const p of props()) say(`prop ${JSON.stringify(p)}`);
  say(said(() => preset('nobody')));
  // what goes into hands: things that bend, ropes, a net, one in a colour of its own, one stiff, and what the clips below are drawn with
  const wanted: Prop[] = [{ id: 'cup' }, { id: 'longbow' }, { id: 'crossbow' }, { id: 'crossbow', key: 'far', whole: true }, { id: 'sword', key: 'red', colors: [{ channel: 'grip', color: '#8a2b2b' }], condition: 'ragged' }, { id: 'board', hand: 0.8, body: 0.85 }];
  const played: [string, Playing][] = [['Drink', { props: true }], ['Shoot', { prefer: ['longbow'] }], ['TakeNotes', { props: true, mirror: true }], ['Stir', { props: true }], ['Push', { props: true }], ['Pump', { props: true, at: 0.3 }], ['Lasso', { props: true }], ['CastNet', { props: true, mirror: true }], ['Juggle', { props: true }], ['Cradle', { props: true }], ['SetDownPail', { props: true }], ['RaiseLantern', { props: true }], ['Attack', { prefer: ['red'] }]];
  for (const c of clips()) if (played.some(([name]) => name === c.name)) for (const id of c.props) if (!wanted.some((w) => w.id === id)) wanted.push({ id });
  for (const wrong of [[], [{ id: 'nothing' }], [{ id: 'cup', key: 'hipL' }], [{ id: 'cup', key: 'a/b' }], [{ id: 'cup' }, { id: 'sword', key: 'cup' }], [{ id: 'cup', colors: [{ channel: 'nose', color: '#ffffff' }] }], [{ id: 'cup', condition: 'new' }], [{ id: 'cup', hand: 0 }]] as Prop[][]) say(said(() => makeProps(wrong)));
  const things = makeProps(wanted, { levels: [0, 1, 3], atlas: 256 }), bag = things.kept;
  for (const l of ofProps(things)) say(l);
  // and every prop there is, thinned as for somebody some way off
  for (const l of ofProps(makeProps(props().map(({ id }) => ({ id })), { levels: [2], atlas: 512 }))) say(l);
  // on foot: any way, round from one to another, back again, at a run, moved by something else, in leaps and standing in a clip of its own
  const going: [number, number, number, Going?][] = [[1.5, 0, 20], [3, 45, 30], [3, 90, 20], [2.5, 170, 40], [5.5, -100, 40], [6.2, -60, 20], [4, 135, 20, { now: true }], [1, -135, 20, { now: true }], [9, 0, 40, { leaps: true }], [0, 0, 30], [2, -90, 20, { idle: 'Guard' }], [0, 0, 30, { idle: 'Guard' }], [-1, 0, 1], [1, 0, 1, { idle: 'Nothing' }]];
  // some of flat triangles, and a style there is none of
  for (const l of ofProps(makeProps([{ id: 'sword' }, { id: 'longbow' }, { id: 'lantern' }], { levels: [0, 2], style: 'faceted' }))) say(l);
  say(said(() => makeProps([{ id: 'cup' }], { style: 'paper' })));
  // wounds and a bandage where a leg is missing, and what cannot be laid; how somebody is, by what they have
  for (const how of ['whole', 'hurt', 'badly']) for (const bleeds of [false, true]) for (const seed of [1, 2]) say(`wounds ${JSON.stringify({ w: wounds(how, bleeds, seed) })}`);
  const lame = make('{"missing":{"leg":"L","legAt":"thigh"}}', { levels: [3], clips: [] });
  say(ofPatched(patched(lame, 3, [{ what: 'cut', where: 'shin' }, { what: 'bandage', where: 'shin', side: 'R' }, { what: 'cut', where: 'thigh', size: 9 }])));
  for (const [level, list] of [[2, []], [3, [{ what: 'burn', where: 'shin' }]], [3, [{ what: 'cut', where: 'nose' }]], [3, [{ what: 'cut', where: 'shin', side: 'M' }]], [3, [{ what: 'cut', where: 'shin', seed: NaN }]]] as [number, Patch[]][]) say(said(() => patched(lame, level, list)));
  say(said(() => wounds('dead')));
  // one with armour, one with a gun at the hip and goggles, one by chance, one far off without a face, and one of flat triangles
  const asked: [string, string, Making][] = [
    ['Knight', preset('Knight'), {}],
    ['armed', '{"parts":{"belt":"gunbelt","glasses":"goggles","hat":"none"},"body":{"height":1.62}}', { levels: [0, 2], clips: ['Walk'], bothWays: ['Wave', 'Throw'], atlas: 512, worked: [{ clip: 'Hammer', place: { height: 0.7 } }, { clip: 'Hammer', place: { height: 0.9, ahead: 0.45 }, mirror: true }, { clip: 'Forge', place: { height: 0.62 } }] }],
    ['anyone', anyone(7, { world: 'classical' }), { levels: [3], things: false }],
    ['still', anyone(12), { levels: [2], face: false }],
    ['facets', '{"style":"faceted","parts":{"belt":"gunbelt"}}', { levels: [0, 3], clips: ['Walk'] }],
  ];
  let last: Uint8Array | null = null;
  for (const [name, config, how] of asked) {
    const p = make(config, how), kept = p.kept;
    say(`${name} ${config}`);
    for (const { level } of p.levels) for (const list of [wounds('badly', true, 3), wounds('badly', false, 4), everywhere()]) say(ofPatched(patched(p, level, list)));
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
    say(said(() => f.wear([{ face: 'grief', amount: 0.8 }, { face: 'angry', amount: 0.3 }], 1))), step(20), say(said(() => f.wear([{ face: 'smile' }], 0.5))), step(10), say(said(() => f.atEase(0.8))), step(30);
    say(said(() => f.wear([{ face: 'grief' }, { face: 'nohow' }]))), say(said(() => f.wear([{ face: 'grief', amount: 2 }]))), say(said(() => f.wear([{ face: 'grief' }], -1))), say(said(() => f.atEase(-1)));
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
    // props: before there are any, in both hands, with a clip, with a gesture over another clip, worked, put where nothing hangs, and gone
    say(said(() => f.take('cup'))), say(said(() => f.play('Drink', { props: true }))), step(10), say(said(() => f.play('Drink', { prefer: ['cup'] }))), say(said(() => f.bring(bag)));
    say(said(() => f.take('cup'))), say(said(() => f.play('Walk'))), step(10), say(said(() => f.take('cup', 'L'))), step(10), say(said(() => f.open('R'))), step(10);
    for (const [clip, how] of played) say(said(() => f.play(clip, how))), step(40);
    say(said(() => f.play('Walk'))), step(10), say(said(() => f.take('red'))), say(said(() => f.gesture('Drink', { props: true }))), step(20), say(said(() => f.letGo())), step(10);
    say(said(() => f.play('Stir', { props: true }))), step(10), say(said(() => f.gesture('Drink', { props: true, part: 'R' }))), step(20), say(said(() => f.take('red', 'R'))), step(10), say(said(() => f.play('Idle'))), step(10);
    say(said(() => f.take('crossbow'))), say(said(() => f.work('crossbow', 'slack', 0.4))), step(10), say(said(() => f.work('crossbow', 'nothing', 1))), say(said(() => f.work('cup', 'lid', 1)));
    for (const place of ['hipL', 'hipR', 'thighR', 'chest']) say(said(() => f.putBack('R', place))), step(10);
    say(said(() => f.take('board', 'R'))), say(said(() => f.take('hipL', 'L'))), step(10), say(said(() => f.open('R'))), say(said(() => f.open('L'))), step(10);
    say(said(() => f.play('Drink', { props: true }))), step(5), say(said(() => gaits({ idle: 'Guard', leaps: true })));
    for (const [v, way, n, how] of going) say(said(() => f.go(v, way, how))), step(n), say(said(() => f.going()));
    say(said(() => f.gesture('Throw'))), step(20), say(said(() => f.play('Hit'))), step(10), say(said(() => f.going())), say(said(() => f.go(2, 120))), step(20);
    // blows and spells over its steps, whichever way they go, and knocks meanwhile
    say(said(() => f.go(3, -90))), step(20), say(said(() => f.gesture('CutQuick'))), step(12), say(said(() => f.jolt(40, 0.8))), step(6), say(said(() => f.jolt(-120))), step(30), say(said(() => f.go(1.5, 100))), say(said(() => f.gesture('BurstQuick'))), step(20), say(said(() => f.jolt())), step(10), say(said(() => f.letGo('upper'))), step(20), say(said(() => f.jolt(NaN)));
    // the head to a point, with the eyes and without, and with the chest; what plays aimed, by angles and at a point, over a gait too; a hand sent
    say(said(() => f.play('Idle'))), say(said(() => f.watch([2, 1.6, 1]))), step(20), say(said(() => f.lookAt([0, 1.5, 3]))), step(10), say(said(() => f.watch([-2, 0.9, 0.6], 1))), step(20), say(said(() => f.lookAway())), step(10);
    say(said(() => f.aim(10, 35))), say(said(() => f.play('Cast'))), step(30), say(said(() => f.play('Walk'))), say(said(() => f.gesture('AimCrossbow'))), step(20), say(said(() => f.aimAt([-0.4, 0.2, 2]))), step(20), say(said(() => f.aimShort())), say(said(() => f.watchOff())), say(said(() => f.aimOff())), step(20);
    say(said(() => f.letGo())), say(said(() => f.reach('R', [-0.3, 1.1, 0.35]))), say(said(() => f.reach('L', [0.3, 1.3, 0.3], 0.5))), step(10), say(said(() => f.pause())), step(10), say(said(() => f.reachOff('R'))), step(10), say(said(() => f.resume())), say(said(() => f.reachOff('L'))), step(10);
    say(said(() => f.watch([1.5, 1.5, 0.9], 0.5, 1))), step(12), say(said(() => f.watch([1.5, 1.45, 0.95], 0.5, 1))), step(50), say(said(() => f.watch([-1, 1.2, 1], 0, 0.6))), step(30), say(said(() => f.watchOff(0.7))), step(50);
    say(said(() => f.watch([0, 1, 1], 0, -1))), say(said(() => f.watchOff(-1)));
    say(said(() => f.watch([0, NaN, 1]))), say(said(() => f.watch([0, 1, 1], 2))), say(said(() => f.aim(NaN, 0))), say(said(() => f.reach('R', [0, 1, 1], -1))), say(said(() => f.place([0, 0, 0], NaN)));
    // at benches: those it was baked for and others, one that is out of reach, what cannot be told, and as it was drawn again
    const at = (clip: string, place: Workplace): void => { const x = said(() => ({ at: f.workAt(clip, place) })); say(x.startsWith('refused') ? x : `works ${x}`); };
    say(said(() => f.reachOff('R'))), say(said(() => f.watchOff())), at('Hammer', { height: 0.7 }), say(said(() => f.play('Hammer'))), step(20), at('Hammer', { height: 0.9, ahead: 0.45 }), step(20), say(said(() => f.play('Hammer', { mirror: true }))), step(20);
    at('Forge', { height: 0.62 }), say(said(() => f.play('Forge'))), step(20), at('Saw', { height: 1.4, ahead: 0.2 }), say(said(() => f.play('Saw'))), step(20), at('Chisel', { ahead: 0.4 }), say(said(() => f.play('Chisel'))), step(20), at('Chisel', {}), step(10), at('Stir', { height: 0.4 });
    at('Walk', { height: 0.7 }), at('Slice', { ahead: 0.5 }), at('Hammer', { height: NaN }), at('Hammering', {});
    // over a slope at a slant, up steps, put elsewhere, and off the ground again
    const land = (x: number, z: number): number => (z < 3 ? 0.3 * z + 0.1 * x : 0.9 + 0.1 * x + 0.18 * Math.floor((z - 3) / 0.6));
    say(said(() => f.ground(land))), say(said(() => f.go(2)));
    for (let i = 0; i < 90; i++) say(said(() => f.place([0.3, i < 60 ? land(0.3, i / 15) : 0, i < 60 ? i / 15 : 0], i < 60 ? 10 : 90))), step(1), i % 6 || say(`pose ${ofPose(f.pose())}`);
    say(said(() => f.groundOff())), step(10), say(said(() => f.watch([1, 1, 1]))), say(said(() => f.reach('R', [-0.3, 1.1, 0.35]))), say(said(() => f.ground(land))), step(10);
    f.stop(), step(10);
    // and the next one of the same person, who has what the first one read
    const g = new Figure(kept, 6), on = (n: number): void => { for (let i = 0; i < n; i++) g.update(1 / 30); say(`pose ${ofPose(g.pose())}`); };
    say(said(() => g.play('Walk'))), on(5), say(said(() => g.gesture('Wave', { mirror: true }))), on(10), say(said(() => g.play('Throw', { mirror: true }))), on(10);
    // two whose hands meet: this one and whoever came before, in the clips for two, hand in hand on a walk, and with one who lies still
    const h = new Figure(last ?? kept, 7), far = (): string => `${f.touchShort('L').toFixed(5)} ${f.touchShort('R').toFixed(5)}`;
    last = kept;
    const both = (n: number): void => { for (let i = 1; i <= n; i++) h.update(1 / 30), f.update(1 / 30), i % 8 || say(`two ${far()} pose ${ofPose(f.pose())}`), i % 8 || say(`pose ${ofPose(h.pose())}`); };
    say(said(() => f.with(f))), say(said(() => f.with(h)));
    for (const [clip, theirs, mirror] of [['Drag', 'Dragged', false], ['HelpUpGive', 'HelpUpTakeSide', true], ['Cuff', 'Cuffed', false], ['Take', 'Give', true], ['Handshake', 'Handshake', false]] as const) {
      const w = clips().find((c) => c.name === clip)!.with.find((o) => o.clip === theirs)!, s = mirror ? -1 : 1;
      say(said(() => f.play(clip, { fade: 0, mirror }))), say(said(() => h.play(theirs, { fade: 0, mirror, at: Math.max(0, -w.after) })));
      f.place([1, 0.2, 2], 0), h.place([1 + s * w.left, 0.2, 2 + w.ahead], s * w.yaw), both(clip === 'HelpUpGive' ? 96 : 40);
    }
    say(said(() => f.withOff())), say(said(() => f.play('Walk'))), say(said(() => h.play('Walk'))), f.place([0, 0, 0], 0), h.place([-0.5, 0, 0], 0);
    say(said(() => f.touch('R', h, 'hand'))), both(24), say(said(() => f.touch('L', h, 'chest', 'R', 0.6))), both(8), say(said(() => f.touchOff('L'))), say(said(() => f.touch('R', h, 'hand', 'L', 0.5))), both(8), say(said(() => f.touch('R', h, 'hand', 'L', 1, 0))), both(8), say(said(() => f.touchOff('R'))), both(8);
    say(said(() => h.play('Lie'))), h.place([0, 0.45, 0], 0), f.place([0.6, 0, -0.1], -90), say(said(() => f.play('Kneel'))), say(said(() => f.touch('R', h, 'hand', 'L', 1, 0))), say(said(() => f.touch('L', h, 'forehead'))), both(24), say(said(() => f.touchOff('L'))), say(said(() => f.touchOff('R'))), both(8);
    say(said(() => f.touch('R', h, 'elbow'))), say(said(() => f.touch('R', h, 'hand', 'M' as 'L'))), say(said(() => f.touch('R', f, 'hand'))), say(said(() => f.touch('R', h, 'hand', 'L', 2))), say(said(() => f.touch('R', h, 'hand', 'L', 1, -1)));
    say(said(() => f.touch('L', h, 'shoulder'))), both(8), say(said(() => f.bend(-9, 5, 14, -6))), both(8), say(said(() => f.watch([2, 1.5, 0], 1))), both(8), say(said(() => f.play('Cast'))), say(said(() => f.aim(20, 5))), both(16), say(said(() => f.bend(0))), both(8), say(said(() => f.bend(NaN))), say(said(() => f.bend(4, 0, 9))), both(8), f.stop(), both(8);
    // the one before is carried by this one, every way there is, on the one side and the other; and two of them have a thing between them
    const n = (v: number[]): string => v.map((x) => x.toFixed(4)).join(' ');
    const borne = (k: number): void => { for (let i = 1; i <= k; i++) { f.place([0.02 * i, 0, 0.03 * i], 40 + i), f.update(1 / 30), g.place([0.02 * i, 0, 1 + 0.03 * i], 40 + i), g.update(1 / 30), h.update(1 / 30); if (i % 8 === 0) { const a = h.carriedAt(); say(`borne ${n(a.at)} ${n([a.yaw])} short ${n(h.carriedShort())} pose ${ofPose(h.pose())}`), say(`pose ${ofPose(f.pose())}`); } } };
    h.stop(), h.place([1, 0, 0], 0);
    for (const c of carries()) {
      const mirror = c.how === 'arm' || c.how === 'beside', pair = c.also !== '';
      say(said(() => f.letGo())), say(said(() => f.play(c.by === 'Sit' ? 'Sit' : 'Walk', { fade: 0 }))), c.by === 'Sit' || say(said(() => f.gesture(c.by, { mirror }))), pair && say(said(() => g.gesture(c.also)));
      say(said(() => h.play(c.clip, { fade: 0, mirror }))), say(said(() => h.carriedBy(f, c.how, c.how === 'lap' ? 0.5 : 1, pair ? g : null))), borne(16);
    }
    say(said(() => h.carriedBy(f, 'nose'))), say(said(() => h.carriedBy(h, 'lap'))), say(said(() => h.carriedBy(f, 'lap', 2))), say(said(() => h.carriedOff())), borne(8), h.stop(), f.stop();
    say(said(() => h.play('Walk'))), say(said(() => f.play('Walk')));
    for (const what of ['stretcher', 'bucket', ''] as const) {
      const load = what ? new Load(what) : new Load([{ at: [-0.2, 0, 0], along: [0, 0, 1] }, { at: [0.2, 0, 0], along: [0, 0, 2] }]);
      if (what === 'stretcher') say(said(() => load.by(0, f, 'R', 'shoulder'))), say(said(() => load.by(1, f, 'L'))), say(said(() => load.by(2, h, 'R', 'hand', 0.7))), say(said(() => load.by(3, h, 'L')));
      else say(said(() => load.by(0, f, 'L'))), say(said(() => load.by(1, h, 'R')));
      for (let i = 1; i <= 16; i++) { f.place([0, 0, 0.03 * i], 0), h.place(what === 'stretcher' ? [0, 0.1, 2.2 + 0.03 * i] : [0.7, 0, 0.03 * i], 0), f.update(1 / 30), h.update(1 / 30); const at = load.update(); if (i % 8 === 0) say(`load ${n([...at])} short ${n([load.shortBy(0), load.shortBy(1)])} pose ${ofPose(f.pose())}`), say(`pose ${ofPose(h.pose())}`); }
      say(said(() => load.by(7, f, 'R'))), say(said(() => load.by(0, f, 'R', 'head'))), say(said(() => load.leave(0))), say(said(() => load.leave(1)));
    }
    say(said(() => void new Load('sword'))), say(said(() => void new Load([])));
    f.stop(), h.stop();
  }
  // somebody who is changed while they walk, wave and pull a face, with a blade in the hand: skin, hair, the features, another body without a belt, another look; some levels alone; and what cannot be
  const others: [string, number[]][] = [
    ['{"parts":{"top":"shirt","bottom":"trousers","belt":"gunbelt","hat":"cowboy","hair":"ponytail"}}', []],
    ['{"parts":{"top":"shirt","bottom":"trousers","belt":"gunbelt","hat":"cowboy","hair":"ponytail"},"colors":{"skin":"#5a7387"}}', [3]],
    ['{"parts":{"top":"shirt","bottom":"trousers","belt":"gunbelt","hair":"long"},"colors":{"skin":"#5a7387"}}', []],
    ['{"parts":{"top":"shirt","bottom":"trousers","belt":"gunbelt","hair":"long"},"colors":{"skin":"#5a7387"},"body":{"noseSize":1.3,"jaw":1.2},"face":{"brows":"thick","lines":"aged"}}', [3, 1, 3]],
    ['{"parts":{"top":"shirt","bottom":"trousers","hair":"long"},"body":{"height":1.6}}', [3]],
    ['{"parts":{"top":"shirt","bottom":"trousers","hair":"long"},"body":{"height":1.6},"style":"faceted"}', [3]],
  ];
  {
    const maker = new Maker({ levels: [1, 3], clips: ['Walk'] });
    let f!: Figure;
    const step = (n: number): void => { for (let i = 1; i <= n; i++) { const m = f.update(1 / 30); if (m.length) say(`marks ${JSON.stringify({ m })}`); if (i % 5 === 0) say(`pose ${ofPose(f.pose())}`); } };
    for (const [who, levels] of others) {
      const p = maker.make(who, levels), kept = p.kept;
      for (const l of ofPerson(p)) say(l);
      if (f) say(said(() => f.change(kept))), say(`pose ${ofPose(f.pose())}`);
      else f = new Figure(kept, 3), say(said(() => f.bring(bag))), say(said(() => f.play('Walk'))), say(said(() => f.take('red', 'L'))), say(said(() => f.gesture('Wave'))), say(said(() => f.express('angry', 0.8)));
      step(10), say(said(() => f.time()));
    }
    say(said(() => maker.make('{}', [2]))), say(said(() => new Maker({ clips: ['Nothing'] }).make('{}')));
  }
  // a banner in two colours of the game's: borne, over a walk too, set down and left standing in the wind, and had again
  const flags = makeProps([{ id: 'banner', colors: [{ channel: 'main', color: '#7a1f2a' }, { channel: 'paint', color: '#e8d8a0' }] }, { id: 'bucket' }, { id: 'banner', key: 'far', whole: true }], { levels: [1] });
  for (const l of ofProps(flags)) say(l);
  const b = new Figure(last!, 9), go = (n: number): void => { for (let i = 1; i <= n; i++) { const m = b.update(1 / 30); if (m.length) say(`marks ${JSON.stringify({ m })}`); if (i % 5 === 0) say(`pose ${ofPose(b.pose())}`); } };
  say(said(() => b.bring(flags.kept))), say(said(() => b.play('BannerShoulder', { props: true }))), go(20), say(said(() => b.wind({ speed: 8, heading: 90 }))), b.place([2, 0, 1], 30), go(20);
  say(said(() => b.play('Walk'))), say(said(() => b.gesture('BannerShoulder', { props: true }))), go(20), say(said(() => b.letGo())), say(said(() => b.play('BannerSet', { props: true }))), go(50), say(said(() => b.standsAt('banner'))), go(45), say(said(() => b.standsAt('banner'))), say(said(() => b.play('Walk'))), go(20), say(said(() => b.standsAt('banner')));
  for (let i = 0; i < 12; i++) say(`pose ${ofPose(alone(flags.standing, 'banner', { speed: i, heading: 40 * i }, i * 0.37))}`);
  say(`pose ${ofPose(alone(flags.standing, 'bucket'))}`), say(`pose ${ofPose(alone(flags.lying, 'far', { speed: 5 }, 1))}`);
  say(said(() => b.play('BannerTake', { props: true }))), go(80), say(said(() => b.wind({ speed: -1 }))), say(said(() => b.wind({ heading: NaN })));
  say(said(() => alone(flags.standing, 'cup'))), say(said(() => alone(flags.standing, 'bucket', {}, NaN)));
  beasts(false);
}
