// What a game in C++ calls (native/include/flexoid.h, native/src/flexoid_api.cpp), over the TypeScript: Node's half of what
// door.ts and door.cpp hold against each other. A change there is made here as well. It holds no rules of its own: what a
// figure is and how it moves, the library decides.
import '../../src/parts/all';
import { type AnimationAction, Group, Matrix4, type Mesh, Object3D, Quaternion, type SkinnedMesh, Vector3 } from 'three';
import { CARRY_NAMES, type CarryId } from '../../src/carry';
import { CLIP_INFO, type ClipName, placesOf } from '../../src/anim/clips';
import { CONDITIONS, type Condition, type FlexoidConfig } from '../../src/config';
import { cordBones, cordOf } from '../../src/cord';
import { BONE_DEFS, BONE_NAMES } from '../../src/core/bones';
import { FACE_NAMES, FACE_SHAPES, type FaceName } from '../../src/expression';
import { netPicture } from '../../src/facet/net';
import { type ClipProp, type ClipWish, Flexoid, type GameMaker } from '../../src/Flexoid';
import type { GameArrays, GameData, GameOptions } from '../../src/game/data';
import { packGame, unpackGame } from '../../src/game/pack';
import { DRAW, packProps, type PropAsk, propHand, PropPack, propPackData, type PropPackData, unpackProps } from '../../src/game/props';
import { reachClear, reachEnd, reachTo } from '../../src/anim/reach';
import { partners, RESPONSES, STRUCK, type Struck, type StruckAnswer, struckFrom as answerFrom } from '../../src/anim/respond';
import { aimWay, Pointer } from '../../src/world/aim';
import { Watcher } from '../../src/world/look';
import { Planter } from '../../src/world/plant';
import { Balancer } from '../../src/world/balance';
import { leanTrunk, turnChest } from '../../src/world/legs';
import { type Met as Meets, Rooms, steer as steerRound } from '../../src/world/room';
import type { Room } from '../../src/world/contact';
import { Borne, BORNE_WAYS, type BorneWay } from '../../src/world/borne';
import { Load as Lifted, loadOf } from '../../src/world/load';
import { type BodySpotName, spotOf, Toucher } from '../../src/world/touch';
import { FACING_WAYS } from '../../src/anim/facing';
import { handSize } from '../../src/hold';
import { Locomotion } from '../../src/locomotion';
import { THEMES, type Theme } from '../../src/parts/types';
import { WORLD_IDS, type WorldId } from '../../src/parts/worlds';
import { PRESETS } from '../../src/presets';
import { blow, cordParts, getProp, listProps, type PropId, propPart, propSpots } from '../../src/props';
import type { PropCord } from '../../src/props/base';
import { CLOTH, flownAt } from '../../src/props/wind';
import { randomConfig } from '../../src/random';
import { clipTable, coatStyle } from '../../src/animals/Animal';
import '../../src/animals';
import { AnimalFigure, animalData, packAnimal, unpackAnimal } from '../../src/animals/figure';
import { animalLevels } from '../../src/animals/game';
import { animalPlaces, woundSize } from '../../src/animals/places';
import { strippedAs } from '../../src/animals/stripped';
import { type AnimalConfig, listSpecies } from '../../src/animals/types';
import { reachOf } from '../../src/reach';
import { resolveStyle, STYLE_NAMES, type StyleName, surfaceKind } from '../../src/style';
import { loosen, OPEN, type Piece, roped, tight } from './tight';
import { bareOf, type Ground, type Hurt, HURTS, layPatches, type Patch, type PatchPlace, PATCH_KINDS, PATCH_SITES, woundsOf } from '../../src/patch';

/** What a clip of work is done at: how high its top is, and how far before the figure's place; metres. */
export interface Workplace { height?: number; ahead?: number }
/** Such a clip, to be baked with a person for one place. */
export interface WorkedAt { clip: string; place: Workplace; mirror?: boolean }
/** Something a clip of work is done at: what it is, and where, in the figure's own space. */
export interface WorkSpot { what: string; at: [number, number, number] }

/** How a figure is to be made. What is not said is as the library has it. */
export interface Making {
  /** The levels of detail that are wanted, 0 (close up) to 3 (a crowd): 1, 2 and 3, unless given. */
  levels?: number[];
  /** Whether the face can move; true, unless given. */
  face?: boolean;
  /** Whether what the outfit keeps (a sword, a pistol) is an object of its own, so that it can be drawn and put away; true, unless given. */
  things?: boolean;
  /** Clips that are baked with it, by name. Any other is baked by the `Figure` when it is first asked for, which takes 5 to 30 ms. */
  clips?: string[];
  /** Clips that are baked with it both ways round, by name, whether or not `clips` has them too: those a game plays with `mirror`, and those that go over to the other hand by themselves. */
  bothWays?: string[];
  /** Clips of work that are baked with it for a place of their own, once for each place there is. */
  worked?: WorkedAt[];
  /** The largest side of a texture, in pixels: a level whose own is larger is made with this. */
  atlas?: number;
  /** Of props: the style of those who take them in their hands, by name; drawn in ink, unless given. */
  style?: string;
}
/** A thing the outfit keeps, by the place it is kept at. */
export interface Thing {
  id: string;
  piece: Piece;
}
/** A figure at one level of detail. */
export interface Level {
  /** 0 to 3. */
  level: number;
  triangles: number;
  /** The body, the face where it moves, and glass where some is worn. */
  pieces: Piece[];
  things: Thing[];
  /** The picture all of them share, four bytes a pixel (sRGB), `side` pixels square. */
  atlas: Uint8Array;
  side: number;
  /** Whether that is laid out in blocks (level 0), or in strips that repeat from left to right. */
  blocks: boolean;
  /** At level 0: how rough (green) and how much of metal (blue) each spot is, and what glows if anything does (sRGB, times 1.4), `small` pixels square, over the whole of the atlas. */
  made?: Uint8Array;
  glow?: Uint8Array;
  small: number;
  /** For a style with real surfaces: its relief as normals, and its roughness and metal, laid out as the atlas is. */
  relief?: Uint8Array;
  stuff?: Uint8Array;
  /** Whether it is of flat triangles that say what they are at their first corner alone. */
  faceted: boolean;
  /** A place in the atlas that is white all round, and the number its skin has: for `patched`. */
  white?: [number, number];
  skin?: number;
}
/** A figure that is made: what there is to draw of it, and what a `Figure` is made from. */
export interface Person {
  /** What it is, as JSON, with everything that was left out filled in. */
  config: string;
  /** How tall it is, and how far from its hips it reaches in any pose, in metres. */
  height: number;
  reach: number;
  /** How large its hand and its body are against those of an adult of 1.75 m: for props that are made for it alone (`Prop`). */
  hand: number;
  body: number;
  /** How it takes the light, by its style: a real surface, soft paint, ink on plain paint, or flat colour with one hard shadow. */
  surface: 'real' | 'painted' | 'inked' | 'flat' | 'faceted';
  /** Where each bone turns in the figure as it was made, three numbers a bone, metres; and the colour of its skin as light. Neither for an animal. */
  joints?: number[];
  /** The bones that are its head: that one and all that hang on it. */
  head: number[];
  /** Of an animal: where on it wounds go, and how large they are there. */
  places?: { where: string; side: string; mid: number[]; down: number[]; out: number[]; round?: number[]; bones: number[]; reach: number }[];
  wound: number;
  tone?: [number, number, number];
  levels: Level[];
  /** What a `Figure` needs, on whichever thread that is to be; a game may keep it in a file. It has no meshes in it. */
  kept: Uint8Array;
}

const optionsOf = (how: Making): GameOptions[] => (how.levels ?? [1, 2, 3]).map((l) => {
  const lod = (l <= 0 ? 0 : l >= 3 ? 3 : Math.round(l)) as 0 | 1 | 2 | 3, own = [2048, 1024, 512, 256][lod];
  return { lod, face: how.face !== false, ...(how.atlas !== undefined && how.atlas < own ? { atlas: how.atlas } : {}) };
});
/** The levels of a person, each told which of its vertices are of which slot (`crownOf`). */
const slotted = (how: Making): GameOptions[] => optionsOf(how).map((o) => ({ ...o, channels: true }));
/** Hoods with a cape that lies on the shoulders: what of the clothes is under it is not there, and without it one would see into them. */
const CAPED = ['coif', 'cornerhood', 'liripipe', 'executionerhood', 'cleanhood', 'lambhood', 'jestercap'];
/** Which vertices go with a head wherever they hang down to, by the slot each mesh of the figure is of. */
function crownOf(a: GameArrays, caped: boolean): number[] {
  const runs: [number, number][] = [], out: number[] = [];
  for (const [name, ch] of Object.entries(a.channels ?? {})) {
    const slot = name.split('_')[0];
    if (!['hair', 'beard', 'hat', 'glasses', 'mask', 'ears'].includes(slot) || (caped && slot === 'hat')) continue;
    for (let k = 0; k < ch.at.length; k += 2) if (ch.at[k + 1]) runs.push([ch.at[k], ch.at[k + 1]]);
  }
  for (const [first, many] of runs.sort((x, y) => x[0] - y[0])) {
    if (out.length && out[out.length - 2] + out[out.length - 1] === first) out[out.length - 1] += many;
    else out.push(first, many);
  }
  return out;
}
/** A bone and all that hang on it. */
const under = (names: readonly string[], parents: readonly number[], name: string): number[] => names.flatMap((_, b) => { for (let up = b; up >= 0; up = parents[up]) if (names[up] === name) return [b]; return []; });
/** The names of the shapes a thing has, and its arrays. */
type Shaped = (id: string, a: GameArrays) => [GameArrays, readonly string[]];
function levelOf(d: GameData, lod: number, shaped: Shaped = (_, a) => [a, []], caped = false): Level {
  const piece = (a: GameArrays, kind: Piece['kind']): Piece => ({ ...tight(a, kind, FACE_SHAPES), crown: crownOf(a, caped) });
  const pieces = d.opaque.position.length ? [piece(d.opaque, 'body')] : [];
  if (d.face) pieces.push(piece(d.face, 'face'));
  if (d.glass) pieces.push(piece(d.glass, 'glass'));
  return {
    level: lod, triangles: d.stats.triangles + (d.stats.things ?? 0), pieces, things: (d.things ?? []).map((t) => { const [a, names] = shaped(t.id, t.arrays); return { id: t.id, piece: tight(a, 'thing', names) }; }),
    atlas: d.atlas, side: d.side, blocks: d.sharp, made: d.made ?? undefined, glow: d.glow ?? undefined, small: d.small, relief: d.relief, stuff: d.stuff, faceted: !!d.faceted, white: d.white, skin: d.faceted ? 1 : d.skin,
  };
}
/** A build without its pictures, and with one triangle in place of each mesh: what moves a figure asks for no more of it. */
const few = (a: GameArrays): GameArrays => ({
  position: a.position.slice(0, 9), normal: a.normal.slice(0, 9), uv: a.uv && a.uv.slice(0, 6), inkId: a.inkId && a.inkId.slice(0, 3), color: a.color.slice(0, (a.color.length / (a.position.length / 3)) * 3),
  skinIndex: a.skinIndex.slice(0, 12), skinWeight: a.skinWeight.slice(0, 12), index: a.position.length ? new Uint16Array([0, 1, 2]) : new Uint16Array(0),
  shapes: a.shapes && Object.fromEntries(Object.keys(a.shapes).map((k) => [k, new Float32Array(9)])), turns: null, tints: null,
});
function light(d: GameData): GameData {
  const none = new Uint8Array(0);
  return { ...d, opaque: few(d.opaque), glass: null, face: d.face && few(d.face), atlas: none, made: null, glow: null, relief: undefined, stuff: undefined, white: undefined, skin: undefined, tone: undefined, things: d.things?.map((t) => ({ id: t.id, arrays: few(t.arrays) })), further: undefined };
}

