// What a game in C++ calls (native/include/flexoid.h, native/src/flexoid_api.cpp), over the TypeScript: Node's half of what
// door.ts and door.cpp hold against each other. A change there is made here as well. It holds no rules of its own: what a
// figure is and how it moves, the library decides.
import '../../src/parts/all';
import { Matrix4, type Mesh, Object3D, type SkinnedMesh, Vector3 } from 'three';
import type { CarryId } from '../../src/carry';
import { CLIP_INFO, type ClipName } from '../../src/anim/clips';
import type { FlexoidConfig } from '../../src/config';
import { BONE_NAMES } from '../../src/core/bones';
import { FACE_NAMES, FACE_SHAPES, type FaceName } from '../../src/expression';
import { Flexoid } from '../../src/Flexoid';
import type { GameArrays, GameData, GameOptions } from '../../src/game/data';
import { packGame, unpackGame } from '../../src/game/pack';
import { THEMES, type Theme } from '../../src/parts/types';
import { WORLD_IDS, type WorldId } from '../../src/parts/worlds';
import { PRESETS } from '../../src/presets';
import { randomConfig } from '../../src/random';
import { reachOf } from '../../src/reach';
import { resolveStyle, surfaceKind } from '../../src/style';
import { type Piece, tight } from './tight';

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
  /** The largest side of a texture, in pixels: a level whose own is larger is made with this. */
  atlas?: number;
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
}
/** A figure that is made: what there is to draw of it, and what a `Figure` is made from. */
export interface Person {
  /** What it is, as JSON, with everything that was left out filled in. */
  config: string;
  /** How tall it is, and how far from its hips it reaches in any pose, in metres. */
  height: number;
  reach: number;
  /** How it takes the light, by its style: a real surface, soft paint, ink on plain paint, or flat colour with one hard shadow. */
  surface: 'real' | 'painted' | 'inked' | 'flat';
  levels: Level[];
  /** What a `Figure` needs, on whichever thread that is to be; a game may keep it in a file. It has no meshes in it. */
  kept: Uint8Array;
}

const optionsOf = (how: Making): GameOptions[] => (how.levels ?? [1, 2, 3]).map((l) => {
  const lod = (l <= 0 ? 0 : l >= 3 ? 3 : Math.round(l)) as 0 | 1 | 2 | 3, own = [2048, 1024, 512, 256][lod];
  return { lod, face: how.face !== false, ...(how.atlas !== undefined && how.atlas < own ? { atlas: how.atlas } : {}) };
});
function levelOf(d: GameData, lod: number): Level {
  const pieces = [tight(d.opaque, 'body', FACE_SHAPES)];
  if (d.face) pieces.push(tight(d.face, 'face', FACE_SHAPES));
  if (d.glass) pieces.push(tight(d.glass, 'glass', FACE_SHAPES));
  return {
    level: lod, triangles: d.stats.triangles + (d.stats.things ?? 0), pieces, things: (d.things ?? []).map((t) => ({ id: t.id, piece: tight(t.arrays, 'thing', FACE_SHAPES) })),
    atlas: d.atlas, side: d.side, blocks: d.sharp, made: d.made ?? undefined, glow: d.glow ?? undefined, small: d.small, relief: d.relief, stuff: d.stuff,
  };
}
/** A build without its pictures, and with one triangle in place of each mesh: what moves a figure asks for no more of it. */
function light(d: GameData): GameData {
  const none = new Uint8Array(0), few = (a: GameArrays): GameArrays => ({
    position: a.position.slice(0, 9), normal: a.normal.slice(0, 9), uv: a.uv && a.uv.slice(0, 6), inkId: a.inkId && a.inkId.slice(0, 3), color: a.color.slice(0, (a.color.length / (a.position.length / 3)) * 3),
    skinIndex: a.skinIndex.slice(0, 12), skinWeight: a.skinWeight.slice(0, 12), index: new Uint16Array([0, 1, 2]),
    shapes: a.shapes && Object.fromEntries(Object.keys(a.shapes).map((k) => [k, new Float32Array(9)])), turns: null, tints: null,
  });
  return { ...d, opaque: few(d.opaque), glass: null, face: d.face && few(d.face), atlas: none, made: null, glow: null, relief: undefined, stuff: undefined, things: d.things?.map((t) => ({ id: t.id, arrays: few(t.arrays) })), further: undefined };
}

