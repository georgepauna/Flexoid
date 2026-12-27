import { Bone, Object3D, Quaternion, Vector3 } from 'three';
import { clamp, DEG, smoothstep as ss } from './core/math';
import { clampNeck, clampShoulder, clampSpine, limiting } from './anim/limits';
import { clipsOwn, turnBone } from './world/legs';
import type { Expression, FaceName } from './expression';

/**
 * Body language: how a body carries what its face says. A *bearing* is a posture of the trunk, the shoulders and the
 * head laid over whatever clip plays (a slump, a head on one side, a chest drawn up), with the small motions a
 * feeling has (a tremble, the shake of a laugh, a sigh as it comes on). `BODY_LANGUAGE` says which goes with each
 * expression, so a game that asks for a face can have the body with it, or not: it is off until asked for
 * (`flexoid.express('ashamed', { body: true })`, or `flexoid.bearing.follow = true` once).
 *
 * It is not a clip and takes nothing from one: the legs, the arms and the hands go on as the clip has them, and the
 * arms hang as they hung when the shoulders come up. Like the face, it is worn on one side: a head goes to the
 * face's own side (`Expression.side`).
 */

/** What a posture is made of, degrees, each over what the clip has. */
export const POSTURE = ['nod', 'turn', 'tilt', 'lean', 'twist', 'sway', 'shrug', 'hunch'] as const;
/**
 * `nod` the head down (up if less than 0), `turn` it to its own side, `tilt` it ear to that shoulder; `lean` the
 * chest forward (back if less), `twist` it to that side, `sway` it over to that side; `shrug` the shoulders up
 * (dropped if less), `hunch` them forward (drawn back if less). The head is counted from the chest: a chest that
 * leans takes it along.
 */
export type Posture = Partial<Record<(typeof POSTURE)[number], number>>;

export const BEARINGS = {
  /** As the clip has it. */
  easy: {},
  /** The chest open, the chin a little up: glad of it. */
  open: { lean: -2, hunch: -4, nod: -3 },
  /** Drawn up to full height: proud, defiant, above it. */
  tall: { lean: -6, hunch: -7, nod: -7 },
  /** The face lifted: to the sky, to a laugh, to something greater. */
  lifted: { nod: -14, lean: -4, hunch: -3 },
  /** Leaning in to someone. */
  forward: { lean: 10, nod: -7 },
  /** Leaning in to something small or far off. */
  peering: { lean: 14, nod: -8, hunch: 5, tilt: 3 },
  /** The head on one side. */
  cocked: { tilt: 10, turn: 4, nod: -1 },
  /** The head turned off: somewhere else, or not wishing to be asked. */
  aside: { turn: 15, nod: 4, tilt: 2 },
  /** The head turned off to the other side and the eyes left behind (`GLANCES` sends them to the face's own): a sidelong look. */
  askance: { turn: -17, tilt: 4, nod: 3, lean: -2 },
  /** Drawn back from it, the chin in. */
  back: { lean: -8, nod: 6, hunch: -2 },
  /** Thrown back and half turned from it, the shoulders up. */
  recoil: { lean: -13, nod: 6, shrug: 9, turn: 7, twist: 6 },
  /** The head down. */
  bowed: { nod: 18, lean: 4, hunch: 4 },
  /** All of it let down: the back round, the head hanging. */
  slump: { lean: 13, nod: 15, hunch: 9, shrug: -3 },
  /** Let go a little: what a breath out leaves. */
  sag: { lean: 4, nod: 7, hunch: 5, shrug: -3 },
  /** Drawn in small, the shoulders up about the neck. */
  hunched: { shrug: 12, hunch: 9, nod: 7, lean: 6 },
  /** Set: the shoulders square, the chin down. */
  squared: { hunch: -5, lean: 1, nod: 4 },
  /** Bearing down on someone, looking from under the brows. */
  looming: { lean: 12, nod: 6, hunch: -3, shrug: 5 },
  /** The shoulders up and the head over: who can say. */
  shrugged: { shrug: 14, tilt: 8, nod: -2 },
  /** The head ducked and turned into a shoulder. */
  tucked: { nod: 10, turn: 9, tilt: 6, shrug: 5 },
  /** Turned from them, shoulder first. */
  away: { turn: 24, nod: 6, twist: 9, tilt: -3 },
} satisfies Record<string, Posture>;
export type BearingName = keyof typeof BEARINGS;
export const BEARING_NAMES = Object.keys(BEARINGS) as BearingName[];