/** What a clip is told of its place; refuses what it cannot be told. */
const placeOf = (clip: string, place: Workplace): Workplace | undefined => {
  if (!Object.hasOwn(CLIP_INFO, clip)) throw new Error(`there is no clip "${clip}"`);
  const takes = CLIP_INFO[clip as ClipName].takes, { height, ahead } = place;
  if (height === undefined && ahead === undefined) return undefined;
  if (!takes) throw new Error(`the clip "${clip}" is not done at a height that can be told`);
  if (ahead !== undefined && !takes.ahead) throw new Error(`the clip "${clip}" cannot be told how far ahead`);
  for (const v of [height, ahead]) if (v !== undefined && !Number.isFinite(v)) throw new Error('a place is so many metres high and so many ahead');
  return { height, ahead };
};
/** The clips that are to be baked with a person: each the way round they play it, or both. */
const clipsOf = ({ clips = [], bothWays = [], worked = [] }: Making): ClipWish[] => {
  for (const clip of [...clips, ...bothWays]) if (!(clip in CLIP_INFO)) throw new Error(`there is no clip "${clip}"`);
  return [...(clips as ClipName[]).filter((c) => !bothWays.includes(c)), ...(bothWays as ClipName[]).flatMap((clip) => [{ clip, mirror: false }, { clip, mirror: true }]), ...worked.map(({ clip, place, mirror }) => ({ clip: clip as ClipName, mirror, work: placeOf(clip, place) }))];
};

/** Everything of a figure in one call, from its configuration as JSON (`{}` is anybody). The same configuration gives the same figure wherever it is asked for, to the last bit. It takes seconds: call it on a thread of its own; as many are made at once as there are threads. */
export function make(config: string, how: Making = {}): Person {
  const asked = slotted(how);
  return personOf(Flexoid.gameData(JSON.parse(config) as FlexoidConfig, asked, undefined, how.things === false ? [] : 'all', clipsOf(how)), asked);
}
/** Makes somebody who is changed again and again: each time the very person `make` gives, but what is as it was is not made again. */
export class Maker {
  private readonly asked: GameOptions[];
  private readonly who: GameMaker;
  constructor(how: Making = {}) {
    this.asked = slotted(how), this.who = Flexoid.maker(this.asked, undefined, how.things === false ? [] : 'all', clipsOf(how));
  }
  /** `levels`: some of those it was given alone, in the order they are wanted; all of them, unless given. */
  make(config: string, levels: number[] = []): Person {
    const which = [...new Set(levels.map((l) => { const i = this.asked.findIndex((o) => o.lod === l); if (i < 0) throw new Error(`this maker was not given level ${l}`); return i; }))];
    return personOf(this.who.make(JSON.parse(config) as FlexoidConfig, which.length ? which : undefined), which.length ? which.map((i) => this.asked[i]) : this.asked);
  }
}
/** All of a person out of their game build. `asked`: what each of its levels was made with. */
function personOf(data: GameData, asked: GameOptions[]): Person {
  delete data.source!.game.channels;
  const worn = data.source!.config.parts?.hat, caped = CAPED.includes((typeof worn === 'string' ? worn : worn?.id) ?? '');
  const all = [data, ...(data.further ?? [])], whole = data.source!.config;
  // (measured on the first level, which is the finest)
  const shown = Flexoid.fromGameData(data);
  let reach = 0;
  shown.object.traverse((o: Object3D) => { const m = o as SkinnedMesh; if (m.isSkinnedMesh) reach = Math.max(reach, reachOf(m, shown.bones.Hips)); });
  const hand = handSize(shown.rig), body = shown.rig.K / 0.9632, joints = BONE_NAMES.flatMap((b) => shown.rig.joints[b].toArray().map((x) => x * shown.rig.K));
  shown.dispose();
  return { config: JSON.stringify(whole), height: (whole.body?.height ?? 1.75), reach, hand, body, surface: surfaceKind(resolveStyle(whole.style).surface), joints, head: under(BONE_NAMES, BONE_DEFS.map(([, up]) => (up ? BONE_NAMES.indexOf(up) : -1)), 'Head'), tone: data.tone, wound: 1, levels: all.map((d, i) => levelOf(d, asked[i].lod!, undefined, caped)), kept: packGame(light(data)) };
}

/** What is to be drawn of some wounds and bandages at one level: meshes like those of the level, on the same bones, with its picture. */
export interface Patched {
  pieces: Piece[];
  triangles: number;
  /** Which of them found nothing to lie on. */
  missed: number[];
}
/** Lays wounds and bandages on somebody, at one of the levels they were made at. */
export function patched(person: Person, level: number, patches: Patch[]): Patched {
  const on = person.levels.find((l) => l.level === level);
  if (!person.joints) throw new Error('there is no place for a wound on this one');
  if (!on) throw new Error(`this person was not made at level ${level}`);
  const all = patches.map((p) => {
    if (!PATCH_KINDS.includes(p.what)) throw new Error(`there is no wound "${p.what}"`);
    if (!PATCH_SITES.includes(p.where)) throw new Error(`there is no place "${p.where}" for a wound`);
    if (!['L', 'R'].includes(p.side ?? 'L')) throw new Error('a side is "L" or "R"');
    const { size = 1, along = 0, round = 0, turn, seed = 1 } = p;
    for (const x of [size, along, round, turn ?? 0, seed]) if (!Number.isFinite(x)) throw new Error('a wound is so large and lies so far from its place');
    return { ...p, size: Math.max(0.4, Math.min(2, size)), along: Math.max(-0.3, Math.min(0.3, along)), round, turn, seed };
  });
  const own = on.pieces.filter((p) => p.kind !== 'glass').map((p) => { if (!p.at.length) throw new Error('the pieces of this level are gone'); return loosen(p, FACE_SHAPES); });
  const places = person.places?.map(({ bones, ...p }) => ({ ...p, on: bones }) as unknown as PatchPlace), ground: Ground = { K: places ? person.wound : person.body * 0.9632, places, faceted: on.faceted || undefined, white: on.white, tone: person.tone, meshes: own, bare: own.map((a) => bareOf(a, on.skin)), joints: person.joints, lod: level };
  const { meshes, missed } = layPatches(ground, all), kinds = on.pieces.filter((p) => p.kind !== 'glass').map((p) => p.kind);
  const pieces = meshes.flatMap((a, i) => (a ? [tight(a, kinds[i], FACE_SHAPES)] : []));
  return { pieces, triangles: pieces.reduce((n, p) => n + p.index.length / 3, 0), missed };
}
/** What somebody has who is "hurt", or "badly" hurt, bleeding or dry; nothing for "whole". */
export function wounds(how: string, bleeds = false, seed = 1): Required<Omit<Patch, 'turn'>>[] {
  if (!(HURTS as readonly string[]).includes(how)) throw new Error(`a person is whole, hurt or badly hurt, not "${how}"`);
  return woundsOf(how as Hurt, { bleeds, seed }) as Required<Omit<Patch, 'turn'>>[];
}

/** How somebody drawn by chance is to be dressed: by a world (`worlds`) or by one of the plain themes (`themes`); by neither, by anything there is. */
export interface Chance {
  world?: string;
  theme?: string;
}
/** Somebody by chance, as JSON for `make`: the same number gives the same person. */
export function anyone(seed: number, of: Chance = {}): string {
  return JSON.stringify(randomConfig(seed, { world: of.world as WorldId | undefined, theme: of.theme as Theme | undefined }));
}
/** The ready-made characters by name, and one of them as JSON for `make`. */
export function presets(): string[] {
  return Object.keys(PRESETS);
}
export function preset(name: string): string {
  if (!Object.hasOwn(PRESETS, name)) throw new Error(`there is no preset "${name}"`);
  return JSON.stringify(PRESETS[name]);
}
export function worlds(): string[] {
  return [...WORLD_IDS];
}
export function themes(): string[] {
  return [...THEMES];
}

