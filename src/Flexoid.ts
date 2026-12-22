import { AnimationAction, AnimationClip, AnimationMixer, Bone, BufferAttribute, BufferGeometry, Color, Group, LoopOnce, LoopRepeat, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three';
import { BONE_DEFS, BONE_INDEX, BONE_NAMES, BoneName, TURN_BONES } from './core/bones';
import { cullFigure } from './cull';
import { MeshBuilder, Sink } from './core/builder';
import { BODY_PARAMS, BodyParams, resolveBody } from './core/params';
import { Person, personBody, personColors, personFace, personOf } from './person';
import { buildRig, Rig } from './core/rig';
import { armTurn } from './core/turn';
import { buildBody, DEFAULT_FACE, FaceOptions } from './body/body';
import { beardHairs } from './body/whisker';
import { eyed, flowing } from './flesh';
import { beforeEyes, eyeOf, irisRho, eyeTexture, faceTextures, faceTexturesSliced, FM, HeadGrid } from './body/head';
import { tuckCollar, tuckLegs, tuckWaist } from './parts/tuck';
import { Cover, Ctx, getPart, madeAs, MatKind, PartDef, shapeOf, SlotId, SLOTS, wornAs } from './parts/types';
import { clothOf, Trunk } from './parts/lie';
import { uncover } from './parts/tear';
import { bustSpan, clothUnder, INK } from './parts/util';
import { grime } from './core/weather';
import { modelled, photoOf, realOf, resolveStyle, storyOf, Style, styledBody, styleJSON, StyleOption, surfaceKind, toonOf } from './style';
import { Condition, CONDITIONS, DEFAULT_PALETTE, FlexoidConfig, Palette, PartSelection } from './config';
import { celled } from './cel';
import { bareNails, makeMaterial, weathered } from './materials';
import { shadeFrom, shadeOcclusion } from './core/occlusion';
import { skyShade } from './core/sky';
import { actingHand, ARMED, bakeClip, CLIP_INFO, ClipContacts, ClipInfo, ClipMark, ClipName, hangs, isHanded, itemHand, marksPassed, mouthHand, placesOf, swings, Workplace } from './anim/clips';
import { gestureBones, GestureOptions, Gestures, halvesOf } from './anim/layer';
import { ClipSource, fitClip, Stance, stanceOf } from './anim/fit';
import { closedHand, Fist, HANG_CANT, fistOn, Girth, girthIn, girthOf, GRIP_NAMES, gripFrame, Hand, HandGrip, handSize, hangPlumb, HoldOptions, levelBar, Levelled, pinchedHand, plumb, undoLevel } from './hold';
import { getProp, GunId, makeProp, PropId, propFingers, propSpots } from './props';
import { graspsFor, Grip, gripOn } from './handling';
import { clamp, smoothstep } from './core/math';
import { Carry, CARRY_NAMES, CarryId, CarryInfo, ClipCarried, ClipCarry, HUNG, Kept, KeptData, mirrorBone, mirrorCarry, mirrorKept, mirrorUse, nearHand, SLEEVED } from './carry';
import { Expression, FaceName, shapeFace } from './expression';
import { Bearing } from './bearing';
import { bakeGameData, faceSquare, GameBuild, GameData, GameOptions, GamePiece, GameMesh, gameSettings } from './game/bake';
import { handBack, meshesOf, shadowSort } from './game/lend';
import type { PropPack } from './game/props';
import { ClipData, clipData, clipOf } from './game/pack';
import { Aid, aidOf, amputate, cleanMissing, LIMB_SLOTS, Missing, stumpCovers, stumpsOf } from './limbs';
import './parts/all';

const BODY_CHANNELS = {
  skin: { kind: 'skin', color: '@skin' },
  head: { kind: 'skin', color: '#ffffff' },
  // ears are their own mesh so they can be outlined against the head
  ear: { kind: 'skin', color: '@skin' },
  // the bowl of the ear, in shadow
  earIn: { kind: 'skin', color: '@skin', shade: 0.6 },
  eye: { kind: 'eye', color: '#ffffff' },
  // brows and lashes, where they are hairs (a realistic style) and not paint
  brow: { kind: 'hair', color: '@brows' },
  lash: { kind: 'hair', color: '@brows', shade: 0.35 },
  // fingernails: a mesh of their own, so that they can be painted
  nail: { kind: 'plastic', color: '@nails' },
} as const;

/**
 * What of a `Worker` a character uses to have its game build made on another thread. A worker
 * whose script is `flexoid/worker` (or calls `serveBuilds`) is one; `localWorker()` is one on this thread.
 */
export interface BuildWorker {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (e: { data: any }) => void): void;
  removeEventListener(type: 'message', listener: (e: { data: any }) => void): void;
}
/** Requests are told apart by number, so characters can share a worker. */
let asked = 0;
/** The meshes of a game build, by the names they go under. */
const GAME_MESHES = ['game_opaque', 'game_glass', 'game_face'] as const;
/** A game build that is not shown: of another level, with its meshes and its baked things if it was shown before. */
interface Parked {
  data: GameData;
  meshes?: Map<string, SkinnedMesh>;
  baked?: Map<string, GameMesh>;
  share?: boolean;
}
/** Every character's own object: what is in one of them (a hand, a holster) is not somewhere in the scene to go back to. */
const bodies = new WeakSet<Object3D>();
/** What a fist closes on of a thing: as asked, as the thing says, or as it is found to be on its meshes (and kept on it). */
function girthFor(object: Object3D, thick: HoldOptions['thick'], hand: number): Girth | null {
  if (thick !== undefined) return typeof thick === 'number' || thick.length === 2 ? girthOf(thick as number | readonly [number, number]) : (thick as Girth);
  if (object.userData.girth === undefined) object.userData.girth = girthIn(object, hand);
  return (object.userData.girth as Girth | null) ?? null;
}

function inBody(o: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (bodies.has(p)) return true;
  return false;
}

/** A thing in a hand: where the hand has it (from the grip point), and where it was, while it is still on its way in. */
interface Held {
  object: Object3D;
  fingers: HandGrip | null;
  grip: Grip | null;
  /** In a fist closed to its own thickness (`fistOn`): the girth, and the fist of this body on it. */
  girth: Girth | null;
  fist: Fist | null;
  /** The forearm turned for the bail of a thing that hangs (`levelBar`). */
  level?: Levelled;
  at: Vector3;
  turn: Quaternion;
  into: { t: number; len: number; at: Vector3; turn: Quaternion } | null;
  /** Not the hand's child (`place: false`): where the hand has it, in the grip point's space. */
  free: { at: Vector3; turn: Quaternion } | null;
  /** What it was in when the hand took it, where that is not a character (this or another): it goes back there when it is let go. */
  from: Object3D | null;
  /** It hangs from the hand: turned every frame so that it hangs straight down. */
  hangs: boolean;
}

/** One of the clips of a mix (`Flexoid.mix`): its share of the body, and the seconds into it. */
export interface MixPart {
  name: ClipName;
  weight: number;
  time: number;
  mirror?: boolean;
}
interface Mixed {
  action: AnimationAction;
  name: ClipName;
  mirror?: boolean;
  weight: number;
  time: number;
  rate: number;
}

export interface PlayOptions {
  /** Cross-fade time in seconds. */
  fade?: number;
  loop?: boolean;
  speed?: number;
  /** The clip the other way round, left for right. Default: as the character is (a left-hander's handed clips are). */
  mirror?: boolean;
  /** Seconds into the clip at which it begins: a gait joined in step, a leap joined at the moment of the stride it is taken from. */
  at?: number;
}

/** The bone on the other side, by index: for a part worn the other way round. */
const OTHER_SIDE = BONE_NAMES.map((n) => BONE_INDEX[mirrorBone(n)]);
const _one = new Vector3(1, 1, 1);
const _plumb = new Quaternion();
const _draw = new Vector3();

/** A thing a clip was drawn with, made for a body (`Flexoid.propsFor`). */
export interface ClipProp {
  id: PropId;
  /** The hand it goes in, as that character plays the clip. */
  hand: Hand;
  object: Group;
  /** How `hold` takes it: the fist closed on it, two fingers, or the hand left to the clip. */
  hold: HoldOptions;
  /** Seconds into the clip at which the hand takes it up, and lets it go. Left out: from the start, and to the end. */
  from?: number;
  to?: number;
  /**
   * The thing is the world's and the hand is only on it (a pot on its stove, `ClipPlace.prop`): where it stands as
   * this character plays the clip, in the character's own space (metres from where it stands, as it faces; the same
   * for every body). `Flexoid.standProp` puts it there. In the hand it stands there too for as long as the clip
   * plays, but for a hand that has a walking aid.
   */
  stands?: { position: [number, number, number]; quaternion: [number, number, number, number] };
  /** The thing is drawn by the other hand (a bow, `PropDef.draws`): the seconds into the clip between which that hand is on its string and an arrow on it. `propAt` says so to the thing (`userData.strung.on`), and the string follows the hand. */
  strung?: [number, number];
  /** The thing is in no hand at any time: it only stands where `stands` says (the trivet under the pot of `Stir` over a fire). `hand` and `hold` say nothing then; `propAt` and `standProp` stand it. */
  world?: true;
  /**
   * The thing is in no hand: it is borne on a bone, the arms round it (the sack of `CarryArms` on the chest,
   * `ClipInfo.borne`). Where it is in that bone's frame on this body: `Flexoid.bearProp` puts it there, and
   * `object.removeFromParent()` takes it off again. `hand` and `hold` say nothing then (`hand` is the side it is on).
   * `hangs`: it hangs from the bone (a basket by its hoop over a forearm, `CarryCrook`): `position` is then the place
   * on the bone, `hangs` the thing's own point that is kept there, and `quaternion` how it is turned before it is
   * let hang; every frame the character turns it so that its +Z is straight down. For a file played through a mixer
   * of the game's own: `hangPlumb(object, new Quaternion(...quaternion), position, hangs)` each frame.
   */
  borne?: { bone: BoneName; position: [number, number, number]; quaternion: [number, number, number, number]; hangs?: [number, number, number] };
}

/**
 * A customisable, rigged, animated humanoid.
 *
 *   const hero = new Flexoid({ parts: { hat: 'wizard', boots: 'tall' } });
 *   scene.add(hero.object);
 *   hero.play('Walk');
 *   // each frame: hero.update(dt)
 */
export class Flexoid {
  /** Add this to your scene. */
  readonly object = new Group();
  readonly bones = {} as Record<BoneName, Bone>;
  readonly skeleton: Skeleton;
  readonly mixer: AnimationMixer;
  /** The grip points: empty nodes on the hand bones where a held thing goes (see `hold`). */
  readonly grips: Record<Hand, Object3D> = { L: new Object3D(), R: new Object3D() };
  /**
   * The carry points this outfit gives, by place: where a thing is kept while no hand has it (`carry.ts`). Each is an
   * empty node on a bone with the axes of the thing kept there, as a grip point has those of the thing held: a prop
   * parented to `carry.hipL.node` sits in the scabbard, hilt up. `thing` gives the outfit's own sword or pistol.
   */
  readonly carry: Partial<Record<CarryId, Carry>> = {};
  /**
   * A clip that draws a thing or puts it away moves the outfit's own thing by itself: into the hand at its `take`,
   * back on its carry point at its `stow`. False leaves that to you (`onMark`).
   */
  handling = true;
  rig!: Rig;
  /** Called from `update` for each moment the playing clip goes through (see `CLIP_INFO[name].marks`): a footfall, the blow landing, the hand on the thing. */
  onMark: ((mark: ClipMark, clip: ClipName) => void) | null = null;

  private person: Person = {};
  private body: BodyParams;
  private palette: Palette;
  private face: FaceOptions;
  private parts: Partial<Record<SlotId, PartSelection>> = {};
  private detail = 1;
  private condition: Condition = 'pristine';
  private faceSize = 1024;
  private faceTicket = 0;
  private meshes = new Map<string, SkinnedMesh>();
  private clips = new Map<string, AnimationClip>();
  /** Where its clips are taken from instead of baked (`clipsFrom`), and a number that changes when that does. */
  private lent: ClipSource | null = null;
  private lentVersion = 0;
  private action: AnimationAction | null = null;
  /** The things `propAt` has stood where their clip has them. */
  private stood = new WeakSet<Object3D>();
  /** The things that hang from a bone they are borne on (`bearProp`), each with where. */
  private hung = new Map<Object3D, NonNullable<ClipProp['borne']>>();
  /** The clips on their way in and out: how much of the body each has, and what it takes to get where it is going. */
  private blend = new Map<AnimationAction, { w: number; to: 0 | 1; rate: number }>();
  private current: { name: ClipName; opts: PlayOptions } | null = null;
  private leftHanded = false;
  private caricature = false;
  private style = resolveStyle();
  private missing: Missing | null = null;
  /** The hand a walking aid is in, kept closed on it while it holds nothing else. */
  private aidGrip: HandGrip | null = null;
  /**
   * The walking aid this character has (`aidOf`; null without one): the hand it is in, how it is held, the foot it is
   * walked with. Its clips are baked with it (`bakeClip`'s `aid`), so a file or a pack made of them has the aid on the
   * ground too. Read it, do not set it: it follows the `aid` part and what is missing.
   */
  aid: Aid | null = null;
  /** (a count of the aid's changes, for the keys of the clips) */
  private aidKey = 'null';
  private aidVersion = 0;
  private aidMoved = false;
  private rigVersion = 0;
  private headGrid: HeadGrid | null = null;
  private held: Partial<Record<Hand, Held>> = {};
  /** A hand that has nothing but is shaped for something: opened for what it is about to take, or opening after it let go. */
  private loose: Partial<Record<Hand, { fingers: HandGrip; w: number; rate: number }>> = {};
  /** Where the lips are, from the head bone: what is eaten or drunk from goes there. */
  readonly mouthAt = new Vector3();
  /**
   * A thing held by a grasp stays in the hand as the grasp has it, whatever a clip does with the grip point (a clip
   * drawn for a tool turns it, to point the tool: `Drink` keeps a cup upright so). For whoever turns the hand itself
   * to where the thing is to be, as the acting layer does; left off, the thing goes with the clip.
   */
  readonly firmly: Record<Hand, boolean> = { L: false, R: false };
  private live: Expression | null = null;
  private carriage: Bearing | null = null;
  private layer: Gestures | null = null;
  /** What each gesture laid over was asked with, by its clip. */
  private laid = new Map<AnimationClip, { name: ClipName; opts: GestureOptions & { mirror?: boolean } }>();
  private game: GameOptions | null = null;
  /** The levels a game build can be shown at (`setLevel`): the options of each and the size its face is painted at. `game` is the one at `at`. */
  private ladder: { game: GameOptions; face: number }[] = [];
  private at = 0;
  /** Builds of the other levels that are of the character as it is now, with their meshes if they were shown: at hand for `setLevel`. */
  private parked = new Map<number, Parked>();
  /** Counts the changes that make every build stale; and what the build shown is of. */
  private rev = 0;
  private shown: { rev: number; at: number } | null = null;
  /** Clips that came with a build that was given (`GameData.clips`): its own for as long as it has that skeleton and keeps its things where it did. */
  private own: { rig: number; kept: number; aid: number; eyes: string; clips: Map<string, AnimationClip> } | null = null;
  /** What each work clip is done at, where the character was told (`workAt`). */
  private work: Partial<Record<ClipName, Workplace>> = {};
  private gameStats: GameBuild['stats'] | null = null;
  /** What each slot, and the body, was last built from: its meshes are kept for as long as none of it changes. */
  private built = new Map<string, { def: PartDef | null; sig: string; reads: [string, unknown][]; covers: Cover[]; keys: string[]; skirts: Ctx['hung']; carry: KeptData[]; eyes: [number, number]; cloth: Trunk | null }>();
  /** The carry points as clips are baked for them, and a number that changes when they do. */
  private kept: Kept[] = [];
  private keptKey = '';
  private keptVersion = 0;
  private swept = false;
  private keptMoved = false;
  /** How far what is worn stands before the left and the right eye, in whole millimetres: what a clip that brings a thing to the eye is baked for. */
  private eyes: [number, number] = [0, 0];
  private eyesMoved = false;
  /** The kept things that are out as objects of their own (`thing`), so not drawn with their parts. */
  private out = new Set<CarryId>();
  private things = new Map<CarryId, Group>();
  /** On a game build: the things that are out as the bake made them, by carry point. */
  private baked = new Map<string, GameMesh>();
  /** The build shown is lent: other characters made of the same data show the same meshes (`fromGameData` with `share`). */
  private sharing = false;
  /** The painted shading of each mesh as it was made; the shadows between pieces are laid over it again at every change. */
  private base = new WeakMap<BufferGeometry, Float32Array>();
  private rigKey = '';
  private data: GameData | null = null;
  /** A finished build of the configuration it begins with, to show in place of the first build. */
  private given: GameData | null = null;
  private worker: BuildWorker | null = null;
  /** The build a worker is making: its number, and the body it is for. */
  private sent: { id: number; body: BodyParams; rev: number; at: number } | null = null;
  /** The configuration changed after that build was asked for. */
  private stale = false;
  private waiting: { resolve: (f: Flexoid) => void; reject: (e: Error) => void }[] = [];