/** A motion that goes on for as long as the feeling does. */
export type Motion = 'tremble' | 'shiver' | 'chuckle' | 'laugh' | 'sob' | 'pant' | 'reel';
/** A motion made once, as the feeling comes on: a breath let out, a start, a small nod, a toss of the head. */
export type Onset = 'sigh' | 'start' | 'nod' | 'huff';
/** What the body does with an expression. */
export interface BodyLanguage {
  as: BearingName;
  /** How much of the bearing and of the motions, 0 to 1 (default 1). */
  much?: number;
  move?: Motion;
  onset?: Onset;
}

const B = (as: BearingName, much = 1, move?: Motion, onset?: Onset): BodyLanguage => ({ as, much, ...(move && { move }), ...(onset && { onset }) });
/** The body language of every expression (`EXPRESSIONS`): the type checker insists that each has its row. */
export const BODY_LANGUAGE: Record<FaceName, BodyLanguage> = {
  neutral: B('easy'),
  // at ease
  calm: B('easy'), content: B('open', 0.5), smile: B('open', 0.6), warm: B('forward', 0.5), fond: B('cocked', 0.6), tender: B('cocked', 0.7),
  kind: B('forward', 0.5), grateful: B('bowed', 0.4, undefined, 'nod'), polite: B('open', 0.3, undefined, 'nod'), greet: B('open', 1, undefined, 'nod'),
  grin: B('open', 0.8), chuckle: B('open', 0.7, 'chuckle'), laugh: B('lifted', 0.8, 'laugh'), cheer: B('lifted'), delight: B('lifted', 0.6),
  glee: B('open', 1, 'chuckle'), eager: B('forward'), relish: B('peering', 0.7), hopeful: B('forward', 0.6), relieved: B('sag', 0.8, undefined, 'sigh'),
  flattered: B('tucked', 0.5), dreamy: B('lifted', 0.5), proud: B('tall', 0.8), triumph: B('tall'), smug: B('tall', 0.6),
  // with a twist
  smirk: B('cocked', 0.5), amused: B('cocked', 0.5), wry: B('cocked', 0.6), rueful: B('shrugged', 0.5), dry: B('back', 0.4), deadpan: B('easy'),
  stifle: B('tucked', 0.5, 'chuckle'), sly: B('askance', 0.7), tease: B('cocked', 0.8), wink: B('cocked', 0.7, undefined, 'nod'),
  // a mind at work
  listen: B('cocked', 0.5), intent: B('forward', 0.7), interest: B('forward', 0.6), curious: B('cocked', 0.8), intrigued: B('cocked', 0.7),
  thinking: B('aside', 0.6), ponder: B('bowed', 0.4), consider: B('cocked', 0.6), puzzled: B('cocked'), confused: B('cocked', 0.9), doubt: B('back', 0.7),
  skeptic: B('askance', 0.8), recall: B('lifted', 0.35), realise: B('tall', 0.5, undefined, 'start'), reading: B('bowed', 0.6), peer: B('peering'),
  rote: B('easy'), blank: B('easy'),
  // on guard
  wary: B('back', 0.8), guarded: B('squared', 0.6), suspicious: B('askance'), evasive: B('aside'), uneasy: B('hunched', 0.4),
  nervous: B('hunched', 0.6, 'tremble'), hesitant: B('tucked', 0.5), caught: B('back', 0.5, undefined, 'start'), sheepish: B('tucked', 0.9), shy: B('tucked'),
  abashed: B('bowed', 0.7), sorry: B('bowed', 0.5), guilty: B('bowed', 0.8), ashamed: B('bowed'), hush: B('forward', 0.8),
  // low
  sad: B('slump', 0.6), wistful: B('aside', 0.5), letdown: B('sag', 0.8, undefined, 'sigh'), hurt: B('away', 0.5), troubled: B('bowed', 0.5),
  worried: B('hunched', 0.3), concern: B('forward', 0.8), pity: B('cocked', 0.6), plead: B('forward'), lost: B('hunched', 0.4), grief: B('bowed'),
  brave: B('squared', 0.4), tearful: B('bowed', 0.7, 'sob'), cry: B('slump', 0.8, 'sob'), sob: B('slump', 1, 'sob'), despair: B('slump'),
  dread: B('recoil', 0.4), resigned: B('sag', 1, undefined, 'sigh'), tired: B('sag', 0.8), weary: B('slump', 0.8, undefined, 'sigh'), numb: B('sag', 0.5),
  bored: B('sag', 0.6), pout: B('tucked', 0.5), sulk: B('away'),
  // eyes shut
  asleep: B('slump', 0.7), peace: B('lifted', 0.3), out: B('slump'), yawn: B('lifted', 0.7), savour: B('lifted', 0.4),
  // set and hot
  firm: B('squared', 0.8, undefined, 'nod'), resolve: B('squared'), stern: B('squared', 0.8), focus: B('forward', 0.5), grim: B('squared', 0.7),
  warn: B('forward', 0.7), reproach: B('squared', 0.5), blame: B('looming', 0.6), defiant: B('tall'), stubborn: B('squared'),
  miffed: B('tall', 0.6, undefined, 'huff'), indignant: B('tall', 1, undefined, 'huff'), impatient: B('cocked', 0.5, undefined, 'huff'),
  fedup: B('lifted', 0.5, undefined, 'sigh'), annoyed: B('squared', 0.6), bitter: B('away', 0.5), contempt: B('tall', 0.7), scorn: B('tall', 0.8),
  disgust: B('back'), appalled: B('recoil', 0.7), glare: B('looming', 0.7), menace: B('looming'), seethe: B('looming', 0.6, 'tremble'),
  angry: B('looming', 0.8), snarl: B('looming'), rage: B('looming', 1, 'tremble'), command: B('forward', 0.6), shout: B('looming', 0.8),
  // taken aback
  oh: B('back', 0.3), surprise: B('back', 0.7, undefined, 'start'), startled: B('recoil', 0.8, undefined, 'start'), amazed: B('open'),
  ravenous: B('looming', 0.4),
  wonder: B('lifted', 0.5), awe: B('lifted', 0.9), disbelief: B('back', 0.6), stunned: B('easy'), shock: B('recoil', 0.8, undefined, 'start'),
  alarm: B('tall', 0.6, undefined, 'start'), urgent: B('forward'), steady: B('squared', 0.6, 'tremble'), fear: B('recoil', 0.8, 'tremble'),
  panic: B('hunched', 0.8, 'tremble'), horror: B('recoil'), terror: B('recoil', 1, 'tremble'),
  // the body
  effort: B('looming', 0.5), strain: B('looming', 0.8, 'tremble'), grit: B('squared', 0.8), puff: B('sag', 0.5, 'pant'), breath: B('sag', 0.4, 'pant'),
  sigh: B('sag', 0.8, undefined, 'sigh'), cold: B('hunched', 1, 'shiver'), sleepy: B('sag', 0.8), dizzy: B('sag', 0.5, 'reel'), ill: B('slump', 0.6),
  sick: B('bowed', 0.6), sour: B('back', 0.6),
  // struck
  wince: B('hunched', 0.7), pain: B('hunched', 0.8), dazed: B('sag', 0.6, 'reel'),
  // the mouth
  whistle: B('easy'), ooh: B('forward', 0.4), kiss: B('forward', 0.6), sip: B('bowed', 0.3), chew: B('easy'), bite: B('forward', 0.3),
  sing: B('lifted', 0.5), call: B('lifted', 0.7),
};