/** A moment of a clip, known beforehand. */
export interface Moment {
  kind: string;
  bone: string;
  /** Seconds into the clip. */
  at: number;
}
/** What a hand has in a clip. */
export interface ClipHand {
  hand: string;
  /** The prop the clip was drawn with, by its id (`props`); empty where it was drawn for no thing in particular. */
  prop: string;
  /** Those the hand has the same way: a sword, an axe or a club for a blow. */
  also: string[];
}
/** What a clip does to somebody as it lands. */
export interface Blow {
  /** 'edge', 'point', 'weight', 'body' or 'thrown'; empty for a clip that is no blow. */
  by: string;
  /** The bone that lands, or that it leaves from; and of an animal 'quick', 'heavy' or 'big'. */
  bone: string;
  weight: string;
  /** Seconds into the clip at which it lands or leaves the hand, and from which the figure is free again. */
  at: number;
  free: number;
  reach: number;
  arc: number;
  /** Which way it goes, degrees to the left. */
  to: number;
}
/** The other one of an act of two: the clip they play, begun in the same frame, and where they stand, seen from the one whose clip this is. */
export interface ClipOther {
  clip: string;
  left: number;
  ahead: number;
  yaw: number;
  /** Seconds from the beginning of this clip to that of theirs; under 0 they begin first. */
  after: number;
}
/** A clip of the library's: what it is called, how long it is, what happens in it when, what goes before and after it, and how the figure is to be moved while it plays. */
export interface ClipOf {
  name: string;
  /** What kind of thing is done in it (`on foot`, `talk`), and what it is called for people. */
  group: string;
  label: string;
  seconds: number;
  loop: boolean;
  /** Metres a second over the ground for somebody 1.75 m tall, and which way in degrees from straight ahead, to the left. The clip itself stays on the spot. */
  speed: number;
  heading: number;
  /** For how many seconds from its beginning it goes at that speed: all of `seconds` for a gait, 0.5 for a dodge, which is where it is going then and gets its weight back; 0 for a clip that goes nowhere. */
  travels: number;
  /** Degrees to turn the figure over the whole of the clip, to the left. */
  turn: number;
  marks: Moment[];
  from: string;
  into: string;
  holds: boolean;
  /** Where the figure is at its end from where it was at its beginning: metres to its left, up, ahead; noughts for a clip that ends on its spot. */
  ends: number[];
  /** The stretch that can be gone round for as long as the game likes, both 0 where there is none. */
  loopFrom: number;
  loopTo: number;
  /** From and to which height what it is done at can be, and how far ahead; noughts for a clip that cannot be told. */
  heights: number[];
  aheads: number[];
  /** What it does to somebody. */
  blow: Blow;
  /** For one half of an act of two: whom it is done with. */
  with: ClipOther[];
  /** What others can do about it. */
  answers: { clip: string; as: string; at: string; ahead: number; comes: number; after: number; touch: string }[];
  gesture: string;
  /** What of the body `Figure.aim` turns while it plays; empty for one that sends nothing off and strikes nothing with a hand. */
  aims: string;
  /** The hands that have something in it, the left one first. */
  hands: ClipHand[];
  /** Every prop it is drawn with, in a hand or beside the figure: what `makeProps` is to be asked for where it is played with `props`. */
  props: string[];
}
/** Every prop a clip is drawn with: in a hand, borne, let go of and had again, or stood beside the figure. */
function propsOf(name: ClipName): string[] {
  const c = CLIP_INFO[name], all = [c.hands?.L?.prop, c.hands?.R?.prop, c.borne?.prop, ...(c.tossed ?? []).map((t) => t.prop), ...(placesOf(name) ?? []).map((w) => w.prop)];
  return [...new Set(all.flatMap((id) => (id ? [id as string] : [])))];
}
export function clips(): ClipOf[] {
  return Flexoid.animations.map((name) => { const c = CLIP_INFO[name]; return { name, group: c.group, label: c.label, seconds: c.duration, loop: c.loop, speed: c.speed ?? 0, heading: c.heading ?? 0, travels: c.speed ? (c.travels ?? c.duration) : 0, turn: c.turn ?? 0, marks: (c.marks ?? []).map((m) => ({ kind: m.kind, bone: m.bone, at: m.t })), from: c.from ?? '', into: c.into ?? '', holds: !!c.holds, ends: [...(c.ends ?? [0, 0, 0])], loopFrom: c.loops?.[0] ?? 0, loopTo: c.loops?.[1] ?? 0, heights: [...(c.takes?.height ?? [0, 0])], aheads: [...(c.takes?.ahead ?? [0, 0])], blow: { by: c.blow?.by ?? '', bone: (c.blow && c.marks?.find((m) => m.kind === 'strike' || m.kind === 'launch')?.bone) ?? '', weight: '', at: (c.blow && c.marks?.find((m) => m.kind === 'strike' || m.kind === 'launch')?.t) ?? 0, free: c.blow?.free ?? 0, reach: c.blow?.reach ?? 0, arc: c.blow?.arc ?? 0, to: 0 }, with: partners(name), answers: RESPONSES[name].filter((r) => r.as !== 'join').map((r) => ({ clip: r.clip, as: r.as, at: r.at ?? '', ahead: r.apart, comes: r.comes ?? r.apart, after: r.after, touch: r.touch ?? '' })), gesture: c.gesture ?? '', aims: aimWay(name) ?? '', hands: (['L', 'R'] as const).flatMap((hand) => { const use = c.hands?.[hand]; return use ? [{ hand, prop: use.prop ?? '', also: [...(use.also ?? [])] }] : []; }), props: propsOf(name) }; });
}
/** The answer to a blow by the side it comes from and by how hard it lands. */
export function struckFrom(from: number, how = 'light'): StruckAnswer {
  if (!Object.hasOwn(STRUCK, how)) throw new Error(`a blow lands "light", "heavy", "down" or "dead", not "${how}"`);
  return answerFrom(from, how as Struck);
}
// ---- bodies among each other: what `Crowd`, `steer` and `Footing` of the door give

export interface Body { who?: number; at?: number[]; going?: number[]; yaw?: number; radius?: number; height?: number; mass?: number; planted?: boolean; away?: boolean }
export interface Impact { bone?: string; dir?: number[]; speed?: number; mass?: number }
const TO_RAD = Math.PI / 180, three = (v: Vector3): number[] => [v.x, v.y, v.z];
const finite = (v: number, what: string): number => { if (!Number.isFinite(v)) throw new Error(`${what} is a number`); return v; };
const roomOf = ({ at = [0, 0, 0], going = [0, 0, 0], radius = 0.3, height = 1.75, mass = 70 }: Body): Room => {
  if (!(radius > 0 && height > 0 && mass > 0)) throw new Error('a body has a radius, a height and a mass');
  return { at: pointOf(at as [number, number, number]), going: pointOf(going as [number, number, number]), radius, height, mass };
};
export class Crowd {
  private readonly rooms = new Rooms();
  private readonly all = new Map<number, Meets>();
  update(dt: number, bodies: Body[]): object[] {
    if (!(dt >= 0 && Number.isFinite(dt))) throw new Error('a frame takes 0 seconds or more');
    const seen = new Set<number>(), now = bodies.map((b) => {
      const r = roomOf(b), who = b.who ?? 0;
      if (b.yaw !== undefined) finite(b.yaw, 'the way a body faces');
      if (seen.has(who)) throw new Error(`body ${who} is there twice`);
      return seen.add(who), r;
    });
    for (const [who, m] of this.all) if (!seen.has(who)) this.rooms.remove(m), this.all.delete(who);
    bodies.forEach((b, i) => {
      const who = b.who ?? 0;
      if (!this.all.has(who)) this.all.set(who, this.rooms.add(now[i], who));
      const m = this.all.get(who)!;
      (m.room = now[i]), (m.planted = !!b.planted), (m.away = !!b.away), (m.yaw = b.yaw === undefined ? undefined : b.yaw * TO_RAD);
    });
    this.rooms.update(dt);
    return bodies.map((b) => {
      const m = this.all.get(b.who ?? 0)!;
      return { who: b.who ?? 0, push: three(m.push), shove: three(m.shove), slow: m.slow, pivot: m.pivot / TO_RAD, turn: m.turn, lean: m.lean, met: m.events.map((e) => ({ with: e.with.who, kind: e.kind, speed: e.speed, at: three(e.at), normal: three(e.normal), impact: { bone: e.contact.bone, dir: e.contact.blow ? three(e.contact.blow.dir) : [0, 0, 0], speed: e.contact.blow?.speed ?? 0, mass: e.contact.blow?.mass ?? 0 } })) };
    });
  }
}
export function steer(me: Body, others: Body[], want: number[], care = 1, ahead = 1.6): number[] {
  if (!(care >= 0 && care <= 1)) throw new Error('one cares from 0 to 1');
  finite(ahead, 'how far ahead one looks');
  const rooms = others.filter((b) => !b.away).map(roomOf);
  return three(steerRound(roomOf(me), rooms, pointOf(want as [number, number, number]), care, ahead));
}
/** The ways to be carried by somebody else. */
export function carries(): { how: string; clip: string; by: string; also: string; ahead: number }[] {
  return Object.entries(BORNE_WAYS).map(([how, w]) => {
    const o = w.also?.length ? CLIP_INFO[w.by].with![0] : null;
    return { how, clip: w.clip, by: w.by, also: o?.clip ?? '', ahead: o?.ahead ?? 0 };
  });
}
/** A thing between several who carry it. */
export class Load {
  private readonly load: Lifted;
  private readonly has = new Map<number, Figure>();
  constructor(of: string | { at: [number, number, number]; along: [number, number, number] }[], up: [number, number, number] = [0, 1, 0], hangs = false) {
    if (typeof of === 'string') {
      if (of !== 'stretcher' && of !== 'bucket') throw new Error(`nothing says how several carry "${of}"`);
      this.load = new Lifted(loadOf(of));
      return;
    }
    if (!of.length) throw new Error('a thing is carried by its handles: it has none');
    if (pointOf(up).lengthSq() < 1e-12) throw new Error('up is some way');
    this.load = new Lifted({ handles: of.map((h) => {
      const at = pointOf(h.at).toArray(), along = pointOf(h.along).normalize();
      if (along.lengthSq() < 0.5) throw new Error('a handle runs some way');
      return { at, along: along.toArray() };
    }), up, hangs });
  }
  private known(handle: number): number {
    if (!this.load.of.handles[handle]) throw new Error('it has no such handle: they are numbered from 0');
    return handle;
  }
  by(handle: number, who: Figure, hand: 'L' | 'R', how: string = 'hand', weight = 1): void {
    if (how !== 'hand' && how !== 'shoulder') throw new Error('a handle is had in the "hand" or on the "shoulder"');
    if (!(weight >= 0 && weight <= 1)) throw new Error("a handle is somebody's from 0 to 1");
    this.known(handle);
    if (hand !== 'L' && hand !== 'R') throw new Error(`a hand is "L" or "R", not "${hand as string}"`);
    this.load.by(handle, who.out(false), hand, how, weight), this.has.set(handle, who);
  }
  leave(handle: number): void {
    this.load.leave(this.known(handle)), this.has.delete(handle);
  }
  update(): Float32Array {
    for (const f of this.has.values()) f.out(true);
    this.load.update();
    for (const f of this.has.values()) f.out(false);
    const at = new Float32Array(12);
    rows(this.load.matrix.elements, at, 0);
    return at;
  }
  shortBy(handle: number): number {
    return this.load.short.get(this.known(handle)) ?? 0;
  }
}

