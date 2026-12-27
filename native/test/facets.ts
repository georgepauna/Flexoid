// The faceted look (src/facet): its game builds at every level, a body of single meshes, a face that moves in it, things for the
// hands, what goes into a file. This is Node's half; native/src/test/area_facets.cpp is the same for the C++, line for line.
import type { BufferGeometry, Mesh } from 'three';
import '../../src/node';
import { exportGLTF, type ExportOptions } from '../../src/export';
import { netPicture } from '../../src/facet/net';
import { CLOSE, foldAt, folds, FULL, SLEEVE } from '../../src/parts/folds';
import { randomConfig } from '../../src/random';
import { Flexoid } from '../../src/Flexoid';
import type { FlexoidConfig } from '../../src/config';
import { type GameArrays, type GameData, type GameOptions, tintGame } from '../../src/game/data';
import { packGame } from '../../src/game/pack';
import { packProps, propPackData } from '../../src/game/props';
import { PRESETS } from '../../src/presets';
import { makeProp, PROP_IDS } from '../../src/props';
import { STYLES } from '../../src/style';
import { area, type Job, Log, type Notes } from './notes';

const WHO = ['Knight', 'Goth', 'Outlaw', 'Fairy', 'ClanMother', 'Samurai', 'Survivor'] as const;
const styled = (who: string) => ({ ...PRESETS[who], style: 'faceted' as const });

function arrays(a: GameArrays | null | undefined): Log {
  const log = new Log();
  if (!a) return log.add('none');
  log.add(a.position, a.normal, a.uv, a.inkId, a.color, a.skinIndex, a.skinWeight, a.index);
  for (const by of [a.shapes, a.turns, a.tints]) if (by) for (const [name, moved] of Object.entries(by)) log.add(name, moved);
  if (a.channels) for (const [name, c] of Object.entries(a.channels)) log.add(name, c.at, c.color, c.grey, !!c.drawn);
  return log;
}
function build(to: Notes, d: GameData): void {
  to.say('body', arrays(d.opaque)), to.say('face', arrays(d.face)), to.say('glass', arrays(d.glass));
  for (const t of d.things ?? []) to.say(t.id, arrays(t.arrays));
  to.say('stats', d.stats.triangles, d.stats.from, d.stats.hidden, d.stats.worst, d.stats.tile, d.stats.things);
  to.say('packed', packGame(d));
}
const game = (who: string, options: GameOptions): GameData => Flexoid.gameData(styled(who), options, undefined, 'all');
function geometry(log: Log, g: BufferGeometry): void {
  for (const name of ['position', 'normal', 'color', 'uv', 'skinIndex', 'skinWeight']) if (g.getAttribute(name)) log.add(name, g.getAttribute(name).array);
  log.add(g.index!.array);
  for (const [name, all] of Object.entries(g.morphAttributes)) for (const m of all) log.add(name, m.name, m.array);
}
function meshes(to: Notes, f: Flexoid): void {
  f.object.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const log = new Log();
    geometry(log, m.geometry), to.say(m.name, log);
  });
}