  /**
   * What a clip depends on in a body. `skeleton` is the same for two characters
   * exactly when their skeletons are: clips baked for one fit the other
   * unchanged. The lengths are what `fitClip` needs to carry a clip over to a
   * body of other proportions.
   */
  get stance(): Stance {
    return stanceOf(this.rig);
  }

  /** The options of a game build, every one filled in, or null for the full build. */
  get gameOptions(): Readonly<Required<GameOptions>> | null {
    return this.game ? gameSettings(this.game, this.detail) : null;
  }

  /** The levels this character can be shown at (`setLevel`), as the options of each, every one filled in: one, unless it was made with several. None for the full build. */
  get levels(): Readonly<Required<GameOptions>>[] {
    return this.ladder.map((l) => gameSettings(l.game, this.detail));
  }

  /** Which of its `levels` is shown; with a worker, the one asked for, which may still be on its way. */
  get level(): number {
    return this.at;
  }

  /**
   * Show the character at another of its levels: the same skeleton, in the pose it is in, under another mesh. The
   * clip goes on, a hand keeps what it holds, the face what it wears, and the things the outfit keeps are those of
   * the new level wherever they are (in the scabbard, in a hand). A level that came with the build (a pack of
   * several) or was shown before is there at once: its meshes and its texture stay on the card, so a game can change
   * level by distance every frame. One that is not at hand is built first (in the worker if there is one: the level
   * shown stays until it arrives). A change to the character builds the level shown again and forgets the others,
   * which are then built when they are next asked for.
   */
  setLevel(i: number): this {
    if (!this.ladder[i]) throw new RangeError(this.game ? `Level ${i} of a character with ${this.ladder.length}: give \`game\` as a list of options to have more` : 'A full build has no levels: make the character with `game`');
    if (i === this.at) return this;
    this.at = i;
    this.game = this.ladder[i].game;
    this.faceSize = this.ladder[i].face;
    const kept = this.parked.get(i);
    if (!kept) return this.build();
    this.parked.delete(i);
    this.show(kept);
    this.refreshThings(null);
    this.settle(false);
    return this;
  }

  /**
   * `game` builds the character game-ready instead: one skinned mesh with one
   * texture (plus one for glass), thinned to a triangle budget, with what is
   * hidden under clothes left out. See `GameOptions`.
   *
   * `worker` has a game build made on another thread. Nothing then blocks: a
   * change returns at once, the character stays as it was, skeleton and all,
   * until the new build arrives, and `ready` tells when it has. The skeleton
   * and the clips are there from the start; the first mesh is not.
   *
   * `data` is a game build of this very configuration that is already made (kept from `Flexoid.gameData`, read
   * with `unpackGame`): it is shown as it is and nothing is built, here or in a worker, until something is
   * changed. `Flexoid.fromGameData(data)` is the same with the configuration and the options read off the build.
   *
   * `game` as a list of options gives the character several levels on its one skeleton: the first is shown, and
   * `setLevel` shows another. Only the level shown is built until another is asked for; a `data` that carries the
   * others (`GameData.further`) has them at hand.
   */
  constructor(config: FlexoidConfig = {}, opts: { faceResolution?: number; game?: GameOptions | GameOptions[] | boolean; worker?: BuildWorker; out?: CarryId[]; data?: GameData; share?: boolean } = {}) {
    this.sharing = !!(opts.share && opts.data);
    if (opts.worker && !opts.game) throw new Error('A worker makes game builds: pass `game` as well (the full build changes in place)');
    if (opts.data && !opts.game) throw new Error('A build that is given is a game build: pass `game` as it was made with');
    // the kept things that are out from the first build on: what a worker is told of the character it builds for
    for (const id of opts.out ?? opts.data?.things?.map((t) => t.id as CarryId) ?? []) this.out.add(id);
    this.given = opts.data ?? null;
    if (opts.game) {
      const list = Array.isArray(opts.game) ? opts.game : [opts.game === true ? {} : opts.game];
      const builds = opts.data ? [opts.data, ...(opts.data.further ?? [])] : [];
      if (!list.length || builds.length > list.length) throw new Error('`game` as a list names every level of the character: one set of options at least, and one for each build given');
      this.ladder = list.map((g, i) => {
        // (a build that has the face shapes is not made again for them)
        const game = { ...g, ...(builds[i]?.face ? { face: true } : {}) };
        const set = gameSettings(game);
        // the face is painted at the size of its square in the atlas, or at the size a build given was made with
        return { game, face: opts.faceResolution ?? builds[i]?.source?.face ?? (set.sharp ? Math.min(1024, set.atlas / 2) : faceSquare(set.atlas)) };
      });
      this.game = this.ladder[0].game;
      this.faceSize = this.ladder[0].face;
      builds.slice(1).forEach((data, i) => this.parked.set(i + 1, { data, share: this.sharing }));
    } else if (opts.faceResolution) this.faceSize = opts.faceResolution;
    this.object.name = 'Flexoid';
    bodies.add(this.object);
    for (const [name] of BONE_DEFS) {
      const b = new Bone();
      b.name = name;
      this.bones[name] = b;
    }
    for (const [name, parent] of BONE_DEFS) if (parent) this.bones[parent].add(this.bones[name]);
    // the shoulder's own bones go with the arm whatever turned it: a clip, a gesture, a hand held to a thing
    for (const [cap, half, arm] of TURN_BONES) {
      const c = this.bones[cap], h = this.bones[half], of = this.bones[arm], compose = c.updateMatrix;
      c.updateMatrix = () => (armTurn(of.quaternion, arm[0] === 'R', c.quaternion, h.quaternion), compose.call(c));
    }
    this.object.add(this.bones.Root);
    for (const hand of ['L', 'R'] as const) {
      this.grips[hand].name = GRIP_NAMES[hand];
      this.bones[hand === 'L' ? 'LeftHand' : 'RightHand'].add(this.grips[hand]);
    }
    this.skeleton = new Skeleton(
      BONE_NAMES.map((n) => this.bones[n]),
      BONE_NAMES.map(() => new Matrix4()),
    );
    this.mixer = new AnimationMixer(this.object);
    this.person = personOf(config);
    this.caricature = config.caricature === true;
    this.restyle(config.style);
    this.body = resolveBody(config.body, personBody(this.person), this.caricature);
    this.palette = { ...DEFAULT_PALETTE, ...personColors(this.person), ...config.colors };
    this.face = { ...DEFAULT_FACE, ...personFace(this.person), ...config.face };
    this.detail = config.detail ?? 1;
    this.condition = config.condition ?? 'pristine';
    this.leftHanded = config.leftHanded === true;
    this.missing = cleanMissing(config.missing);
    this.applyParts(config.parts ?? {});
    if (opts.worker) {
      this.worker = opts.worker;
      this.worker.addEventListener('message', this.onBuilt);
    }
    this.build();
  }

  /**
   * A game build of a configuration as plain arrays, with no scene made: what a
   * worker computes (`serveBuilds`) and a character with a `worker` shows.
   *
   * `game` as a list of options makes one build for each: the first is what comes back, with the others on it
   * (`further`), each the very build it would be alone. `clips` keeps the named clips with it as this character
   * plays them (`GameData.clips`), so that one made from the build has them without baking. `packGame` takes all of it.
   */
  static gameData(config: FlexoidConfig, game: GameOptions | GameOptions[] | boolean = true, faceResolution?: number, out: CarryId[] | 'all' = [], clips: ClipName[] = []): GameData {
    const f = new Flexoid(config, { game: game || true, faceResolution, out: out === 'all' ? [] : out });
    // 'all': every thing the outfit keeps as an object of its own, as a game that has them drawn and put away wants them
    if (out === 'all') f.thingsOut();
    const data = f.data!;
    if (f.ladder.length > 1) data.further = f.ladder.slice(1).map((_, i) => f.setLevel(i + 1).data!);
    if (clips.length) data.clips = f.clipData(clips);
    f.dispose();
    return data;
  }

  /**
   * A character from a game build that is already made, with nothing built: the build was kept (`packGame` makes
   * a file of it, `unpackGame` reads it) and says itself what it is a build of. It is whole at once, skeleton, mesh,
   * carry points and things, and is from then on a character like any other: a change builds it again, in the
   * `worker` if it has one. For a game that has things drawn and put away, make the build with them out
   * (`Flexoid.gameData(config, game, undefined, 'all')`), or the first draw builds the character again without its sword.
   * A build that carries further levels gives a character with all of them (`levels`, `setLevel`), the first shown;
   * one that carries clips plays those as they were kept.
   *
   * `share: true` is for a crowd of few looks: every character made so of the same `data` (the same object) shows the
   * same geometry, materials and texture, which are on the card once, however many there are. Skeleton, clips, face
   * and things are each one's own. The last of them to be disposed of takes the meshes with it, and one that is
   * changed (`setPart`, `setColor`) gets a build of its own and leaves the others as they are. What is done to a
   * material or a colour buffer by hand is done to all of them.
   */
  static fromGameData(data: GameData, opts: { worker?: BuildWorker; share?: boolean } = {}): Flexoid {
    const from = data.source, builds = [data, ...(data.further ?? [])];
    if (builds.some((d) => !d.source)) throw new Error('This game build does not say what it was made from (it is from before `source`): make it again with Flexoid.gameData');
    return new Flexoid(from!.config, { game: builds.map((d) => d.source!.game), out: from!.out as CarryId[], worker: opts.worker, share: opts.share, data });
  }

  /**
   * Resolves once the character shown is the one configured: at once, unless a
   * worker is still building. Rejects if that build failed.
   */
  get ready(): Promise<this> {
    if (!this.sent) return Promise.resolve(this);
    return new Promise((resolve, reject) => this.waiting.push({ resolve: resolve as (f: Flexoid) => void, reject }));
  }

  // ---- configuration ---------------------------------------------------------

  /** Replace the whole look. Missing sections fall back to defaults. */
  setConfig(config: FlexoidConfig): this {
    this.person = personOf(config);
    this.caricature = config.caricature === true;
    this.restyle(config.style);
    this.body = resolveBody(config.body, personBody(this.person), this.caricature);
    this.palette = { ...DEFAULT_PALETTE, ...personColors(this.person), ...config.colors };
    this.face = { ...DEFAULT_FACE, ...personFace(this.person), ...config.face };
    this.detail = config.detail ?? 1;
    this.condition = config.condition ?? 'pristine';
    this.leftHanded = config.leftHanded === true;
    this.missing = cleanMissing(config.missing);
    this.parts = {};
    this.applyParts(config.parts ?? {});
    return this.rebuild();
  }

  /**
   * Make this someone else: an age, a build, a frame, a kind of face, or several at once. The sliders go to what
   * such a person starts from (with a new kind of face alone, only those of the face: the body stays as it was set),
   * and with a new age the face lines and (to and from grey) the hair follow.
   */
  setPerson(person: Person): this {
    const was = this.person;
    this.person = { ...was, ...person };
    const base = personBody(this.person);
    const faceOnly = this.person.age === was.age && this.person.build === was.build && this.person.frame === was.frame;
    this.body = faceOnly ? { ...this.body, ...Object.fromEntries(BODY_PARAMS.filter((p) => p.group === 'Face').map((p) => [p.key, base[p.key]])) } : base;
    if (this.person.frame !== was.frame) this.face = { ...this.face, lashes: personFace(this.person).lashes ?? DEFAULT_FACE.lashes };
    if (this.person.age !== was.age) {
      this.face = { ...this.face, lines: DEFAULT_FACE.lines, ...personFace(this.person) };
      const grey = personColors({ age: 'elder' }).hair!;
      if (this.person.age === 'elder') this.palette.hair = grey;
      else if (this.palette.hair === grey) this.palette.hair = DEFAULT_PALETTE.hair;
    }
    return this.rebuild();
  }
  getPerson(): Person {
    return { ...this.person };
  }

  /** Change body sliders, e.g. setBody({ height: 1.9, shoulders: 1.2 }). */
  setBody(params: Partial<BodyParams>): this {
    this.body = resolveBody({ ...this.body, ...params }, undefined, this.caricature);
    return this.rebuild();
  }

  /** Let the body sliders go as far as a caricature's (`config.caricature`), or bring them back to a person's. */
  setCaricature(on: boolean): this {
    this.caricature = on;
    return this.setBody({});
  }
  get isCaricature(): boolean {
    return this.caricature;
  }

  /**
   * How realistic or how drawn it is (`config.style`): 'realistic', 'semirealistic', 'inked', a number from 0 to 1,
   * or some of its parts (`{ surface: 0 }`: the others stay as they are).
   */
  setStyle(style: StyleOption): this {
    this.restyle(typeof style === 'object' ? { ...this.style, ...style } : style);
    return this.rebuild();
  }
  /** The style's parts, each 0 (realistic) to 1. */
  getStyle(): Style {
    return { ...this.style };
  }
  private restyle(style?: StyleOption): void {
    const was = this.calm;
    this.style = resolveStyle(style);
    this.calmMoved ||= was !== this.calm;
    // what was drawn in another style is no use to this one
    this.built.clear();
  }
  /** How far its clips are taken from the comic's poses to a person's (`calming`). */
  private calmMoved = false;
  private get calm(): number {
    return Math.round(realOf(this.style.motion) * 100) / 100;
  }
  /** The body the skeleton and the skin are made for: the sliders, in the proportions of the style. */
  private figure(): BodyParams {
    return styledBody(this.body, this.style.shape);
  }

  /** Wear a part, or pass null to take the slot off. */
  setPart(slot: SlotId, part: string | PartSelection | null): this {
    this.applyParts({ [slot]: part });
    return this.rebuild();
  }

  /** Recolour one channel of a worn part. No geometry is rebuilt. */
  setPartColor(slot: SlotId, channel: string, color: string): this {
    const sel = this.parts[slot];
    if (!sel) return this;
    sel.colors = { ...sel.colors, [channel]: color };
    // in the game build colour lives in the vertex colours of the one mesh
    if (this.game) return this.rebuild();
    // (a sewn seam takes its colour from the cloth)
    if (modelled(this.style)) for (const key of this.meshes.keys()) key.startsWith(slot + '_') && this.recolor(key);
    const mat = this.findMaterial(`${slot}_${channel}`);
    if (mat) this.tint(mat, color);
    this.tintThings();
    return this;
  }

  /** Change skin / hair / eyes / brows / mouth / nails colour. `null` for brows or nails: back to following the hair, to unpainted. */
  setColor(key: keyof Palette, color: string | null): this {
    if (color === null) {
      if (key === 'brows' || key === 'nails') delete this.palette[key];
    } else this.palette[key] = color;
    return this.refreshColors();
  }
  /** A colour of the person as it is drawn: what the palette says, or what it follows where the palette leaves it out. */
  getColor(key: keyof Palette): string {
    return this.resolveColor(`@${key}`);
  }

  setFace(face: Partial<FaceOptions>): this {
    this.face = { ...this.face, ...face };
    return this.rebuild();
  }

  /** How used the outfit is, or with a slot, that one piece (null: follow the outfit again). */
  setCondition(condition: Condition | null, slot?: SlotId): this {
    if (slot) {
      const sel = this.parts[slot];
      if (!sel) return this;
      if (condition) sel.condition = condition;
      else delete sel.condition;
    } else this.condition = condition ?? 'pristine';
    return this.rebuild();
  }
  /** The condition a slot is built with (without a slot: the outfit's). */
  getCondition(slot?: SlotId): Condition {
    return (slot && this.parts[slot]?.condition) || this.condition;
  }

  setDetail(detail: number): this {
    this.detail = detail;
    return this.rebuild();
  }

  getPart(slot: SlotId): PartSelection | null {
    return this.parts[slot] ?? null;
  }
  getBody(): BodyParams {
    return { ...this.body };
  }
  getPalette(): Palette {
    return { ...this.palette };
  }
  getFace(): FaceOptions {
    return { ...this.face };
  }

  /**
   * A leg or a hand that is missing, or null for none (`config.missing`): `{ leg: 'L' }`, `{ hand: 'R', handAt: 'forearm' }`.
   * The body and what is worn end at the stump; the slots `falseleg` and `falsehand` are drawn on it. Every bone stays
   * and every clip plays. A hand that is gone holds nothing (`hold` does nothing there) unless a false hand is worn.
   */
  setMissing(missing: Missing | null): this {
    this.missing = cleanMissing(missing);
    if (this.missing?.hand && !this.parts.falsehand) this.release(this.missing.hand);
    return this.rebuild();
  }
  getMissing(): Missing | null {
    return this.missing ? { ...this.missing } : null;
  }