export class Footing {
  private readonly body: Balancer;
  constructor(height = 1.75, mass?: number) {
    this.body = new Balancer({ height: height > 0 && Number.isFinite(height) ? height : 1.75, ...(mass !== undefined && mass > 0 ? { mass } : {}) });
  }
  hit({ bone = 'Chest', dir = [0, 0, 0], speed = 0, mass = 0 }: Impact, braced = 0.5, yaw?: number): object {
    if (!(speed >= 0 && mass >= 0)) throw new Error('a blow has a speed and a mass');
    if (!(braced >= 0 && braced <= 1)) throw new Error('a body is braced from 0 to 1');
    if (!(BONE_NAMES as readonly string[]).includes(bone)) throw new Error(`no bone is called ${bone}`);
    const c = { bone: bone as (typeof BONE_NAMES)[number], at: new Vector3(), blow: { dir: pointOf(dir as [number, number, number]), speed, mass } };
    const u = this.body.hit(c, braced, yaw === undefined ? undefined : finite(yaw, 'the way a body faces') * TO_RAD);
    return { kind: u?.kind ?? 'none', clip: u?.kind === 'step' ? u.clip : '', mirror: u?.kind === 'step' && !!u.mirror, velocity: u?.kind === 'fall' ? three(u.velocity) : [0, 0, 0], out: u?.kind === 'fall' ? u.out : 0 };
  }
  shove(accel: number[], dt: number): void {
    this.body.shove(pointOf(accel as [number, number, number]), finite(dt, 'a time'));
  }
  land(drop: number, speed = 0): string {
    return this.body.land(finite(drop, 'a drop'), finite(speed, 'a speed'));
  }
  update(dt: number): object {
    const { carry, stepped } = this.body.update(finite(dt, 'a time'));
    return { carry: three(carry), stepped };
  }
  tilt(yaw: number): { back: number; aside: number } {
    return this.body.tilt(finite(yaw, 'the way a body faces') * TO_RAD);
  }
  state(): string {
    return this.body.state;
  }
  down(): void {
    this.body.down();
  }
  canRise(): boolean {
    return this.body.canRise;
  }
  rise(): void {
    this.body.rise();
  }
  up(): void {
    this.body.up();
  }
}
/** The expressions a face can wear, by name. */
export function expressions(): string[] {
  return [...FACE_NAMES];
}
/** The shapes a face is moved by, in the order `Pose.face` and `Shapes.of` number them. */
export function faceShapes(): string[] {
  return [...FACE_SHAPES];
}
/** The one picture that all flat triangles are painted from. */
export function facetPicture(): Uint8Array {
  return netPicture();
}
/** The bones, in the order a vertex numbers them and `Pose.bones` has them. */
export function bones(): string[] {
  return [...BONE_NAMES];
}

/** A prop of the library's. */
export interface PropOf {
  id: string;
  label: string;
  about: string;
  kind: string;
  /** Its colours, by name. */
  channels: string[];
  /** Its parts that move, by name (`Figure.work`). */
  parts: string[];
}
export function props(): PropOf[] {
  return listProps().map((p) => ({ id: p.id, label: p.label, about: p.about, kind: p.kind ?? '', channels: Object.keys(p.channels), parts: Object.keys(p.moves ?? {}) }));
}
/** A colour of a prop: which of `PropOf.channels`, and what it is to be, as "#rrggbb". */
export interface Coloured {
  channel: string;
  color: string;
}
/** A prop that is wanted. */
export interface Prop {
  id: string;
  /** What it goes by, where that is not its id. */
  key?: string;
  colors?: Coloured[];
  /** "pristine", "worn", "ragged" or "torn"; worn, unless given. */
  condition?: string;
  /** The size of the hand and of the body it is for, against those of an adult of 1.75 m: 1, unless given. */
  hand?: number;
  body?: number;
  /** As one stiff mesh, its parts where they lie at rest and without its smallest pieces. */
  whole?: boolean;
}
/** Where a thing the outfit keeps is now, or a prop, or a part of one. */
export interface Placed {
  id: string;
  /** Whether it is seen: in a bag it is not. */
  shown: boolean;
  /** Three rows of four, from the thing's own space to the figure's; of a rope or a net twelve numbers for each of its bones. */
  at: Float32Array;
  /** How far it is in each of the shapes that bend it, where it has some, as `Shapes.of` numbers them. */
  shapes: Float32Array;
  /** Whether it has cloth that the wind moves: the last three of its `shapes`. */
  cloth: boolean;
}
/** The wind, for what has cloth that moves in it: metres a second, and the way it blows to, degrees to the left of +Z. */
export interface Wind {
  speed?: number;
  heading?: number;
}
/** Props that are made. */
export interface Props {
  /** In the order they were asked for: their meshes in `Level.things`, by key, and those of their parts by key and part. */
  levels: Level[];
  /** How each lies when nobody has it, in its own space. */
  lying: Placed[];
  /** How each stands by itself, for one that a figure has set down: upright, with the middle of its foot at the origin. One with nothing to stand on is as in `lying`. */
  standing: Placed[];
  /** What `Figure.bring` needs. */
  kept: Uint8Array;
}

/** The rope a part of a prop is the mesh of, if it is one, and whether it is the open shape that comes in the place of the other. */
function ropeOf(id: string, part: string): { name: string; def: PropCord; spread: boolean } | null {
  const def = getProp(id), name = cordParts(def)[part];
  return name ? { name, def: def!.cords![name], spread: name !== part } : null;
}
/** The shapes that bend a prop's mesh, or that of a part of it, in the order they are numbered by. */
function shapesOf(p: PropPackData['props'][number], part: string): string[] {
  const def = getProp(p.id), rope = ropeOf(p.id, part);
  if (rope) return rope.def.opens?.to && !rope.spread ? [OPEN] : [];
  if (p.whole || (part && !def?.draws?.with?.includes(part))) return [];
  return [...(def?.draws ? [DRAW] : []), ...Object.entries(def?.moves ?? {}).flatMap(([name, mv]) => (mv.shift ? [name] : []))];
}
/** Which prop of a pack a mesh is of, and which part of it. */
function whichOf(d: PropPackData, id: string): [PropPackData['props'][number], string] {
  const cut = id.indexOf('/');
  return [d.props.find((p) => p.key === (cut < 0 ? id : id.slice(0, cut)))!, cut < 0 ? '' : id.slice(cut + 1)];
}
/** The meshes of a prop out of a pack as they are now, in the space of whatever it is in: its own, those of its parts, its ropes. */
function placed(object: Object3D, d: PropPackData): Placed[] {
  const out: Placed[] = [], key = object.name, [p] = whichOf(d, key);
  object.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    let shown = true;
    for (let x: Object3D | null = m; x; x = x.parent) shown &&= x.visible;
    const part = m.name.slice(key.length + 1), rope = ropeOf(p.id, part), cord = rope && cordOf(object, rope.name), names = shapesOf(p, part), is = { id: part ? `${key}/${part}` : key, shown, cloth: names.includes(CLOTH[0]) };
    if (!rope || !cord) {
      const at = new Float32Array(12);
      rows(m.matrixWorld.elements, at, 0);
      return void out.push({ ...is, at, shapes: Float32Array.from(names, (name) => { const k: number | undefined = m.morphTargetDictionary?.[name]; return k === undefined ? 0 : m.morphTargetInfluences![k]; }) });
    }
    const R = cord.rows(rope.spread), at = new Float32Array(R.length), M = object.matrixWorld.elements;
    for (let i = 0; i < R.length; i += 12) for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) at[i + r * 4 + c] = M[r] * R[i + c] + M[4 + r] * R[i + 4 + c] + M[8 + r] * R[i + 8 + c] + (c === 3 ? M[12 + r] : 0);
    out.push({ ...is, at, shapes: Float32Array.from(names, () => cord.open) });
  });
  return out;
}