const N = POSTURE.length, [NOD, TURN, TILT, LEAN, TWIST, SWAY, SHRUG, HUNCH] = [0, 1, 2, 3, 4, 5, 6, 7];
// a shake that does not repeat to the eye
const wob = (t: number, hz: number, ph: number) => 0.6 * Math.sin(6.2832 * hz * t + ph) + 0.4 * Math.sin(6.2832 * hz * 1.73 * t + 2.3 * ph);
const bump = (t: number, len: number) => (t <= 0 || t >= len ? 0 : Math.pow(Math.sin((Math.PI * t) / len), 2));

/** What a motion adds at a time, degrees. */
function moving(kind: Motion, t: number, w: number, o: Float32Array): void {
  if (kind === 'tremble' || kind === 'shiver') {
    const k = kind === 'shiver' ? 1.5 : 1;
    o[NOD] += 0.9 * k * w * wob(t, 9.2, 0);
    o[TILT] += 0.7 * k * w * wob(t, 10.4, 1);
    o[SHRUG] += 0.8 * k * w * wob(t, 8.3, 2);
    // (the cold comes in waves: the shoulders clench and let go)
    if (kind === 'shiver') o[SHRUG] += 2 * w * (0.5 + 0.5 * Math.sin(2.2 * t));
  } else if (kind === 'laugh' || kind === 'chuckle') {
    // in bursts: the head goes back with each and the chest shakes
    const k = kind === 'laugh' ? 1 : 0.45, round = kind === 'laugh' ? 2.2 : 1.6, u = (t % round) / round;
    const e = u < 0.7 ? Math.sin((Math.PI * u) / 0.7) : 0, bob = Math.sin(6.2832 * 5 * t);
    o[LEAN] += k * w * e * (-3 + 1.6 * bob);
    o[NOD] += k * w * e * (-4 + 2.2 * bob);
    o[SHRUG] += 2.5 * k * w * e * Math.max(0, bob);
  } else if (kind === 'sob') {
    // a breath caught, and let down
    const u = (t % 1.3) / 1.3, held = u < 0.25 ? Math.sin((Math.PI * u) / 0.25) : 0, down = u < 0.25 ? 0 : Math.sin((Math.PI * (u - 0.25)) / 0.75);
    o[LEAN] += w * (-2.5 * held + 1.5 * down);
    o[SHRUG] += w * (4 * held + 0.5 * wob(t, 7, 1));
    o[NOD] += w * (-2 * held + 2 * down);
  } else if (kind === 'pant') {
    const s = Math.sin(6.2832 * 1.3 * t);
    o[LEAN] -= 1.5 * w * s;
    o[SHRUG] += 1.8 * w * Math.max(0, s);
    o[NOD] += 0.8 * w * s;
  } else {
    // reeling: the head and the trunk go round slowly, never the same way twice
    o[SWAY] += 3 * w * Math.sin(1.1 * t);
    o[LEAN] += 2 * w * Math.sin(0.8 * t + 1);
    o[TILT] += 3 * w * Math.sin(0.9 * t + 2);
    o[NOD] += 2 * w * Math.sin(0.7 * t + 3);
  }
}
/** What a motion made once adds, so long after it began. */
function onsetting(kind: Onset, t: number, w: number, o: Float32Array): void {
  if (kind === 'sigh') {
    // a breath taken: the shoulders up; and let out: down past where they were
    const up = ss(0, 0.7, t) * (1 - ss(0.8, 1.5, t)), down = ss(0.8, 1.4, t) * (1 - ss(1.5, 2.6, t));
    o[SHRUG] += w * (5 * up - 2 * down);
    o[LEAN] += w * (-3 * up + 2 * down);
    o[NOD] += w * (-2 * up + 3 * down);
  } else if (kind === 'start') {
    const b = t < 0.07 ? Math.max(0, t) / 0.07 : Math.exp(-(t - 0.07) / 0.16);
    o[LEAN] -= 6 * w * b;
    o[SHRUG] += 7 * w * b;
    o[NOD] -= 3 * w * b;
  } else if (kind === 'nod') o[NOD] += 9 * w * bump(t, 0.65);
  else {
    const b = bump(t, 0.6);
    o[LEAN] -= 3 * w * b;
    o[NOD] -= 6 * w * b;
    o[SHRUG] += 3 * w * b;
  }
}
/** How long a knock is seen, seconds. */
const JOLT = 0.7;
/** What a knock adds, so long after it. The head is counted from the chest: it is late by a twentieth of a second, and overshoots. */
function jolted(t: number, from: number, much: number, s: number, o: Float32Array): void {
  const hit = (t: number): number => (t <= 0 ? 0 : (t < 0.045 ? t / 0.045 : Math.exp((0.045 - t) / 0.13)) * (1 - ss(0.4, JOLT - 0.05, t)));
  const ahead = much * Math.cos(from), left = much * Math.sin(from), chest = hit(t), head = 6 * chest - 13 * hit(t - 0.05);
  o[LEAN] -= 9 * ahead * chest;
  o[SWAY] -= s * 9 * left * chest;
  // (one that does not come square to it takes the nearer shoulder along)
  o[TWIST] += s * 8 * much * Math.sin(2 * from) * chest;
  o[NOD] += ahead * head;
  o[TILT] += s * left * head;
}
/** How long a motion made once takes, seconds. */
export const ONSET_LENGTH: Record<Onset, number> = { sigh: 2.6, start: 0.9, nod: 0.65, huff: 0.6 };