  /** The current look as plain JSON. Feed it back to `new Flexoid(json)`. */
  toJSON(): FlexoidConfig {
    const parts: FlexoidConfig['parts'] = {};
    for (const s of SLOTS) {
      const sel = this.parts[s];
      if (!sel) parts[s] = null;
      else if ((sel.colors && Object.keys(sel.colors).length) || sel.condition || sel.variant || sel.shape || sel.filled === false || sel.mirror !== undefined) {
        const out: PartSelection = { id: sel.id };
        if (sel.variant) out.variant = sel.variant;
        if (sel.shape) out.shape = { ...sel.shape };
        if (sel.colors && Object.keys(sel.colors).length) out.colors = { ...sel.colors };
        if (sel.condition) out.condition = sel.condition;
        if (sel.filled === false) out.filled = false;
        if (sel.mirror !== undefined) out.mirror = sel.mirror;
        parts[s] = out;
      } else parts[s] = sel.id;
    }
    return { ...this.person, body: { ...this.body }, colors: { ...this.palette }, face: { ...this.face }, parts, condition: this.condition, detail: this.detail, ...(this.caricature ? { caricature: true } : {}), ...styleJSON(this.style), ...(this.leftHanded ? { leftHanded: true } : {}), ...(this.missing ? { missing: { ...this.missing } } : {}) };
  }

  /** A bone to parent props to (weapons in a hand, a pet on a shoulder…). */
  getBone(name: BoneName): Bone {
    return this.bones[name];
  }

  // ---- animation ---------------------------------------------------------------

  /** Names of the built-in animations. */
  static get animations(): ClipName[] {
    return Object.keys(CLIP_INFO) as ClipName[];
  }

  /**
   * Baked clip for this character's proportions (cached). `mirror` gives it the other way round, left for right
   * (`userData.mirrored`); by default a left-handed character's handed clips are (`isHanded`), and a clip that
   * goes into a pocket or a bag where the outfit has one only on the other hand's side.
   */
  getClip(name: ClipName, mirror = this.mirrors(name)): AnimationClip {
    const key = this.clipKey(name, mirror);
    let clip = this.clips.get(key);
    if (!clip) {
      clip = this.ownClip(name, mirror) ?? this.borrowed(name, mirror) ?? bakeClip(name, this.rig, undefined, this.kept, mirror, this.swept, this.aid, this.work[name], this.beforeEye, this.calm);
      this.clips.set(key, clip);
    }
    return clip;
  }

  /**
   * Clips as this character plays them, as plain arrays: to keep with its game build (`GameData.clips`; `Flexoid.gameData`
   * does it when given the names), so that a character made from the build has them without baking. Worth it for the
   * clips that are a body's own even where clips are shared (`clipsFrom`): one that sits, one that takes a thing from
   * the body, one done at a table. Each is the way round this character plays it (`mirror`).
   */
  clipData(names: ClipName[]): ClipData[] {
    return names.map((name) => ((mirror) => clipData(this.getClip(name, mirror), mirror))(this.mirrors(name)));
  }
  /** A clip that came with the build, while it is still of this body, of where this outfit keeps its things, of its walking aid and of what the work is done at. */
  private ownClip(name: ClipName, mirror: boolean): AnimationClip | null {
    const o = this.own, clip = (o && o.rig === this.rigVersion && o.kept === this.keptVersion && o.aid === this.aidVersion && o.eyes === this.eyes.join() && o.clips.get(name + (mirror ? '~' : ''))) || null;
    return clip && (clip.userData?.calm ?? 0) === this.calm && JSON.stringify(clip.userData?.work ?? null) === JSON.stringify(this.work[name] ?? null) ? clip : null;
  }

  /**
   * Tell the character what a work clip is done at, where that is not what the clip was drawn at (`Workplace`): the
   * stove under the pot of `Stir` at 0.4 m, where the cook goes down on the haunches (`workAt('Stir', { height: 0.4 })`),
   * a pot of the game's own (`{ height, deep, across, handle }`), one further ahead or over an open fire (`ahead`, `fire`: a trivet under it), the table of `Slice` and `Wipe`, the desk of `Write`,
   * the table under the cup of `PourOut` (and the height `OfferCup` holds one out at, for the two to meet), what the pail
   * of `SetDownPail` and `TakeUpPail` stands on.
   * The clip is baked for it when next asked for, and what plays goes on at the new place; `propsFor` and `standProp`
   * stand the library's thing there, `placesOf(name, place)` and the baked clip (`userData.world`, `contacts(name).desk`)
   * say where everything is. `null` is the clip as it was drawn. Kept with a pack (`clipData`) it is the clip as told,
   * and plays for a character that is told the same.
   */
  workAt(name: ClipName, place: Workplace | null): this {
    const now = place && Object.values(place).some((v) => v !== undefined) ? (JSON.parse(JSON.stringify(place)) as Workplace) : null;
    if (JSON.stringify(now) === JSON.stringify(this.work[name] ?? null)) return this;
    if (now) this.work[name] = now;
    else delete this.work[name];
    this.rebake();
    return this;
  }
  /**
   * The gun this character has, for the clips that put its hands on one (`CLIP_INFO[name].armed`: the `View` clips and
   * those of a gun held on its target): baked for that gun's own fore-end, magazine and sights. As `workAt(name, { gun })`
   * for each of them. A clip is baked once for each gun it is played with and kept. `null`: as drawn, for the carbine.
   */
  armed(gun: GunId | null): this {
    let changed = false;
    for (const name of ARMED) {
      const had = this.work[name], { gun: _was, ...rest } = had ?? {}, now = { ...rest, ...(gun ? { gun } : {}) };
      if ((had?.gun ?? null) === gun) continue;
      changed = true;
      if (Object.keys(now).length) this.work[name] = now;
      else delete this.work[name];
    }
    if (changed) this.rebake();
    return this;
  }
  /** What the character was told a clip is done at (`workAt`), or null. */
  workOf(name: ClipName): Workplace | null {
    return this.work[name] ?? null;
  }

  /**
   * Take clips from somewhere else instead of baking each for this body: from another character (`b.clipsFrom(a)`),
   * or from a set that was loaded (a `ClipSource`). A clip is then the other's fitted to this body (`fitClip`: the
   * hips by the length of the legs, the legs solved again so that the feet land; a third of a millisecond where a
   * bake takes 5 to 30), and the very same clip where the two skeletons are the same. It has what `fitClip` leaves:
   * the other's back, pace and arms, so a hand sent to a spot on the body misses by what the two differ. Four kinds
   * are still baked for this character itself, because they are made of what only it has: a clip that sits (its
   * `contacts` are measured on the body), one that takes a thing from the body or puts it back (it goes to where this
   * outfit keeps the thing), a gait while the outfit hangs something at a hip (it swings there), and one done at a
   * thing with its own size (`ClipInfo.world`: the hands are on a table that is as high for a small body as for a tall
   * one; `ClipInfo.sized`: the thing is in the hands, a spade of a metre). So is one that brings a hand to the eye (`toEye`), where the two do not wear as much before theirs, and any clip the other does not have. A clip is taken as the other has it when it is first asked for; `clipsFrom(null)` bakes again.
   */
  clipsFrom(source: ClipSource | null): this {
    const from = source === this ? null : source;
    if (from === this.lent) return this;
    this.lent = from;
    this.lentVersion++;
    this.rebake();
    return this;
  }
  private borrowed(name: ClipName, mirror: boolean): AnimationClip | null {
    const info = CLIP_INFO[name];
    if (!this.lent || this.aid || info.carry || info.seat || info.world || info.sized || this.work[name] || (swings(name) && hangs(this.kept))) return null;
    const clip = this.lent.getClip(name, mirror);
    // (one that brings a hand to the eye is the other's only where the two wear as much before their eyes)
    if (clip && info.toEye && ((clip.userData.beforeEye as number[] | undefined) ?? [0, 0]).join() !== this.beforeEye.join()) return null;
    // (nor is one that moves in another style)
    return clip && ((clip.userData.calm as number | undefined) ?? 0) === this.calm ? fitClip(clip, this.lent.stance, this.stance) : null;
  }
  /** A clip is baked for the skeleton and, if it takes a thing from the body or is a gait that swings what hangs at a hip, for where this outfit keeps its things; and for the walking aid, if there is one. */
  private clipKey(name: ClipName, mirror: boolean): string {
    return name + (mirror ? '~' : '') + (this.calm ? '=' + this.calm : '') + '#' + this.rigVersion + '/' + this.lentVersion + (CLIP_INFO[name].carry || swings(name) ? '.' + this.keptVersion : '') + (this.aid ? '&' + this.aidVersion : '') + (CLIP_INFO[name].toEye ? '^' + this.eyes : '') + (this.work[name] ? '@' + JSON.stringify(this.work[name]) : '');
  }
  /** `live`: for what is about to play, which also goes by what the hands have now. */
  private mirrors(name: ClipName, opts?: { mirror?: boolean }, live = false): boolean {
    if (opts?.mirror !== undefined) return opts.mirror;
    // (a hand on a walking aid does nothing else: what one hand does, the free one does)
    const aid = this.aid && !this.held[this.aid.hand] ? this.aid.hand : null;
    const usual = isHanded(name) ? (aid ? aid === 'R' : this.leftHanded) : !!aid && actingHand(name, this.rig) === aid;
    const use = CLIP_INFO[name].carry;
    // a weapon is drawn by the hand that fights with it, wherever it hangs
    if (use && !use.holds.some(nearHand)) return usual;
    const has = (u: ClipCarry) => u.points.some((id) => this.kept.some((k) => k.id === id && u.holds.includes(k.holds)));
    const there = (mirror: boolean) => !use || has(mirror ? mirrorUse(use) : use);
    // a thing in one hand is held, handed over and put away with that hand, if the outfit has the place on its side;
    // what was lifted off the belt is also used with it, and what is in a hand is eaten or drunk from with that hand
    const one = !this.held.L !== !this.held.R ? (this.held.L ? 'L' : 'R') : null;
    const own = live && one ? mouthHand(name) ?? itemHand(name, HUNG.includes(this.held[one]!.object.name)) : null;
    if (own) {
      const other = one !== own;
      if (there(other) || !there(!other)) return other;
    }
    // a pocket is gone into with the hand on whose side the outfit has it: the usual hand, unless only the other has one
    return there(usual) || !there(!usual) ? usual : !usual;
  }

  /** Left-handed or not (`config.leftHanded`): what plays goes over to the other hand, and what the outfit keeps to the other side. */
  setLeftHanded(on: boolean): this {
    if (on === this.leftHanded) return this;
    this.leftHanded = on;
    this.rebuild();
    this.rebake();
    return this;
  }
  get isLeftHanded(): boolean {
    return this.leftHanded;
  }

  /**
   * Where this body touches what it sits on in a seated clip (`Sit`, `SitGround`, `Drive`, `Ride`): the seat's top, the
   * backrest, the soles, the grip points, the wheel. In the character's own space; `object.localToWorld` takes a point to the scene.
   * Null for a clip that does not sit. The same numbers are in the baked clip (`getClip(name).userData.contacts`) and in an exported file.
   */
  contacts(name: ClipName): ClipContacts | null {
    return (this.getClip(name).userData.contacts as ClipContacts | undefined) ?? null;
  }

  /**
   * The point between the two eyes as the head is now, in the space `object` stands in when `world` (default), or in
   * the character's own: where the camera of who plays it goes (`FirstPerson`).
   */
  eyePoint(out = new Vector3(), world = true): Vector3 {
    const eye = eyeOf(this.rig), head = this.rig.joints.Head, K = this.rig.K;
    this.object.updateWorldMatrix(true, true);
    out.set(0, (eye.y - head.y) * K, (eye.z - head.z) * K).applyMatrix4(this.bones.Head.matrixWorld);
    return world ? out : this.object.worldToLocal(out);
  }

  play(name: ClipName, opts: PlayOptions = {}): AnimationAction {
    const apart = this.unmix();
    const mirror = this.mirrors(name, opts, true);
    const clip = this.getClip(name, mirror);
    this.makeReady(name, mirror);
    const next = this.mixer.clipAction(clip);
    const loop = opts.loop ?? CLIP_INFO[name].loop;
    next.reset();
    next.setLoop(loop ? LoopRepeat : LoopOnce, Infinity);
    next.clampWhenFinished = !loop;
    next.timeScale = opts.speed ?? 1;
    if (opts.at) next.time = Math.min(opts.at, clip.duration);
    const fade = opts.fade ?? 0.25;
    if (this.action && (this.action !== next || apart) && fade > 0) {
      // everything that still has some of the body goes out, from as much as it has, in the time the new one comes in:
      // of clips asked for one right after the other none leaps in, and none is left to go out in a time of its own
      if (!this.blend.has(this.action)) this.blend.set(this.action, { w: 1, to: 0, rate: 0 });
      const was = this.blend.get(next)?.w ?? 0;
      for (const b of this.blend.values()) (b.to = 0), (b.rate = b.w / fade);
      this.blend.set(next, { w: was, to: 1, rate: (1 - was) / fade });
      next.setEffectiveWeight(was);
    } else if (this.action !== next || apart || !this.blend.has(next)) {
      for (const a of this.blend.keys()) if (a !== next) a.stop();
      if (this.action && this.action !== next) this.action.stop();
      this.blend.clear();
      next.setEffectiveWeight(1);
    }
    next.play();
    this.action = next;
    this.current = { name, opts };
    // (played again, it is its own: no longer one that a rebake replaced)
    this.renewals.delete(next);
    return next;
  }

  /**
   * Play several clips as one body: call it every frame before `update`, with how much of each there is and how many
   * seconds into it each is at the end of the frame. The weights are shares of whatever else is still going out, so
   * a mix comes in as a `play` does (over `fade` seconds) and goes out as one when the next clip is played. The one with the
   * most of the body is what is `playing`: its marks are told and its face is worn. `Locomotion` goes on this: two
   * gaits and a leap at the same moment of the stride.
   */
  mix(parts: MixPart[], fade = 0.25): AnimationAction {
    let sum = 0, most: MixPart = parts[0];
    for (const p of parts) (sum += p.weight), p.weight > most.weight && (most = p);
    const of = (p: MixPart): Mixed => {
      const mirror = this.mirrors(p.name, p, true), action = this.mixer.clipAction(this.getClip(p.name, mirror));
      return { action, name: p.name, mirror: p.mirror, weight: p.weight / sum, time: p.time, rate: 0 };
    };
    const list = parts.filter((p) => p.weight > 1e-4 * sum).map(of), before = this.mixed;
    if (!this.action || !list.some((l) => l.action === this.action || before?.some((b) => b.action === l.action))) this.play(most.name, { mirror: most.mirror, at: most.time, fade });
    // (it stays with the one it goes by until another has clearly more)
    const top = Math.max(...list.map((l) => l.weight)), was = this.action!, lead = list.find((l) => l.action === was && l.weight > 0.8 * top) ?? list.find((l) => l.weight === top)!;
    // how much of the body they have together: all of it, or what they have come to by now
    const own = this.blend.get(was);
    let w = own ? own.w : 1;
    for (const l of list) if (l.action !== was && this.blend.has(l.action)) (w += this.blend.get(l.action)!.w), this.blend.delete(l.action);
    if (own) this.blend.delete(was), w < 1 && this.blend.set(lead.action, { w, to: 1, rate: own.to ? own.rate : (1 - w) / Math.max(fade, 1e-3) });
    for (const b of before ?? []) if (!list.some((l) => l.action === b.action)) b.action.stop();
    if (!before && !list.some((l) => l.action === was)) was.stop();
    for (const l of list) {
      const a = l.action;
      if (a.isRunning() || (a === was && before) || before?.some((b) => b.action === a)) continue;
      a.reset();
      a.setLoop(CLIP_INFO[l.name].loop ? LoopRepeat : LoopOnce, Infinity);
      a.clampWhenFinished = !CLIP_INFO[l.name].loop;
      a.time = l.time;
      a.play();
      this.renewals.delete(a);
    }
    this.mixed = list;
    this.action = lead.action;
    if (this.current?.name !== lead.name || this.current.opts.mirror !== lead.mirror) this.current = { name: lead.name, opts: { mirror: lead.mirror } };
    return lead.action;
  }
  private mixed: Mixed[] | null = null;
  /** A mix is over: each of it goes on by itself, with what it had of the body, for whatever comes next to send out. Says whether there was one. */
  private unmix(): boolean {
    const mixed = this.mixed;
    if (!mixed) return false;
    this.mixed = null;
    const w = this.blend.get(this.action!)?.w ?? 1;
    for (const m of mixed) (m.action.timeScale = m.rate), this.blend.set(m.action, { w: w * m.weight, to: 0, rate: 0 });
    return true;
  }

