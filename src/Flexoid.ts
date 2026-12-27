import { AnimationAction, AnimationClip, BufferAttribute, BufferGeometry, Color, Group, LoopOnce, LoopRepeat, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three';
import { BONE_INDEX, BONE_NAMES, BoneName } from './core/bones';
import { MeshBuilder, Sink } from './core/builder';
import { BODY_PARAMS, BodyParams, resolveBody } from './core/params';
import { Person, personBody, personColors, personFace, personOf } from './person';
import { buildBody, DEFAULT_FACE, FaceOptions } from './body/body';
import { beardHairs } from './body/whisker';
import { eyed, flowing } from './flesh';
import { beforeEyes, irisRho, eyeTexture, faceTextures, faceTexturesSliced, HeadGrid } from './body/head';
import { shapeFace } from './body/shapes';
import { tuckCollar, tuckLegs, tuckWaist } from './parts/tuck';
import { Cover, Ctx, getPart, madeAs, MatKind, PartDef, shapeOf, SlotId, SLOTS, wornAs } from './parts/types';
import { clothOf, Trunk } from './parts/lie';
import { uncover } from './parts/tear';
import { bustSpan, clothUnder, drawnLine, INK } from './parts/util';
import { grime } from './core/weather';
import { calmOf, modelled, naturalOf, photoOf, resolveStyle, Style, styledBody, styleJSON, StyleOption, surfaceKind, toonOf } from './style';
import { cordOf, cordsOf } from './cord';
import { Condition, CONDITIONS, DEFAULT_PALETTE, FlexoidConfig, Palette, PartSelection } from './config';
import { bareNails, makeMaterial, weathered } from './materials';
import { shadeFrom, shadeOcclusion } from './core/occlusion';
import { skyShade } from './core/sky';
import { actingHand, ARMED, bakeClip, CLIP_INFO, ClipContacts, ClipInfo, ClipName, hangs, isHanded, itemHand, mouthHand, placesOf, swings, Workplace } from './anim/clips';
import { type ClipPlace, type ClipToss, type ClipWhirl, type GunWork, whirlAt } from './anim/gait';
import { gestureBones, GestureOptions, type GesturePart, Gestures, halvesOf } from './anim/layer';
import { ClipSource, fitClip } from './anim/fit';
import { Hand, handSize, hangPlumb, HoldOptions } from './hold';
import { getProp, GunId, makeProp, PropId, propFingers, propSpots } from './props';
import { CarryId, ClipCarried, ClipCarry, HUNG, Kept, KeptData, mirrorBone, mirrorCarry, mirrorKept, mirrorUse, nearHand, SLEEVED } from './carry';
import { Figure, StartOptions } from './figure';
import { tossAt, tossed, TossWay, workParts } from './works';
import { Cuttings, type FacetFace, facetGeometry } from './facet';
import { FacetBuilds } from './facet/game';
import { Bakes, GamePiece } from './game/bake';
import { faceSquare, fits, GameData, GameOptions, gameSettings, levelsOf } from './game/data';
import { shadowSort } from './game/lend';
import { atOnce, complain, later, Later, nextTurn, soon } from './host';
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

/** A clip to be kept with a build (`Flexoid.gameData`): by its name alone the way round the character plays it, or the way that is said; and for what its work is done at (`workAt`), once for each place that is wished. */
export type ClipWish = ClipName | { clip: ClipName; mirror?: boolean; work?: Workplace };

/** What a kept clip goes by: its name, which way round it is, and what its work is done at where it was baked for that. */
const ownKey = (name: string, mirror: boolean, work?: Workplace): string => name + (mirror ? '~' : '') + (work ? '@' + JSON.stringify(work) : '');

export interface PlayOptions extends StartOptions {
  /** The clip the other way round, left for right. Default: as the character is (a left-hander's handed clips are). */
  mirror?: boolean;
}

/** The bone on the other side, by index: for a part worn the other way round. */
const OTHER_SIDE = BONE_NAMES.map((n) => BONE_INDEX[mirrorBone(n)]);
const _plumb = new Quaternion();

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
  /** The far ends of its cords as this character plays the clip (`ClipPlace.end`), in the character's own space, as `stands`: fast there, or thrown there `from` seconds into the clip. `propAt` sees to it (`Cord.tie`, `Cord.fly`); tie an end to a thing of your own afterwards, and it is left as you have it. */
  cords?: { name: string; at: [number, number, number]; from?: number; time?: number; holds?: true; lets?: true; again?: [number, number] }[];
  /** The clip whirls one of its cords (`ClipInfo.whirl`), the other way round for a left-hander. */
  whirl?: ClipWhirl & { mirrored?: true };
  /** What the clip does with the parts of it (`ClipInfo.works`): `propAt` moves them, and has them in the hand that takes them. */
  works?: GunWork[];
  /** The clip lets go of it and has it again (`ClipInfo.tossed`): the hand that has it first, and its ways through the air on this body. `propAt` has it where it is. */
  tossed?: { hand: Hand; ways: TossWay[]; middle: [number, number, number]; r: number; duration: number; loop: boolean };
  /** It stands beside the character and goes where the character goes (`ClipPlace.goes`): `propAt` puts it into the character's own object. */
  goes?: true;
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
 * What `gameData` wants of the character it makes: 'levels', one after another with nothing changed between them, and
 * nobody to look at it; 'kept', no more than what its outfit keeps, and where.
 */
let wanted: 'levels' | 'kept' | null = null;
/** The level somebody is made at first, where that is not the first of the list (`Flexoid.maker`). */
let begins = 0;

/** What a slot, or the body, was built from last, and what came of it. */
interface Built {
  def: PartDef | null;
  sig: string;
  reads: [string, unknown][];
  covers: Cover[];
  keys: string[];
  skirts: Ctx['hung'];
  carry: KeptData[];
  eyes: [number, number];
  cloth: Trunk | null;
  /** For a game build: its pieces, and the shade each was painted with, before anything was laid over it. */
  pieces: GamePiece[];
  shades: (Float32Array | null)[];
}

/** Makes the game builds of somebody who is changed in between (`Flexoid.maker`). */
export interface GameMaker {
  /** `which`: some of the levels alone, by their places in the list the maker was given, in the order they are wanted: the one that is seen first. The others can be asked for after it, and go on from it. */
  make(config: FlexoidConfig, which?: number[]): GameData;
  dispose(): void;
}

/**
 * A customisable, rigged, animated humanoid.
 *
 *   const hero = new Flexoid({ parts: { hat: 'wizard', boots: 'tall' } });
 *   scene.add(hero.object);
 *   hero.play('Walk');
 *   // each frame: hero.update(dt)
 */
export class Flexoid extends Figure<ClipName> {
  private person: Person = {};
  private body!: BodyParams;
  private palette!: Palette;
  private face!: FaceOptions;
  private condition: Condition = 'pristine';
  private faceSize = 1024;
  private faceTicket = 0;
  private clips = new Map<string, AnimationClip>();
  /** Where its clips are taken from instead of baked (`clipsFrom`), and a number that changes when that does. */
  private lent: ClipSource | null = null;
  private lentVersion = 0;
  /** The things `propAt` has stood where their clip has them. */
  private stood = new WeakSet<Object3D>();
  /** The things with a cord that stand in the world or are borne, whose cords go on moving; and which ends of a clip's thing were tied or thrown. */
  private roped = new Set<Object3D>();
  private told = new WeakMap<Object3D, Set<string>>();
  /** The things that hang from a bone they are borne on (`bearProp`), each with where. */
  private hung = new Map<Object3D, NonNullable<ClipProp['borne']>>();
  private current: { name: ClipName; opts: PlayOptions } | null = null;
  private caricature = false;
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
  private layer: Gestures | null = null;
  /** What each gesture laid over was asked with, by its clip. */
  private laid = new Map<AnimationClip, { name: ClipName; opts: GestureOptions & { mirror?: boolean } }>();
  /** Clips that came with a build that was given (`GameData.clips`): its own for as long as it has that skeleton and keeps its things where it did. */
  private own: { rig: number; kept: number; aid: number; eyes: string; clips: Map<string, AnimationClip> } | null = null;
  /** What each work clip is done at, where the character was told (`workAt`). */
  private work: Partial<Record<ClipName, Workplace>> = {};
  /** What each slot, and the body, was last built from: its meshes are kept for as long as none of it changes. */
  private built = new Map<string, Built>();
  /** Parts that keep things, with all of them at home, as they are drawn to learn where those are (`wanted`). */
  private home = new Map<string, Built>();
  private forgetDrawn(): void {
    this.built.clear();
    this.home.clear();
  }
  /** The carry points as clips are baked for them, and a number that changes when they do. */
  private kept: Kept[] = [];
  private keptKey = '';
  private keptVersion = 0;
  private swept = false;
  private keptMoved = false;
  private eyesMoved = false;
  /** The painted shading of each mesh as it was made; the shadows between pieces are laid over it again at every change. */
  private base = new WeakMap<BufferGeometry, Float32Array>();
  /** A finished build of the configuration it begins with, to show in place of the first build. */
  private given: GameData | null = null;
  /** How fine what is in `built` was drawn, where that is for game builds. */
  private drawnWay = '';
  /**
   * What a game build was made of, for the next: another level of the figure, or the figure in other colours. `away`: the things that are out as
   * objects of their own, by their places: their pieces come after the figure's. `now`: whether it is of the figure as it is now.
   */
  private drawn: { face: boolean; faceSize: number; builds: Bakes | FacetBuilds; carried: KeptData[]; away: CarryId[]; before: [number, number]; now: boolean } | null = null;
  private worker: BuildWorker | null = null;
  /** The build a worker is making: its number, and the body it is for. */
  private sent: { id: number; body: BodyParams; rev: number; at: number } | null = null;
  /** The configuration changed after that build was asked for. */
  private stale = false;
  private waiting: { resolve: (f: Flexoid) => void; reject: (e: Error) => void }[] = [];

  override setLevel(i: number): this {
    if (this.ladder[i]) this.faceSize = this.ladder[i].face;
    return super.setLevel(i);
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
    super('Flexoid');
    this.sharing = !!(opts.share && opts.data);
    if (opts.worker && !opts.game) throw new Error('A worker makes game builds: pass `game` as well (the full build changes in place)');
    if (opts.data && !opts.game) throw new Error('A build that is given is a game build: pass `game` as it was made with');
    // the kept things that are out from the first build on: what a worker is told of the character it builds for
    for (const id of opts.out ?? opts.data?.things?.map((t) => t.id as CarryId) ?? []) this.out.add(id);
    if (opts.game) this.rungs(Array.isArray(opts.game) ? opts.game : [opts.game === true ? {} : opts.game], opts.data ?? null, opts.faceResolution);
    else if (opts.faceResolution) this.faceSize = opts.faceResolution;
    this.configure(config);
    if (opts.worker) {
      this.worker = opts.worker;
      this.worker.addEventListener('message', this.onBuilt);
    }
    this.build();
  }

  /** The levels it can be shown at, and the finished build of it that is to be shown first, if there is one. */
  private rungs(list: GameOptions[], given: GameData | null, faceResolution?: number): void {
    const builds = given ? [given, ...(given.further ?? [])] : [];
    if (!list.length || builds.length > list.length) throw new Error('`game` as a list names every level of the character: one set of options at least, and one for each build given');
    this.given = given;
    this.ladder = list.map((g, i) => {
      // (a build that has the face shapes is not made again for them)
      const game = { ...g, ...(builds[i]?.face ? { face: true } : {}) };
      const set = gameSettings(game);
      // the face is painted at the size of its square in the atlas, or at the size a build given was made with
      return { game, face: faceResolution ?? builds[i]?.source?.face ?? (set.sharp ? Math.min(1024, set.atlas / 2) : faceSquare(set.atlas)) };
    });
    this.at = begins;
    this.faceSize = this.ladder[begins].face;
    this.parked.clear();
    builds.slice(1).forEach((data, i) => this.parked.set(i + 1, { data, share: this.sharing }));
  }

  /**
   * Become somebody else, or the same one with something changed, whose game build is already made (`Flexoid.gameData`, a
   * `maker`): it is shown as it is and nothing is built. What plays goes on from the moment it is at, with the gestures, the face, and what is held;
   * where the body is another one the clips are baked for that. Its levels are those of the build, the first shown.
   */
  setGameData(data: GameData): this {
    if (this.worker) throw new Error('The builds of a character with a worker are made there: setConfig asks for one');
    if (!this.ladder.length) throw new Error('A build that is given is a game build: only a character made with `game` can be shown as one');
    const builds = levelsOf(data), from = builds[0].source;
    // (one that this build keeps nothing for is put away by `refreshThings`)
    for (const id of from.out as CarryId[]) this.out.add(id);
    this.forget();
    this.rungs(builds.map((d) => d.source.game), data);
    this.configure(from.config);
    return this.build();
  }

  /**
   * A game build of a configuration as plain arrays, with no scene made: what a
   * worker computes (`serveBuilds`) and a character with a `worker` shows.
   *
   * `game` as a list of options makes one build for each: the first is what comes back, with the others on it
   * (`further`), each the very build it would be alone. `clips` keeps the named clips with it as this character
   * plays them (`GameData.clips`), or the way round that is said (`{ clip: 'Point', mirror: true }`), so that one made from the build has them without baking. `packGame` takes all of it.
   */
  static gameData(config: FlexoidConfig, game: GameOptions | GameOptions[] | boolean = true, faceResolution?: number, out: CarryId[] | 'all' = [], clips: ClipWish[] = []): GameData {
    const maker = Flexoid.maker(game, faceResolution, out, clips), data = maker.make(config);
    maker.dispose();
    return data;
  }

  /**
   * Makes one game build after another of somebody who is changed in between, each the very build `gameData` makes of the same
   * configuration: what is the same in both is not made again. It keeps some megabytes for that, until it is disposed of.
   * What is given here is given with every build, as `gameData` takes it.
   */
  static maker(game: GameOptions | GameOptions[] | boolean = true, faceResolution?: number, out: CarryId[] | 'all' = [], clips: ClipWish[] = []): GameMaker {
    let last: Flexoid | null = null;
    return {
      make(config, which) {
        // (one that is refused half way is no beginning for the next)
        let f = last;
        last = null;
        wanted = out === 'all' ? 'kept' : 'levels', begins = which?.[0] ?? 0;
        try {
          if (!f) f = new Flexoid(config, { game: game || true, faceResolution, out: out === 'all' ? [] : out });
          else {
            if (out === 'all') f.out.clear();
            f.at = begins;
            f.faceSize = f.ladder[begins].face;
            f.setConfig(config);
          }
          const of = f;
          // 'all': every thing the outfit keeps as an object of its own, as a game that has them drawn and put away wants them
          if (out === 'all') {
            wanted = 'levels';
            for (const [id, at] of Object.entries(of.carry)) if (at!.thing) of.out.add(id as CarryId);
            of.rebuild();
          }
          const data = of.data!;
          const more = (which ?? of.ladder.map((_, i) => i)).slice(1);
          if (more.length) data.further = more.map((i) => of.setLevel(i).data!);
          if (clips.length) data.clips = of.clipData(clips);
          last = of;
          return data;
        } finally {
          wanted = null, begins = 0;
        }
      },
      dispose() {
        last?.dispose();
        last = null;
      },
    };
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
   * same geometry, materials and texture, which are on the card once, however many there are. Skeleton, face and
   * things are each one's own. (The clips kept with the build are one for all made of it, shared or not.) The last of them to be disposed of takes the meshes with it, and one that is
   * changed (`setPart`, `setColor`) gets a build of its own and leaves the others as they are. What is done to a
   * material or a colour buffer by hand is done to all of them.
   */
  static fromGameData(data: GameData, opts: { worker?: BuildWorker; share?: boolean } = {}): Flexoid {
    const builds = levelsOf(data), from = builds[0].source;
    return new Flexoid(from.config, { game: builds.map((d) => d.source.game), out: from.out as CarryId[], worker: opts.worker, share: opts.share, data });
  }

  /**
   * Resolves once the character shown is the one configured: at once, unless a
   * worker is still building. Rejects if that build failed.
   */
  get ready(): Later<this> {
    if (!this.sent) return atOnce(this);
    return later((resolve, reject) => this.waiting.push({ resolve: resolve as (f: Flexoid) => void, reject }));
  }

  // ---- configuration ---------------------------------------------------------

  /** Replace the whole look. Missing sections fall back to defaults. */
  setConfig(config: FlexoidConfig): this {
    this.configure(config);
    return this.rebuild();
  }
  private configure(config: FlexoidConfig): void {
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
    const was = this.style, { calm } = this;
    this.style = resolveStyle(style);
    this.calmMoved ||= calm !== this.calm;
    // what was drawn in another style is no use to this one
    if (JSON.stringify(was) !== JSON.stringify(this.style)) this.forgetDrawn();
  }
  /** How far its clips are taken from the comic's poses to a person's (`calming`). */
  private calmMoved = false;
  private get calm(): number {
    return Math.round(calmOf(this.style.motion) * 100) / 100;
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
   * the body, one done at a table. Each is the way round this character plays it (`mirror`), unless the wish says which.
   */
  clipData(names: ClipWish[]): ClipData[] {
    return names.map((wish) => {
      const { clip, mirror = this.mirrors(clip), work }: { clip: ClipName; mirror?: boolean; work?: Workplace } = typeof wish === 'string' ? { clip: wish } : wish, was = this.work[clip];
      if (work) this.work[clip] = JSON.parse(JSON.stringify(work)) as Workplace;
      const data = clipData(this.getClip(clip, mirror), mirror);
      if (!work) return data;
      if (was) this.work[clip] = was;
      else delete this.work[clip];
      return data;
    });
  }
  /** A clip that came with the build, while it is still of this body, of where this outfit keeps its things, of its walking aid and of what the work is done at. */
  private ownClip(name: ClipName, mirror: boolean): AnimationClip | null {
    const o = this.own, clip = (o && o.rig === this.rigVersion && o.kept === this.keptVersion && o.aid === this.aidVersion && o.eyes === this.eyes.join() && o.clips.get(ownKey(name, mirror, this.work[name]))) || null;
    return clip && (clip.userData?.calm ?? 0) === this.calm ? clip : null;
  }

  /**
   * Tell the character what a work clip is done at, where that is not what the clip was drawn at (`Workplace`): the
   * stove under the pot of `Stir` at 0.4 m, where the cook goes down on the haunches (`workAt('Stir', { height: 0.4 })`),
   * a pot of the game's own (`{ height, deep, across, handle }`), one further ahead or over an open fire (`ahead`, `fire`: a trivet under it), the table of `Slice` and `Wipe`, the desk of `Write`,
   * the bench of `Hammer`, `Saw` and `Chisel` and the anvil of `Forge` (`{ height, ahead }`), the log of `ChopLog`, the table under the cup of `PourOut` (and the height `OfferCup` holds one out at, for the two to meet), what the pail
   * of `SetDownPail` and `TakeUpPail` stands on.
   * The clip is baked for it when next asked for, and what plays goes on at the new place; `propsFor` and `standProp`
   * stand the library's thing there, `placesOf(name, place)` and the baked clip (`userData.world`, `contacts(name).desk`)
   * say where everything is. `null` is the clip as it was drawn. Which clips can be told, and from where to where: `CLIP_INFO[name].takes`. Kept with a build
   * (`clipData`, `gameData`: `{ clip: 'Hammer', work: { height: 0.9 } }`, once for each bench there is) it plays without baking for a character that is told the same.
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

  play(name: ClipName, opts: PlayOptions = {}): AnimationAction {
    const apart = this.unmix();
    const mirror = this.mirrors(name, opts, true);
    const clip = this.getClip(name, mirror);
    this.makeReady(name, mirror);
    const next = this.start(clip, opts.loop ?? CLIP_INFO[name].loop, opts, apart);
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
    this.stays = null;
    if (this.current?.name !== lead.name || this.current.opts.mirror !== lead.mirror) this.current = { name: lead.name, opts: { mirror: lead.mirror } };
    return lead.action;
  }
  private mixed: Mixed[] | null = null;
  /** (the clips of a mix are where whoever mixes them has them) */
  protected override get timed(): AnimationAction | null {
    return this.mixed ? null : this.action;
  }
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

  /** The gestures that play go on at another speed from where they are, as `pace` has the clip do; with a `part`, those that have something of it. False where there is none. */
  paceGesture(speed: number, part?: GesturePart): boolean {
    return !!this.layer?.pace(speed, part);
  }

  /** The clip the whole body plays (a one-shot that has run out is still it, held at its end). */
  get playing(): ClipName | null {
    return this.current?.name ?? null;
  }

  /** How many seconds into it that clip is (in a loop, into this round of it); 0 where none plays. */
  get clipTime(): number {
    return this.action?.time ?? 0;
  }
  /** Whether it plays the other way round, left for right. */
  get clipMirrored(): boolean {
    return !!this.action?.getClip().userData?.mirrored;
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

  override stop(): void {
    this.mixed = null;
    this.layer?.stop(0);
    this.laid.clear();
    this.current = null;
    super.stop();
  }

  /** Advance animation; call once per frame with the frame time in seconds. */
  update(dt: number): void {
    const action = this.action;
    const from = action ? action.time : 0;
    const overs = (this.layer?.all ?? []).map((l) => ({ ...l, from: l.action.time })), over = overs[overs.length - 1];
    this.layer?.update(dt);
    this.cross(dt);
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
    this.stay(dt);
    this.mixer.update(dt);
    const square = this.layer?.square ?? 0;
    if (square || this.carriage?.square) this.bearing.square = square;
    this.limber(dt);
    // the face is the gesture's while one is laid over, else the clip's
    this.look(dt, over ? over.action : action);
    // the marks are the baked clip's own: those of a clip played the other way round are on the other side
    if (action && this.current) this.passed(action, from, this.current.name);
    // of a gesture, the moments of the arms it plays
    for (const o of overs) {
      const name = this.laid.get(o.clip)?.name;
      if (name) this.passed(o.action, o.from, name, (mark) => gestureBones(o.part).includes(mark.bone));
    }
  }

  /** A clip that will take the outfit's own thing has it made beforehand, so the part is not redrawn in the middle of the move. */
  private makeReady(name: ClipName, mirror: boolean): void {
    const use = this.handling && CLIP_INFO[name].carry ? (this.getClip(name, mirror).userData.carry as ClipCarried | undefined) : undefined;
    if (!use || !CLIP_INFO[name].marks?.some((m) => m.kind === 'take')) return;
    for (const u of [use, use.other]) if (u?.given && this.carry[u.point]?.filled) this.thing(u.point);
  }

  /** The first use lays the shapes over the head and the eyes; a game build has them from its bake: it is made again with them, unless it was made so. */
  protected override giveFace(): void {
    // (faceted, the shapes are laid over the pieces it is cut from)
    if (!this.game && this.faceted) this.rebuild();
    else if (!this.game) this.layFace();
    else if (!this.game.face) {
      this.ladder = this.ladder.map((l) => ({ ...l, game: { ...l.game, face: true } }));
      this.rebuild();
    } else super.giveFace();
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

  /** (a prop of the library is held its own way: a key between two fingers, a sheet on the open hand) */
  protected override known(object: Object3D): { fingers: HoldOptions['fingers']; hangs: boolean } | null {
    const prop = getProp(object.userData.prop);
    return prop ? { fingers: propFingers(prop), hangs: !!prop.hangs } : null;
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
   * released when the clip is over, never disposed of. With `only` nothing is made: what the pack has not is left out.
   */
  propsFor(name: ClipName, opts: { mirror?: boolean; colors?: Partial<Record<PropId, Record<string, string>>>; condition?: Condition; prefer?: PropId[]; pack?: PropPack; keys?: Partial<Record<PropId, string>>; only?: boolean } = {}): ClipProp[] {
    const hands = CLIP_INFO[name]?.hands, mirror = this.mirrors(name, opts), out: ClipProp[] = [], tosses = CLIP_INFO[name]?.tossed ?? [];
    const worked = (id: PropId): Pick<ClipProp, 'works'> => ((works) => (works?.length ? { works } : {}))(CLIP_INFO[name].works?.filter((w) => w.prop === id));
    // the thing itself: the pack's, or made as ever
    const made = (id: PropId): Group | null => {
      const key = opts.pack?.keyFor(id, handSize(this.rig), opts.keys?.[id]);
      return (key && opts.pack!.make(key, { mirror })) || (opts.only ? null : this.prop(id, { colors: opts.colors?.[id], condition: opts.condition, mirror }));
    };
    // what is let go of and had again: each thing of its own, its ways through the air as they were baked for this body
    tosses.forEach((toss, i) => {
      const id = opts.prefer?.find((x) => toss.also?.includes(x)) ?? toss.prop, def = getProp(id)!, told = this.getClip(name, mirror).userData as { tossed: ClipToss[]; ways: TossWay[][] };
      const spots = propSpots(id, { hand: handSize(this.rig), mirror }) ?? {}, middle = spots.middle ?? [0, 0, 0], side = spots.side ?? middle;
      const object = made(id);
      if (object) out.push({ id, hand: told.tossed[i].hand, object, hold: { fingers: propFingers(def) }, tossed: { hand: told.tossed[i].hand, ways: told.ways[i], middle, r: Math.hypot(side[0] - middle[0], side[1] - middle[1], side[2] - middle[2]), duration: CLIP_INFO[name].duration, loop: CLIP_INFO[name].loop } });
    });
    for (const drawn of ['L', 'R'] as const) {
      const use = hands?.[drawn], other = opts.prefer?.find((id) => use?.also?.includes(id)), def = getProp(other ?? use?.prop ?? '');
      if (!use || !def || tosses.some((x) => x.prop === def.id || x.also?.includes(def.id))) continue;
      const hand = mirror ? (drawn === 'L' ? 'R' : 'L') : drawn;
      // a thing of the world's: where the clip has it stand, the other way round with the clip (none is made where the game said the thing is its own: `Workplace`)
      // (and a thing the clip takes up from the world or leaves in it: where it stands before, or after)
      const place = use.grip === 'fixed' || use.from !== undefined || use.to !== undefined ? placesOf(name, this.work[name])?.find((w) => w.prop === def.id && (w.hand ?? drawn) === drawn) : undefined, s = mirror ? -1 : 1;
      if (use.grip === 'fixed' && !place && this.work[name]) continue;
      const object = made(def.id);
      if (!object) continue;
      const q = place && new Quaternion().setFromRotationMatrix(((y, z) => new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z))(new Vector3(...(place.up ?? [0, 1, 0])).normalize(), new Vector3(...(place.fwd ?? [0, 0, 1])).normalize()));
      const stands = place && q ? { stands: { position: this.placed(place, s), quaternion: [q.x, s * q.y, s * q.z, q.w] as [number, number, number, number] } } : {};
      // (a thing that is drawn by the other hand: from when that hand is on it to when it lets go)
      // (and a cord the other hand has part of the way along: as long as that hand has it)
      const pull = (def.draws || Object.values(def.cords ?? {}).some((c) => c.other !== undefined)) && hands?.[drawn === 'L' ? 'R' : 'L'], strung = pull && (pull.from !== undefined || !def.draws) ? { strung: [pull.from ?? 0, pull.to ?? Infinity] as [number, number] } : {};
      out.push({ id: def.id, hand, object, hold: { fingers: propFingers(def), ...(use.hangs || def.hangs ? { hangs: true } : {}) }, ...(use.from !== undefined ? { from: use.from } : {}), ...(use.to !== undefined ? { to: use.to } : {}), ...stands, ...(place?.goes ? { goes: true as const } : {}), ...strung, ...this.cordEnds(name, def.id, mirror), ...worked(def.id), ...this.borneOn(name, def.id, mirror) });
    }
    // what only stands in the world, made to the measure the place gives: the trivet under a pot over an open fire (the pack's own only where nothing is to be made)
    for (const place of placesOf(name, this.work[name]) ?? []) {
      if (!place.prop || (['L', 'R'] as const).some((h) => hands?.[h]?.prop === place.prop)) continue;
      const s = mirror ? -1 : 1, object = opts.only ? made(place.prop) : this.prop(place.prop, { colors: opts.colors?.[place.prop], condition: opts.condition, mirror, ...this.measured(place) });
      if (!object) continue;
      const q = new Quaternion().setFromRotationMatrix(((y, z) => new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z))(new Vector3(...(place.up ?? [0, 1, 0])).normalize(), new Vector3(...(place.fwd ?? [0, 0, 1])).normalize()));
      out.push({ id: place.prop, hand: mirror ? 'R' : 'L', object, hold: { fingers: false }, world: true, stands: { position: this.placed(place, s), quaternion: [q.x, s * q.y, s * q.z, q.w] }, ...(place.goes ? { goes: true as const } : {}), ...worked(place.prop), ...this.cordEnds(name, place.prop, mirror) });
    }
    return out;
  }

  /** Where a place of a clip is for this body, the other way round with `s` -1, and what stands there made to its measure: one of the body's grows with it (`ClipPlace.body`). */
  private placed(place: ClipPlace, s: number): [number, number, number] {
    const k = place.body ? this.rig.K / 0.9632 : 1;
    return [s * place.at[0] * k, place.at[1] * k, place.at[2] * k];
  }
  private measured(place: ClipPlace): ClipPlace['made'] {
    const k = place.body ? this.rig.K / 0.9632 : 1, { tall, across } = place.made ?? {};
    return { ...(tall !== undefined ? { tall: tall * k } : {}), ...(across !== undefined ? { across: across * k } : {}) };
  }

  /** Where a clip has the far ends of a thing's cords, if it says so (`ClipPlace.end`). */
  private cordEnds(name: ClipName, id: PropId, mirror: boolean): Pick<ClipProp, 'cords' | 'whirl'> {
    const own = getProp(id)?.cords, ends = own && placesOf(name, this.work[name])?.filter((w) => w.end && own[w.end]);
    const w = CLIP_INFO[name].whirl, whirl = own && w && own[w.cord] ? { whirl: { ...w, ...(mirror ? { mirrored: true as const } : {}) } } : {};
    if (!ends?.length) return whirl;
    return { ...whirl, cords: ends.map((w) => ({ name: w.end!, at: [(mirror ? -1 : 1) * w.at[0], w.at[1], w.at[2]], ...(w.from !== undefined ? { from: w.from } : {}), ...(w.time ? { time: w.time } : {}), ...(w.holds ? { holds: true as const } : {}), ...(w.lets ? { lets: true as const } : {}), ...(w.again ? { again: w.again } : {}) })) };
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
    if (p.strung && p.object.userData.strung) p.object.userData.strung.on = t >= p.strung[0] && t < p.strung[1];
    if (p.strung || p.cords || p.whirl) this.cordsAt(p, t);
    if (p.tossed) return this.tossedAt(p, t);
    this.putProp(p, t);
    // (its parts once it is where it is: what a hand has of it is placed in the thing's own space)
    if (p.works) workParts(p.object, p.works, t, this.grips, p.hand === 'L' ? 'R' : 'L');
    return this;
  }

  /** The thing itself where it is at `t`: in the hand, on the body, or stood where the clip has it. */
  private putProp(p: ClipProp, t: number): this {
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

  /** A thing the clip lets go of and has again: in the hand that has it, or on its way there. */
  private tossedAt(p: ClipProp, t: number): this {
    const { ways, middle, r, duration, loop } = p.tossed!, is = tossAt(p.tossed!, t, duration, loop), had = (['L', 'R'] as const).find((h) => this.holding(h) === p.object);
    if (!ways.length) return this;
    if ('hand' in is) {
      if (had === is.hand) return this;
      if (had) this.release(had);
      return this.hold(p.object, is.hand, p.hold), this;
    }
    if (had) this.release(had);
    if (p.object.parent !== this.object) this.object.add(p.object);
    tossed(is.way, is.u, middle, r, p.object.position, p.object.quaternion);
    p.object.scale.set(1, 1, 1);
    return this;
  }

  /** The cords of a clip's thing, `t` seconds into it: in the other hand while that has them, their ends fast where the clip has them, or thrown there when it is time. */
  private cordsAt(p: ClipProp, t: number): void {
    for (const c of cordsOf(p.object)) if (p.strung && c.def.other !== undefined) c.other = (t >= p.strung[0] && t < p.strung[1]) || !!p.cords?.some((e) => e.name === c.name && e.again && t >= e.again[0] && t < e.again[1]);
    if (p.whirl) {
      const { way, much } = whirlAt(p.whirl, t);
      this.object.updateWorldMatrix(true, false);
      cordOf(p.object, p.whirl.cord)?.swing(much ? new Vector3((p.whirl.mirrored ? -1 : 1) * way[0], way[1], way[2]).transformDirection(this.object.matrixWorld) : null, much);
    }
    const told = this.told.get(p.object) ?? (this.told.set(p.object, new Set()), this.told.get(p.object)!);
    for (const e of p.cords ?? []) {
      const cord = cordOf(p.object, e.name), now = t >= (e.from ?? -Infinity);
      if (!cord || now === told.has(e.name)) continue;
      now ? told.add(e.name) : told.delete(e.name);
      if (!now) cord.back();
      else if (e.lets) cord.loose();
      else {
        this.object.updateWorldMatrix(true, false);
        const at = this.object.localToWorld(new Vector3(...e.at));
        // (what is fast somewhere goes on being where that is seen from the character: it leads the beast with it)
        e.from === undefined ? cord.tie(this.object, e.at) : cord.fly(at, { time: e.time, holds: e.holds });
      }
    }
  }

  /** Put a thing a clip has borne on the body where the clip has it (`ClipProp.borne`): on its bone, where it goes as the body does. Does nothing for a thing that is held or stands. */
  bearProp(p: ClipProp): this {
    if (!p.borne) return this;
    p.object.position.fromArray(p.borne.position);
    p.object.quaternion.fromArray(p.borne.quaternion);
    p.object.scale.set(1, 1, 1);
    this.getBone(p.borne.bone).add(p.object);
    if (cordsOf(p.object).length) this.roped.add(p.object);
    if (p.borne.hangs) (this.hung.set(p.object, p.borne), this.settleHung());
    return this;
  }

  protected override corded(): Object3D[] {
    const all = super.corded();
    for (const object of this.roped) {
      if (!object.parent) this.roped.delete(object);
      else if (object !== this.held.L?.object && object !== this.held.R?.object) all.push(object);
    }
    return all;
  }

  protected override settleWorn(): void {
    if (this.hung.size) this.settleHung();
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
    if (!p.stands || (!parent && !p.goes)) return this;
    this.object.updateMatrix();
    p.object.position.fromArray(p.stands.position);
    p.object.quaternion.fromArray(p.stands.quaternion);
    p.object.scale.set(1, 1, 1);
    // (what goes with the character is the character's own)
    if (p.goes) return this.object.add(p.object), this;
    p.object.updateMatrix();
    p.object.applyMatrix4(this.object.matrix);
    parent!.add(p.object);
    if (cordsOf(p.object).length) this.roped.add(p.object);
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
  override thing(id: CarryId, own = true): Object3D | null {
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
  override thingsOut(own = true): Object3D[] {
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
    this.gripAid(hand);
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
      const tex = faceTextures(this.headGrid, this.faceColors(), this.face, this.faceted ? 256 : this.faceSize, !!this.game);
      m.map = tex.map;
      m.normalMap = tex.normalMap;
      m.normalScale.set(0.5, -0.5);
      // (one map for both, as glTF has them; its blue is black: no metal)
      m.roughnessMap = m.metalnessMap = tex.roughnessMap ?? null;
      if (tex.roughnessMap) m.roughness = 0.56;
    }
    if (m.map !== before) m.needsUpdate = true;
  }

  /** What the cut of a faceted figure is told of the face. */
  private facetFace(): FacetFace | null {
    return this.headGrid && { grid: this.headGrid, skin: this.resolveColor('@skin'), eyes: this.resolveColor('@eyes'), mouth: this.resolveColor('@mouth') };
  }

  /** How far a face is painted as a cartoon's is. */
  private get toonPaint(): number {
    const v = this.style.surface, kind = surfaceKind(v);
    return kind === 'flat' ? 1 : kind === 'painted' ? 0.5 : 0;
  }
  private faceColors() {
    const real = photoOf(this.style.surface), toon = this.toonPaint;
    return { ...(real ? { real } : {}), ...(toon ? { toon } : {}), ...(this.headGrid?.hairs ? { hairs: true } : {}), ...(this.faceted ? { flat: true } : {}), skin: this.resolveColor('@skin'), brows: this.resolveColor('@brows'), mouth: this.resolveColor('@mouth') };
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
      if (m && !this.faceted) this.paintFace(m, 'head');
    }
    return this;
  }

  /**
   * Paint the face at `px` a little at a time (about `budget` ms per slice,
   * between frames) and swap it in when it is ready. Resolves false if the
   * character changed in the meantime, so the result was dropped.
   */
  refineFace(px = 1024, budget = 8): Later<boolean> {
    const grid = this.headGrid;
    if (!grid || this.game || this.faceted) return atOnce(false);
    const colors = this.faceColors();
    const job = faceTexturesSliced(grid, colors, this.face, px);
    const ticket = ++this.faceTicket;
    return later((resolve) => {
      const tick = () => {
        if (ticket !== this.faceTicket || grid.key !== this.headGrid?.key || JSON.stringify(colors) !== JSON.stringify(this.faceColors())) return resolve(false);
        const tex = job.step(budget);
        if (!tex) return nextTurn(tick);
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
    // (a faceted face is painted triangle by triangle, as it is cut)
    if (this.game || this.faceted) return this.rebuild();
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

  /** The skeleton for a body (`fit`), and what goes by it here. */
  private refit(body: BodyParams): boolean {
    if (!this.fit(body)) return false;
    this.rigVersion++;
    this.forgetDrawn();
    return true;
  }

  /** Proportions changed: what plays, and a gesture laid over it, is baked again for the new skeleton and goes on from where it was. */
  private rebake(): void {
    const overs = (this.layer?.all ?? []).flatMap((l) => ((o) => (o ? [{ ...o, time: l.action.time, speed: l.action.timeScale, was: l.action }] : []))(this.laid.get(l.clip)));
    const base = this.current, was = this.action;
    if (!base && !overs.length) return;
    // (at the speed it has come to since it was asked for, and paused where it was)
    const t = this.action ? this.action.time : 0, speed = this.timed?.timeScale, stays = this.stays;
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
      const a = this.play(base.name, { ...base.opts, ...(speed !== undefined ? { speed } : {}), fade: 0 });
      a.time = Math.min(t, a.getClip().duration);
      if (stays) this.stays = { at: stays.at, there: false };
      if (was && was !== a) this.renewals.set(was, a);
    }
    this.laid.clear();
    for (const over of overs) {
      const a = this.gesture(over.name, { ...over.opts, speed: over.speed, fade: 0 })!;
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
    soon(() => {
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
      const newRig = this.refit(body);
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
      if (!waiting.length) complain(error);
    }
  };

  /** A context for building the parts of the current outfit: what is worn, and what a hat or a hood does to the hair. */
  private context(): { c: Ctx; worn: [SlotId, PartDef, PartSelection][] } {
    const c = new Ctx(this.rig);
    const set = this.gameOptions;
    c.detail = set ? set.detail : this.detail;
    // a head that is thinned to a budget starts as the full build's: its face is painted along its own rows, and thinning takes the ones it can spare
    c.headDetail = set && set.triangles > 0 && !this.faceted ? Math.max(c.detail, this.detail) : null;
    const worn: [SlotId, PartDef, PartSelection][] = [];
    for (const slot of SLOTS) {
      const sel = this.parts[slot];
      const def = sel && getPart(slot, sel.id);
      if (sel && def) {
        worn.push([slot, def, sel]);
        // (as it is worn: in a variant that says tags of its own, the others ask about those)
        c.wear(slot, wornAs(def, madeAs(def, sel.variant, this.wearLevel(slot, sel)), sel.shape));
      }
    }
    const hat = c.wears('hat')?.hat;
    if (hat) {
      const mode = hat.hair ?? 'tuck';
      c.hideHair = mode === 'hide';
      c.hatLine = mode === 'tuck' ? (hat.line ?? this.rig.tubes.head.m('hatLine')) : null;
      c.hideEars = !!hat.hidesEars;
    }
    // a mask that covers the whole head (a balaclava) treats hair the way a hat does
    const hood = c.wears('mask')?.hat;
    if (hood) {
      if (hood.hair === 'hide') {
        c.hideHair = true;
        c.hatLine = null;
      }
      c.hideEars ||= !!hood.hidesEars;
    }

    // (a hood that is up, or a veil that falls behind: what is knotted or let down there has no room under it)
    if (c.wears('cape')?.tags?.includes('hood-up') || c.wears('hat')?.tags?.includes('hood-up')) {
      c.hoodUp = true;
      if (!c.hideHair && c.hatLine === null) c.hatLine = this.rig.tubes.head.m('ears', -0.02);
    }
    c.modelled = modelled(this.style);
    c.natural = naturalOf(this.style.shape);
    c.toon = toonOf(this.style.shape);
    c.flat = surfaceKind(this.style.lines) === 'flat';
    c.combed = photoOf(this.style.surface) > 0 && c.headDetail === null;
    c.facet = this.faceted;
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
    if (this.drawn) this.drawn.now = false;
    return this.build();
  }

  /** What a kept piece looks like now: its material, or another where its colour, or the face painted on it, is another. */
  private repaint(p: GamePiece, slot: string): void {
    const m = p.material.clone(), ch = p.key.slice(p.key.lastIndexOf('_') + 1);
    m.userData = { ...p.material.userData };
    if (slot !== 'body') this.tint(m, this.channelColor(getPart(slot as SlotId, this.parts[slot as SlotId]!.id)!, this.parts[slot as SlotId]!, ch));
    else if (ch === 'head' || ch === 'eye') this.paintFace(m, ch);
    else this.tint(m, this.bodyColor(ch as keyof typeof BODY_CHANNELS));
    if (!m.color.equals(p.material.color) || m.map !== p.material.map) p.material = m;
  }

  /** Make the build of the level shown, or show the one that was given. */
  protected build(): this {
    const given = this.given;
    this.given = null;
    if (given) {
      // a finished build of this configuration: shown as it is
      const newRig = this.refit(this.figure());
      fits(given, this.stance.skeleton);
      this.takeAid();
      this.show({ data: given, share: this.sharing });
      // the clips that came with it are baked for this skeleton and these carry points, and its own while it has them
      if (given.clips?.length) this.own = { rig: this.rigVersion, kept: this.keptVersion, aid: this.aidVersion, eyes: this.eyes.join(), clips: new Map(given.clips.map((c) => [ownKey(c.name, c.mirror, c.info.work as Workplace | undefined), clipOf(c)])) };
      this.refreshThings(null);
      this.settle(newRig);
      return this;
    }
    if (this.worker) {
      // the first skeleton at once, so clips can be played while the first meshes are on their way
      if (!this.rigKey) this.refit(this.figure());
      this.takeAid();
      this.ask();
      return this;
    }
    const newRig = this.refit(this.figure());
    this.takeAid();
    const K = this.rig.K, set = this.gameOptions;
    // a game build, with what is asked of a figure beside its meshes
    const whole = (data: GameData, carried: KeptData[], before: [number, number]): void => {
      data.carry = carried;
      data.beforeEye = [Math.round(before[0] * K * 1000) / 1000, Math.round(before[1] * K * 1000) / 1000];
      const eye = this.headGrid?.eye, head = this.rig.joints.Head;
      if (eye) data.eye = [0, (eye.centreL.y - head.y) * K, (eye.centreL.z + eye.radius - head.z) * K];
      if (this.aid) data.aid = this.aid.hand;
      data.tone = new Color(this.bodyColor('skin')).toArray() as [number, number, number];
      data.source = { config: this.toJSON(), game: { ...this.game! }, face: this.faceSize, out: [...this.out], skeleton: this.stance.skeleton };
      this.show({ data });
    };
    const { c, worn } = this.context();
    // a game build with a budget for things thins a thing at home by itself: it is drawn apart from its part
    const apart = (set?.thing ?? 0) > 0;
    // (a build that is handed over keeps what it drew, for the next level and for the figure with something changed)
    const keeps = wanted !== null, way = keeps ? `${c.detail} ${c.headDetail ?? ''}${apart ? ' apart' : ''}` : '';
    if (way !== this.drawnWay) (this.drawnWay = way), (this.drawn = null), this.forgetDrawn();
    const drawn = this.drawn;
    if (drawn?.now && drawn.face === set!.face) {
      if (drawn.faceSize !== this.faceSize) for (const p of drawn.builds.pieces) if (p.key === 'body_head') this.repaint(p, 'body');
      drawn.faceSize = this.faceSize;
      whole(drawn.builds.at(set!), drawn.carried, drawn.before);
      this.refreshThings(null);
      this.settle(newRig);
      return this;
    }
    // (a faceted figure is cut out of every piece together, as a game build is baked)
    const cut = this.faceted, pieces: GamePiece[] | null = this.game || cut ? [] : null;
    const seen = new Set<string>();
    const covers: Cover[] = [];
    c.covered = covers;
    // A part is drawn again only when it changed or something it asked about the outfit did (`Ctx.reads`);
    // the game build is baked from every piece each time
    const keep = !pieces || keeps;
    if (!keep) this.built.clear();
    const stays = new Set<string>(['body']);
    const carried: KeptData[] = [];
    // what stands before each eye, hair apart: that gives way to what is brought there
    const before: [number, number] = [0, 0];
    const fresh = new Set<SlotId>();
    // (what was kept is as it was painted: contact shadows and face shapes are laid over it anew)
    const painted: [BufferGeometry, Float32Array | null][] = [];
    const take = (kept: { keys: string[]; pieces: GamePiece[]; shades: (Float32Array | null)[] }, slot: string) => {
      for (const key of kept.keys) {
        seen.add(key);
        if (!pieces) this.recolor(key);
      }
      kept.pieces.forEach((p, i) => {
        const mine = { ...p };
        this.repaint(mine, slot);
        pieces!.push(mine);
        painted.push([p.geometry, kept.shades[i]]);
      });
    };
    const keptOf = (from: number) => {
      const mine = pieces?.slice(from) ?? [];
      return { pieces: mine.map((p) => ({ ...p })), shades: mine.map((p) => (p.geometry.getAttribute('color')?.array as Float32Array | undefined)?.slice() ?? null) };
    };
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
      const kept = [this.built.get(slot), this.home.get(slot)].find((b) => b && b.def === def && b.sig === sig && c.same(b.reads));
      if (kept) {
        covers.push(...kept.covers);
        c.hung.push(...kept.skirts);
        if (slot === 'top') c.cloth = kept.cloth;
        carried.push(...kept.carry);
        for (const i of [0, 1]) before[i] = Math.max(before[i], kept.eyes[i]);
        take(kept, slot);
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
      const from = pieces?.length ?? 0;
      const keys = this.commit(slot, c.b, K, seen, material, level, SLOTS.indexOf(slot) * 13 + 1, pieces, def);
      for (const [id, b] of c.apart ?? []) {
        // the thing's pieces, where the part has them: named for the thing, as they are when it is out
        const mine: GamePiece[] = [];
        this.commit(def.keeps![id]!, b, K, new Set(), material, level, SLOTS.indexOf(slot) * 13 + 1, mine, def);
        for (const p of mine) pieces!.push({ ...p, thing: flip ? mirrorCarry(id) : id, home: true, kept: { slot, at: new Matrix4().toArray() } });
      }
      c.apart = null;
      if (bust?.asked) for (const [k, v] of lying) c.reads.set(k, v);
      const carry = c.kept.map((k): KeptData => ({ ...k, slot, filled: c.home(k.id), at: k.at.toArray(), q: k.q.toArray() as KeptData['q'] }));
      carried.push(...carry);
      const eyes: [number, number] = slot === 'hair' || slot === 'beard' ? [0, 0] : beforeEyes(c.b, this.rig);
      for (const i of [0, 1]) before[i] = Math.max(before[i], eyes[i]);
      fresh.add(slot);
      if (keep) (wanted === 'kept' && def.keeps ? this.home : this.built).set(slot, { def, sig, reads: [...c.reads], covers: own, keys, skirts: c.hung.slice(hung), carry, eyes, cloth: slot === 'top' ? c.cloth : null, ...keptOf(from) });
    }
    if (wanted === 'kept') {
      this.setCarry(carried);
      return this;
    }
    for (const all of [this.built, this.home]) for (const slot of all.keys()) if (!stays.has(slot)) all.delete(slot);
    // the body, less what the clothes cover and what is missing
    covers.push(...stumpCovers(c.stumps));
    const bodySig = JSON.stringify([this.face, covers, c.detail, c.headDetail]);
    const keptBody = this.built.get('body');
    if (keptBody && keptBody.sig === bodySig && c.same(keptBody.reads)) {
      take(keptBody, 'body');
    } else {
      const from = pieces?.length ?? 0;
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
      if (keep) this.built.set('body', { def: null, sig: bodySig, reads: [...c.reads], covers: [], keys, skirts: [], carry: [], eyes: [0, 0], cloth: null, ...keptOf(from) });
    }
    // from here on the torso's surface is that of what is worn on it
    if (this.rig.bust) this.rig.bust.span = c.wears('top') ? bustSpan(c, 'top') : 0;
    if (pieces && !this.game) {
      shadeOcclusion(pieces.map((p) => p.geometry), K);
      this.setCarry(carried);
      this.setEyes([before[0] * K, before[1] * K]);
      if (this.live) this.layFace((prefix) => pieces.filter((p) => p.key.startsWith(prefix)).map((p) => new Mesh(p.geometry, p.material)));
      const drawn = new Set<string>();
      const cuttings = new Cuttings(pieces, K, this.facetFace());
      cuttings.cut();
      for (const f of cuttings.done()) {
        // (its picture is in the tones now)
        f.piece.material.map = f.piece.material.normalMap = f.piece.material.roughnessMap = f.piece.material.metalnessMap = null;
        f.piece.material.vertexColors = true;
        f.piece.material.userData.glows = !!f.glow;
        this.place(f.piece.key, facetGeometry(f), f.piece.material);
        drawn.add(f.piece.key);
      }
      for (const p of pieces) (p.geometry.dispose(), drawn.has(p.key) || p.material.dispose());
      for (const key of [...this.meshes.keys()]) if (!drawn.has(key)) this.drop(key);
      this.live?.refresh();
    } else if (pieces) {
      // the same painted pieces as ever, then hidden parts out, thinned, and welded into one mesh
      const away: KeptData[] = [];
      for (const k of carried) if (k.thing && this.out.has(k.id) && !away.some((a) => a.id === k.id)) away.push(k);
      // (where every one of them is what it was, only their colours are others)
      if (drawn && !fresh.size && drawn.face === set!.face) {
        const were = drawn.builds.pieces, n = pieces.length;
        if (were.length >= n && pieces.every((p, i) => were[i].geometry === p.geometry) && drawn.away.length === away.length && away.every((k, i) => drawn.away[i] === k.id)) {
          were.forEach((p, i) => (i < n ? (p.material = pieces[i].material) : this.repaint(p, p.kept!.slot)));
          drawn.builds.paint(this.facetFace());
          Object.assign(drawn, { carried, before, faceSize: this.faceSize, now: true });
          whole(drawn.builds.at(set!), carried, before);
          this.refreshThings(fresh);
          this.settle(newRig);
          return this;
        }
      }
      this.drawn = null;
      for (const [g, shade] of painted) {
        if (shade) (g.getAttribute('color').array as Float32Array).set(shade);
        g.morphAttributes = {};
      }
      shadeOcclusion(pieces.map((p) => p.geometry), K);
      // a kept thing that is out is baked beside the figure: its own pieces, in its own frame
      for (const k of away) {
        const at = new Matrix4().compose(new Vector3().fromArray(k.at).multiplyScalar(K), new Quaternion().fromArray(k.q), new Vector3(1, 1, 1)).toArray();
        for (const t of this.thingPieces(k.id, k.slot)) pieces.push({ key: `${k.holds}_${t.channel}`, geometry: t.geometry, material: t.material, sink: t.sink, ink: t.ink, thing: k.id, kept: { slot: k.slot, at } });
      }
      // the face shapes are laid over the pieces, and the bake carries them along
      if (set!.face) this.layFace((prefix) => pieces.filter((p) => p.key.startsWith(prefix)).map((p) => new Mesh(p.geometry, p.material)));
      const joints = BONE_NAMES.flatMap((b) => this.rig.joints[b].toArray().map((x) => x * K));
      const builds = cut ? new FacetBuilds(pieces, K, this.facetFace(), joints) : new Bakes(pieces, K, joints), data = builds.at(set!);
      if (keeps) this.drawn = { face: set!.face, faceSize: this.faceSize, builds, carried, away: away.map((k) => k.id), before, now: true };
      else for (const p of pieces) {
        p.geometry.dispose();
        p.material.dispose();
      }
      whole(data, carried, before);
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
    if (!this.game) this.layPatched(), this.live?.refresh();
    this.refreshThings(fresh);
    this.settle(newRig);
    return this;
  }

  /** A new skeleton, or a thing kept elsewhere: what plays is baked again for it. */
  protected override settle(newRig: boolean): void {
    const playing = (kind: 'carry' | 'toEye') => [this.current?.name, ...this.gestures].some((name) => name && CLIP_INFO[name][kind]);
    const moved = this.aidMoved || (this.keptMoved && playing('carry')) || (this.eyesMoved && playing('toEye')) || this.calmMoved;
    this.calmMoved = this.keptMoved = this.aidMoved = this.eyesMoved = false;
    if (newRig || moved) this.rebake();
  }

  /** (a clip that brings a thing to the eye is baked again when what is before it changes) */
  protected override setEyes(before: [number, number]): boolean {
    const moved = super.setEyes(before);
    this.eyesMoved ||= moved;
    return moved;
  }

  protected override setCarry(list: KeptData[]): KeptData[] {
    const used = super.setCarry(list);
    this.kept = used.map((k) => ({ id: k.id, bone: k.bone, at: new Vector3().fromArray(k.at), q: new Quaternion().fromArray(k.q), holds: k.holds, pull: k.pull, thing: k.thing, ...(k.inside ? { inside: true as const } : {}) }));
    // a clip that goes under the front of a coat holds it aside, if this coat's front can be
    this.swept = !!getPart('top', this.parts.top?.id)?.tags?.includes('swept');
    const key = JSON.stringify([this.swept, this.kept.map((k) => [k.id, k.bone, k.holds, k.at.toArray(), k.q.toArray()])]);
    if (key !== this.keptKey) {
      this.keptKey = key;
      this.keptVersion++;
      this.keptMoved = true;
    }
    return used;
  }

  /** A part that keeps a weapon or a tool is worn the other way round by a left-hander, or where it says so itself; one that only has pockets is not. */
  private flips(def: PartDef, sel: PartSelection): boolean {
    // a weapon goes to the side its hand draws it from; a slate to the side of the hand that does not write
    return !!def.keeps && (sel.mirror ?? (this.leftHanded && Object.values(def.keeps).some((holds) => !nearHand(holds) || SLEEVED.includes(holds))));
  }

  /** (until a worker's build has brought it, and on a full build, a thing is its pieces as they are drawn) */
  protected override makeThing(id: CarryId, g: Group): boolean {
    if (super.makeThing(id, g)) return true;
    const at = this.carry[id]!;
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
    return true;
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

  protected override tintThings(): void {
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

  /** One skinned mesh per material channel, named like its material: "hat_main", "body_skin". */
  private commit(owner: string, b: MeshBuilder, K: number, seen: Set<string>, material: (channel: string) => MeshStandardMaterial, wear = 0, seed = 0, pieces: GamePiece[] | null = null, def?: PartDef): string[] {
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
      if (pieces) pieces.push({ key, geometry, material: mat(channel), sink, ink: !!def && def.channels[channel] === INK, drawn: !!def && drawnLine(channel, def.channels[channel].label) });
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

  override dispose(): void {
    this.worker?.removeEventListener('message', this.onBuilt);
    this.sent = null;
    // (a face still being painted fine is not painted on: `refineFace` gives up at its next slice)
    this.faceTicket++;
    for (const w of this.waiting.splice(0)) w.resolve(this);
    super.dispose();
  }
}