const TRUNK = ['Spine', 'Chest', 'Neck', 'Head', 'LeftShoulder', 'RightShoulder', 'LeftUpperArm', 'RightUpperArm'] as const;
// what the clip had made of a bone and what was made of it here: as in `world/legs`, and apart from it, so that
// what is laid on a bone there (a head turned to someone) sits on top of this and comes off by itself
const mine = new WeakMap<Bone, { clip: Quaternion; ours: Quaternion }>();
const back = (bone: Bone): void => {
  clipsOwn(bone);
  const k = mine.get(bone);
  if (k && bone.quaternion.equals(k.ours)) bone.quaternion.copy(k.clip);
};
const X = new Vector3(), Y = new Vector3(), Z = new Vector3(), F = new Vector3(), q = new Quaternion(), r = new Quaternion(), hung = new Quaternion(), s1 = new Quaternion(), s2 = new Quaternion();
const was = TRUNK.map(() => new Quaternion());
const GOES = ['Hips', 'LeftUpperLeg', 'RightUpperLeg'] as const;
const wasGoing = GOES.map(() => new Quaternion());
const made = (bone: Bone, clip: Quaternion): void => {
  const k = mine.get(bone) ?? { clip: new Quaternion(), ours: new Quaternion() };
  k.clip.copy(clip);
  k.ours.copy(bone.quaternion);
  mine.set(bone, k);
};
// a turn in the body's own frame: so far about its up (to the left), so far over to its left, so far down in front
const turned = (yaw: number, aside: number, down: number): Quaternion => q.setFromAxisAngle(Y, yaw * DEG).multiply(r.setFromAxisAngle(Z, -aside * DEG)).multiply(r.setFromAxisAngle(X, down * DEG));
/** Two bones that make one joint, both turned here: brought back into what the joint does. */
function held(a: Bone, b: Bone, hold: (a: Quaternion, b: Quaternion) => boolean): void {
  if (!limiting.on || !hold(s1.copy(a.quaternion), s2.copy(b.quaternion))) return;
  a.quaternion.copy(s1);
  b.quaternion.copy(s2);
  a.updateWorldMatrix(false, true);
}