  /**
   * Lay a clip's arms and head over whatever plays, the trunk and the legs going on as they were: `gesture('Wave')` while
   * `Walk` plays. Which of it is laid over is the clip's own `gesture` in `CLIP_INFO` (one arm, both, or the head alone; the
   * neck and the head come with an arm; 'upper' takes the spine and the chest too), or `opts.part`. A gesture that does not loop hands the arms back as it ends;
   * `gesture(null)` ends those that do, `gesture(null, { part })` only what has something of that part. `play` leaves a gesture alone, `stop` ends it.
   * Several go together where each has an arm of its own (a phone in one hand and a wave with the other, a nod over either): one that wants an arm
   * that is taken sends the gesture that has it away, and the head goes with the one that came last (`Gestures`).
   */
  gesture(name: ClipName | null, opts: GestureOptions & { mirror?: boolean } = {}): AnimationAction | null {
    this.layer ??= new Gestures(this.mixer);
    if (!name) {
      this.layer.stop(opts.fade, opts.part);
      return null;
    }
    const mirror = this.mirrors(name, opts, true), clip = this.getClip(name, mirror);
    this.makeReady(name, mirror);
    this.laid.set(clip, { name, opts });
    const action = this.layer.play(clip, opts);
    this.renewals.delete(action);
    return action;
  }

  /** The clip the whole body plays (a one-shot that has run out is still it, held at its end). */
  /** Seconds into what is `playing` (0 where nothing is). */
  get playTime(): number {
    return this.action?.time ?? 0;
  }
  get playing(): ClipName | null {
    return this.current?.name ?? null;
  }

  /** How many seconds into it that clip is (in a loop, into this round of it); 0 where none plays. */
  get clipTime(): number {
    return this.action?.time ?? 0;
  }

  /** The gesture laid over what plays, while it has not begun to let go: of several, the one that came last. */
  get gesturing(): ClipName | null {
    const over = this.layer?.current;
    return (over && this.laid.get(over.clip)?.name) ?? null;
  }
  /** Every gesture laid over what plays and not yet letting go, the oldest first. */
  get gestures(): ClipName[] {
    return (this.layer?.all ?? []).flatMap((l) => this.laid.get(l.clip)?.name ?? []);
  }
  /** The same as the actions `gesture` gave for them. */
  get gestureActions(): AnimationAction[] {
    return (this.layer?.all ?? []).map((l) => l.action);
  }

  stop(): void {
    this.mixed = null;
    this.layer?.stop(0);
    this.laid.clear();
    this.mixer.stopAllAction();
    this.blend.clear();
    this.action = null;
    this.current = null;
    this.resetPose();
  }

  /** Advance animation; call once per frame with the frame time in seconds. */
  update(dt: number): void {
    const action = this.action;
    const from = action ? action.time : 0;
    const overs = (this.layer?.all ?? []).map((l) => ({ ...l, from: l.action.time })), over = overs[overs.length - 1];
    this.layer?.update(dt);
    for (const [a, b] of this.blend) {
      b.w = b.to ? Math.min(1, b.w + b.rate * dt) : Math.max(0, b.w - b.rate * dt);
      a.setEffectiveWeight(b.w);
      if (b.w === b.to) b.to || a.stop(), this.blend.delete(a);
    }
    if (this.mixed) {
      const w = (action && this.blend.get(action)?.w) ?? 1;
      for (const m of this.mixed) {
        const a = m.action, len = a.getClip().duration;
        // (how fast it goes, for when it is left to itself)
        if (dt > 0) m.rate = Math.min((((m.time - a.time) % len) + len) % len / dt, 3);
        a.time = m.time;
        a.timeScale = 0;
        a.setEffectiveWeight(w * m.weight);
      }
    }
    this.mixer.update(dt);
    // body language over the clip, before the hands are settled on what they hold
    this.carriage?.update(dt, this.live);
    for (const hand of ['L', 'R'] as const) {
      // a thing on its way into the hand, and fingers on their way open
      const into = this.held[hand]?.into, l = this.loose[hand];
      if (into && (into.t += dt) >= into.len) this.held[hand]!.into = null, this.lay(hand);
      if (l?.rate && (l.w -= l.rate * dt) <= 0) l.fingers.release(), delete this.loose[hand];
    }
    this.settleHands();
    if (this.live?.on) {
      // the face is the gesture's while one is laid over, else the clip's
      const lead = over ? over.action : action;
      this.live.act(lead ? lead.getClip() : null, lead ? lead.time : 0, lead ? lead.loop !== LoopOnce : true);
      this.live.update(dt);
    }
    // the marks are the baked clip's own: those of a clip played the other way round are on the other side
    if (action && this.current) for (const mark of marksPassed(action.getClip(), from, action.time)) this.atMark(mark, this.current.name, action.getClip());
    // of a gesture, the moments of the arms it plays
    for (const o of overs) {
      const name = this.laid.get(o.clip)?.name;
      if (name) for (const mark of marksPassed(o.clip, o.from, o.action.time)) if (gestureBones(o.part).includes(mark.bone)) this.atMark(mark, name, o.clip);
    }
  }

  private atMark(mark: ClipMark, name: ClipName, clip: AnimationClip): void {
    const use = this.handling && (mark.kind === 'take' || mark.kind === 'stow') ? (clip.userData.carry as ClipCarried | undefined) : undefined;
    // only where the outfit has the place the clip was baked for: elsewhere the hand goes where such a thing usually is, and the thing is yours
    if (use?.given && this.carry[use.point]) {
      const node = this.carry[use.point]!.node;
      if (mark.kind === 'stow') this.stow(use.hand, use.point);
      else if (!this.held[use.hand]) {
        // what is on the point, the outfit's own thing or one put there; from a carrier worn empty, nothing
        const thing = node.children[0] ?? (this.carry[use.point]!.filled ? this.thing(use.point) : null);
        // a thing out of a pocket lies in the fingers as the clip has them, a small one (`userData.pinch`) between two of them; a handle is closed on
        if (thing) this.hold(thing, use.hand, { fingers: thing.userData.pinch ? 'pinch' : (clip.userData.hands as ClipInfo['hands'])?.[use.hand]?.grip !== 'item' });
      }
    }
    this.onMark?.(mark, name);
  }

  /** A clip that will take the outfit's own thing has it made beforehand, so the part is not redrawn in the middle of the move. */
  private makeReady(name: ClipName, mirror: boolean): void {
    const use = this.handling && CLIP_INFO[name].carry ? (this.getClip(name, mirror).userData.carry as ClipCarried | undefined) : undefined;
    if (use?.given && this.carry[use.point]?.filled && CLIP_INFO[name].marks?.some((m) => m.kind === 'take')) this.thing(use.point);
  }

  // ---- the face at run time ------------------------------------------------------

  /**
   * The moving face: it wears what the playing clip asks for, looks about and blinks by itself, and does as it is
   * told (`expression.face = 'angry'`, `expression.talking = true`, `expression.lookAt(point)`). The first use lays
   * the face shapes over the head and the eyes (see `expression.ts`); a character that never asks for it is built
   * without them.
   */
  get expression(): Expression {
    if (!this.live) {
      this.live = new Expression(this.object);
      // a game build has them from its bake: it is made again with them, unless it was made so
      if (!this.game) this.layFace();
      else if (!this.game.face) {
        this.ladder = this.ladder.map((l) => ({ ...l, game: { ...l.game, face: true } }));
        this.game = this.ladder[this.at].game;
        this.rebuild();
      } else if (this.data?.eye) this.live.eyeAt.fromArray(this.data.eye);
      this.live.refresh();
    }
    return this.live;
  }

  /**
   * Body language: a posture of the trunk, the shoulders and the head over whatever plays, with the small motions of
   * a feeling (`bearing.ts`). It does nothing until asked: `bearing.follow = true` has the body go with every
   * expression the face is told to wear (`BODY_LANGUAGE`), `bearing.as = 'slump'` holds one of the person's own.
   */
  get bearing(): Bearing {
    return (this.carriage ??= new Bearing(this.object, this.object.id));
  }

  /**
   * Wear an expression whatever plays (`null`: the clip's own again), as `expression.face` does, and say in the same
   * breath whether the body goes with it: `body: true` and it takes up the bearing and the motions of that
   * expression (a bowed head with `ashamed`, a start with `startled`), a number for more or less of them, and
   * left out the body stays as it was told last.
   */
  express(face: FaceName | null, opts: { amount?: number; body?: boolean | number } = {}): void {
    const e = this.expression;
    e.face = face;
    e.amount = opts.amount ?? 1;
    if (opts.body === undefined) return;
    this.bearing.follow = !!opts.body;
    this.bearing.much = typeof opts.body === 'number' ? opts.body : 1;
  }

  /** Lay the face shapes over the meshes that carry them: the built ones, or the pieces of a game build before they are baked. */
  private layFace(of = (prefix: string): Mesh[] => [...this.meshes].filter(([key]) => key.startsWith(prefix)).map(([, mesh]) => mesh)): void {
    const head = of('body_head')[0];
    if (!this.headGrid || !head) return;
    shapeFace(this.headGrid, this.rig.K, { head, eye: of('body_eye')[0], hairs: { brow: of('body_brow')[0], lash: of('body_lash')[0] }, beard: of('beard_'), worn: [...of('hat_'), ...of('mask_')] });
    for (const mesh of this.meshes.values()) shadowSort(mesh);
    // where the eyes are, for a look at something: between the two, as the head bone has them
    const { centreL: e } = this.headGrid.eye, at = this.rig.joints.Head;
    this.live?.eyeAt.set(0, (e.y - at.y) * this.rig.K, (e.z + this.headGrid.eye.radius - at.z) * this.rig.K);
  }

  // ---- things in hands ---------------------------------------------------------

  /**
   * Put something in a hand: it is parented to that hand's grip point (see `hold.ts` for which way a thing
   * should face) and the fingers close round it whatever clip plays. Clips drawn for a tool turn the grip
   * point themselves, so the thing points where the work is. With `place: false` it is not made the hand's child:
   * it stays where it is in the scene and `carried(hand)` says where the hand has it.
   *
   * A thing that was somewhere in the scene goes back there when it is let go. A hand that is full lets go of what
   * it had first, and a thing the outfit keeps (the holster's pistol) goes back to its place.
   */
  hold(object: Object3D, hand: Hand = 'R', opts: HoldOptions = {}): this {
    if (!this.canHold(hand)) return this;
    // (a prop of the library is held its own way where nothing else is said: a key between two fingers, a sheet on the open hand)
    const prop = opts.fingers === undefined && !opts.grip ? getProp(object.userData.prop) : undefined;
    if (prop) opts = { ...opts, fingers: propFingers(prop) };
    // (where it is now, for one that goes into the hand over a moment)
    const node = this.grips[hand], was = (opts.ease ?? 0) > 0 && object.parent ? (object.updateWorldMatrix(true, false), object.matrixWorld.clone()) : null;
    for (const h of ['L', 'R'] as const) {
      const had = this.held[h]?.object;
      if (had === object) this.release(h);
      else if (had && h === hand) this.putAway(h);
    }
    if (object.userData.stowed) {
      object.visible = true;
      delete object.userData.stowed;
    }
    const free = opts.place === false && !!object.parent, from = object.parent && !inBody(object.parent) ? object.parent : null;
    if (!free) node.add(object);
    // a thing that says how it is taken is held so: as asked, or by the first of its grasps this hand may use
    const usual = opts.fingers === undefined || opts.fingers === true, grasp = usual && !opts.grip ? graspsFor(object, hand)[0] : null;
    const grip = usual ? (opts.grip ?? (grasp ? gripOn(this.rig, hand, object, grasp) : null)) : null;
    // a fist is closed as far as the thing in it is thick: as said, as the thing says, or as it is found to be
    const girth = usual && !grip ? girthFor(object, opts.thick, handSize(this.rig)) : null, fist = girth && fistOn(this.rig, hand, girth);
    const fingers = opts.fingers === false ? null : new HandGrip(this.object, hand, opts.fingers === 'pinch' ? 'pinch' : 'closed', grip?.fingers ?? fist?.fingers ?? null);
    const loose = this.loose[hand];
    if (loose) fingers ? fingers.after(loose.fingers) : loose.fingers.release(), delete this.loose[hand];
    const h: Held = (this.held[hand] = { object, fingers, grip, girth, fist, at: new Vector3(), turn: new Quaternion(), into: null, free: free ? { at: new Vector3(), turn: new Quaternion() } : null, from, hangs: !grip && (opts.hangs ?? !!getProp(object.userData.prop)?.hangs) });
    if (was) {
      node.updateWorldMatrix(true, false);
      h.into = { t: 0, len: opts.ease!, at: new Vector3(), turn: new Quaternion() };
      was.premultiply(new Matrix4().copy(node.matrixWorld).invert()).decompose(h.into.at, h.into.turn, new Vector3());
    }
    this.lay(hand);
    this.settleHands();
    return this;
  }

  /** Whether a hand can take anything: a hand that is not there takes nothing, a false hand or a hook does as a hand does. */
  canHold(hand: Hand): boolean {
    return this.missing?.hand !== hand || !!getPart('falsehand', this.parts.falsehand?.id);
  }

  /** A held thing where its hand has it: at the grip point, or as its grasp says; on its way there, as far as it has got. */
  private lay(hand: Hand): void {
    const h = this.held[hand]!, node = this.grips[hand];
    // (one the scene has put somewhere else is not the hand's to place: it stays where the scene put it)
    if (!h.free && h.object.parent !== node) return;
    h.at.set(0, 0, 0);
    h.turn.identity();
    if (h.fingers?.how === 'pinch') h.at.copy(h.fingers.pinchAt);
    else if (h.fist) h.at.fromArray(h.fist.at);
    else if (h.grip) {
      // the hand on the thing, turned round: the thing from the hand, and from the grip point on that
      const back = node.quaternion.clone().invert();
      h.turn.copy(h.grip.quaternion).invert();
      h.at.copy(h.grip.position).applyQuaternion(h.turn).negate().sub(node.position).applyQuaternion(back);
      h.turn.premultiply(back);
    }
    const k = h.into ? smoothstep(0, 1, h.into.t / h.into.len) : 1, at = h.free?.at ?? h.object.position, turn = h.free?.turn ?? h.object.quaternion;
    // (what hangs from the hand, a pail by its bail, hangs straight down from it whatever the arm and the trunk have just done,
    // and the forearm is turned to have the bar level in the fist)
    if (h.hangs) h.level = levelBar(this.bones[hand === 'L' ? 'LeftLowerArm' : 'RightLowerArm'], this.bones[hand === 'L' ? 'LeftHand' : 'RightHand'], node, hand === 'R', h.level ?? null, k);
    const to = h.hangs ? plumb(node, h.turn, _plumb, HANG_CANT) : h.turn;
    if (h.into) at.lerpVectors(h.into.at, h.at, k), turn.slerpQuaternions(h.into.turn, to, k);
    else at.copy(h.at), turn.copy(to);
  }

  /**
   * Let go of what a hand holds; it is returned. One that was somewhere in the scene when it was taken is left there,
   * where the hand had it; any other is taken off the character (one the scene has taken out of the hand meanwhile
   * stays where the scene put it). `ease`: seconds over which the fingers open again
   * (default 0: at once).
   */
  release(hand: Hand, ease = 0): Object3D | null {
    const h = this.held[hand];
    if (!h) return null;
    if (ease > 0 && h.fingers) this.loose[hand] = { fingers: h.fingers, w: 1, rate: 1 / ease };
    else h.fingers?.release();
    if (h.level) undoLevel(this.bones[hand === 'L' ? 'LeftLowerArm' : 'RightLowerArm'], this.bones[hand === 'L' ? 'LeftHand' : 'RightHand'], h.level);
    // (one the scene has taken out of the hand meanwhile stays where the scene put it)
    if (!h.free && h.object.parent === this.grips[hand]) h.from ? h.from.attach(h.object) : h.object.removeFromParent();
    delete this.held[hand];
    return h.object;
  }
  /** Where what a hand holds goes back to when it is let go: what it was in in the scene when it was taken, or null. */
  fromOf(hand: Hand): Object3D | null {
    return this.held[hand]?.from ?? null;
  }

  /**
   * Where a thing held with `place: false` is as the hand has it now: its matrix in the scene, for whoever moves it
   * there. Null where the hand has nothing, or carries what it has itself.
   */
  carried(hand: Hand, out = new Matrix4()): Matrix4 | null {
    const h = this.held[hand];
    if (!h?.free) return null;
    const node = this.grips[hand];
    node.updateWorldMatrix(true, false);
    return out.compose(h.free.at, h.free.turn, _one).premultiply(node.matrixWorld);
  }