/** How a prop is turned to stand on its foot, and where that is on it; one with nothing to stand on as it is. */
function uprightOf({ id, hand, body }: Pick<PropPackData['props'][number], 'id' | 'hand' | 'body'>): { turn: Quaternion; foot: Vector3 } {
  const { foot, up } = propSpots(id, { hand, body }) ?? {};
  return foot && up ? { turn: new Quaternion().setFromUnitVectors(new Vector3(...up), UP), foot: new Vector3(...foot) } : { turn: new Quaternion(), foot: new Vector3() };
}
/** Props in one call. Of `Making` it takes `levels`, `atlas` and `style`. */
export function makeProps(of: Prop[], how: Making = {}): Props {
  if (!of.length) throw new Error('no props are asked for');
  const asks = of.map((o): PropAsk => {
    const def = getProp(o.id), key = o.key || o.id, colors: Record<string, string> = {};
    if (!def) throw new Error(`there is no prop "${o.id}"`);
    if (key in CARRY_NAMES || key.includes('/')) throw new Error(`a prop cannot go by "${key}"`);
    if (of.some((x) => x !== o && (x.key || x.id) === key)) throw new Error(`two props go by "${key}": give one of them another key`);
    for (const c of o.colors ?? []) {
      if (!Object.hasOwn(def.channels, c.channel)) throw new Error(`the prop "${o.id}" has no colour "${c.channel}"`);
      colors[c.channel] = c.color;
    }
    if (o.condition && !(CONDITIONS as readonly string[]).includes(o.condition)) throw new Error(`a prop is "pristine", "worn", "ragged" or "torn", not "${o.condition}"`);
    for (const k of [o.hand, o.body]) if (k !== undefined && !(k > 0)) throw new Error('a prop is made for a hand and a body that have a size');
    return { id: o.id as PropId, key, colors, condition: (o.condition || undefined) as Condition | undefined, hand: o.hand, body: o.body, whole: o.whole };
  });
  if (how.style !== undefined && !(STYLE_NAMES as readonly string[]).includes(how.style)) throw new Error(`there is no style "${how.style}"`);
  const surface = how.style === undefined ? undefined : resolveStyle(how.style as StyleName).surface;
  const wanted = optionsOf(how), all = wanted.map((o) => propPackData(asks, o, surface)), first = all[0];
  // (a rope without its mesh has one vertex a bone: where its rings are is what `Cord.rows` tells)
  const laid = (a: GameArrays, def: PropCord): GameArrays => {
    const at = cordBones(def), n = at.length, per = a.color.length / (a.position.length / 3);
    return { position: Float32Array.from(at.flatMap((z) => [0, 0, z])), normal: Float32Array.from(at.flatMap(() => [0, 1, 0])), uv: a.uv && new Float32Array(n * 2), inkId: a.inkId && new Uint8Array(n), color: new Uint16Array(n * per), skinIndex: new Uint8Array(0), skinWeight: new Uint8Array(0), index: new Uint16Array([0, 1, 2]), shapes: null, turns: null, tints: null };
  };
  const game = light(first.game);
  game.things = first.game.things?.map((t) => { const [p, part] = whichOf(first, t.id), rope = ropeOf(p.id, part); return { id: t.id, arrays: rope ? laid(t.arrays, rope.def) : few(t.arrays) }; });
  const kept = packProps({ game, props: first.props }), pack = new PropPack(unpackProps(kept)), lying: Placed[] = [], standing: Placed[] = [];
  for (const { key, id, hand, body } of first.props) {
    const o = pack.make(key)!;
    o.updateMatrixWorld(true);
    lying.push(...placed(o, first));
    const { turn, foot } = uprightOf({ id, hand, body });
    o.quaternion.copy(turn), o.position.set(-foot.x, -foot.y, -foot.z).applyQuaternion(turn);
    o.updateMatrixWorld(true);
    standing.push(...placed(o, first));
  }
  const levels = all.map((d, i) => levelOf(d.game, wanted[i].lod!, (id, a) => { const [p, part] = whichOf(d, id), rope = ropeOf(p.id, part); return [rope ? roped(a, rope.def, rope.spread) : a, shapesOf(p, part)]; }));
  return { levels, lying, standing, kept };
}
const windOf = ({ speed = 1, heading = 0 }: Wind): { speed: number; heading: number } => {
  if (!(speed >= 0 && Number.isFinite(speed) && Number.isFinite(heading))) throw new Error('a wind has a speed of 0 or more, and a way it blows to');
  return { speed, heading };
};
/** A prop that nobody has, as it is at this moment: a pose with that one thing in it, out of `Props.standing` or `lying`. The wind is told in the thing's own space. */
export function alone(all: Placed[], key: string, wind: Wind = {}, time: number = 0): Pose {
  const w = windOf(wind);
  if (!Number.isFinite(time)) throw new Error('a time is a number of seconds');
  const props = all.filter((p) => p.id === key || p.id.startsWith(`${key}/`)).map((p) => ({ ...p, shapes: p.shapes.slice() }));
  if (!props.length) throw new Error(`there is no prop "${key}" among them`);
  for (const p of props) if (p.cloth) p.shapes.set(flownAt([p.at[2], p.at[6], p.at[10]], w, time), p.shapes.length - 3);
  return { bones: new Float32Array(0), face: new Float32Array(0), things: [], props, places: [], grips: new Float32Array(0), eye: [0, 0, 0], hips: [0, 0, 0], stands: [false, false] };
}

/** How a clip is played. */
export interface Playing {
  /** Seconds in which it takes over from what plays: 0.25, unless given. */
  fade?: number;
  /** Whether it goes round; as the clip says, unless given. */
  loop?: boolean;
  speed?: number;
  /** Seconds into it at which it begins. */
  at?: number;
  /** The other way round, left for right; as the figure is, unless given. */
  mirror?: boolean;
  /** Whether it has what the clip was drawn with, out of what it was brought, for as long as this clip plays. */
  props?: boolean;
  /** Props by their keys, to have in place of what the clip was drawn with. To name one is to ask for `props`. */
  prefer?: string[];
}
/** A gesture laid over the clip that plays. */
export interface Gesturing {
  fade?: number;
  loop?: boolean;
  speed?: number;
  /** What of the body it takes: as the clip says, or both arms and the head. */
  part?: 'L' | 'R' | 'both' | 'head' | 'upper';
  /** Seconds into it at which it stays until it is let go. */
  hold?: number;
  mirror?: boolean;
  /** As in `Playing`, for as long as the gesture is on. */
  props?: boolean;
  prefer?: string[];
}
/** How it is to go about on foot. */
export interface Going {
  /** The clip it stands in where it does not go: "Idle", unless given. */
  idle?: string;
  /** Past a fast run every step becomes a longer leap; else the fastest is a sprint. */
  leaps?: boolean;
  /** It is moved by the game, at this very speed and this very way, and only the legs are to go with it. */
  now?: boolean;
}
/** Over the ground, for whoever moves a figure: metres a second, and degrees to the left of the way it faces. */
export interface Gone { speed: number; heading: number }
/** The clip somebody who goes about stands in, and what their fastest is. */
function idleOf({ idle = 'Idle' }: Going): ClipName {
  if (!Object.hasOwn(CLIP_INFO, idle)) throw new Error(`there is no clip "${idle}"`);
  return idle as ClipName;
}
const topOf = ({ leaps }: Going) => (leaps ? 'leaps' : 'sprint');
/** The clips `Figure.go` makes its steps of, and the one it stands in. */
export function gaits(how: Going = {}): string[] {
  return [idleOf(how), ...Locomotion.ladder(topOf(how)), ...FACING_WAYS.flat()];
}
/** A moment that was passed: a foot that comes down, a blow that lands. */
export interface Mark {
  kind: string;
  /** The bone that does it. */
  bone: string;
  clip: string;
  /** Where in the clip it lies, in seconds. */
  at: number;
}
/** A figure as it stands at this moment, in its own space: metres, up is +Y, it looks along +Z and stands on 0. */
export interface Pose {
  /** Twelve numbers a bone, three rows of four: from where a vertex was made to where it is. */
  bones: Float32Array;
  /** How much of each shape of the face there is, 0 to 1, in the order of `faceShapes`; empty where the face does not move. */
  face: Float32Array;
  things: Placed[];
  /** The props it has: a mesh of `Props.levels` each, by the same name. */
  props: Placed[];
  /** Of an animal: the places on it to hang something on or to bring something to, by name. */
  places?: Placed[];
  /** Where each hand has what it holds, or would have a handle: the left one's three rows of four, then the right one's. */
  grips: Float32Array;
  /** Between its eyes. */
  eye: [number, number, number];
  /** Where its hips are: a ball about them as wide as `Person.reach` has all of it in. */
  hips: [number, number, number];
  /** Whether its left foot and its right one bear its weight; known only where it was told of the ground. */
  stands: [boolean, boolean];
}

/** Refuses what is no part of the body for a gesture. */
function partly(part?: string): void {
  if (part !== undefined && !['L', 'R', 'both', 'head', 'upper'].includes(part)) throw new Error(`a gesture takes "L", "R", "both", "head" or "upper" of the body, not "${part}"`);
}

const _m = new Matrix4(), _v = new Vector3();
const rows = (e: ArrayLike<number>, out: Float32Array, o: number): void => { for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out[o + r * 4 + c] = e[c * 4 + r]; };

/** The props a clip or a gesture was asked for with: those of the clip that plays have no action here. */
interface Act {
  by: AnimationAction | null;
  props: ClipProp[];
}
/** The props a clip is to have rather than its own, and which of the pack's each is. */
interface Wants {
  prefer: PropId[];
  keys: Partial<Record<PropId, string>>;
}
/** Whether two things are the same prop of a pack, the same way round. */
const alike = (a: Object3D, b: Object3D): boolean => a.name === b.name && !a.userData.mirrored === !b.userData.mirrored;

/** A figure that moves: its clips, its face, its hands. Every one is of the thread it was made on; several of the same person can be made from one `kept`. */
const UP = new Vector3(0, 1, 0);
const pointOf = (at: [number, number, number]): Vector3 => {
  if (!at.every(Number.isFinite)) throw new Error('a point is three numbers, in metres');
  return new Vector3(...at);
};
export class Figure {
  private readonly who: Flexoid;
  private head: Mesh | null = null;
  private passed: Mark[] = [];
  /** What stands for the game's own in a hand that is closed on it. */
  private readonly theirs = { L: new Object3D(), R: new Object3D() };
  /** What it is in: a prop of a clip that is the world's stands there. */
  private readonly round = new Group();
  /** What props it was brought. */
  private pack: PropPack | null = null;
  /** The props it has, in the order it got them, each with the pack it is of; and those it was told to take, which it keeps when a clip is over. */
  private has: { object: Object3D; of: PropPackData; own: boolean }[] = [];
  private acts: Act[] = [];
  /** Its legs, from the first time it goes about; whether it does so now, and what was asked of it. */
  private legs: Locomotion | null = null;
  private goes = false;
  private now = false;
  private want = 0;
  /** What is laid over the clips: its feet on the ground, what it aims at, what it watches, and where its hands are sent. */
  private feet: Planter | null = null;
  private aims: Pointer | null = null;
  private eye: Watcher | null = null;
  private readonly sent: Record<'L' | 'R', { at: Vector3; weight: number } | null> = { L: null, R: null };
  private hands: Toucher | null = null;
  private bent: { back: number; aside: number; turn: number; lean: number } | null = null;
  private beside: Figure | null = null;
  /** Who carries it, one or two of them; and where that has it, once an `update` has found out. */
  private borne: Borne | null = null;
  private bearers: Figure[] = [];
  private walks = false;
  private lies: { at: [number, number, number]; yaw: number } | null = null;
  private readonly laid: Record<'L' | 'R', Figure | null> = { L: null, R: null };
  /** Where it is in the game's world, and turned how far; and whether its eyes were sent somewhere of their own. */
  private readonly at = new Vector3();
  private yaw = 0;
  private looks = false;
  /** The wind where it is, and how long that has blown: another moment of it for every figure. */
  private air = { speed: 1, heading: 0 };
  private aired = 0;