/** What a file says after its nodes, whose turns are only the same to some thirteen places (area `export` has those), and its numbers. */
function told(glb: Uint8Array): [string, Uint8Array] {
  const n = 20 + new DataView(glb.buffer).getUint32(12, true), json = new TextDecoder().decode(glb.subarray(20, n)).trimEnd();
  return [json.slice(json.indexOf('"bufferViews"')), glb.subarray(n + 8)];
}
const FILES: [string, ExportOptions][] = [['plain', { animations: 'none' }], ['light', { animations: 'none', merge: true, quantize: true, bones: 'used' }]];
area('facets', (): Job[] => [
  // the one picture of the look, and the folds cloth hangs in
  ['net', (to) => to.say('picture', netPicture())],
  ['folds', (to) => {
    const log = new Log();
    for (const [n, round] of [[CLOSE, true], [FULL, true], [SLEEVE, true], [7, false]] as const) for (let i = 0; i < 40; i++) for (let j = 0; j < 12; j++) log.add(foldAt(folds(n, round), (i * n) / 40, j / 10));
    to.say('folds', log);
  }],
  ...WHO.flatMap((who, i) => ([0, 1, 2, 3] as const).filter((lod) => i < 2 || lod === i % 4).map((lod): Job => [`game ${who} ${lod}`, (to) => build(to, game(who, { lod, face: (lod + i) % 3 > 0 }))])),
  ['game arms', (to) => build(to, game('Outlaw', { only: 'arms' }))],
  ['game few', (to) => build(to, game('Knight', { lod: 1, face: true, triangles: 3000, bones: 'few', thing: 200 }))],
  // (lines drawn in a colour or by a name of their own are left out, the eyes of a mask are not)
  ['game lines', (to) => build(to, Flexoid.gameData({ style: 'faceted', parts: { top: 'pleatedgown', bottom: 'shellpants', mask: 'jackalmask', hat: 'woundcap' } }, { lod: 0 }, undefined, 'all'))],
  ['game coloured', (to) => { const d = game('Goth', { lod: 2, channels: true }); build(to, d), to.say('tinted', tintGame(d.opaque, Object.fromEntries(Object.keys(d.opaque.channels ?? {}).map((k, i) => [k, ['#aa2211', '#2f6fb0', '#e8e0c0'][i % 3]])))); }],
  ...Array.from({ length: 24 }, (_, i): Job => [`game anyone ${i}`, (to) => build(to, Flexoid.gameData({ ...randomConfig(7000 + i), style: 'faceted' }, { lod: (i % 4) as 0 | 1 | 2 | 3, face: i % 3 === 0 }, undefined, 'all'))]),
  // somebody who is changed, by one maker: colours, hair, a face, how worn a piece is, another piece
  ...(['inked', 'faceted'] as const).map((style): Job => [`changed ${style}`, (to) => {
    const maker = Flexoid.maker([{ lod: 1, face: true }, { lod: 3 }], undefined, 'all'), c: FlexoidConfig = { ...PRESETS.Outlaw, style };
    const now = (what: string, more: FlexoidConfig) => { Object.assign(c, more); const d = maker.make(c); to.say(what, packGame(d)); };
    now('first', {}), now('skin', { colors: { ...c.colors, skin: '#5a7387' } }), now('hair', { parts: { ...c.parts, hat: null, hair: 'ponytail' } });
    now('face', { face: { brows: 'thick', lines: 'aged' } }), now('torn', { parts: { ...c.parts, top: { id: 'shirt', condition: 'torn', colors: { main: '#7a5a2c' } } } });
    now('eyes', { colors: { ...c.colors, eyes: '#3f8f5a' } }), maker.dispose();
  }]),
  ...WHO.slice(1, 4).map((who): Job => [`body ${who}`, async (to) => {
    const f = new Flexoid(styled(who));
    meshes(to, f);
    f.expression.face = 'grin', await f.ready, f.update(0.3);
    meshes(to, f);
    f.setColor('skin', '#566f83'), meshes(to, f);
  }]),
  ...(['Outlaw', 'Samurai'] as const).flatMap((who) => [undefined, { lod: 1, face: true } as GameOptions].map((how): Job => [`file ${who}${how ? ' game' : ''}`, async (to) => {
    const f = new Flexoid(styled(who), how ? { game: how } : {});
    if (how) f.hold(makeProp('sword', { surface: STYLES.faceted }), 'R');
    for (const [name, options] of FILES) to.say(name, ...told(new Uint8Array((await exportGLTF(f, { ...options, face: !!how })) as ArrayBuffer)));
  }])),
  ...PROP_IDS.filter((id, i) => i % 9 === 0 || ['greatsword', 'sabre', 'khopesh', 'plough'].includes(id)).map((id): Job => [`thing ${id}`, (to) => {
    const log = new Log();
    makeProp(id, { surface: STYLES.faceted }).traverse((o) => { log.add(o.name, o.position); if ((o as Mesh).isMesh) geometry(log, (o as Mesh).geometry); });
    to.say('made', log);
    for (const lod of [1, 3] as const) { const d = propPackData([id], { lod }, STYLES.faceted); build(to, d.game), to.say(`pack ${lod}`, packProps(d)); }
  }]),
]);