/** Everything of a figure in one call, from its configuration as JSON (`{}` is anybody). The same configuration gives the same figure wherever it is asked for, to the last bit. It takes seconds: call it on a thread of its own; as many are made at once as there are threads. */
export function make(config: string, how: Making = {}): Person {
  const asked = optionsOf(how), data = Flexoid.gameData(JSON.parse(config) as FlexoidConfig, asked, undefined, how.things === false ? [] : 'all', (how.clips ?? []) as ClipName[]);
  const all = [data, ...(data.further ?? [])], whole = data.source!.config;
  // (measured on the first level, which is the finest)
  const shown = Flexoid.fromGameData(data);
  let reach = 0;
  shown.object.traverse((o: Object3D) => { const m = o as SkinnedMesh; if (m.isSkinnedMesh) reach = Math.max(reach, reachOf(m, shown.bones.Hips)); });
  shown.dispose();
  return { config: JSON.stringify(whole), height: (whole.body?.height ?? 1.75), reach, surface: surfaceKind(resolveStyle(whole.style).surface), levels: all.map((d, i) => levelOf(d, asked[i].lod!)), kept: packGame(light(data)) };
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
  /** Degrees to turn the figure over the whole of the clip, to the left. */
  turn: number;
  marks: Moment[];
  from: string;
  into: string;
  holds: boolean;
  gesture: string;
}
export function clips(): ClipOf[] {
  return Flexoid.animations.map((name) => { const c = CLIP_INFO[name]; return { name, group: c.group, label: c.label, seconds: c.duration, loop: c.loop, speed: c.speed ?? 0, heading: c.heading ?? 0, turn: c.turn ?? 0, marks: (c.marks ?? []).map((m) => ({ kind: m.kind, bone: m.bone, at: m.t })), from: c.from ?? '', into: c.into ?? '', holds: !!c.holds, gesture: c.gesture ?? '' }; });
}
/** The expressions a face can wear, by name. */
export function expressions(): string[] {
  return [...FACE_NAMES];
}
/** The shapes a face is moved by, in the order `Pose.face` and `Shapes.of` number them. */
export function faceShapes(): string[] {
  return [...FACE_SHAPES];
}
/** The bones, in the order a vertex numbers them and `Pose.bones` has them. */
export function bones(): string[] {
  return [...BONE_NAMES];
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
/** Where a thing the outfit keeps is now. */
export interface Placed {
  id: string;
  /** Whether it is seen: in a bag it is not. */
  shown: boolean;
  /** Three rows of four, from the thing's own space to the figure's. */
  at: Float32Array;
}
/** A figure as it stands at this moment, in its own space: metres, up is +Y, it looks along +Z and stands on 0. */
export interface Pose {
  /** Twelve numbers a bone, three rows of four: from where a vertex was made to where it is. */
  bones: Float32Array;
  /** How much of each shape of the face there is, 0 to 1, in the order of `faceShapes`; empty where the face does not move. */
  face: Float32Array;
  things: Placed[];
  /** Where each hand has what it holds, or would have a handle: the left one's three rows of four, then the right one's. */
  grips: Float32Array;
  /** Between its eyes. */
  eye: [number, number, number];
  /** Where its hips are: a ball about them as wide as `Person.reach` has all of it in. */
  hips: [number, number, number];
}

/** Refuses what is no part of the body for a gesture. */
function partly(part?: string): void {
  if (part !== undefined && !['L', 'R', 'both', 'head', 'upper'].includes(part)) throw new Error(`a gesture takes "L", "R", "both", "head" or "upper" of the body, not "${part}"`);
}

const _m = new Matrix4(), _v = new Vector3();
const rows = (e: ArrayLike<number>, out: Float32Array, o: number): void => { for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out[o + r * 4 + c] = e[c * 4 + r]; };

/** A figure that moves: its clips, its face, its hands. Every one is of the thread it was made on; several of the same person can be made from one `kept`. */
export class Figure {
  private readonly who: Flexoid;
  private readonly head: Mesh | null;
  private passed: Mark[] = [];
  /** What stands for the game's own in a hand that is closed on it. */
  private readonly theirs = { L: new Object3D(), R: new Object3D() };

  /** `kept`: what `make` gave with the person. `seed`: what its blinks and glances come of, another for every figure of a scene. */
  constructor(kept: Uint8Array, seed: number = 1) {
    this.who = Flexoid.fromGameData(unpackGame(kept));
    this.who.seed = seed;
    this.who.onMark = (m, clip) => { this.passed.push({ kind: m.kind, bone: m.bone, clip, at: m.t }); };
    let head: Mesh | null = null;
    this.who.object.traverse((o: Object3D) => { const m = o as Mesh; if (m.isMesh && m.morphTargetInfluences && !head) head = m; });
    this.head = head;
  }

  /** Play a clip of the library's in place of the one before; how many seconds it takes. */
  play(clip: string, how: Playing = {}): number {
    if (!Object.hasOwn(CLIP_INFO, clip)) throw new Error(`there is no clip "${clip}"`);
    return this.who.play(clip as ClipName, how).getClip().duration;
  }
  /** Lay a clip's arms over what plays: a wave while it walks. */
  gesture(clip: string, how: Gesturing = {}): void {
    if (!Object.hasOwn(CLIP_INFO, clip)) throw new Error(`there is no clip "${clip}"`);
    partly(how.part);
    this.who.gesture(clip as ClipName, how);
  }
  /** Let the gestures go: all of them, or those that have something of a part of the body. */
  letGo(part?: Gesturing['part']): void {
    partly(part);
    this.who.gesture(null, { part });
  }
  /** Everything stops, and it stands as it was made. */
  stop(): void {
    this.who.stop();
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
  atEase(): void {
    this.who.express(null, { body: false });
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
    this.who.expression.lookAt(new Vector3(at[0], at[1], at[2]));
  }
  /** Look where it will again. */
  lookAway(): void {
    this.who.expression.lookAt(null);
  }
  /** Take a thing the outfit keeps into a hand, and put it back where it is kept. A clip that draws or stows one does that by itself. */
  take(thing: string, hand: 'L' | 'R' = 'R'): void {
    const o = this.who.thing(thing as CarryId);
    if (!o) throw new Error(`the outfit keeps nothing at "${thing}"`);
    this.who.hold(o, hand);
  }
  putBack(hand: 'L' | 'R', thing: string): void {
    this.who.stow(hand, thing as CarryId);
  }
  /** Close a hand round something of the game's own, a handle so many metres across and deep, and let go of what it has. */
  grasp(hand: 'L' | 'R', thick: [number, number] = [0.03, 0.03]): void {
    if (!(thick[0] > 0 && thick[1] > 0)) throw new Error('a handle is thicker than nothing, across and deep');
    this.who.hold(this.theirs[hand], hand, { thick });
  }
  open(hand: 'L' | 'R'): void {
    this.who.putAway(hand);
  }

  /** So many seconds further. What was passed on the way is given back. */
  update(dt: number): Mark[] {
    this.passed = [];
    this.who.update(dt);
    return this.passed;
  }
  /** As it stands now. */
  pose(): Pose {
    const { who } = this, { skeleton, object } = who, all = new Float32Array(skeleton.bones.length * 12);
    object.updateMatrixWorld(true);
    for (let i = 0; i < skeleton.bones.length; i++) rows(_m.multiplyMatrices(skeleton.bones[i].matrixWorld, skeleton.boneInverses[i]).elements, all, i * 12);
    const face = new Float32Array(this.head ? FACE_SHAPES.length : 0), inf = this.head?.morphTargetInfluences, names = this.head?.morphTargetDictionary;
    if (inf && names) for (let i = 0; i < FACE_SHAPES.length; i++) { const k: number | undefined = names[FACE_SHAPES[i]]; if (k !== undefined) face[i] = inf[k]; }
    const things: Placed[] = [];
    for (const [id, c] of Object.entries(who.carry)) {
      const o = c?.thing ? who.thing(id as CarryId) : null;
      if (!o) continue;
      const at = new Float32Array(12);
      rows(o.matrixWorld.elements, at, 0);
      things.push({ id, shown: o.visible, at });
    }
    const grips = new Float32Array(24);
    (['L', 'R'] as const).forEach((h, i) => rows((who.holding(h) ?? who.grips[h]).matrixWorld.elements, grips, i * 12));
    who.eyePoint(_v, false);
    const eye: Pose['eye'] = [_v.x, _v.y, _v.z];
    _v.setFromMatrixPosition(who.bones.Hips.matrixWorld);
    return { bones: all, face, things, grips, eye, hips: [_v.x, _v.y, _v.z] };
  }
}