  /** `kept`: what `make` gave with the person. `seed`: what its blinks and glances come of, another for every figure of a scene. */
  constructor(kept: Uint8Array, seed: number = 1) {
    this.who = Flexoid.fromGameData(unpackGame(kept));
    this.who.seed = seed;
    this.round.add(this.who.object);
    this.who.onMark = (m, clip) => { this.passed.push({ kind: m.kind, bone: m.bone, clip, at: m.t }); };
    this.findHead();
  }
  private findHead(): void {
    let head: Mesh | null = null;
    this.who.object.traverse((o: Object3D) => { const m = o as Mesh; if (m.isMesh && m.morphTargetInfluences && !head) head = m; });
    this.head = head;
  }
  /** Be somebody else from now on, who was made meanwhile (`Person.kept`): whatever plays goes on from the moment it is at. */
  change(kept: Uint8Array): void {
    this.who.setGameData(unpackGame(kept));
    this.findHead(), this.tidy();
    // (another skeleton stands as it was made until a clip is laid on it: the pose it had, and nothing is passed on the way)
    this.update(0);
  }

  /** Play a clip of the library's in place of the one before; how many seconds it takes. */
  play(clip: string, how: Playing = {}): number {
    if (!Object.hasOwn(CLIP_INFO, clip)) throw new Error(`there is no clip "${clip}"`);
    const wants = this.wanted(how);
    this.stand();
    const { duration } = this.who.play(clip as ClipName, { fade: how.fade, loop: how.loop, speed: how.speed, at: how.at, mirror: how.mirror }).getClip();
    this.act(null, clip as ClipName, wants, how.mirror);
    return duration;
  }
  /** What a clip is done at from now on; where everything then is, as this figure plays the clip. */
  workAt(clip: string, place: Workplace = {}): WorkSpot[] {
    this.who.workAt(clip as ClipName, placeOf(clip, place) ?? null);
    return ((this.who.getClip(clip as ClipName).userData.world ?? []) as { thing: string; at: [number, number, number] }[]).map((w) => ({ what: w.thing, at: w.at }));
  }
  /** Lay a clip's arms over what plays: a wave while it walks. */
  gesture(clip: string, how: Gesturing = {}): void {
    if (!Object.hasOwn(CLIP_INFO, clip)) throw new Error(`there is no clip "${clip}"`);
    partly(how.part);
    const wants = this.wanted(how), by = this.who.gesture(clip as ClipName, { fade: how.fade, loop: how.loop, speed: how.speed, part: how.part, hold: how.hold, mirror: how.mirror });
    this.act(by, clip as ClipName, wants, how.mirror);
  }
  /** Go on foot, at so many metres a second and any way: `heading` in degrees to the left of the way it faces. Until a clip is played. */
  go(speed: number, heading: number = 0, how: Going = {}): void {
    if (!(speed >= 0 && Number.isFinite(speed) && Number.isFinite(heading))) throw new Error('it goes at a speed of 0 or more, one way or another');
    const idle = idleOf(how);
    if (this.legs?.idle !== idle) this.stand(), (this.legs = new Locomotion(this.who, { idle, fit: true }));
    (this.legs.top = topOf(how)), (this.legs.heading = heading), (this.want = speed), (this.now = !!how.now);
    if (this.goes) return;
    this.goes = true;
    this.legs.reset();
    this.act(null, idle, null);
  }
  /** The speed and the way its feet are drawn for since the last `update`. */
  going(): Gone {
    return this.goes ? { speed: this.legs!.speed, heading: this.legs!.way } : { speed: 0, heading: 0 };
  }
  /** It goes about no longer: a clip is played. */
  private stand(): void {
    if (this.goes) this.legs!.reset();
    this.goes = false;
  }
  /** Let the gestures go: all of them, or those that have something of a part of the body. */
  letGo(part?: Gesturing['part']): void {
    partly(part);
    this.who.gesture(null, { part });
  }
  /** A knock that whatever plays goes on under: from a side, degrees to the left of the way it faces. */
  jolt(from: number = 0, much: number = 1): void {
    this.who.bearing.jolt(from, much);
  }
  /** Everything stops, and it stands as it was made. */
  stop(): void {
    this.stand();
    this.feet?.reset(), this.aims?.release(), this.eye?.release();
    if (this.bent) (this.bent = null), leanTrunk(this.who, this.who.object, 0), turnChest(this.who, this.who.object, 0);
    if (this.hands) this.hands.back = this.hands.aside = 0;
    this.carriedOff();
    this.hands?.release(), (this.hands = this.beside = this.laid.L = this.laid.R = null);
    for (const h of ['L', 'R'] as const) if (this.sent[h]) (this.sent[h] = null), reachEnd(this.who, h);
    this.who.stop();
    this.over(this.acts);
  }
  /** How many seconds into its clip it is. */
  time(): number {
    return this.who.clipTime;
  }
  /** The clip that plays, or the gestures, at another speed from where they are. */
  pace(speed: number): boolean {
    return this.who.pace(speed);
  }
  paceGesture(speed: number, part?: Gesturing['part']): boolean {
    partly(part);
    return this.who.paceGesture(speed, part);
  }
  /** The clip stays as it is, from now on or from the moment it comes to `at`, until `resume`. */
  pause(at?: number): boolean {
    return this.who.pause(at);
  }
  resume(): boolean {
    return this.who.resume();
  }
  /** Wear an expression whatever plays, so much of it (0 to 1), and with the body too if `body`. */
  express(face: string, amount: number = 1, body: boolean = false): void {
    if (!(FACE_NAMES as string[]).includes(face)) throw new Error(`there is no expression "${face}"`);
    this.who.express(face as FaceName, { amount, body });
  }
  /** Wear what the clip asks for again. */
  atEase(seconds: number = 0): void {
    if (!(seconds >= 0)) throw new Error('a face takes 0 seconds or more to come');
    this.who.express(null, { body: false, over: seconds });
  }
  /** Wear one face or several at once, and take so many seconds to get there. */
  wear(faces: { face: string; amount?: number }[], seconds: number = 0): void {
    if (!(seconds >= 0)) throw new Error('a face takes 0 seconds or more to come');
    for (const { face, amount = 1 } of faces) {
      if (!(FACE_NAMES as string[]).includes(face)) throw new Error(`there is no expression "${face}"`);
      if (!(amount >= 0 && amount <= 1)) throw new Error('a face is worn from 0 to 1');
    }
    this.who.expression.wear(faces as { face: FaceName; amount?: number }[], seconds);
  }
  /** Say something: the mouth works at it, for so many seconds, or as long as it takes. How long that is. */
  say(text: string, seconds?: number): number {
    return this.who.expression.say(text, seconds);
  }
  /** Speak without words, for as long as this is on. */
  talk(on: boolean): void {
    this.who.expression.talking = on;
  }
  /** Look at a point in its own space, with the eyes. */
  lookAt(at: [number, number, number]): void {
    this.looks = true;
    this.who.expression.lookAt(new Vector3(at[0], at[1], at[2]));
  }
  /** Look where it will again. */
  lookAway(): void {
    this.looks = false;
    this.who.expression.lookAt(this.eye?.on ?? null);
  }
  /** Turn the head to a point, and the chest with it as much as that is to help; the eyes too, unless they were sent elsewhere. */
  watch(at: [number, number, number], chest: number = 0, seconds: number = 0): void {
    if (!(chest >= 0 && chest <= 1)) throw new Error('the chest helps from 0 to 1');
    if (!(seconds >= 0)) throw new Error('a look takes 0 seconds or more');
    const to = pointOf(at);
    this.eye ??= new Watcher(this.who);
    this.eye.turn(to, seconds), (this.eye.chest = chest);
    if (!this.looks) this.who.expression.lookAt(to, false, seconds > 0);
  }
  watchOff(seconds: number = 0): void {
    if (!(seconds >= 0)) throw new Error('a look takes 0 seconds or more');
    if (!this.eye) return;
    this.eye.turn(null, seconds);
    if (!this.looks) this.who.expression.lookAt(null);
  }
  /** Aim what plays, by degrees to its left and up, or at a point. */
  aim(yaw: number, pitch: number): void {
    if (!(Number.isFinite(yaw) && Number.isFinite(pitch))) throw new Error('an aim is so many degrees to the left, and so many up');
    const a = (this.aims ??= new Pointer(this.who));
    (a.at = null), (a.on = true), (a.yaw = yaw), (a.pitch = pitch);
  }
  aimAt(at: [number, number, number]): void {
    (this.aims ??= new Pointer(this.who)).at = pointOf(at);
  }
  aimOff(): void {
    if (this.aims) (this.aims.on = false), (this.aims.at = null);
  }
  aimShort(): number {
    return this.aims?.short ?? 0;
  }
  /** Bring a hand to a point, so much of the way. */
  reach(hand: 'L' | 'R', at: [number, number, number], weight: number = 1): void {
    if (!(weight >= 0 && weight <= 1)) throw new Error('a hand goes from 0 to 1 of the way');
    this.sent[hand] = { at: pointOf(at), weight };
  }
  reachOff(hand: 'L' | 'R'): void {
    if (this.sent[hand]) (this.sent[hand] = null), reachEnd(this.who, hand);
  }
  /** Lean over whatever plays: the trunk back and to its left, the shoulders turned to its left and leant to it, degrees. */
  bend(back: number, aside = 0, turn = 0, lean = 0): void {
    if (![back, aside, turn, lean].every(Number.isFinite)) throw new Error('a body leans so many degrees');
    this.bent = { back, aside, turn, lean };
  }
  /** Whom it is with in a clip for two: its hands go where that one's body is. */
  with(other: Figure): void {
    if (other === this) throw new Error('a figure is with somebody else, not with itself');
    this.hands ??= new Toucher(this.who);
    this.beside = other;
  }
  withOff(): void {
    this.beside = null;
  }
  /** Lay a hand on somebody else, whatever either of them does. */
  touch(hand: 'L' | 'R', other: Figure, where: string, side: 'L' | 'R' = 'L', weight: number = 1, meet: number = 0.35): void {
    for (const s of [hand, side]) if (s !== 'L' && s !== 'R') throw new Error(`a hand is "L" or "R", not "${s as string}"`);
    if (other === this) throw new Error('a figure is with somebody else, not with itself');
    if (!(weight >= 0 && weight <= 1)) throw new Error('a hand goes from 0 to 1 of the way');
    if (!(meet >= 0)) throw new Error('a hand comes 0 metres or more to meet another');
    const spot = spotOf(where as BodySpotName, side, other.who.rig);
    (this.hands ??= new Toucher(this.who)).hold(hand, spot, weight, other.who, meet);
    this.laid[hand] = other;
  }
  touchOff(hand: 'L' | 'R'): void {
    this.hands?.letGo(hand);
  }
  touchShort(hand: 'L' | 'R'): number {
    return this.hands?.short[hand] ?? 0;
  }
  /** Be carried by somebody: `carries` names the ways. Those who carry are updated first. */
  carriedBy(by: Figure, how: string, weight: number = 1, also: Figure | null = null): void {
    if (by === this || also === this || also === by) throw new Error('a figure is carried by somebody else, not by itself');
    if (!(weight >= 0 && weight <= 1)) throw new Error('somebody is carried from 0 to 1');
    if (!Object.hasOwn(BORNE_WAYS, how)) throw new Error(`nobody is carried "${how}"`);
    (this.borne ??= new Borne(this.who)).on(by.who, how as BorneWay, weight, also?.who ?? null);
    (this.walks = how === 'beside'), (this.bearers = also ? [by, also] : [by]);
  }
  carriedOff(): void {
    this.borne?.off(), (this.borne = this.lies = null), (this.bearers = []);
  }
  carriedAt(): { at: [number, number, number]; yaw: number } {
    return this.lies ?? { at: this.at.toArray(), yaw: this.yaw };
  }
  carriedShort(): [number, number, number, number] {
    return this.lies ? this.borne!.short : [0, 0, 0, 0];
  }
  /** Its body out in the game's world, where it stands or is carried, and home again. */
  out(there: boolean): Flexoid {
    const root = this.who.object;
    if (there) root.position.fromArray(this.lies?.at ?? this.at.toArray()), root.quaternion.setFromAxisAngle(UP, ((this.lies?.yaw ?? this.yaw) * Math.PI) / 180);
    else root.position.set(0, 0, 0), root.quaternion.identity();
    return this.who;
  }
  /** The ground it stands on, and where it is on it. */
  ground(height: (x: number, z: number, from: number) => number): void {
    this.feet ??= new Planter(this.who);
    this.feet.terrain = { ground: height };
    this.feet.on = true;
  }
  place(at: [number, number, number], yaw: number): void {
    const to = pointOf(at);
    if (!Number.isFinite(yaw)) throw new Error('it is turned so many degrees to its left');
    if (this.feet && to.distanceTo(this.at) > 1.5) this.feet.reset();
    this.at.copy(to), (this.yaw = yaw);
  }
  groundOff(): void {
    if (this.feet) this.feet.on = false;
  }
  /** What props there are for it from now on: `Props.kept`. */
  bring(kept: Uint8Array): void {
    this.pack = new PropPack(unpackProps(kept));
  }
  /** Take a thing the outfit keeps, or a prop it was brought by its key, into a hand, and put it back where it is kept, or a prop there where nothing hangs. A clip that draws or stows one does that by itself. */
  take(thing: string, hand: 'L' | 'R' = 'R'): void {
    const kept = this.who.thing(thing as CarryId);
    if (kept) return this.free(hand), void this.who.hold(kept, hand);
    const id = this.idOf(thing);
    if (!id) throw new Error(thing in CARRY_NAMES ? `the outfit keeps nothing at "${thing}"` : `there is no prop "${thing}" here: bring it first`);
    // (the other way round in the hand it was not made for)
    const own = propHand(id), o = this.pack!.make(thing, { mirror: !!own && own !== hand })!;
    this.free(hand);
    this.has.push({ object: o, of: this.pack!.data, own: true });
    this.who.hold(o, hand);
    this.tidy();
  }
  putBack(hand: 'L' | 'R', thing: string): void {
    this.free(hand);
    this.who.stow(hand, thing as CarryId);
  }
  /** Close a hand round something of the game's own, a handle so many metres across and deep, and let go of what it has. */
  grasp(hand: 'L' | 'R', thick: [number, number] = [0.03, 0.03]): void {
    if (!(thick[0] > 0 && thick[1] > 0)) throw new Error('a handle is thicker than nothing, across and deep');
    this.free(hand);
    this.who.hold(this.theirs[hand], hand, { thick });
    this.tidy();
  }
  open(hand: 'L' | 'R'): void {
    this.free(hand);
    this.who.putAway(hand);
    this.tidy();
  }
  /** A part of a prop it has, so much of its way (0 to 1). Whether the prop has such a part. */
  work(prop: string, part: string, much: number): boolean {
    this.tidy();
    const all = this.has.filter((h) => h.object.name === prop);
    if (!all.length) throw new Error(`it has no prop "${prop}"`);
    return all.map((h) => !!propPart(h.object, part, much)).some((had) => had);
  }