/**
 * The body language of one character: a Flexoid (`flexoid.bearing`), or a file exported with its skeleton and
 * loaded back (`new Bearing(gltf.scene)`). Call `update(dt, expression)` once a frame, after the animation and
 * before anything that goes by where the hands are.
 */
export class Bearing {
  /** A bearing of the person's own, held whatever the face does: one who is always a little bowed. Or null. */
  as: BearingName | null = null;
  /** How much of `as`, 0 to 1. */
  amount = 1;
  /** Take up what goes with the expression the face is told to wear (`Expression.face`, by `BODY_LANGUAGE`), as much as there is of it. */
  follow = false;
  /** How much of what is followed, 0 to 1 and beyond: a small person's body says less, a loud one's more. */
  much = 1;
  /** The small motions too (a tremble, a laugh, a sigh). Off, the posture alone. */
  moving = true;
  /** The side a head goes to: set from the expression where one is given to `update`. */
  side: 'L' | 'R' = 'L';
  /** What its own going asks of the trunk, degrees: forward to speed up and back to slow down (`ahead`), into a turn (`aside`, to its left). `Locomotion` sets it. */
  readonly pull = { ahead: 0, aside: 0 };
  /**
   * How far the legs go another way than the clip has them, degrees to the left: half of it in the hips, half in the hip joints, and
   * the back turned that much less. `Locomotion` sets it, for a way it has no gait for.
   */
  steer = 0;
  /**
   * How far the trunk is brought round to face where the figure does, over hips that a gait has turned, 0 to 1. A gesture that strikes or
   * aims ahead sets it (`ClipInfo.squares`).
   */
  square = 0;
  /** Off, nothing is laid on the body and what was is taken off. */
  on = true;
  /** The posture as it is on the body now, degrees. */
  readonly shown: Record<(typeof POSTURE)[number], number> = Object.fromEntries(POSTURE.map((n) => [n, 0])) as Record<(typeof POSTURE)[number], number>;

