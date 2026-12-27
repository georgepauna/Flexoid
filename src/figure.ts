import { AnimationAction, AnimationClip, AnimationMixer, Bone, type BufferAttribute, BufferGeometry, Group, LoopOnce, LoopRepeat, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three';
import { ClipInfo, ClipMark, marksPassed } from './anim/gait';
import { Stance, stanceOf } from './anim/fit';
import { Bearing } from './bearing';
import { celled } from './cel';
import { Carry, CARRY_NAMES, CarryId, CarryInfo, carriedBy, ClipCarried, KeptData, SLEEVED } from './carry';
import type { PartSelection } from './config';
import { type CordAround, cordsOf } from './cord';
import { BONE_DEFS, BONE_INDEX, BONE_NAMES, BoneName, TURN_BONES } from './core/bones';
import { eyeOf, FM } from './core/face';
import { clamp, smoothstep } from './core/math';
import type { BodyParams } from './core/params';
import { buildRig, Rig } from './core/rig';
import { armTurn } from './core/turn';
import { cullFigure } from './cull';
import { bareOf, type Ground, layPatches, type Patch } from './patch';
import { Expression, FaceName } from './expression';
import { type GameArrays, GameBuild, GameData, geometryOf, GameMesh, GameOptions, gameSettings } from './game/data';
import { handBack, meshesOf, shadowSort } from './game/lend';
import { graspsFor, Grip, gripOn } from './handling';
import { closedHand, Fist, fistOn, Girth, girthIn, girthOf, GRIP_NAMES, gripFrame, Hand, HANG_CANT, HandGrip, handSize, HoldOptions, levelBar, Levelled, pinchedHand, plumb, undoLevel } from './hold';
import type { Missing } from './limbs';
import type { SlotId } from './parts/types';
import { naturalOf, resolveStyle, surfaceKind } from './style';

/** The meshes of a game build, by the names they go under. */
export const GAME_MESHES = ['game_opaque', 'game_glass', 'game_face'] as const;
/** A game build that is not shown: of another level, with its meshes and its baked things if it was shown before. */
export interface Parked {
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
export interface Held {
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

/** What each mesh was given to show: a game may have put something of its own there (a copy in other colours), and what was lent is given back all the same. */
const given = new WeakMap<Mesh, { geometry: BufferGeometry; material: MeshStandardMaterial }>();

const _one = new Vector3(1, 1, 1);
const _plumb = new Quaternion();
const _draw = new Vector3();

/** What a cord does not go through on a body: from one joint to another, and how far round that, metres on one of 1.75 m. */
const SOLID: [BoneName, BoneName, number][] = [['Hips', 'Chest', 0.135], ['Chest', 'Neck', 0.13], ['Head', 'Head', 0.12], ['LeftUpperLeg', 'LeftLowerLeg', 0.085], ['RightUpperLeg', 'RightLowerLeg', 0.085], ['LeftLowerLeg', 'LeftFoot', 0.06], ['RightLowerLeg', 'RightFoot', 0.06]];
const _other = new Vector3();

/** How a clip is begun: see `PlayOptions`. */
export interface StartOptions {
  /** Cross-fade time in seconds. */
  fade?: number;
  loop?: boolean;
  speed?: number;
  /** Seconds into the clip at which it begins: a gait joined in step, a leap joined at the moment of the stride it is taken from. */
  at?: number;
}

/**
 * A figure that is made: the skeleton with the meshes on it, and all that is done with it from then on: poses and
 * clips, the face, things in the hands and on the outfit, the levels it is shown at. It knows nothing of how a body, a
 * garment, a prop or a clip is made, and must not: `Flexoid` stands on it, which makes all of these, and so does
 * `PlayFigure` (`play.ts`), for a game that is sent none of it. What the wardrobe has to say here is asked for
 * by a method that `Flexoid` has its own of.
 *
 * `Name`: what its clips are called.
 */
export abstract class Figure<Name extends string = string> {
  /** Add this to your scene. */
  readonly object = new Group();
  /** Its bones, by name: turn them for a pose of your own, before `update`. */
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
  onMark: ((mark: ClipMark, clip: Name) => void) | null = null;
  protected held: Partial<Record<Hand, Held>> = {};
  /** A hand that has nothing but is shaped for something: opened for what it is about to take, or opening after it let go. */
  protected loose: Partial<Record<Hand, { fingers: HandGrip; w: number; rate: number }>> = {};
  /** Where the lips are, from the head bone: what is eaten or drunk from goes there. */
  readonly mouthAt = new Vector3();
  /**
   * A thing held by a grasp stays in the hand as the grasp has it, whatever a clip does with the grip point (a clip
   * drawn for a tool turns it, to point the tool: `Drink` keeps a cup upright so). For whoever turns the hand itself
   * to where the thing is to be, as the acting layer does; left off, the thing goes with the clip.
   */
  readonly firmly: Record<Hand, boolean> = { L: false, R: false };
  /** What the blinks, the glances and the small motions come of. Another for every figure unless it is set, before the face is first asked for: then they are the same each time. */
  seed: number | undefined = undefined;
  protected live: Expression | null = null;
  protected carriage: Bearing | null = null;
  protected meshes = new Map<string, SkinnedMesh>();
  protected action: AnimationAction | null = null;
  /** The clips on their way in and out: how much of the body each has, and what it takes to get where it is going. */
  protected blend = new Map<AnimationAction, { w: number; to: 0 | 1; rate: number }>();
  /** What of the configuration a finished figure goes by: its style, the detail it was made at, what is worn (and on which side), the better hand, what is missing. */
  protected style = resolveStyle();
  protected detail = 1;
  protected parts: Partial<Record<SlotId, PartSelection>> = {};
  protected leftHanded = false;
  protected missing: Missing | null = null;
  /** The hand a walking aid is in, kept closed on it while it holds nothing else. */
  protected aidGrip: HandGrip | null = null;
  /** The levels a game build can be shown at (`setLevel`): the options of each and the size its face is painted at. `game` is the one at `at`. */
  protected ladder: { game: GameOptions; face: number }[] = [];
  protected at = 0;
  /** Builds of the other levels that are of the character as it is now, with their meshes if they were shown: at hand for `setLevel`. */
  protected parked = new Map<number, Parked>();
  /** Counts the changes that make every build stale; and what the build shown is of. */
  protected rev = 0;
  protected shown: { rev: number; at: number } | null = null;
  protected gameStats: GameBuild['stats'] | null = null;
  /** How far what is worn stands before the left and the right eye, in whole millimetres: what a clip that brings a thing to the eye is baked for. */
  protected eyes: [number, number] = [0, 0];
  /** The kept things that are out as objects of their own (`thing`), so not drawn with their parts. */
  protected out = new Set<CarryId>();
  protected things = new Map<CarryId, Group>();
  /** On a game build: the things that are out as the bake made them, by carry point. */
  protected baked = new Map<string, GameMesh>();
  /** The build shown is lent: other characters made of the same data show the same meshes (`fromGameData` with `share`). */
  protected sharing = false;
  protected rigKey = '';
  protected data: GameData | null = null;

  protected constructor(name: string) {
    this.object.name = name;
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
  }

  /**
   * What a clip depends on in a body. `skeleton` is the same for two characters
   * exactly when their skeletons are: clips baked for one fit the other
   * unchanged. The lengths are what `fitClip` needs to carry a clip over to a
   * body of other proportions.
   */
  get stance(): Stance {
    return stanceOf(this.rig);
  }

  /** The options of the game build shown, as they were given; null for the full build. */
  protected get game(): GameOptions | null {
    return this.ladder[this.at]?.game ?? null;
  }

  /** The options of a game build, every one filled in, or null for the full build. */
  get gameOptions(): Readonly<Required<GameOptions>> | null {
    return this.game ? gameSettings(this.game, this.detail, this.faceted) : null;
  }
  /** Whether it is of the look made of flat triangles. */
  protected get faceted(): boolean {
    return surfaceKind(this.style.surface) === 'faceted';
  }

  /** The levels this character can be shown at (`setLevel`), as the options of each, every one filled in: one, unless it was made with several. None for the full build. */
  get levels(): Readonly<Required<GameOptions>>[] {
    return this.ladder.map((l) => gameSettings(l.game, this.detail, this.faceted));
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
    if (!this.ladder[i]) throw new RangeError(this.ladder.length ? `Level ${i} of a character with ${this.ladder.length}: give \`game\` as a list of options to have more` : 'A full build has no levels: make the character with `game`');
    if (i === this.at) return this;
    this.at = i;
    const kept = this.parked.get(i);
    if (!kept) return this.build();
    this.parked.delete(i);
    this.show(kept);
    this.refreshThings(null);
    this.settle(false);
    return this;
  }

  /** Make the build of the level shown. */
  protected abstract build(): this;
  /** A build is shown: a new skeleton with it, or things kept elsewhere, and what plays has to follow. */
  protected settle(_newRig: boolean): void {}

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

  /** A bone to parent props to (weapons in a hand, a pet on a shoulder…). */
  getBone(name: BoneName): Bone {
    return this.bones[name];
  }

  // ---- clips ---------------------------------------------------------------------

  /** Begin a clip in place of what plays, over `fade` seconds. `apart`: what played was several clips, each of which has said what it has of the body. */
  protected start(clip: AnimationClip, loop: boolean, opts: StartOptions, apart = false): AnimationAction {
    const next = this.mixer.clipAction(clip);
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
    this.stays = null;
    return next;
  }

  /** What plays, where its time is the figure's own to keep. */
  protected get timed(): AnimationAction | null {
    return this.action;
  }
  /** Where the clip that plays is to stay, and whether it has come there. */
  protected stays: { at: number; there: boolean } | null = null;

  /**
   * The clip that plays goes on at another speed from where it is (1 as it was drawn, 0 standing still), without beginning
   * again: a wind-up fitted to the time a game has for it, and what comes after the blow to another. False where none plays.
   */
  pace(speed: number): boolean {
    if (!(speed >= 0 && speed < Infinity)) throw new Error(`a clip goes at a speed of 0 or more, not ${speed}`);
    const a = this.timed;
    if (a) a.timeScale = speed;
    return !!a;
  }
  /**
   * The clip that plays stays as it is until `resume`: from now on, or from the moment it comes to `at` seconds (a one-shot
   * that is past it already stays where it is, a loop goes round to it). It comes there to the moment, however long the
   * steps are, so a mark that lies behind it is not told before it goes on; one that lies right there is told as it
   * arrives. What is laid over it goes on, and so does a cross-fade. False where none plays.
   */
  pause(at?: number): boolean {
    const a = this.timed;
    if (!a) return false;
    const to = at === undefined ? a.time : Math.max(0, Math.min(at, a.getClip().duration));
    this.stays = { at: a.loop === LoopOnce ? Math.max(to, a.time) : to, there: false };
    return true;
  }
  /** Whether what plays stands where `pause` has it, for `resume` to let it go on. */
  get staying(): boolean {
    return !!this.stays?.there;
  }
  /** What was paused goes on from where it stays. False where nothing was. */
  resume(): boolean {
    const was = this.stays;
    if (was?.there && this.action) this.action.paused = false;
    this.stays = null;
    return !!was;
  }
  /** Before the mixer's step: a clip that is to stay somewhere goes no further than there. */
  protected stay(dt: number): void {
    const s = this.stays, a = this.action;
    // (a one-shot that has run out stands still by itself)
    if (!s || s.there || !a || a.paused) return;
    const to = a.time + dt * this.mixer.timeScale * a.timeScale, round = s.at < a.time ? a.getClip().duration : 0;
    if (to < s.at + round) return;
    (a.time = s.at), (a.paused = true), (s.there = true);
  }

  /** Clips on their way in and out, a frame further. */
  protected cross(dt: number): void {
    for (const [a, b] of this.blend) {
      b.w = b.to ? Math.min(1, b.w + b.rate * dt) : Math.max(0, b.w - b.rate * dt);
      a.setEffectiveWeight(b.w);
      if (b.w === b.to) b.to || a.stop(), this.blend.delete(a);
    }
  }

  /** After the clips: body language over them, then the hands on what they hold. */
  protected limber(dt: number): void {
    // body language over the clip, before the hands are settled on what they hold
    this.carriage?.update(dt, this.live);
    for (const hand of ['L', 'R'] as const) {
      // a thing on its way into the hand, and fingers on their way open
      const into = this.held[hand]?.into, l = this.loose[hand];
      if (into && (into.t += dt) >= into.len) this.held[hand]!.into = null, this.lay(hand);
      if (l?.rate && (l.w -= l.rate * dt) <= 0) l.fingers.release(), delete this.loose[hand];
    }
    this.settleHands();
    this.trail(dt);
  }

  /** The things on it that have a cord (`cord.ts`), and what a cord does not go through. */
  protected corded(): Object3D[] {
    const all: Object3D[] = [];
    for (const hand of ['L', 'R'] as const) if (this.held[hand]) all.push(this.held[hand]!.object);
    return all;
  }
  private solid = new Float32Array(SOLID.length * 7);
  /** The cords of what it has go by where the hand has it now, over its own ground, clear of its trunk, its head and its legs. */
  protected trail(dt: number): void {
    let around: CordAround | null = null;
    for (const object of this.corded()) {
      for (const cord of cordsOf(object)) {
        if (!around) {
          this.object.updateWorldMatrix(true, false);
          const size = this.object.matrixWorld.getMaxScaleOnAxis() * this.rig.K;
          SOLID.forEach(([from, to, r], i) => {
            this.bones[from].getWorldPosition(_draw).toArray(this.solid, i * 7);
            this.bones[to].getWorldPosition(_draw).toArray(this.solid, i * 7 + 3);
            // (a head is a ball about its middle, not about the joint under it)
            if (from === to) this.bones[from].localToWorld(_draw.set(0, 0.1 * this.rig.K, 0.01)).toArray(this.solid, i * 7), _draw.toArray(this.solid, i * 7 + 3);
            this.solid[i * 7 + 6] = r * size;
          });
          around = { ground: _draw.setFromMatrixPosition(this.object.matrixWorld).y, solids: this.solid };
        }
        const other = cord.def.other === undefined ? null : object === this.held.L?.object ? 'R' : 'L';
        around.other = other && this.grips[other].getWorldPosition(_other);
        cord.update(dt, around);
      }
    }
  }

  /** The face goes with what `lead` plays. */
  protected look(dt: number, lead: AnimationAction | null): void {
    if (!this.live?.on) return;
    this.live.act(lead ? lead.getClip() : null, lead ? lead.time : 0, lead ? lead.loop !== LoopOnce : true);
    this.live.update(dt);
  }

  /** The marks an action has come to since it was at `from`. */
  protected passed(action: AnimationAction, from: number, name: Name, of?: (mark: ClipMark) => boolean): void {
    for (const mark of marksPassed(action.getClip(), from, action.time)) if (!of || of(mark)) this.atMark(mark, name, action.getClip());
  }

  /** A playing clip has come to a mark: a thing of the outfit's own is taken or put away (`handling`), and whoever listens is told. */
  protected atMark(mark: ClipMark, name: Name, clip: AnimationClip): void {
    const use = this.handling && (mark.kind === 'take' || mark.kind === 'stow') ? carriedBy(clip.userData.carry as ClipCarried | undefined, mark.bone) : undefined;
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

  /** Stop all that plays, and back to the T-pose. */
  stop(): void {
    this.mixer.stopAllAction();
    this.blend.clear();
    this.action = null;
    this.stays = null;
    this.resetPose();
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

  // ---- the face at run time ------------------------------------------------------

  /**
   * The moving face: it wears what the playing clip asks for, looks about and blinks by itself, and does as it is
   * told (`expression.face = 'angry'`, `expression.talking = true`, `expression.lookAt(point)`). The first use lays
   * the face shapes over the head and the eyes (see `expression.ts`); a character that never asks for it is built
   * without them.
   */
  get expression(): Expression {
    if (!this.live) {
      this.live = new Expression(this.object, this.seed);
      this.giveFace();
      this.live.refresh();
    }
    return this.live;
  }

  /** The face is asked for: the shapes it is moved by have to be there, and it has to know where the eyes are. */
  protected giveFace(): void {
    if (this.data?.eye) this.live!.eyeAt.fromArray(this.data.eye);
  }

  /**
   * Body language: a posture of the trunk, the shoulders and the head over whatever plays, with the small motions of
   * a feeling (`bearing.ts`). It does nothing until asked: `bearing.follow = true` has the body go with every
   * expression the face is told to wear (`BODY_LANGUAGE`), `bearing.as = 'slump'` holds one of the person's own.
   */
  get bearing(): Bearing {
    return (this.carriage ??= new Bearing(this.object, this.seed ?? this.object.id));
  }

  /**
   * Wear an expression whatever plays (`null`: the clip's own again), as `expression.face` does, and say in the same
   * breath whether the body goes with it: `body: true` and it takes up the bearing and the motions of that
   * expression (a bowed head with `ashamed`, a start with `startled`), a number for more or less of them, and
   * left out the body stays as it was told last. `over`: the seconds the face takes to come (`expression.wear`, which
   * also wears two at once).
   */
  express(face: FaceName | null, opts: { amount?: number; body?: boolean | number; over?: number } = {}): void {
    const e = this.expression;
    e.wear(face ? [{ face, amount: opts.amount }] : [], opts.over);
    if (opts.body === undefined) return;
    this.bearing.follow = !!opts.body;
    this.bearing.much = typeof opts.body === 'number' ? opts.body : 1;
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
    const prop = this.known(object);
    if (prop && opts.fingers === undefined && !opts.grip) opts = { ...opts, fingers: prop.fingers };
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
    const h: Held = (this.held[hand] = { object, fingers, grip, girth, fist, at: new Vector3(), turn: new Quaternion(), into: null, free: free ? { at: new Vector3(), turn: new Quaternion() } : null, from, hangs: !grip && (opts.hangs ?? !!prop?.hangs) });
    if (was) {
      node.updateWorldMatrix(true, false);
      h.into = { t: 0, len: opts.ease!, at: new Vector3(), turn: new Quaternion() };
      was.premultiply(new Matrix4().copy(node.matrixWorld).invert()).decompose(h.into.at, h.into.turn, new Vector3());
    }
    this.lay(hand);
    this.settleHands();
    return this;
  }

  /** How a hand takes a thing of the library's where nothing else is said; null for one that is not (or is not known here). */
  protected known(_object: Object3D): { fingers: HoldOptions['fingers']; hangs: boolean } | null {
    return null;
  }

  /** Whether a hand can take anything: a hand that is not there takes nothing, a false hand or a hook does as a hand does. */
  canHold(hand: Hand): boolean {
    return this.missing?.hand !== hand || !!this.parts.falsehand;
  }

  /** A held thing where its hand has it: at the grip point, or as its grasp says; on its way there, as far as it has got. */
  protected lay(hand: Hand): void {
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

  /** A hand lets go of what it has, to have something else or nothing: a thing the outfit keeps goes back to its place. */
  putAway(hand: Hand): void {
    const h = this.held[hand];
    if (!h) return;
    const o = h.object;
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

  /** The thing the outfit keeps at a carry point, as an object of its own: null where it keeps none, or where the build was made with it drawn on the figure. */
  thing(id: CarryId): Object3D | null {
    return this.things.get(id) ?? null;
  }
  /** Every thing of the outfit's that is an object of its own. */
  thingsOut(): Object3D[] {
    return [...this.things.values()];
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

  protected settleHands(): void {
    const aid = this.aidGrip && !this.held[this.aidGrip.hand] ? this.aidGrip : null;
    for (const hand of ['L', 'R'] as const) {
      const h = this.held[hand], l = this.loose[hand];
      if (h) (h.into || h.hangs || (h.grip && this.firmly[hand])) && this.lay(hand), h.fingers?.apply(h.into ? smoothstep(0, 1, h.into.t / h.into.len) : 1);
      else if (l) l.fingers.apply(smoothstep(0, 1, l.w));
      else if (aid?.hand === hand) aid.apply();
    }
    this.settleWorn();
    for (const hand of ['L', 'R'] as const) this.held[hand]?.object.userData.strung && this.draw(hand);
  }

  /** What else hangs on the body and goes by what the bones have just done. */
  protected settleWorn(): void {}

  /** A thing in a hand that is drawn by the other (`PropDef.draws`: a bow): its string as far back as that hand is while an arrow is on it, and straight when none is. */
  protected draw(hand: 'L' | 'R'): void {
    const object = this.held[hand]!.object, s = object.userData.strung as { on: boolean; reach: number; nock: [number, number, number]; with: string[] };
    const far = s.on ? clamp((object.worldToLocal(this.grips[hand === 'L' ? 'R' : 'L'].getWorldPosition(_draw)).z - s.nock[2]) / s.reach, 0, 1.2) : 0;
    for (const mesh of object.children as Mesh[]) {
      if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[0] = far;
      if (s.with.includes(mesh.userData.channel)) mesh.visible = s.on;
    }
  }

  /** The hand a walking aid is in closes on its handle, while it holds nothing else. */
  protected gripAid(hand: Hand | null): void {
    if (hand === (this.aidGrip?.hand ?? null)) return this.aidGrip?.refresh();
    this.aidGrip?.release();
    this.aidGrip = hand ? new HandGrip(this.object, hand) : null;
    this.settleHands();
  }

  // ---- what is shown ---------------------------------------------------------------

  protected placeBones(): void {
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
  protected fit(body: BodyParams): boolean {
    const real = naturalOf(this.style.shape), key = JSON.stringify(body) + real;
    if (key === this.rigKey) return false;
    this.rigKey = key;
    this.rig = buildRig(body, real);
    const { joints, K } = this.rig;
    this.placeBones(); // (a running clip that is baked again for it takes over again)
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
    return true;
  }

  /** Put a game build in the scene in place of the one before: one just made, or one of another level that was at hand, with its meshes if it was shown before. */
  protected show(next: Parked, rev = this.rev): void {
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
    this.layPatched();
    this.live?.refresh();
  }

  /** The wounds and bandages it has, and their meshes. */
  protected patches: Patch[] = [];
  protected patched: SkinnedMesh[] = [];

  /**
   * Put these wounds and bandages on it, in place of those it had (none: it is whole again). Nothing else of it is made
   * again: a few milliseconds. They go with it as it moves, are laid anew when it is changed or shown at another level, and are its
   * own even where the build is shared. Gives back those that found no surface to lie on: a limb that is missing, a place no part of it reaches.
   */
  patch(patches: Patch[]): Patch[] {
    this.patches = patches.map((p) => ({ ...p }));
    const missed = this.layPatched();
    this.live?.refresh();
    return missed.map((i) => this.patches[i]);
  }

  protected dropPatched(): void {
    for (const m of this.patched) {
      this.object.remove(m);
      m.geometry.dispose();
      if (!m.userData.lent) (m.material as MeshStandardMaterial).dispose();
    }
    this.patched = [];
  }
  protected layPatched(): number[] {
    this.dropPatched();
    if (!this.patches.length) return [];
    const K = this.rig.K, joints = BONE_NAMES.flatMap((b) => this.rig.joints[b].toArray().map((x) => x * K));
    const add = (a: GameArrays | null, material: MeshStandardMaterial, lent: boolean, on?: SkinnedMesh) => {
      if (!a) return;
      const mesh = new SkinnedMesh(geometryOf(a, K), material);
      mesh.name = 'patch';
      mesh.receiveShadow = true;
      if (lent) mesh.userData.lent = true;
      // (the pen has it as one with what it lies on)
      mesh.userData.ink = on?.userData.ink ?? on?.uuid;
      mesh.bind(this.skeleton, new Matrix4());
      this.object.add(mesh);
      this.patched.push(mesh);
    };
    const d = this.data;
    if (d) {
      const on = (['game_opaque', 'game_face'] as const).filter((key) => this.meshes.has(key));
      const own = on.map((key) => (key === 'game_face' ? d.face! : d.opaque));
      const ground: Ground = { K, faceted: d.faceted, white: d.white, tone: d.tone, joints, lod: gameSettings(d.source?.game ?? {}, this.detail, this.faceted).lod, meshes: own, bare: own.map((a) => bareOf(a, d.skin)) };
      const { meshes, missed } = layPatches(ground, this.patches);
      // (WebGL has what is `flat` from the last corner of a triangle: `facetMeshes`)
      meshes.forEach((a, i) => add(a && d.faceted ? { ...a, index: a.index.map((_, k) => a.index[k % 3 < 2 ? k + 1 : k - 2]) } : a, this.meshes.get(on[i])!.material as MeshStandardMaterial, true, this.meshes.get(on[i])));
      return missed;
    }
    // of the full build, a mesh for each colour channel, what is soaked has the cloth's colour and not its weave
    const all = [...this.meshes].filter(([, m]) => !(m.material as MeshStandardMaterial).transparent && m.geometry.index);
    const skins = ['body_skin', 'body_head', 'body_ear'], flesh = this.meshes.get('body_skin') ?? this.meshes.get('body_ear');
    const ground: Ground = { K, joints, lod: 0, tone: flesh && ((flesh.material as MeshStandardMaterial).color.toArray() as [number, number, number]), meshes: all.map(([, m]) => {
      const g = m.geometry, n = g.getAttribute('position').count, tint = (m.material as MeshStandardMaterial).color, col = (m.material as MeshStandardMaterial).vertexColors ? g.getAttribute('color') : null, color = new Uint16Array(n * 3);
      for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) color[v * 3 + k] = Math.min(65535, Math.round((col ? col.getComponent(v, k) : 1) * tint.toArray()[k] * 65535));
      const shapes = (g.morphAttributes.position ?? []) as BufferAttribute[];
      return { position: g.getAttribute('position').array as Float32Array, normal: g.getAttribute('normal').array as Float32Array, uv: null, inkId: new Uint8Array(n), color, skinIndex: g.getAttribute('skinIndex').array as Uint8Array, skinWeight: g.getAttribute('skinWeight').array as Uint8Array, index: g.index!.array as Uint32Array, shapes: shapes.length ? Object.fromEntries(shapes.map((s) => [s.name, s.array as Float32Array])) : null, turns: null, tints: null };
    }), bare: all.map(([key, m]) => new Uint8Array(m.geometry.getAttribute('position').count).fill(skins.includes(key) ? 1 : 0)) };
    const { meshes, missed } = layPatches(ground, this.patches), how = surfaceKind(this.style.surface);
    meshes.forEach((a, i) => {
      const m = new MeshStandardMaterial({ name: 'flexoid_patch', vertexColors: true, roughness: 0.85, metalness: 0 });
      if (how === 'painted' || how === 'flat') celled(m, how);
      add(a, m, false, all[i][1]);
    });
    return missed;
  }

  /** The builds of the other levels are of the character as it was: gone, and every build asked for before this is stale. */
  protected forget(): void {
    this.rev++;
    for (const p of this.parked.values()) this.discard(p);
    this.parked.clear();
  }

  protected discard(p: Parked): void {
    for (const mesh of p.meshes?.values() ?? []) this.disposeMesh(mesh);
    for (const t of p.baked?.values() ?? []) if (handBack(t.geometry)) t.geometry.dispose();
  }

  protected drop(key: string): void {
    const mesh = this.meshes.get(key);
    if (!mesh) return;
    this.object.remove(mesh);
    this.disposeMesh(mesh);
    this.meshes.delete(key);
  }

  /** What the outfit puts before the eyes (metres), to the millimetre. True if that is something else than before. */
  protected setEyes(before: [number, number]): boolean {
    const eyes = before.map((v) => Math.round(v * 1000)) as [number, number];
    if (eyes.join() === this.eyes.join()) return false;
    this.eyes = eyes;
    return true;
  }
  /**
   * How far what the character wears stands before its left and its right eye, in metres from the front of the eye:
   * the lens and frame of its spectacles, the cup of a goggle, a visor; 0 for a bare eye. What a clip brings to the
   * eye stops there (`CLIP_INFO[name].toEye`: the eyepiece of `Spyglass`).
   */
  get beforeEye(): [number, number] {
    return [this.eyes[0] / 1000, this.eyes[1] / 1000];
  }

  /** Put the carry points the outfit gives on their bones, as nodes named like the place, and take away those it gives no more. Gives back those that are there now. */
  protected setCarry(list: KeptData[]): KeptData[] {
    const { joints, K } = this.rig;
    const seen = new Set<CarryId>();
    const used: KeptData[] = [];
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
      used.push(k);
    }
    for (const id of Object.keys(this.carry) as CarryId[]) {
      if (seen.has(id)) continue;
      this.carry[id]!.node.removeFromParent();
      delete this.carry[id];
    }
    return used;
  }

  /** The things that are out as objects follow the outfit: made again when their part was (`fresh`; null: all of them), recoloured, and gone with a part that keeps no such thing. */
  protected refreshThings(fresh: Set<SlotId> | null): void {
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

  /** The thing kept at a carry point as an object, as the bake of the build shown made it: one mesh on the figure's atlas, in a material like its own. False if it made none. */
  protected makeThing(id: CarryId, g: Group): boolean {
    this.scrap(g, true);
    const at = this.carry[id]!;
    if (this.otherWay(id, at.slot)) g.userData.mirrored = true;
    else delete g.userData.mirrored;
    const baked = this.baked.get(id);
    if (baked) {
      const mesh = new Mesh(baked.geometry, baked.material);
      mesh.name = `thing_${at.holds}`;
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
      return true;
    }
    return false;
  }
  /** Give the things the colours their parts have now: what a bake made has them. */
  protected tintThings(): void {}

  /**
   * A thing made for the hand of its side (`SLEEVED`: a slate lies on that hand with the fingers under its far half),
   * kept by a part worn the other way round: it is the other way round itself, as a prop made for the other hand is.
   */
  protected otherWay(id: CarryId, slot: SlotId): boolean {
    const sel = this.parts[slot];
    return !!sel && SLEEVED.includes(this.carry[id]?.holds ?? '') && (sel.mirror ?? this.leftHanded);
  }

  /** Dispose of a thing's meshes, and unless `keep`, take it from wherever it is. */
  protected scrap(g: Group, keep = false): void {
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

  /** Put a geometry in the scene under a name, in place of the mesh that had it before. */
  protected place(key: string, geometry: BufferGeometry, material: MeshStandardMaterial): void {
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
    given.set(mesh, { geometry, material });
    cullFigure(mesh);
    shadowSort(mesh);
  }

  protected disposeMesh(mesh: SkinnedMesh): void {
    const { geometry, material: m } = given.get(mesh)!;
    // (what was put in their place by hand goes with the figure)
    if (mesh.geometry !== geometry) mesh.geometry.dispose();
    if (mesh.material !== m) for (const own of [mesh.material].flat()) own.dispose();
    // (what others still show stays)
    if (!handBack(geometry)) return;
    geometry.dispose();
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
    this.mixer.stopAllAction();
    this.dropPatched();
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