  /** Where a prop it has stands, or would if it were let down as it is, in the game's world: the middle of its foot, and how it is turned. */
  standsAt(prop: string): { at: [number, number, number]; yaw: number } {
    this.tidy();
    const h = this.has.find((x) => x.object.name === prop);
    if (!h) throw new Error(`it has no prop "${prop}"`);
    const { turn, foot } = uprightOf(whichOf(h.of, prop)[0]), m = h.object.matrixWorld;
    this.round.updateMatrixWorld(true);
    const ahead = new Vector3(0, 0, 1).applyQuaternion(turn.invert()).transformDirection(m);
    return { at: foot.applyMatrix4(m).applyQuaternion(new Quaternion().setFromAxisAngle(UP, (this.yaw * Math.PI) / 180)).add(this.at).toArray(), yaw: (Math.atan2(ahead.x, ahead.z) * 180) / Math.PI + this.yaw };
  }
  /** The wind where it is, for the cloth of what it carries: from now on, told in the game's world. */
  wind(wind: Wind): void {
    this.air = windOf(wind);
  }

  /** Which prop of the library's one of its own is, by its key. */
  private idOf(key: string): PropId | null {
    return this.pack?.data.props.find((p) => p.key === key)?.id ?? null;
  }
  /** Which props are to be had with a clip: none, or those it was drawn with, but for the ones that are named. */
  private wanted(how: Playing | Gesturing): Wants | null {
    const prefer: PropId[] = [], keys: Wants['keys'] = {};
    for (const key of how.prefer ?? []) {
      const id = this.idOf(key);
      if (!id) throw new Error(`there is no prop "${key}" here: bring it first`);
      prefer.push(id), (keys[id] ??= key);
    }
    return this.pack && (how.props ?? prefer.length > 0) ? { prefer, keys } : null;
  }
  /** What a clip has with it from now on, or a gesture; the props of the clip before are gone, but for those this one has as well. */
  private act(by: AnimationAction | null, clip: ClipName, wants: Wants | null, mirror?: boolean): void {
    const now: Act = { by, props: wants ? this.who.propsFor(clip, { mirror, ...wants, pack: this.pack!, only: true }) : [] }, used: Object3D[] = [], over: Act[] = [];
    // (one that was sent away by this, and what another has in a hand that is this one's now)
    const on = this.who.gestureActions, gone = (a: Act): boolean => a.by === by || (!!a.by && !on.includes(this.who.renewed(a.by))), inHand = (p: ClipProp): boolean => !p.world && !p.borne;
    for (const a of this.acts) {
      const ends = (p: ClipProp): boolean => gone(a) || (inHand(p) && now.props.some((q) => inHand(q) && q.hand === p.hand));
      over.push({ by: a.by, props: a.props.filter(ends) });
      a.props = a.props.filter((p) => !ends(p));
    }
    const old = over.flatMap((a) => a.props.map((p) => p.object));
    for (const p of now.props) {
      // (the very thing the hand has already, or the clip before had, goes on being that)
      const same = [this.who.holding(p.hand), ...old].find((o) => o && !used.includes(o) && this.has.some((h) => h.object === o) && alike(o, p.object));
      if (same) p.object = same as Group;
      used.push(p.object);
    }
    this.over(over, used);
    for (const object of used) if (!this.has.some((h) => h.object === object)) this.has.push({ object, of: this.pack!.data, own: false });
    this.acts = this.acts.filter((a) => a.props.length);
    if (now.props.length) this.acts.push(now);
    const t = by ? by.time : this.who.clipTime;
    for (const p of now.props) this.who.propAt(p, t);
    this.tidy();
  }
  /** These are over: what they had is gone, but for what it was told to take and has in a hand still. */
  private over(these: Act[], but: Object3D[] = []): void {
    this.acts = this.acts.filter((a) => !these.includes(a));
    for (const a of these)
      for (const { object: o } of a.props) {
        const hand = (['L', 'R'] as const).find((h) => this.who.holding(h) === o);
        if (but.includes(o) || (hand && this.has.some((h) => h.object === o && h.own))) continue;
        if (hand) this.who.release(hand);
        o.removeFromParent();
      }
    this.tidy();
  }
  /** A hand is the game's own from now on: what a clip had in it is no longer the clip's to put there. */
  private free(hand: 'L' | 'R'): void {
    const had = this.who.holding(hand);
    if (had) for (const a of this.acts) a.props = a.props.filter((p) => p.object !== had);
  }
  /** What is nowhere any more is not had, nor what stands about and is no clip's. */
  private tidy(): void {
    for (const { object: o } of this.has) if (o.parent === this.round && !this.acts.some((a) => a.props.some((p) => p.object === o))) o.removeFromParent();
    this.has = this.has.filter((h) => { let o: Object3D | null = h.object; while (o && o !== this.round) o = o.parent; return !!o; });
  }