  private bones: Bone[] | null = null;
  private legs: Bone[] | null = null;
  private steered = false;
  private at = new Float32Array(N);
  private vel = new Float32Array(N);
  private goal = new Float32Array(N);
  private out = new Float32Array(N);
  private t = 0;
  private of: FaceName | null = null;
  private since = 0;
  private move: { kind: Motion | null; w: number } = { kind: null, w: 0 };
  private laid = false;
  private jolts: { t: number; from: number; much: number }[] = [];

  constructor(private root: Object3D, seed = 0) {
    // (two who tremble do not tremble together)
    this.t = (seed % 97) * 0.37;
    this.refresh();
  }

  /** Find the bones again: after the character was rebuilt, or the loaded tree changed. */
  refresh(): void {
    const found: Partial<Record<string, Bone>> = {}, names: readonly string[] = [...TRUNK, ...GOES];
    this.root.traverse((o) => {
      if ((o as Bone).isBone && names.includes(o.name)) found[o.name] ??= o as Bone;
    });
    this.legs = GOES.every((n) => found[n]) ? GOES.map((n) => found[n]!) : null;
    this.steered = false;
    this.bones = TRUNK.every((n) => found[n]) ? TRUNK.map((n) => found[n]!) : null;
    this.laid = false;
  }

  /** Be at once where `update` would come to in time, with no motion on it: for a still picture. */
  settle(face?: Expression | null): void {
    this.update(0, face, true);
  }

  /**
   * A knock that whatever plays goes on under: the chest gives way, the head stays behind and is thrown after it, and in half a second
   * both are back. `from`: the side it came from, degrees to the left of where the body faces (0 from in front, 180 from behind);
   * `much`: 0.5 for a tap, 1 for a hard one. Several add up.
   */
  jolt(from = 0, much = 1): void {
    if (!(Number.isFinite(from) && Number.isFinite(much))) throw new Error('a jolt comes from a side, in degrees, and is so hard');
    if (this.jolts.length === 4) this.jolts.shift();
    this.jolts.push({ t: 0, from: from * DEG, much });
  }

  update(dt: number, face?: Expression | null, now = false): void {
    if (!this.bones) return;
    if (face) this.side = face.side;
    const name = this.on && this.follow && face?.face ? face.face : null, row = name ? BODY_LANGUAGE[name] : null;
    const w = row ? clamp(face!.amount, 0, 1) * (row.much ?? 1) * this.much : 0;
    if (name !== this.of) (this.of = name), (this.since = 0);
    else this.since += dt;
    this.t += dt;
    const own: Posture = this.on && this.as ? BEARINGS[this.as] : {}, lent: Posture = row ? BEARINGS[row.as] : {};
    const { ahead, aside } = this.pull, on = this.on ? 1 : 0, s = this.side === 'R' ? -1 : 1;
    let any = Math.abs(this.steer) * on + this.square;
    for (let k = 0; k < N; k++) {
      // (the head stays level over a trunk that leans to go)
      const going = k === LEAN ? ahead : k === NOD ? -0.7 * ahead : k === SWAY ? s * aside : k === TILT ? -0.6 * s * aside : 0;
      this.goal[k] = (own[POSTURE[k]] ?? 0) * this.amount + (lent[POSTURE[k]] ?? 0) * w + going * on;
      if (now) (this.at[k] = this.goal[k]), (this.vel[k] = 0);
      any += Math.abs(this.goal[k]) + Math.abs(this.at[k]) + Math.abs(this.vel[k]);
    }
    // a body comes to a posture as a weight on a spring does: after the face, and settling rather than stopping
    for (let left = now ? 0 : Math.min(dt, 0.25); left > 1e-6; left -= 1 / 60) {
      const h = Math.min(left, 1 / 60);
      for (let k = 0; k < N; k++) {
        this.vel[k] += (64 * (this.goal[k] - this.at[k]) - 12.5 * this.vel[k]) * h;
        this.at[k] += this.vel[k] * h;
      }
    }
    this.out.set(this.at);
    const m = this.move, wish = this.moving && !now && row?.move ? w : 0;
    if (row?.move && wish) m.kind = row.move;
    m.w = now ? 0 : m.w + (wish - m.w) * (1 - Math.exp(-dt / 0.3));
    if (m.kind && m.w > 1e-3) moving(m.kind, this.t, m.w, this.out), (any += 1);
    else m.kind = wish ? m.kind : null;
    if (this.moving && !now && row?.onset && this.since < ONSET_LENGTH[row.onset]) onsetting(row.onset, this.since, w, this.out), (any += 1);
    for (const j of this.jolts) (j.t += dt), jolted(j.t, j.from, j.much, s, this.out), (any += 1);
    this.jolts = now ? [] : this.jolts.filter((j) => j.t < JOLT);
    POSTURE.forEach((n, k) => (this.shown[n] = this.out[k]));
    if (any < 1e-4) {
      // nothing asked and nothing left of it: the bones are the clip's again
      if (this.laid) for (const bone of this.bones) back(bone), mine.delete(bone);
      this.unsteer();
      this.laid = false;
      return;
    }
    this.lay(this.out);
  }