  /** Whether something is part of this character: inside its object. */
  /** A hand let go of what it has, to have something else: a thing the outfit keeps goes back to its place. */
  private putAway(hand: Hand): void {
    const h = this.held[hand]!, o = h.object;
    // (one the scene has taken out of the hand meanwhile stays where the scene put it)
    if (!h.free && o.parent === this.grips[hand]) for (const [id, thing] of this.things) if (thing === o && this.carry[id]) return void this.stow(o, id);
    this.release(hand);
  }

  /** The grip a hand has its thing by, for a thing that says how it is taken (`handling.ts`). */
  gripOf(hand: Hand): Grip | null {
    return this.held[hand]?.grip ?? null;
  }

  /**
   * The thing in a hand is in it another way: by `grip`, at once. For a thing that moves in the hand while it is held
   * (a handle that turns in the fist: a case kept hanging by `performer.keep`, or turned to be laid down; a thing
   * the fingers lie on, as the thumb comes under it). The fingers are as the grip has them.
   */
  regrip(hand: Hand, grip: Grip): this {
    const h = this.held[hand];
    if (!h || !h.grip || h.grip === grip) return this;
    if (h.fingers && h.fingers.fingers !== grip.fingers) (h.fingers.fingers = grip.fingers), h.fingers.refresh();
    h.grip = grip;
    this.lay(hand);
    // (and the fingers lie on it so now, not from the next `update`: a frame behind the thing they are on)
    h.fingers?.apply(h.into ? smoothstep(0, 1, h.into.t / h.into.len) : 1);
    return this;
  }

  /**
   * Shape the fingers of a hand that holds nothing, `weight` of the way from what the clip has them doing: a hand
   * opened for the thing it is going to (`grip.open`), or closed on something it does not take (`grip.fingers`). A
   * `hold` that follows closes from there. `null` or no weight gives the fingers back to the clip.
   */
  shape(hand: Hand, fingers: Record<string, number[]> | null, weight = 1): this {
    if (this.held[hand]) return this;
    let l = this.loose[hand];
    if (!fingers || weight <= 0) {
      if (l) l.fingers.release(), delete this.loose[hand];
      return this;
    }
    // (fingers that are letting go of a thing are not these, though the two be shaped alike: a hand as wide open as it goes)
    if (!l || l.rate || l.fingers.fingers !== fingers) {
      const next = new HandGrip(this.object, hand, 'closed', fingers);
      if (l) next.after(l.fingers);
      l = this.loose[hand] = { fingers: next, w: 0, rate: 0 };
    }
    // (on their way back to the clip's they do not go by how the thing they let go of had them)
    if (weight < l.w) l.fingers.arrived();
    l.w = weight;
    l.rate = 0;
    // (shaped now, and not by the next `update`: a frame later the hand would be a frame behind the arm that takes it there)
    l.fingers.apply(smoothstep(0, 1, l.w));
    return this;
  }

  /** Whether what plays brings what this hand holds to the mouth: a clip, or a gesture, that eats or drinks with it. */
  feeds(hand: Hand): boolean {
    const use = (clip: AnimationClip | undefined) => !!(clip?.userData.hands as ClipInfo['hands'])?.[hand]?.mouth;
    return use(this.action?.getClip()) || (this.layer?.all ?? []).some((l) => l.part !== (hand === 'L' ? 'R' : 'L') && use(l.clip));
  }

  /**
   * A prop of the library's (`props.ts`: a broom, a pen, a book) made for this body: for the size of its hand, as worn
   * as its outfit, and with `mirror` the other way round, for the other hand. A new object each time, in the frame a
   * held thing has: the caller's to `hold`, to `release` and to dispose of.
   */
  prop(id: PropId, opts: { colors?: Record<string, string>; condition?: Condition; mirror?: boolean; tall?: number; across?: number } = {}): Group {
    return makeProp(id, { hand: handSize(this.rig), body: this.rig.K / 0.9632, condition: opts.condition ?? this.condition, colors: opts.colors, mirror: opts.mirror, surface: this.style.surface, tall: opts.tall, across: opts.across });
  }