  /** So many seconds further. What was passed on the way is given back. */
  update(dt: number): Mark[] {
    this.passed = [];
    if (this.goes) this.legs!.update(dt, this.want, this.now);
    for (const h of ['L', 'R'] as const) if (this.sent[h]) reachClear(this.who, h);
    this.who.update(dt);
    this.aired += dt;
    // (what a clip takes up or leaves is in the hand or stands, as the clip has it now)
    if (this.acts.length) {
      const on = this.who.gestureActions;
      for (const a of this.acts) if (a.by) a.by = this.who.renewed(a.by);
      this.over(this.acts.filter((a) => a.by && !on.includes(a.by)));
      for (const a of this.acts) for (const p of a.props) this.who.propAt(p, a.by ? a.by.time : this.who.clipTime);
      this.tidy();
    }
    // the legs on the ground (it is out in the world only for that), the arms and the trunk on their aim, the head, and the hands last
    const root = this.who.object;
    if (this.feet && (!this.borne || this.walks)) this.out(true), this.feet.update(dt), this.out(false);
    const { bent } = this;
    if (bent) leanTrunk(this.who, root, bent.back, bent.aside);
    this.aims?.update(dt);
    const aims = (this.aims?.aimer.weight ?? 0) > 0;
    if (this.eye) (this.eye.over = aims), this.eye.update(dt);
    if (bent) turnChest(this.who, root, bent.turn, bent.lean, aims || !!this.eye?.chestYaw);
    if (this.hands) {
      // (each body where it stands in the world, for as long as this takes)
      this.hands.other = this.beside?.who ?? null;
      (this.hands.back = bent?.back ?? 0), (this.hands.aside = bent?.aside ?? 0);
      const all = [this, this.beside, this.laid.L, this.laid.R];
      for (const f of all) f?.out(true);
      this.hands.update();
      for (const f of all) f?.out(false);
    }
    if (this.borne) {
      this.lies = null;
      for (const f of [this, ...this.bearers]) f.out(true);
      this.borne.update();
      this.lies = { at: this.borne.at.toArray(), yaw: this.borne.yaw };
      for (const f of [this, ...this.bearers]) f.out(false);
    }
    for (const h of ['L', 'R'] as const) { const s = this.sent[h]; if (s) reachTo(this.who, h, s.at, s.weight, { wrist: true }); }
    return this.passed;
  }
  /** As it stands now. */
  pose(): Pose {
    const { who } = this, { skeleton } = who, all = new Float32Array(skeleton.bones.length * 12);
    this.round.updateMatrixWorld(true);
    for (let i = 0; i < skeleton.bones.length; i++) rows(_m.multiplyMatrices(skeleton.bones[i].matrixWorld, skeleton.boneInverses[i]).elements, all, i * 12);
    const face = new Float32Array(this.head ? FACE_SHAPES.length : 0), inf = this.head?.morphTargetInfluences, names = this.head?.morphTargetDictionary;
    if (inf && names) for (let i = 0; i < FACE_SHAPES.length; i++) { const k: number | undefined = names[FACE_SHAPES[i]]; if (k !== undefined) face[i] = inf[k]; }
    const things: Placed[] = [];
    for (const [id, c] of Object.entries(who.carry)) {
      const o = c?.thing ? who.thing(id as CarryId) : null;
      if (!o) continue;
      const at = new Float32Array(12);
      rows(o.matrixWorld.elements, at, 0);
      things.push({ id, shown: o.visible, at, shapes: new Float32Array(0), cloth: false });
    }
    this.tidy();
    for (const h of this.has) blow(h.object, { speed: this.air.speed, heading: this.air.heading - this.yaw }, this.aired + 1.7 * (who.seed ?? 0));
    const props = this.has.flatMap((h) => placed(h.object, h.of));
    const grips = new Float32Array(24);
    (['L', 'R'] as const).forEach((h, i) => rows((who.holding(h) ?? who.grips[h]).matrixWorld.elements, grips, i * 12));
    const on = (b: string): boolean => !!this.feet?.contacts.some((c) => c.bone === b);
    who.eyePoint(_v, false);
    const eye: Pose['eye'] = [_v.x, _v.y, _v.z];
    _v.setFromMatrixPosition(who.bones.Hips.matrixWorld);
    return { bones: all, face, things, props, grips, eye, hips: [_v.x, _v.y, _v.z], stands: [on('LeftFoot'), on('RightFoot')] };
  }
}

// ---- animals ---------------------------------------------------------------------

/** A kind of animal, and all there is to say of one in its configuration. */
export interface AnimalOf {
  species: string;
  label: string;
  about: string;
  group: string;
  breeds: string[];
  sliders: { name: string; label: string; min: number; max: number; usual: number }[];
  options: { name: string; label: string; values: string[] }[];
  patterns: string[];
  colors: string[];
  clips: string[];
  /** What `stripped: true` makes of it: 'skinned', 'plucked', or '' where it changes nothing. */
  stripped: string;
}
export function animals(): AnimalOf[] {
  return listSpecies().map((s) => ({
    species: s.id, label: s.label, about: s.about, group: s.group, breeds: Object.keys(s.breeds),
    sliders: Object.entries(s.sliders).map(([name, x]) => ({ name, label: x.label, min: x.min, max: x.max, usual: x.def ?? 1 })), options: Object.entries(s.options ?? {}).map(([name, x]) => ({ name, label: x.label, values: x.values })),
    patterns: s.patterns ?? [], colors: Object.keys(s.colors), clips: Object.keys(clipTable(s)), stripped: strippedAs(s) ?? '',
  }));
}

/** All of an animal in one call, from its configuration as JSON. Of `Making` it takes `levels`, `atlas` (256 at the least) and `clips`. */
export function makeAnimal(config: string, how: Making = {}): Person {
  const c = JSON.parse(config) as AnimalConfig;
  if (typeof c?.species !== 'string') throw new Error('An animal is an object with its species: { "species": "sheep" }');
  if (how.atlas !== undefined && how.atlas < 256) throw new Error(`the picture of an animal is 256 pixels a side at the least, not ${how.atlas}`);
  const { levels, animal } = animalLevels(c, optionsOf(how).map((o) => o.lod!), how.atlas ?? 0), data = animalData(animal, how.clips, c);
  return {
    config: JSON.stringify(data.config), height: data.height, reach: data.reach, hand: 1, body: 1, surface: surfaceKind(coatStyle(data.config.style).surface), joints: data.at, head: under(data.names, data.parents, 'Head'),
    places: animalPlaces(animal, data.body.shapes).map(({ on, reach, ...p }) => ({ ...p, bones: on, reach })), wound: woundSize(data.body.shapes),
    levels: levels.map((l) => ({
      level: l.lod, triangles: l.triangles, pieces: [tight(l.opaque, 'body', []), ...(l.glass ? [tight(l.glass, 'glass', [])] : [])], things: [],
      atlas: l.atlas, side: l.side, blocks: true, made: l.made ?? undefined, glow: l.glow ?? undefined, small: l.small, faceted: false, white: l.white, skin: l.coat,
    })),
    kept: packAnimal(data),
  };
}

/** How an animal plays a clip. */
export interface AnimalPlaying { fade?: number; loop?: boolean; speed?: number; at?: number; goOn?: boolean }

/** What the rules of a game ask of an animal's body. */
export interface AnimalBody {
  height: number;
  length: number;
  width: number;
  bar: number;
  gaits: { clip: string; speed: number; circle: number }[];
  shapes: { name: string; bone: string; index: number; from: number[]; to: number[]; radius: number }[];
}
/** An animal that moves. */
export class Animal {
  private who: AnimalFigure;
  constructor(kept: Uint8Array) {
    this.who = new AnimalFigure(unpackAnimal(kept));
  }
  /** What was kept for it to play. */
  clips(): ClipOf[] {
    return this.who.data.clips.map((c) => ({
      name: c.name, group: c.kind, label: c.label, seconds: c.duration, loop: c.loop, speed: Math.abs(c.speed), heading: c.speed < 0 ? 180 : c.heading ?? 0, travels: c.speed !== 0 ? c.travels ?? c.duration : 0, turn: 0,
      marks: Object.entries(c.marks).map(([kind, at]) => ({ kind, bone: '', at })).sort((a, b) => a.at - b.at), from: c.from ?? '', into: c.into ?? '', holds: false, ends: [0, 0, 0], loopFrom: 0, loopTo: 0, heights: [0, 0], aheads: [0, 0],
      blow: { by: c.blow?.by ?? '', bone: c.blow?.bone ?? '', weight: c.blow?.weight ?? '', at: c.blow?.at ?? 0, free: c.blow?.free ?? 0, reach: c.blow?.reach ?? 0, arc: c.blow?.arc ?? 0, to: c.blow?.to ?? 0 }, with: [], answers: [], gesture: '', aims: '', hands: [], props: [],
    })) as unknown as ClipOf[];
  }
  bones(): string[] {
    return [...this.who.data.names];
  }
  body(): AnimalBody {
    const d = this.who.data, { length, width, bar, gaits, shapes } = d.body;
    return { height: d.height, length, width, bar, gaits, shapes: shapes.map((s) => ({ name: s.name, bone: d.names[s.bone], index: s.bone, from: s.from, to: s.to, radius: s.r })) };
  }
  condition(how: string): void {
    if (how !== 'whole' && how !== 'hurt' && how !== 'badly') throw new Error(`an animal is "whole", "hurt" or "badly" hurt, not "${how}"`);
    this.who.condition = how;
  }
  flinch(from = 0, much = 1): void {
    if (!Number.isFinite(from)) throw new Error('the way a blow comes from is a number');
    if (!Number.isFinite(much)) throw new Error('how hard a blow is is a number');
    this.who.flinch(from, much);
  }
  play(clip: string, how: AnimalPlaying = {}): number {
    return this.who.play(clip, how).getClip().duration;
  }
  playing(): string {
    return this.who.current ?? '';
  }
  time(): number {
    return this.who.time;
  }
  pace(speed: number): boolean {
    if (!(speed >= 0 && Number.isFinite(speed))) throw new Error('a clip goes on at a speed of 0 or more');
    return this.who.pace(speed);
  }
  stop(): void {
    this.who.stop();
  }
  watch(at: [number, number, number]): void {
    if (!at.every(Number.isFinite)) throw new Error('a point is three numbers, in metres');
    this.who.watched = new Vector3(...at);
  }
  watchOff(): void {
    this.who.watched = null;
  }
  update(dt: number): Mark[] {
    return this.who.update(dt).map((m) => ({ kind: m.kind, bone: '', clip: m.clip, at: m.at }));
  }
  pose(): Pose {
    const { who } = this, { skeleton } = who, all = new Float32Array(skeleton.bones.length * 12);
    who.object.updateMatrixWorld(true);
    for (let i = 0; i < skeleton.bones.length; i++) rows(_m.multiplyMatrices(skeleton.bones[i].matrixWorld, skeleton.boneInverses[i]).elements, all, i * 12);
    const places = Object.entries(who.places).map(([id, o]) => { const at = new Float32Array(12); rows(o.matrixWorld.elements, at, 0); return { id, shown: true, at, shapes: new Float32Array(0), cloth: false }; });
    who.eye(_v);
    const eye: Pose['eye'] = [_v.x, _v.y, _v.z];
    _v.setFromMatrixPosition(skeleton.bones[0].matrixWorld);
    return { bones: all, face: new Float32Array(0), things: [], props: [], places, grips: new Float32Array(0), eye, hips: [_v.x, _v.y, _v.z], stands: [false, false] };
  }
}