  private unsteer(): void {
    if (this.steered) for (const bone of this.legs!) back(bone), mine.delete(bone);
    this.steered = false;
  }
  private lay(p: Float32Array): void {
    const bones = this.bones!, [spine, chest, neck, head] = bones, e = this.root.matrixWorld.elements, s = this.side === 'R' ? -1 : 1;
    for (const bone of bones) back(bone);
    bones.forEach((bone, i) => was[i].copy(bone.quaternion));
    X.set(e[0], e[1], e[2]).normalize();
    Y.set(e[4], e[5], e[6]).normalize();
    Z.set(e[8], e[9], e[10]).normalize();
    // the legs another way than the clip has them, under a back that stays as it is
    const steer = this.on && this.legs ? this.steer : 0;
    if (steer) {
      const [hips, ...thighs] = this.legs!;
      for (const bone of this.legs!) back(bone);
      this.legs!.forEach((bone, i) => wasGoing[i].copy(bone.quaternion));
      turnBone(hips, q.setFromAxisAngle(Y, 0.5 * steer * DEG));
      turnBone(spine, q.setFromAxisAngle(Y, -0.5 * steer * DEG));
      for (const bone of thighs) turnBone(bone, q.setFromAxisAngle(Y, 0.5 * steer * DEG)), bone.updateWorldMatrix(false, true);
      this.legs!.forEach((bone, i) => made(bone, wasGoing[i]));
      this.steered = true;
    } else this.unsteer();
    // the trunk: the waist takes a little less of it than the chest
    spine.parent!.updateWorldMatrix(true, false);
    spine.updateWorldMatrix(false, true);
    if (this.square) {
      // (the way the hips face, but for what the back has made up for already, and as much of it taken out of the waist)
      const m = spine.parent!.matrixWorld.elements, f = F.set(m[8], m[9], m[10]), by = (0.5 * steer - Math.atan2(f.dot(X), f.dot(Z)) / DEG) * this.square;
      turnBone(spine, turned(0.5 * by, 0, 0));
      turnBone(chest, turned(0.5 * by, 0, 0));
    }
    turnBone(spine, turned(0.45 * s * p[TWIST], 0.45 * s * p[SWAY], 0.45 * p[LEAN]));
    turnBone(chest, turned(0.55 * s * p[TWIST], 0.55 * s * p[SWAY], 0.55 * p[LEAN]));
    held(spine, chest, clampSpine);
    // the shoulders: up and forward, each its own way round; the arm hangs on as it hung
    for (const right of [false, true]) {
      const collar = bones[right ? 5 : 4], upper = bones[right ? 7 : 6], side = right ? -1 : 1;
      if (!p[SHRUG] && !p[HUNCH]) continue;
      upper.getWorldQuaternion(hung);
      turnBone(collar, q.setFromAxisAngle(Z, side * p[SHRUG] * DEG).multiply(r.setFromAxisAngle(Y, -side * p[HUNCH] * DEG)));
      upper.quaternion.copy(collar.getWorldQuaternion(r).invert().multiply(hung));
      if (limiting.on && clampShoulder(right, s1.copy(collar.quaternion), s2.copy(upper.quaternion), 0)) collar.quaternion.copy(s1), upper.quaternion.copy(s2);
      collar.updateWorldMatrix(false, true);
    }
    // the head: the neck takes the smaller part
    turnBone(neck, turned(0.4 * s * p[TURN], 0.4 * s * p[TILT], 0.4 * p[NOD]));
    turnBone(head, turned(0.6 * s * p[TURN], 0.6 * s * p[TILT], 0.6 * p[NOD]));
    held(neck, head, clampNeck);
    bones.forEach((bone, i) => made(bone, was[i]));
    this.laid = true;
  }
}