  /**
   * The things a clip was drawn with, made for this body: one for each hand whose use names a prop
   * (`CLIP_INFO[name].hands`), with the hand it goes in as this character plays the clip (a left-hander's handed clips
   * are the other way round, and so is the thing), how `hold` takes it, and when it is in the hand where that is not
   * the whole clip. Nothing is put in a hand: `for (const p of f.propsFor(name)) f.hold(p.object, p.hand, p.hold)`
   * as the clip starts, `f.release(p.hand)` and the object disposed of when it is over. Empty for a clip drawn for
   * no thing of the library's. `colors` are by prop, then by channel.
   *
   * `prefer` names props to have in place of the one the clip was drawn with, where the hand has them the same way
   * (the use's `also`): `{ prefer: ['slate'] }` gives a villager a slate in `TakeNotes`, `{ prefer: ['prybar'] }` a bar
   * in `Attack`, which is drawn for no thing in particular. The first that fits a hand is made for it.
   *
   * `pack`: a pack of props that is open (`PropPack`, `game/props.ts`). What the pack has is taken out of it, one mesh
   * that is already made and the pack's own material, in the colours it was baked with (`colors` and `condition` say
   * nothing then); what it has not is made as ever. `keys` says which of the pack's, by prop, where one is there more
   * than once; without it, the one made for the hand nearest this character's in size. Such an object is the pack's:
   * released when the clip is over, never disposed of.
   */
  propsFor(name: ClipName, opts: { mirror?: boolean; colors?: Partial<Record<PropId, Record<string, string>>>; condition?: Condition; prefer?: PropId[]; pack?: PropPack; keys?: Partial<Record<PropId, string>> } = {}): ClipProp[] {
    const hands = CLIP_INFO[name]?.hands, mirror = this.mirrors(name, opts), out: ClipProp[] = [];
    for (const drawn of ['L', 'R'] as const) {
      const use = hands?.[drawn], other = opts.prefer?.find((id) => use?.also?.includes(id)), def = getProp(other ?? use?.prop ?? '');
      if (!use || !def) continue;
      const hand = mirror ? (drawn === 'L' ? 'R' : 'L') : drawn;
      // a thing of the world's: where the clip has it stand, the other way round with the clip (none is made where the game said the thing is its own: `Workplace`)
      // (and a thing the clip takes up from the world or leaves in it: where it stands before, or after)
      const place = use.grip === 'fixed' || use.from !== undefined || use.to !== undefined ? placesOf(name, this.work[name])?.find((w) => w.prop === def.id) : undefined, s = mirror ? -1 : 1;
      if (use.grip === 'fixed' && !place && this.work[name]) continue;
      const packed = opts.pack?.keyFor(def.id, handSize(this.rig), opts.keys?.[def.id]);
      const object = (packed && opts.pack!.make(packed, { mirror })) || this.prop(def.id, { colors: opts.colors?.[def.id], condition: opts.condition, mirror });
      const q = place && new Quaternion().setFromRotationMatrix(((y, z) => new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z))(new Vector3(...(place.up ?? [0, 1, 0])).normalize(), new Vector3(...(place.fwd ?? [0, 0, 1])).normalize()));
      const stands = place && q ? { stands: { position: [s * place.at[0], place.at[1], place.at[2]] as [number, number, number], quaternion: [q.x, s * q.y, s * q.z, q.w] as [number, number, number, number] } } : {};
      // (a thing that is drawn by the other hand: from when that hand is on it to when it lets go)
      const pull = def.draws && hands?.[drawn === 'L' ? 'R' : 'L'], strung = pull && pull.from !== undefined ? { strung: [pull.from, pull.to ?? Infinity] as [number, number] } : {};
      out.push({ id: def.id, hand, object, hold: { fingers: propFingers(def), ...(use.hangs || def.hangs ? { hangs: true } : {}) }, ...(use.from !== undefined ? { from: use.from } : {}), ...(use.to !== undefined ? { to: use.to } : {}), ...stands, ...strung, ...this.borneOn(name, def.id, mirror) });
    }
    // what only stands in the world, made to the measure the place gives: the trivet under a pot over an open fire
    for (const place of placesOf(name, this.work[name]) ?? []) {
      if (!place.prop || (['L', 'R'] as const).some((h) => hands?.[h]?.prop === place.prop)) continue;
      const s = mirror ? -1 : 1, object = this.prop(place.prop, { colors: opts.colors?.[place.prop], condition: opts.condition, mirror, ...place.made });
      const q = new Quaternion().setFromRotationMatrix(((y, z) => new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z))(new Vector3(...(place.up ?? [0, 1, 0])).normalize(), new Vector3(...(place.fwd ?? [0, 0, 1])).normalize()));
      out.push({ id: place.prop, hand: mirror ? 'R' : 'L', object, hold: { fingers: false }, world: true, stands: { position: [s * place.at[0], place.at[1], place.at[2]], quaternion: [q.x, s * q.y, s * q.z, q.w] } });
    }
    return out;
  }

  /** Where a clip's thing is borne on this body, if the clip has it borne (`ClipInfo.borne`): the prop's own point at the place, the other way round with the clip. */
  private borneOn(name: ClipName, id: PropId, mirror: boolean): Pick<ClipProp, 'borne'> {
    // (the thing the clip was drawn with, or one that is carried as it is: any the hand takes instead that has the point)
    const b = CLIP_INFO[name]?.borne, hands = CLIP_INFO[name]?.hands, as = b && (b.prop === id || (['L', 'R'] as const).some((h) => hands?.[h]?.also?.includes(id)));
    const spot = b && as ? propSpots(id, { hand: handSize(this.rig), body: this.rig.K / 0.9632 })?.[b.spot] : undefined;
    if (!b || !spot) return {};
    const y = new Vector3(...b.up).normalize(), z = new Vector3(...b.fwd).normalize(), q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z));
    const s = mirror ? -1 : 1, bone = (mirror ? b.bone.replace('Right', 'Left') : b.bone) as BoneName, turn: [number, number, number, number] = [q.x, s * q.y, s * q.z, q.w];
    // (what hangs is placed every frame: the place on the bone, and the thing's own point that is there)
    if (b.hangs) return { borne: { bone, position: [s * b.at[0] * this.rig.K, b.at[1] * this.rig.K, b.at[2] * this.rig.K], quaternion: turn, hangs: [s * spot[0], spot[1], spot[2]] } };
    const at = new Vector3(...b.at).multiplyScalar(this.rig.K).sub(new Vector3(...spot).applyQuaternion(q));
    return { borne: { bone, position: [s * at.x, at.y, at.z], quaternion: turn } };
  }

  /**
   * Put a clip's thing where it is `t` seconds into its clip (`clipTime`): on its bone where the clip has it borne; in
   * its hand from the moment the clip takes it up to the moment it leaves it; standing where the clip has it before
   * and after, and for the whole clip where it is the world's. To call every frame while the clip plays, or once for
   * a thing that is in the hand all through: it does nothing where the thing is there already, and a thing it has
   * stood stays where it was stood when the character goes.
   */
  propAt(p: ClipProp, t = 0): this {
    if (p.strung) p.object.userData.strung.on = t >= p.strung[0] && t < p.strung[1];
    if (p.borne) return p.object.parent === this.getBone(p.borne.bone) ? this : this.bearProp(p);
    if (p.world) return this.stood.has(p.object) && p.object.parent ? this : (this.stood.add(p.object), this.standProp(p));
    const timed = p.from !== undefined || p.to !== undefined, mine = this.holding(p.hand) === p.object;
    if (!p.stands || (timed && t >= (p.from ?? -Infinity) && t < (p.to ?? Infinity))) {
      this.stood.delete(p.object);
      return mine ? this : (this.hold(p.object, p.hand, p.hold), this);
    }
    if (mine) this.release(p.hand);
    if (this.stood.has(p.object) && p.object.parent) return this;
    this.stood.add(p.object);
    return this.standProp(p);
  }

  /** Put a thing a clip has borne on the body where the clip has it (`ClipProp.borne`): on its bone, where it goes as the body does. Does nothing for a thing that is held or stands. */
  bearProp(p: ClipProp): this {
    if (!p.borne) return this;
    p.object.position.fromArray(p.borne.position);
    p.object.quaternion.fromArray(p.borne.quaternion);
    p.object.scale.set(1, 1, 1);
    this.getBone(p.borne.bone).add(p.object);
    if (p.borne.hangs) (this.hung.set(p.object, p.borne), this.settleHung());
    return this;
  }

  /** What hangs from a bone it is borne on, by its hoop: plumb under its place there, whatever the bone has just done. One that has been taken off the bone is let go of. */
  private settleHung(): void {
    for (const [object, b] of this.hung) {
      if (object.parent !== this.getBone(b.bone)) this.hung.delete(object);
      else hangPlumb(object, _plumb.fromArray(b.quaternion), b.position, b.hangs);
    }
  }

  /**
   * Stand a thing of the world's where the clip that is done at it has it (`ClipProp.stands`): beside this character,
   * in whatever the character is in (its parent), where it stays when the character goes. Does nothing for a thing
   * that is only held, or while the character is in nothing.
   */
  standProp(p: ClipProp): this {
    const parent = this.object.parent;
    if (!p.stands || !parent) return this;
    this.object.updateMatrix();
    p.object.position.fromArray(p.stands.position);
    p.object.quaternion.fromArray(p.stands.quaternion);
    p.object.scale.set(1, 1, 1);
    p.object.updateMatrix();
    p.object.applyMatrix4(this.object.matrix);
    parent.add(p.object);
    return this;
  }

  /**
   * The thing the outfit keeps at a carry point, as an object of its own: the sword of the scabbard, the pistol of
   * the holster. It is made in the frame a held thing has (`hold.ts`), one mesh a colour channel named
   * `<holds>_<channel>` in the part's colours, and sits on its carry point until `hold` takes it into a hand; `stow`
   * puts it back. From the first call the part is drawn without it, its mouth open. It follows the outfit: recoloured
   * and worn with its part, and gone from the character with a part that keeps no such thing.
   *
   * `thing(id, false)` gives it back to the costume: the object is disposed of and the part drawn with it again.
   * Null where the outfit keeps nothing there (no such part, a torn scabbard that lost its sword).
   */
  thing(id: CarryId, own = true): Object3D | null {
    if (!own) {
      const g = this.things.get(id);
      if (!this.out.delete(id)) return null;
      if (g) {
        for (const h of ['L', 'R'] as const) if (this.held[h]?.object === g) this.release(h);
        this.scrap(g);
      }
      this.things.delete(id);
      this.rebuild();
      return null;
    }
    if (!this.carry[id]?.thing) return null;
    if (!this.out.has(id)) {
      this.out.add(id);
      this.rebuild();
      // a worker's build comes later: the thing is here at once all the same
      if (!this.things.has(id)) this.refreshThings(null);
    }
    return this.things.get(id) ?? null;
  }

  /**
   * Every thing the outfit keeps, taken out as objects of their own in one go (as `thing(id)` does for one): for a
   * file in which a game moves the sword and the pistol itself. `thingsOut(false)` gives them all back to the costume.
   */
  thingsOut(own = true): Object3D[] {
    const ids = (Object.keys(this.carry) as CarryId[]).filter((id) => this.carry[id]!.thing);
    if (!own) {
      for (const id of [...this.out]) this.thing(id, false);
      return [];
    }
    const fresh = ids.filter((id) => !this.out.has(id));
    for (const id of fresh) this.out.add(id);
    if (fresh.length) {
      this.rebuild();
      // a worker's build comes later: the things are here at once all the same
      if (fresh.some((id) => !this.things.has(id))) this.refreshThings(null);
    }
    return ids.map((id) => this.things.get(id)!).filter(Boolean);
  }

  /**
   * Put a thing on a carry point: what a hand holds (`stow('R', 'hipL')`) or any object made the way a held thing is.
   * It sits there as it is carried, a sword hilt up in the scabbard, a pistol butt back in the holster.
   */
  stow(what: Object3D | Hand, id: CarryId): this {
    const at = this.carry[id];
    if (!at) throw new Error(`This outfit has no carry point "${id}" (see flexoid.carry)`);
    const object = typeof what === 'string' ? this.held[what]?.object : what;
    if (!object) return this;
    for (const h of ['L', 'R'] as const) if (this.held[h]?.object === object) this.release(h);
    object.position.set(0, 0, 0);
    object.quaternion.identity();
    at.node.add(object);
    // in a pocket or a bag it is out of sight
    if (at.inside && object.visible) {
      object.visible = false;
      object.userData.stowed = true;
    }
    return this;
  }

  /** What a hand holds, if anything. */
  holding(hand: Hand): Object3D | null {
    return this.held[hand]?.object ?? null;
  }

  private settleHands(): void {
    const aid = this.aidGrip && !this.held[this.aidGrip.hand] ? this.aidGrip : null;
    for (const hand of ['L', 'R'] as const) {
      const h = this.held[hand], l = this.loose[hand];
      if (h) (h.into || h.hangs || (h.grip && this.firmly[hand])) && this.lay(hand), h.fingers?.apply(h.into ? smoothstep(0, 1, h.into.t / h.into.len) : 1);
      else if (l) l.fingers.apply(smoothstep(0, 1, l.w));
      else if (aid?.hand === hand) aid.apply();
    }
    if (this.hung.size) this.settleHung();
    for (const hand of ['L', 'R'] as const) this.held[hand]?.object.userData.strung && this.draw(hand);
  }

  /** A thing in a hand that is drawn by the other (`PropDef.draws`: a bow): its string as far back as that hand is while an arrow is on it, and straight when none is. */
  private draw(hand: 'L' | 'R'): void {
    const object = this.held[hand]!.object, s = object.userData.strung as { on: boolean; reach: number; nock: [number, number, number]; with: string[] };
    const far = s.on ? clamp((object.worldToLocal(this.grips[hand === 'L' ? 'R' : 'L'].getWorldPosition(_draw)).z - s.nock[2]) / s.reach, 0, 1.2) : 0;
    for (const mesh of object.children as Mesh[]) {
      if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[0] = far;
      if (s.with.includes(mesh.userData.channel)) mesh.visible = s.on;
    }
  }

  /**
   * The hand a walking aid is in closes on its handle, and the clips are baked for it (`aidLayer`): the aid is walked
   * in the gaits and stands on the floor where its arm is at rest, in an exported file as here.
   */
  private takeAid(): void {
    const def = getPart('aid', this.parts.aid?.id);
    this.aid = def ? aidOf(this.rig, this.missing, def.tags ?? [], !!this.parts.aid!.mirror) : null;
    const hand = this.aid?.hand ?? null;
    const key = JSON.stringify(this.aid);
    if (key !== this.aidKey) {
      this.aidKey = key;
      this.aidVersion++;
      this.aidMoved = true;
    }
    if (hand === (this.aidGrip?.hand ?? null)) return this.aidGrip?.refresh();
    this.aidGrip?.release();
    this.aidGrip = hand ? new HandGrip(this.object, hand) : null;
    this.settleHands();
  }

  /** Back to the T-pose. */
  resetPose(): void {
    for (const n of BONE_NAMES) {
      const b = this.bones[n];
      b.quaternion.identity();
      b.scale.set(1, 1, 1);
    }
    this.placeBones();
    this.settleHands();
  }

  // ---- building ----------------------------------------------------------------

  private applyParts(parts: NonNullable<FlexoidConfig['parts']>): void {
    for (const key in parts) {
      const slot = key as SlotId;
      if (!SLOTS.includes(slot)) continue;
      const v = parts[slot];
      const sel: PartSelection | null = typeof v === 'string' ? { id: v } : v ? { id: v.id, colors: v.colors ? { ...v.colors } : undefined } : null;
      if (sel && typeof v === 'object' && v && v.condition && CONDITIONS.includes(v.condition)) sel.condition = v.condition;
      if (sel && typeof v === 'object' && v && v.filled === false) sel.filled = false;
      if (sel && typeof v === 'object' && v && typeof v.variant === 'string' && getPart(slot, sel.id)?.variants?.[v.variant]) sel.variant = v.variant;
      if (sel && typeof v === 'object' && v && typeof v.mirror === 'boolean') sel.mirror = v.mirror;
      const def = sel && typeof v === 'object' && v?.shape ? getPart(slot, sel.id) : undefined, shape = def && shapeOf(def, (v as PartSelection).shape);
      if (shape) sel!.shape = shape;
      if (sel && sel.id !== 'none' && getPart(slot, sel.id)) this.parts[slot] = sel;
      else delete this.parts[slot];
    }
  }

  private resolveColor(spec: string): string {
    if (!spec.startsWith('@')) return spec;
    const k = spec.slice(1) as keyof Palette;
    // (unpainted nails are the skin's own tone, paler and pinker)
    return this.palette[k] ?? (k === 'brows' ? this.palette.hair : k === 'nails' ? bareNails(this.palette.skin) : '#ff00ff');
  }

  /** The colour of a worn part's channel. A seam that is sewn, not drawn, is of the cloth it runs in, and lies in its own shade. */
  private channelColor(def: PartDef, sel: PartSelection, ch: string): string {
    const own = sel.colors?.[ch], cloth = !own && modelled(this.style) && def.channels[ch].color === INK.color ? clothUnder(def) : null;
    if (!cloth) return this.resolveColor(own ?? def.channels[ch].color);
    return '#' + new Color(this.channelColor(def, sel, cloth)).multiplyScalar(0.6).getHexString();
  }
  private channelKind(def: PartDef, ch: string): MatKind {
    const cloth = modelled(this.style) && def.channels[ch].color === INK.color ? clothUnder(def) : null;
    return def.channels[cloth ?? ch].kind ?? 'cloth';
  }

  private bodyColor(channel: keyof typeof BODY_CHANNELS): string {
    const cd = BODY_CHANNELS[channel] as { color: string; shade?: number };
    const col = this.resolveColor(cd.color);
    // (the bowl of an ear is drawn dark; in a real one it is the light that does not get in)
    return cd.shade && !(channel === 'earIn' && !this.game && photoOf(this.style.surface) > 0) ? '#' + new Color(col).multiplyScalar(cd.shade).getHexString() : col;
  }

  private tint(mat: MeshStandardMaterial, color: string): void {
    mat.color.copy(weathered(color, mat.userData.kind, mat.userData.wear ?? 0));
    if (mat.userData.kind === 'glow') mat.emissive.copy(mat.color);
  }

  /** The face and the eyes are painted: skin tone, lips, brows and iris live in their own textures. */
  private paintFace(m: MeshStandardMaterial, channel: 'head' | 'eye'): void {
    const before = m.map;
    if (channel === 'eye') {
      m.map = eyeTexture(this.resolveColor('@eyes'), this.headGrid?.eye.iris, photoOf(this.style.surface), this.toonPaint);
    } else if (this.headGrid) {
      // a face painted finer since (`refineFace`) is what this gives back, for as long as it is the same face;
      // not to a game build, which is laid out by the size of its face
      const tex = faceTextures(this.headGrid, this.faceColors(), this.face, this.faceSize, !!this.game);
      m.map = tex.map;
      m.normalMap = tex.normalMap;
      m.normalScale.set(0.5, -0.5);
      // (one map for both, as glTF has them; its blue is black: no metal)
      m.roughnessMap = m.metalnessMap = tex.roughnessMap ?? null;
      if (tex.roughnessMap) m.roughness = 0.56;
    }
    if (m.map !== before) m.needsUpdate = true;
  }

  /** How far a face is painted as a cartoon's is. */
  private get toonPaint(): number {
    const v = this.style.surface, kind = surfaceKind(v);
    return kind === 'flat' ? 1 : kind === 'painted' ? 0.5 : 0;
  }
  private faceColors() {
    const real = photoOf(this.style.surface), toon = this.toonPaint;
    return { ...(real ? { real } : {}), ...(toon ? { toon } : {}), ...(this.headGrid?.hairs ? { hairs: true } : {}), skin: this.resolveColor('@skin'), brows: this.resolveColor('@brows'), mouth: this.resolveColor('@mouth') };
  }

  /**
   * Side of the painted face texture, in pixels (default 1024). Painting a
   * fine face takes a moment, so an interactive editor can keep this low
   * while sliders move and call `refineFace` when they stop.
   */
  setFaceResolution(px: number): this {
    if (px !== this.faceSize && !this.game) {
      this.faceSize = px;
      const m = this.findMaterial('body_head');
      if (m) this.paintFace(m, 'head');
    }
    return this;
  }

  /**
   * Paint the face at `px` a little at a time (about `budget` ms per slice,
   * between frames) and swap it in when it is ready. Resolves false if the
   * character changed in the meantime, so the result was dropped.
   */
  refineFace(px = 1024, budget = 8): Promise<boolean> {
    const grid = this.headGrid;
    if (!grid || this.game) return Promise.resolve(false);
    const colors = this.faceColors();
    const job = faceTexturesSliced(grid, colors, this.face, px);
    const ticket = ++this.faceTicket;
    return new Promise((resolve) => {
      const tick = () => {
        if (ticket !== this.faceTicket || grid.key !== this.headGrid?.key || JSON.stringify(colors) !== JSON.stringify(this.faceColors())) return resolve(false);
        const tex = job.step(budget);
        if (!tex) return void setTimeout(tick, 0);
        const m = this.findMaterial('body_head');
        if (m && m.map !== tex.map) {
          m.map = tex.map;
          m.normalMap = tex.normalMap;
          m.roughnessMap = m.metalnessMap = tex.roughnessMap ?? null;
          m.needsUpdate = true;
        }
        resolve(true);
      };
      tick();
    });
  }

  private findMaterial(name: string): MeshStandardMaterial | null {
    return (this.meshes.get(name)?.material as MeshStandardMaterial | undefined) ?? null;
  }

  private refreshColors(): this {
    if (this.game) return this.rebuild();
    for (const key of this.meshes.keys()) this.recolor(key);
    return this;
  }

  /** Give the mesh `<owner>_<channel>` the colour the configuration has for it now. */
  private recolor(key: string): void {
    const m = this.findMaterial(key);
    if (!m) return;
    const cut = key.indexOf('_');
    const owner = key.slice(0, cut);
    const channel = key.slice(cut + 1);
    if (owner === 'body' && (channel === 'head' || channel === 'eye')) this.paintFace(m, channel);
    else if (owner === 'body') this.tint(m, this.bodyColor(channel as keyof typeof BODY_CHANNELS));
    else {
      const sel = this.parts[owner as SlotId]!;
      this.tint(m, this.channelColor(getPart(owner as SlotId, sel.id)!, sel, channel));
    }
  }

  private placeBones(): void {
    const { joints, K } = this.rig;
    for (const [name, parent] of BONE_DEFS) {
      const b = this.bones[name];
      const j = joints[name];
      if (parent) b.position.copy(j).sub(joints[parent]).multiplyScalar(K);
      else b.position.copy(j).multiplyScalar(K);
    }
  }

  /** The skinned meshes of one slot (or of the body), e.g. to add outlines or swap materials. */
  getMeshes(owner: SlotId | 'body'): SkinnedMesh[] {
    return [...this.meshes].filter(([k]) => k.startsWith(owner + '_')).map(([, m]) => m);
  }

  /**
   * The skeleton for a body. It follows the body sliders alone: a change of
   * clothes leaves it, and the clip playing, as they are. True if it changed.
   */
  private fit(body: BodyParams): boolean {
    const real = realOf(this.style.shape) * (1 - storyOf(this.style.shape)), key = JSON.stringify(body) + real;
    if (key === this.rigKey) return false;
    this.rigKey = key;
    this.rig = buildRig(body, real);
    this.rigVersion++;
    const { joints, K } = this.rig;
    this.placeBones(); // a running clip is re-baked for it (`rebake`) and takes over again
    for (const hand of ['L', 'R'] as const) {
      const grip = this.grips[hand];
      const at = gripFrame(this.rig, hand);
      grip.position.copy(at.position);
      grip.quaternion.copy(at.quaternion);
      grip.userData.closed = closedHand(this.rig, hand);
      grip.userData.pinch = pinchedHand(this.rig, hand);
      // a thing held by a grasp is held by it again, with the hand this body has
      const h = this.held[hand];
      if (h?.grip) (h.grip = gripOn(this.rig, hand, h.object, h.grip.grasp, h.grip.spin, h.grip.roll, h.grip.lift)), h.fingers && (h.fingers.fingers = h.grip.fingers);
      if (h?.girth && h.fingers) h.fingers.fingers = (h.fist = fistOn(this.rig, hand, h.girth)).fingers;
      h?.fingers?.refresh();
      if (this.aidGrip?.hand === hand) this.aidGrip.refresh();
      if (h) this.lay(hand);
      if (this.loose[hand]) this.loose[hand]!.fingers.release(), delete this.loose[hand];
    }
    const skull = this.rig.tubes.head, lips = new Vector3();
    skull.surf(skull.tOf(this.rig.dims.chinY + FM * this.rig.dims.hh), Math.PI / 2, lips, new Vector3());
    this.mouthAt.set(0, (lips.y - joints.Head.y) * K, (lips.z + 0.004 - joints.Head.z) * K);
    BONE_NAMES.forEach((n, i) => this.skeleton.boneInverses[i].makeTranslation(-joints[n].x * K, -joints[n].y * K, -joints[n].z * K));
    this.built.clear();
    return true;
  }

  /** Proportions changed: what plays, and a gesture laid over it, is baked again for the new skeleton and goes on from where it was. */
  private rebake(): void {
    const overs = (this.layer?.all ?? []).flatMap((l) => ((o) => (o ? [{ ...o, time: l.action.time, was: l.action }] : []))(this.laid.get(l.clip)));
    const base = this.current, was = this.action;
    if (!base && !overs.length) return;
    const t = this.action ? this.action.time : 0;
    this.mixed = null;
    this.layer?.stop(0);
    this.mixer.stopAllAction();
    this.blend.clear();
    for (const [key, clip] of this.clips) {
      if (key !== this.clipKey(clip.name as ClipName, !!clip.userData.mirrored)) {
        for (const half of halvesOf(clip)) this.mixer.uncacheClip(half);
        this.mixer.uncacheClip(clip);
        this.clips.delete(key);
      }
    }
    this.action = null;
    if (base) {
      const a = this.play(base.name, { ...base.opts, fade: 0 });
      a.time = Math.min(t, a.getClip().duration);
      if (was && was !== a) this.renewals.set(was, a);
    }
    this.laid.clear();
    for (const over of overs) {
      const a = this.gesture(over.name, { ...over.opts, fade: 0 })!;
      a.time = over.time;
      if (over.was !== a) this.renewals.set(over.was, a);
    }
  }
  private renewals = new WeakMap<AnimationAction, AnimationAction>();
  /** The action that plays on for one `play` or `gesture` gave, where the clip has been baked again since (new proportions): the same one where it has not. */
  renewed(a: AnimationAction): AnimationAction {
    for (let n = this.renewals.get(a); n; n = this.renewals.get(a)) a = n;
    return a;
  }

  /** Have the worker build the current configuration; one build at a time, the newest configuration next. */
  private ask(): void {
    if (this.sent) {
      this.stale = true;
      return;
    }
    this.stale = false;
    const sent = (this.sent = { id: ++asked, body: this.figure(), rev: this.rev, at: this.at });
    // sent when the caller is done, so several changes made in a row are one build
    queueMicrotask(() => {
      if (this.sent !== sent) return;
      this.stale = false;
      // (a level asked for and left again in the same breath needs no build)
      if (this.shown?.rev === this.rev && this.shown.at === this.at) {
        this.sent = null;
        for (const w of this.waiting.splice(0)) w.resolve(this);
        return;
      }
      Object.assign(sent, { body: this.figure(), rev: this.rev, at: this.at });
      // a thing that is out as an object is out there too: its part built without it, and the thing baked by itself
      this.worker!.postMessage({ flexoid: 'build', id: sent.id, config: this.toJSON(), game: this.game, face: this.faceSize, out: [...this.out] });
    });
  }

  private onBuilt = (e: { data: any }): void => {
    const m = e.data;
    if (!this.sent || m?.flexoid !== 'built' || m.id !== this.sent.id) return;
    const { body, rev, at } = this.sent;
    this.sent = null;
    if (m.data && at !== this.at) {
      // of a level that is shown no more: at hand for when it is, if it is of the character as it is now
      if (rev === this.rev && !this.parked.has(at)) this.parked.set(at, { data: m.data });
    } else if (m.data) {
      // skeleton, meshes and clip change together, so the character is whole at every frame
      const newRig = this.fit(body);
      this.show({ data: m.data }, rev);
      this.refreshThings(null);
      this.settle(newRig);
    }
    // (a level asked for and left again while another was on its way needs no build)
    if (this.stale && !(this.shown?.rev === this.rev && this.shown.at === this.at)) return this.ask();
    this.stale = false;
    const waiting = this.waiting.splice(0);
    if (m.data) for (const w of waiting) w.resolve(this);
    else {
      const error = new Error(`The build failed in the worker: ${m.error}`);
      for (const w of waiting) w.reject(error);
      if (!waiting.length) console.error(error);
    }
  };

  /** Put a game build in the scene in place of the one before: one just made, or one of another level that was at hand, with its meshes if it was shown before. */
  private show(next: Parked, rev = this.rev): void {
    const { data } = next, was = this.shown;
    // the build shown so far stays at hand if it is another level of the character as it is now
    if (was && this.data && was.at !== this.at && was.rev === this.rev && rev === this.rev) {
      const meshes = new Map<string, SkinnedMesh>();
      for (const key of GAME_MESHES) {
        const mesh = this.meshes.get(key);
        if (!mesh) continue;
        this.object.remove(mesh);
        this.meshes.delete(key);
        meshes.set(key, mesh);
      }
      this.parked.set(was.at, { data: this.data, meshes, baked: this.baked });
    } else for (const t of this.baked.values()) if (handBack(t.geometry)) t.geometry.dispose();
    this.data = data;
    this.shown = { rev, at: this.at };
    this.gameStats = data.stats;
    this.setCarry(data.carry ?? []);
    this.setEyes(data.beforeEye ?? [0, 0]);
    if (next.meshes) {
      for (const key of GAME_MESHES) this.drop(key);
      for (const [key, mesh] of next.meshes) {
        this.object.add(mesh);
        this.meshes.set(key, mesh);
      }
      this.baked = next.baked!;
    } else {
      const built = meshesOf(data, !!next.share), how = surfaceKind(this.style.surface);
      // (one picture for everything: paint and flat colour are told by how it takes the light)
      if (how === 'painted' || how === 'flat') for (const m of [built.opaque, built.face, ...built.things]) if (m) celled(m.material, how);
      for (const [key, m] of [['game_opaque', built.opaque], ['game_glass', built.glass], ['game_face', built.face]] as const) {
        if (m) this.place(key, m.geometry, m.material);
        else this.drop(key);
      }
      // the things that are out: `refreshThings`, which every build ends with, hangs them on their groups
      this.baked = new Map(built.things.map((t) => [t.id, t]));
    }
    if (data.eye) this.live?.eyeAt.fromArray(data.eye);
    this.live?.refresh();
  }

  /** The builds of the other levels are of the character as it was: gone, and every build asked for before this is stale. */
  private forget(): void {
    this.rev++;
    for (const p of this.parked.values()) this.discard(p);
    this.parked.clear();
  }

  private discard(p: Parked): void {
    for (const mesh of p.meshes?.values() ?? []) this.disposeMesh(mesh);
    for (const t of p.baked?.values() ?? []) if (handBack(t.geometry)) t.geometry.dispose();
  }

  private drop(key: string): void {
    const mesh = this.meshes.get(key);
    if (!mesh) return;
    this.object.remove(mesh);
    this.disposeMesh(mesh);
    this.meshes.delete(key);
  }

  /** A context for building the parts of the current outfit: what is worn, and what a hat or a hood does to the hair. */
  private context(): { c: Ctx; worn: [SlotId, PartDef, PartSelection][] } {
    const c = new Ctx(this.rig);
    const set = this.game ? gameSettings(this.game, this.detail) : null;
    c.detail = set ? set.detail : this.detail;
    // a head that is thinned to a budget starts as the full build's: its face is painted along its own rows, and thinning takes the ones it can spare
    c.headDetail = set && set.triangles > 0 ? Math.max(c.detail, this.detail) : null;
    const worn: [SlotId, PartDef, PartSelection][] = [];
    for (const slot of SLOTS) {
      const sel = this.parts[slot];
      const def = sel && getPart(slot, sel.id);
      if (sel && def) {
        worn.push([slot, def, sel]);
        // (as it is worn: in a variant that says tags of its own, the others ask about those)
        c.worn[slot] = wornAs(def, madeAs(def, sel.variant, this.wearLevel(slot, sel)), sel.shape);
      }
    }
    const hat = c.worn.hat?.hat;
    if (hat) {
      const mode = hat.hair ?? 'tuck';
      c.hideHair = mode === 'hide';
      c.hatLine = mode === 'tuck' ? (hat.line ?? this.rig.tubes.head.m('hatLine')) : null;
      c.hideEars = !!hat.hidesEars;
    }
    // a mask that covers the whole head (a balaclava) treats hair the way a hat does
    const hood = c.worn.mask?.hat;
    if (hood) {
      if (hood.hair === 'hide') {
        c.hideHair = true;
        c.hatLine = null;
      }
      c.hideEars ||= !!hood.hidesEars;
    }

    if (c.worn.cape?.tags?.includes('hood-up')) {
      c.hoodUp = true;
      if (!c.hideHair && c.hatLine === null) c.hatLine = this.rig.tubes.head.m('ears', -0.02);
    }
    c.modelled = modelled(this.style);
    c.natural = realOf(this.style.shape) * (1 - storyOf(this.style.shape));
    c.toon = toonOf(this.style.shape);
    c.flat = surfaceKind(this.style.lines) === 'flat';
    c.combed = photoOf(this.style.surface) > 0 && c.headDetail === null;
    c.out = this.out;
    c.stumps = stumpsOf(this.rig, this.missing);
    return { c, worn };
  }

  private wearLevel(slot: SlotId, sel: PartSelection): number {
    return slot === 'hair' || slot === 'beard' ? 0 : Math.max(0, CONDITIONS.indexOf(sel.condition ?? this.condition));
  }

  /**
   * Regenerate the meshes from the current configuration. With a worker this
   * only asks for them: see `ready`. Of several levels, the one shown; the others when they are next shown.
   */
  rebuild(): this {
    this.forget();
    return this.build();
  }

  /** Make the build of the level shown, or show the one that was given. */
  private build(): this {
    const given = this.given;
    this.given = null;
    if (given) {
      // a finished build of this configuration: shown as it is
      const newRig = this.fit(this.figure());
      const of = (d: GameData) => JSON.stringify([d.source?.config, d.source?.out]);
      for (const d of [given, ...(given.further ?? [])]) {
        if (d.source && d.source.skeleton !== this.stance.skeleton) throw new Error('The game build given is of another body than this configuration makes');
        if (of(d) !== of(given)) throw new Error('The further levels of the game build given are of another character than the first');
      }
      this.takeAid();
      this.show({ data: given, share: this.sharing });
      // the clips that came with it are baked for this skeleton and these carry points, and its own while it has them
      if (given.clips?.length) this.own = { rig: this.rigVersion, kept: this.keptVersion, aid: this.aidVersion, eyes: this.eyes.join(), clips: new Map(given.clips.map((c) => [c.name + (c.mirror ? '~' : ''), clipOf(c)])) };
      this.refreshThings(null);
      this.settle(newRig);
      return this;
    }
    if (this.worker) {
      // the first skeleton at once, so clips can be played while the first meshes are on their way
      if (!this.rigKey) this.fit(this.figure());
      this.takeAid();
      this.ask();
      return this;
    }
    const newRig = this.fit(this.figure());
    this.takeAid();
    const K = this.rig.K;

    const { c, worn } = this.context();
    const pieces: GamePiece[] | null = this.game ? [] : null;
    const seen = new Set<string>();
    const covers: Cover[] = [];
    c.covered = covers;
    // A part is drawn again only when it changed or something it asked about the outfit did (`Ctx.reads`);
    // the game build is baked from every piece each time
    const keep = !pieces;
    if (!keep) this.built.clear();
    const stays = new Set<string>(['body']);
    const carried: KeptData[] = [];
    // what stands before each eye, hair apart: that gives way to what is brought there
    const before: [number, number] = [0, 0];
    const fresh = new Set<SlotId>();
    // a game build with a budget for things thins a thing at home by itself: it is drawn apart from its part
    const apart = !!pieces && gameSettings(this.game!, this.detail).thing > 0;
    for (const [slot, def, sel] of worn) {
      if (slot === 'hair' && c.hideHair) continue;
      const level = this.wearLevel(slot, sel);
      stays.add(slot);
      c.filled = sel.filled !== false;
      c.variant = madeAs(def, sel.variant, level);
      // what keeps a thing is worn on the side of the hand that takes it
      const flip = this.flips(def, sel);
      c.out = flip ? new Set([...this.out].map(mirrorCarry)) : this.out;
      // a part that keeps things is drawn again when one of them comes or goes
      c.mirrored = !!sel.mirror;
      const limbs = c.stumps.length || LIMB_SLOTS.includes(slot as (typeof LIMB_SLOTS)[number]) ? ` ${JSON.stringify(this.missing)} ${c.mirrored}` : '';
      const sig = `${def.id} ${c.variant ?? ''} ${sel.shape ? JSON.stringify(sel.shape) : ''} ${level} ${c.detail}${limbs}` + (def.keeps ? ` ${c.filled} ${flip} ${Object.keys(def.keeps).filter((id) => c.out.has(id as CarryId))}` : '');
      const kept = this.built.get(slot);
      if (kept && kept.def === def && kept.sig === sig && c.same(kept.reads)) {
        covers.push(...kept.covers);
        c.hung.push(...kept.skirts);
        if (slot === 'top') c.cloth = kept.cloth;
        carried.push(...kept.carry);
        for (const i of [0, 1]) before[i] = Math.max(before[i], kept.eyes[i]);
        for (const key of kept.keys) {
          seen.add(key);
          this.recolor(key);
        }
        continue;
      }
      c.reads = new Map();
      c.b = new MeshBuilder();
      c.apart = apart ? new Map() : null;
      c.begin(def, level);
      const hung = c.hung.length;
      // how a part lies over a bust is the top's doing, which only what is drawn on the bust has asked about
      const bust = this.rig.bust, lying = new Map<string, unknown>();
      if (bust) {
        const reads = c.reads;
        c.reads = lying;
        bust.span = bustSpan(c, slot);
        c.reads = reads;
        bust.asked = false;
      }
      def.build(c);
      const redo = c.tears.layered;
      if (c.tears.conflict || redo) {
        // a skirt hangs from the hem that was torn: build again with that hem whole;
        // a shirt under a jacket has a hem of its own: build again with only the lowest one torn
        c.b = new MeshBuilder();
        c.apart?.clear();
        c.begin(def, level, c.tears.conflict || !!redo?.keep, redo?.at ?? null);
        def.build(c);
      }
      if (slot === 'beard' && c.combed) beardHairs(c, c.m('main'));
      c.tears.fray(c.b); // (first: the loose threads of a hem go into the boot with it)
      if (slot === 'bottom') (tuckLegs(c, c.b), tuckWaist(c, c.b));
      if (slot === 'top') tuckCollar(c, c.b);
      c.tears.clip(c.b);
      for (const b of c.apart?.values() ?? []) c.tears.clip(b);
      if (c.stumps.length && !LIMB_SLOTS.includes(slot as (typeof LIMB_SLOTS)[number])) for (const b of [c.b, ...(c.apart?.values() ?? [])]) amputate(c.stumps, slot, b, c.capped);
      if (flip) {
        c.b.mirror((i) => OTHER_SIDE[i]);
        for (const b of c.apart?.values() ?? []) b.mirror((i) => OTHER_SIDE[i]);
        c.kept = c.kept.map(mirrorKept);
        c.out = this.out;
      }
      if (slot === 'top') c.cloth = clothOf(c, c.b);
      const own = def.covers ? uncover(def.covers(c), c.tears.exposed()) : [];
      covers.push(...own);
      const material = (ch: string) => {
        const cd = def.channels[ch];
        if (!cd) throw new Error(`Part ${def.id} draws into unknown channel "${ch}"`);
        // skin and hair a part draws (a bare arm in a torn sleeve, a fur-less scalp) stay as they are
        return makeMaterial(`${slot}_${ch}`, this.channelKind(def, ch), this.channelColor(def, sel, ch), { opacity: cd.opacity ?? 1, wear: cd.color.startsWith('@') ? 0 : level, surface: this.style.surface });
      };
      const keys = this.commit(slot, c.b, K, seen, material, level, SLOTS.indexOf(slot) * 13 + 1, pieces, (ch) => def.channels[ch] === INK);
      for (const [id, b] of c.apart ?? []) {
        // the thing's pieces, where the part has them: named for the thing, as they are when it is out
        const mine: GamePiece[] = [];
        this.commit(def.keeps![id]!, b, K, new Set(), material, level, SLOTS.indexOf(slot) * 13 + 1, mine, (ch) => def.channels[ch] === INK);
        for (const p of mine) pieces!.push({ ...p, thing: flip ? mirrorCarry(id) : id, home: true, kept: { slot, at: new Matrix4().toArray() } });
      }
      c.apart = null;
      if (bust?.asked) for (const [k, v] of lying) c.reads.set(k, v);
      const carry = c.kept.map((k): KeptData => ({ ...k, slot, filled: c.home(k.id), at: k.at.toArray(), q: k.q.toArray() as KeptData['q'] }));
      carried.push(...carry);
      const eyes: [number, number] = slot === 'hair' || slot === 'beard' ? [0, 0] : beforeEyes(c.b, this.rig);
      for (const i of [0, 1]) before[i] = Math.max(before[i], eyes[i]);
      fresh.add(slot);
      if (keep) this.built.set(slot, { def, sig, reads: [...c.reads], covers: own, keys, skirts: c.hung.slice(hung), carry, eyes, cloth: slot === 'top' ? c.cloth : null });
    }
    for (const slot of this.built.keys()) if (!stays.has(slot)) this.built.delete(slot);
    // the body, less what the clothes cover and what is missing
    covers.push(...stumpCovers(c.stumps));
    const bodySig = JSON.stringify([this.face, covers, c.detail, c.headDetail]);
    const keptBody = this.built.get('body');
    if (keptBody && keptBody.sig === bodySig && c.same(keptBody.reads)) {
      for (const key of keptBody.keys) {
        seen.add(key);
        this.recolor(key);
      }
    } else {
      c.reads = new Map();
      c.b = new MeshBuilder();
      c.begin(null, 0);
      this.headGrid = buildBody(c, this.face, covers);
      const keys = this.commit('body', c.b, K, seen, (ch) => {
        const cd = BODY_CHANNELS[ch as keyof typeof BODY_CHANNELS];
        if (ch === 'head' || ch === 'eye') {
          const m = makeMaterial(`body_${ch}`, cd.kind, '#ffffff', { textures: false, surface: this.style.surface });
          this.paintFace(m, ch);
          // (wet: the light in it is the scene's own, not painted on)
          if (ch === 'eye' && photoOf(this.style.surface) > 0) (m.roughness = 0.06), (m.envMapIntensity = 0.9), eyed(m, irisRho(this.headGrid?.eye.iris ?? 1));
          return m;
        }
        return makeMaterial(`body_${ch}`, cd.kind, this.bodyColor(ch as keyof typeof BODY_CHANNELS), { surface: this.style.surface });
      }, 0, 0, pieces);
      if (keep) this.built.set('body', { def: null, sig: bodySig, reads: [...c.reads], covers: [], keys, skirts: [], carry: [], eyes: [0, 0], cloth: null });
    }
    // from here on the torso's surface is that of what is worn on it
    if (this.rig.bust) this.rig.bust.span = c.worn.top ? bustSpan(c, 'top') : 0;
    if (pieces) {
      // the same painted pieces as ever, then hidden parts out, thinned, and welded into one mesh
      shadeOcclusion(pieces.map((p) => p.geometry), K);
      // a kept thing that is out is baked beside the figure: its own pieces, in its own frame
      const away = new Set<CarryId>();
      for (const k of carried) {
        if (!k.thing || !this.out.has(k.id) || away.has(k.id)) continue;
        away.add(k.id);
        const at = new Matrix4().compose(new Vector3().fromArray(k.at).multiplyScalar(K), new Quaternion().fromArray(k.q), new Vector3(1, 1, 1)).toArray();
        for (const t of this.thingPieces(k.id, k.slot)) pieces.push({ key: `${k.holds}_${t.channel}`, geometry: t.geometry, material: t.material, sink: t.sink, ink: t.ink, thing: k.id, kept: { slot: k.slot, at } });
      }
      const set = gameSettings(this.game!, this.detail);
      // the face shapes are laid over the pieces, and the bake carries them along
      if (set.face) this.layFace((prefix) => pieces.filter((p) => p.key.startsWith(prefix)).map((p) => new Mesh(p.geometry, p.material)));
      const data = bakeGameData(pieces, K, set, BONE_NAMES.flatMap((b) => this.rig.joints[b].toArray().map((x) => x * K)));
      for (const p of pieces) {
        p.geometry.dispose();
        p.material.dispose();
      }
      data.carry = carried;
      data.beforeEye = [Math.round(before[0] * K * 1000) / 1000, Math.round(before[1] * K * 1000) / 1000];
      const eye = this.headGrid?.eye, head = this.rig.joints.Head;
      if (eye) data.eye = [0, (eye.centreL.y - head.y) * K, (eye.centreL.z + eye.radius - head.z) * K];
      data.source = { config: this.toJSON(), game: { ...this.game! }, face: this.faceSize, out: [...this.out], skeleton: this.stance.skeleton };
      this.show({ data });
    } else {
      this.setCarry(carried);
      this.setEyes([before[0] * K, before[1] * K]);
      for (const key of [...this.meshes.keys()]) if (!seen.has(key)) this.drop(key);
      // contact shadows between the pieces, over the shading each was painted with
      // (a real head and its hair have these from `skyOver`, and with both a chin over a beard is black)
      const real = photoOf(this.style.surface) > 0, own = new Set<BufferGeometry>();
      if (real) for (const [key, m] of this.meshes) if (key === 'body_head' || key === 'body_brow' || (m.material as MeshStandardMaterial).userData.kind === 'hair') own.add(m.geometry);
      shadeFrom([...this.meshes.values()].map((m) => m.geometry), (g) => this.base.get(g), K, 1, real ? (g) => (own.has(g) ? 0.35 : 1) : surfaceKind(this.style.surface) === 'flat' ? () => 0.3 : undefined);
      if (real) this.skyOver();
      // (a lamp's shadow of a beard is that of a solid, and lies on the chin and the lip as a black patch)
      for (const [key, m] of this.meshes) if (key.startsWith('beard_')) m.castShadow = !real;
      if (this.live) {
        this.layFace();
        this.live.refresh();
      }
    }
    this.refreshThings(fresh);
    this.settle(newRig);
    return this;
  }

  /** A new skeleton, or a thing kept elsewhere: what plays is baked again for it. */
  private settle(newRig: boolean): void {
    const playing = (kind: 'carry' | 'toEye') => [this.current?.name, ...this.gestures].some((name) => name && CLIP_INFO[name][kind]);
    const moved = this.aidMoved || (this.keptMoved && playing('carry')) || (this.eyesMoved && playing('toEye')) || this.calmMoved;
    this.calmMoved = this.keptMoved = this.aidMoved = this.eyesMoved = false;
    if (newRig || moved) this.rebake();
  }

  /** What the outfit puts before the eyes (metres), to the millimetre: a clip that brings a thing there is baked again when it changes. */
  private setEyes(before: [number, number]): void {
    const eyes = before.map((v) => Math.round(v * 1000)) as [number, number];
    if (eyes.join() === this.eyes.join()) return;
    this.eyes = eyes;
    this.eyesMoved = true;
  }
  /**
   * How far what the character wears stands before its left and its right eye, in metres from the front of the eye:
   * the lens and frame of its spectacles, the cup of a goggle, a visor; 0 for a bare eye. What a clip brings to the
   * eye stops there (`CLIP_INFO[name].toEye`: the eyepiece of `Spyglass`).
   */
  get beforeEye(): [number, number] {
    return [this.eyes[0] / 1000, this.eyes[1] / 1000];
  }

  /** Put the carry points the outfit gives on their bones, as nodes named like the place, and take away those it gives no more. */
  private setCarry(list: KeptData[]): void {
    const { joints, K } = this.rig;
    const seen = new Set<CarryId>();
    this.kept = [];
    for (const k of list) {
      // where two parts keep something at the same place, the first worn has it
      if (seen.has(k.id)) continue;
      seen.add(k.id);
      const node = this.carry[k.id]?.node ?? new Object3D();
      node.name = CARRY_NAMES[k.id];
      node.position.fromArray(k.at).sub(joints[k.bone]).multiplyScalar(K);
      node.quaternion.fromArray(k.q);
      const info: CarryInfo = { id: k.id, slot: k.slot, holds: k.holds, pull: [k.pull[0] * K, k.pull[1] * K, k.pull[2] * K], thing: k.thing, filled: k.thing && k.filled, ...(k.inside ? { inside: true as const } : {}) };
      node.userData.carry = info;
      if (node.parent !== this.bones[k.bone]) this.bones[k.bone].add(node);
      this.carry[k.id] = { ...info, node, bone: k.bone };
      this.kept.push({ id: k.id, bone: k.bone, at: new Vector3().fromArray(k.at), q: new Quaternion().fromArray(k.q), holds: k.holds, pull: k.pull, thing: k.thing, ...(k.inside ? { inside: true as const } : {})});
    }
    for (const id of Object.keys(this.carry) as CarryId[]) {
      if (seen.has(id)) continue;
      this.carry[id]!.node.removeFromParent();
      delete this.carry[id];
    }
    // a clip that goes under the front of a coat holds it aside, if this coat's front can be
    this.swept = !!getPart('top', this.parts.top?.id)?.tags?.includes('swept');
    const key = JSON.stringify([this.swept, this.kept.map((k) => [k.id, k.bone, k.holds, k.at.toArray(), k.q.toArray()])]);
    if (key !== this.keptKey) {
      this.keptKey = key;
      this.keptVersion++;
      this.keptMoved = true;
    }
  }

  /** A part that keeps a weapon or a tool is worn the other way round by a left-hander, or where it says so itself; one that only has pockets is not. */
  private flips(def: PartDef, sel: PartSelection): boolean {
    // a weapon goes to the side its hand draws it from; a slate to the side of the hand that does not write
    return !!def.keeps && (sel.mirror ?? (this.leftHanded && Object.values(def.keeps).some((holds) => !nearHand(holds) || SLEEVED.includes(holds))));
  }

  /** The things that are out as objects follow the outfit: made again when their part was (`fresh`; null: all of them), recoloured, and gone with a part that keeps no such thing. */
  private refreshThings(fresh: Set<SlotId> | null): void {
    for (const id of [...this.out]) {
      const at = this.carry[id];
      let g = this.things.get(id);
      if (!at?.thing) {
        // what sat on the carry point went with it; what is in a hand or was put somewhere else is left there, the user's from now on
        this.out.delete(id);
        this.things.delete(id);
        if (g && g.parent && !g.parent.parent && Object.values(CARRY_NAMES).includes(g.parent.name as never)) this.scrap(g);
        continue;
      }
      if (!g) {
        g = new Group();
        this.things.set(id, g);
        at.node.add(g);
      }
      g.name = at.holds;
      if (!g.children.length || !fresh || fresh.has(at.slot)) this.makeThing(id, g);
    }
    this.tintThings();
  }

  /** The thing kept at a carry point as an object: on a game build what the bake made of it, else its pieces as they are drawn. */
  private makeThing(id: CarryId, g: Group): void {
    this.scrap(g, true);
    const at = this.carry[id]!;
    if (this.otherWay(id, at.slot)) g.userData.mirrored = true;
    else delete g.userData.mirrored;
    // one mesh on the figure's atlas, in a material like its own; until a worker's build has brought it, the pieces as drawn
    const baked = this.game && this.baked.get(id);
    if (baked) {
      const mesh = new Mesh(baked.geometry, baked.material);
      mesh.name = `thing_${at.holds}`;
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
      return;
    }
    for (const { channel, geometry, material } of this.thingPieces(id, at.slot)) {
      geometry.deleteAttribute('skinIndex');
      geometry.deleteAttribute('skinWeight');
      geometry.computeBoundingSphere();
      const mesh = new Mesh(geometry, material);
      mesh.name = `${at.holds}_${channel}`;
      mesh.userData.channel = channel;
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
    }
  }

  /**
   * A thing made for the hand of its side (`SLEEVED`: a slate lies on that hand with the fingers under its far half),
   * kept by a part worn the other way round: it is the other way round itself, as a prop made for the other hand is.
   */
  private otherWay(id: CarryId, slot: SlotId): boolean {
    const sel = this.parts[slot], def = sel && getPart(slot, sel.id);
    return !!sel && !!def && SLEEVED.includes(this.carry[id]?.holds ?? '') && this.flips(def, sel);
  }

  /** Draw the thing a part keeps at a carry point by itself: the part once more, with only that thing drawn, moved into the thing's own frame. A geometry and a material a colour channel. */
  private thingPieces(id: CarryId, slot: SlotId): { channel: string; geometry: BufferGeometry; material: MeshStandardMaterial; sink: Sink; ink: boolean }[] {
    const sel = this.parts[slot];
    const def = sel && getPart(slot, sel.id);
    if (!sel || !def) return [];
    const { c } = this.context();
    const level = this.wearLevel(slot, sel);
    // the thing itself is the same whichever side it is worn on: built as the part has it, unmirrored (`otherWay` apart)
    const from = this.flips(def, sel) ? mirrorCarry(id) : id;
    c.b = new MeshBuilder();
    c.solo = new MeshBuilder();
    c.alone = from;
    c.begin(def, level);
    def.build(c);
    const k = c.kept.find((k) => k.id === from);
    if (!k) return [];
    // into the thing's frame before it is painted, so its shading is that of the thing held upright
    const inv = new Matrix4().compose(k.at, k.q, new Vector3(1, 1, 1)).invert();
    const v = new Vector3();
    for (const s of c.solo.sinks.values()) {
      for (let i = 0; i < s.pos.length; i += 3) {
        v.fromArray(s.pos, i).applyMatrix4(inv).toArray(s.pos, i);
        v.fromArray(s.nor, i).transformDirection(inv).toArray(s.nor, i);
      }
    }
    if (this.otherWay(id, slot)) c.solo.mirror((i) => i);
    const mats = new Map<string, MeshStandardMaterial>();
    const mat = (ch: string) => {
      let m = mats.get(ch);
      const cd = def.channels[ch];
      if (!m) mats.set(ch, (m = makeMaterial(`${k.holds}_${ch}`, this.channelKind(def, ch), this.channelColor(def, sel, ch), { opacity: cd.opacity ?? 1, wear: cd.color.startsWith('@') ? 0 : level, surface: this.style.surface })));
      return m;
    };
    return [...c.solo.build(this.rig.K, (ch) => mat(ch).userData.uvRepeat ?? 1, (ch) => mat(ch).userData.paint ?? 0)].map(({ channel, geometry, sink }) => ({ channel, geometry, material: mat(channel), sink, ink: def.channels[channel] === INK }));
  }

  /** Give the things the colours their parts have now. */
  private tintThings(): void {
    for (const [id, g] of this.things) {
      const slot = this.carry[id]?.slot;
      const sel = slot && this.parts[slot];
      const def = sel && getPart(slot, sel.id);
      if (!sel || !def) continue;
      for (const m of g.children as Mesh[]) {
        const ch = m.userData.channel as string;
        if (def.channels[ch]) this.tint(m.material as MeshStandardMaterial, this.channelColor(def, sel, ch));
      }
    }
  }

  /** Dispose of a thing's meshes, and unless `keep`, take it from wherever it is. */
  private scrap(g: Group, keep = false): void {
    for (const m of [...g.children] as Mesh[]) {
      // a baked thing is its level's, geometry and the figure's material: both go with the build
      if (!m.name.startsWith('thing_')) {
        m.geometry.dispose();
        (m.material as MeshStandardMaterial).dispose();
      }
      g.remove(m);
    }
    if (!keep) g.removeFromParent();
  }

  /** One skinned mesh per material channel, named like its material: "hat_main", "body_skin". */
  private commit(owner: string, b: MeshBuilder, K: number, seen: Set<string>, material: (channel: string) => MeshStandardMaterial, wear = 0, seed = 0, pieces: GamePiece[] | null = null, ink?: (channel: string) => boolean): string[] {
    const keys: string[] = [];
    const mats = new Map<string, MeshStandardMaterial>();
    const mat = (channel: string) => {
      let m = mats.get(channel);
      if (!m) mats.set(channel, (m = material(channel)));
      return m;
    };
    for (const { channel, geometry, sink } of b.build(K, (ch) => mat(ch).userData.uvRepeat ?? 1, (ch) => mat(ch).userData.paint ?? 0)) {
      const key = `${owner}_${channel}`;
      seen.add(key);
      keys.push(key);
      if (wear && mat(channel).userData.wear) grime(geometry, K, wear, seed);
      if (pieces) pieces.push({ key, geometry, material: mat(channel), sink, ink: ink?.(channel) ?? false });
      else {
        // the painted shading is kept as it is; the mesh carries it with the shadows laid over, as bytes
        const col = geometry.getAttribute('color');
        if (col) {
          this.base.set(geometry, col.array as Float32Array);
          geometry.setAttribute('color', new BufferAttribute(new Uint8Array(col.array.length), 3, true));
        }
        if (mat(channel).userData.flows) flowing(geometry);
        this.place(key, geometry, mat(channel));
      }
    }
    return keys;
  }

  /** What of the light from all round does not get to the skin and the hair of the head (`skyShade`). */
  private skyOver(): void {
    const { dims: d, K } = this.rig, all: BufferGeometry[] = [], lit: BufferGeometry[] = [], sheer = new Set<BufferGeometry>();
    for (const [key, m] of this.meshes) {
      const mat = m.material as MeshStandardMaterial, kind = mat.userData.kind;
      if (mat.transparent || key === 'body_lash' || key === 'body_brow') continue;
      all.push(m.geometry);
      if (kind === 'skin' || kind === 'hair') lit.push(m.geometry);
      if (kind === 'hair') sheer.add(m.geometry);
    }
    const r = 0.2 * d.hs * K, z = d.headZ * K;
    const lighten = () => {
      // (inside a mouth it is dark when it is shut, which is when this is worked out; open, light gets in)
      const g = this.headGrid, s = this.meshes.get('body_head')?.geometry.getAttribute('shade')?.array as Uint8Array | undefined;
      if (!g || !s) return;
      const vc = s.length / g.rows;
      for (let i = g.row.lineL; i <= g.row.lineU; i++) for (let j = 0; j < vc; j++) {
        // (past the corners these rows are slivers of cheek, with no say of their own)
        const at = i * vc + j, f = (i - g.row.lineL + 1) / (g.row.lineU - g.row.lineL + 2);
        s[at] = Math.abs(g.X[i * g.cols + (j % g.cols)]) < 0.98 * g.mouth.w ? Math.min(s[at], 120) : Math.round(s[(g.row.lineL - 1) * vc + j] * (1 - f) + s[(g.row.lineU + 1) * vc + j] * f);
      }
    };
    skyShade(all, lit, [-r, d.shoulderY * K, z - r], [r, d.crownY * K + 0.09, z + r], K, sheer);
    lighten();
  }

  /** Put a geometry in the scene under a name, in place of the mesh that had it before. */
  private place(key: string, geometry: BufferGeometry, material: MeshStandardMaterial): void {
    let mesh = this.meshes.get(key);
    if (mesh) {
      this.disposeMesh(mesh);
      mesh.geometry = geometry;
      mesh.material = material;
      // face shapes are the geometry's own, and three keeps the lists of the one before
      mesh.morphTargetInfluences = mesh.morphTargetDictionary = undefined;
      mesh.updateMorphTargets();
    } else {
      mesh = new SkinnedMesh(geometry, material);
      mesh.name = key;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // skin and face are one surface: no ink line where they meet
      if (key === 'body_skin' || key === 'body_head') mesh.userData.ink = 'skin';
      // (nor does the pen go into the bends of the neck, under the jaw and at the shoulder: they are no creases)
      if (key === 'body_skin') mesh.userData.inkQuiet = BONE_INDEX.Neck;
      // the face has its lines painted on
      if (key === 'body_head' || key === 'body_ear' || key === 'body_earIn' || key === 'hair_main') mesh.userData.inkValleys = false;
      mesh.bind(this.skeleton, new Matrix4());
      this.object.add(mesh);
      this.meshes.set(key, mesh);
    }
    cullFigure(mesh);
    shadowSort(mesh);
  }

  private disposeMesh(mesh: SkinnedMesh): void {
    // (what others still show stays)
    if (!handBack(mesh.geometry)) return;
    mesh.geometry.dispose();
    const m = mesh.material as MeshStandardMaterial;
    // a game build's atlas is its own and goes with it; tiles and painted faces are shared between characters
    if (mesh.name.startsWith('game_')) for (const t of new Set([m.map, m.normalMap, m.roughnessMap, m.emissiveMap])) t?.dispose();
    m.dispose();
  }

  /** Triangle and vertex totals of the current build; for a game build, also what it was made from. */
  stats(): { triangles: number; vertices: number; meshes: number; game?: GameBuild['stats'] } {
    let triangles = 0;
    let vertices = 0;
    for (const m of this.meshes.values()) {
      triangles += (m.geometry.index?.count ?? 0) / 3;
      vertices += m.geometry.getAttribute('position').count;
    }
    return { triangles, vertices, meshes: this.meshes.size, ...(this.gameStats ? { game: this.gameStats } : {}) };
  }

  dispose(): void {
    this.worker?.removeEventListener('message', this.onBuilt);
    this.sent = null;
    // (a face still being painted fine is not painted on: `refineFace` gives up at its next slice)
    this.faceTicket++;
    for (const w of this.waiting.splice(0)) w.resolve(this);
    this.mixer.stopAllAction();
    for (const mesh of this.meshes.values()) this.disposeMesh(mesh);
    this.meshes.clear();
    for (const t of this.baked.values()) if (handBack(t.geometry)) t.geometry.dispose();
    for (const p of this.parked.values()) this.discard(p);
    this.parked.clear();
    for (const g of this.things.values()) this.scrap(g);
    this.things.clear();
    this.skeleton.dispose();
    this.object.clear();
  }
}
