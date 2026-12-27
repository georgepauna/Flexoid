import { AnimationAction, AnimationMixer, Bone, Group, LoopOnce, LoopRepeat, Matrix4, Object3D, Quaternion, Skeleton, Vector3 } from 'three';
import { clamp, smoothstep } from '../core/math';
import type { FigureSphere } from '../cull';
import type { GameData } from '../game/data';
import { ClipData, clipData, clipOf, packGame, unpackGame } from '../game/pack';
import { reachOf } from '../reach';
import { Animal, AnimalClipInfo, AnimalPlay } from './Animal';
import { aimOf, type AnimalBody, animalBody } from './body';
import type { AnimalConfig } from './types';

/** A clip that is kept: what it says of itself, and its keys. */
export interface AnimalKeptClip extends AnimalClipInfo {
  data: ClipData;
}
/**
 * An animal without what is drawn of it: all that a figure of it moves by, as plain data. Its clips are baked, each of them on the
 * body it was made for (a dog lies down on its own belly), which is why one that was not kept cannot be had from this.
 */
export interface AnimalData {
  config: AnimalConfig;
  /** How high it is as it stands, horns and all, and how far from its root it reaches in any pose of these clips, metres. */
  height: number;
  reach: number;
  /** Its bones, the root first and each after the one it hangs on: their names, that one (-1: none), and where they are as it was made (metres). */
  names: string[];
  parents: number[];
  at: number[];
  /** Places on it (`mouth`, `saddle` …): the bone each goes with, where it is from there, and how it is turned. */
  places: { name: string; bone: number; at: number[]; turn: number[] }[];
  /** What it looks at something with: its neck from the body on, its head, its eyes, and where between them it looks from, seen from the joint of the head. */
  look: { neck: number[]; head: number; eyes: number[]; from: number[] };
  /** What gives way in it where it is hit: its trunk ahead of the root and behind it, the root of its tail, its ears; and the bones its legs hang on it by, which stay as they are. */
  gives: { front: number[]; back: number[]; tail: number[]; ears: number[]; legs: number[] };
  /** The bones that are gone once it is hurt, and those besides once it is badly hurt (`SpeciesDef.breaks`). */
  breaks: { hurt: number[]; badly: number[] };
  body: AnimalBody;
  clips: AnimalKeptClip[];
}

/** What there is to keep of an animal, with these clips or with every one it has. `config`: what it is to be made of again, where it was itself made more coarsely. */
export function animalData(animal: Animal, clips: string[] = [], config: AnimalConfig = animal.config): AnimalData {
  const { skel, kit } = animal.inside, K = animal.scale, { roles } = skel, head = skel.index[roles.head] ?? 0;
  const kept = (clips.length ? clips : animal.clipNames).map((name): AnimalKeptClip => ({ ...animal.info(name), data: { ...clipData(animal.getClip(name), false), info: {} } }));
  let height = 0, reach = 0;
  for (const m of animal.meshes) {
    const pos = m.geometry.getAttribute('position').array;
    for (let i = 1; i < pos.length; i += 3) height = Math.max(height, pos[i]);
    reach = Math.max(reach, reachOf(m, animal.skeleton.bones[0]) + (m.boundingSphere as FigureSphere).more);
  }
  const eyes = roles.eye ? ['Left', 'Right'].map((s) => skel.index[s + roles.eye]).filter((i) => i !== undefined) : [], from = new Vector3(), nose = kit.anchors.nose;
  if (eyes.length) { for (const e of eyes) from.add(skel.at[e]); from.multiplyScalar(1 / eyes.length).sub(skel.at[head]).multiplyScalar(K); }
  else if (nose) from.copy(nose.at).sub(skel.at[head]).multiplyScalar(K);
  const nums = (names: string[]) => names.map((n) => skel.index[n]).filter((i) => i !== undefined), body = animalBody(animal, height), aim = aimOf(body.shapes, skel.at, K);
  const data: AnimalData = {
    config: Animal.whole(config), height, reach,
    names: [...skel.names], parents: [...skel.parent], at: skel.at.flatMap((p) => [p.x * K, p.y * K, p.z * K]),
    places: [...Object.entries(animal.anchors).map(([name, o]) => ({ name, bone: skel.index[kit.anchors[name].bone], at: o.position.toArray(), turn: o.quaternion.toArray() as number[] })), { name: 'aim', ...aim, turn: [0, 0, 0, 1] }],
    look: { neck: roles.neck.map((b) => skel.index[b]), head, eyes, from: from.toArray() },
    gives: { front: nums(roles.front), back: nums(roles.back), tail: nums(roles.tail.slice(0, 3)), ears: nums(roles.ears.length ? ['Left' + roles.ears[0], 'Right' + roles.ears[0]] : []), legs: nums(skel.legs.map((l) => l.blade ?? l.bones[0])) },
    breaks: { hurt: nums(animal.species.breaks?.hurt ?? []), badly: nums(animal.species.breaks?.badly ?? []) },
    body,
    clips: kept,
  };
  measure(animal, data);
  return data;
}

/** Round its mark a blow is looked at in these moments, seconds: what swings is furthest out a little before it or after. */
const ROUND = [-0.04, 0, 0.04, 0.08];
/**
 * How far each blow gets, seen on this body: what a clip says of it in leg lengths does not know how far the head is from the
 * shoulders, and that is a hand's breadth in a sheep and seven metres in a longneck. What goes all round keeps what it says:
 * that is how far the ground shakes, or how wide it lands.
 */
function measure(animal: Animal, d: AnimalData): void {
  const one = new AnimalFigure(d), v = new Vector3(), at = new Map<string, number[][]>();
  // (of each bone that lands, and of its fellow on the other side, the skin that goes with it and with what hangs on it)
  const skin = (bone: string): number[][] => {
    const on = new Set([bone, bone.replace('Left', 'Right')].map((n) => d.names.indexOf(n)).filter((i) => i >= 0)), out: number[][] = d.names.map(() => []);
    d.parents.forEach((up, i) => { if (on.has(up)) on.add(i); });
    for (const m of animal.meshes) {
      const pos = m.geometry.getAttribute('position').array, index = m.geometry.getAttribute('skinIndex').array, weight = m.geometry.getAttribute('skinWeight').array;
      for (let i = 0; i * 3 < pos.length; i++) { const b = index[i * 4]; if (weight[i * 4] > 0.6 && on.has(b)) out[b].push(pos[i * 3] - d.at[b * 3], pos[i * 3 + 1] - d.at[b * 3 + 1], pos[i * 3 + 2] - d.at[b * 3 + 2]); }
    }
    return out;
  };
  for (const c of d.clips) {
    const { blow } = c;
    if (!blow || !(blow.reach > 0) || blow.arc >= 360) continue;
    if (!at.has(blow.bone)) at.set(blow.bone, skin(blow.bone));
    const to = (blow.to ?? 0) * DEG, sin = Math.sin(to), cos = Math.cos(to);
    let far = 0;
    for (const t of ROUND) {
      one.play(c.name, { fade: 0, goOn: false, at: Math.min(Math.max(0, blow.at + t), c.duration) });
      one.update(0);
      one.object.updateMatrixWorld(true);
      at.get(blow.bone)!.forEach((p, b) => { for (let i = 0; i < p.length; i += 3) { v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(one.bones[b].matrixWorld); far = Math.max(far, v.x * sin + v.z * cos); } });
    }
    if (far > 0) c.blow = { ...blow, reach: far };
  }
}

/** The data as one block of bytes, and back (`packGame`). */
export const packAnimal = (d: AnimalData): Uint8Array => packGame(d as unknown as GameData);
export const unpackAnimal = (bytes: ArrayBuffer | Uint8Array): AnimalData => unpackGame(bytes) as unknown as AnimalData;

/** How far a head turns to something by itself, and how much more each bone of a neck lets it (three of them at the most), degrees; and the eyes on top of that. */
const TURNS = 35, BENDS = 22, EYES = 25;
/** Further round than this it is behind, and let go of; and looked at again once it is less than the other. */
const LOST = 135, FOUND = 115;
/** Seconds: how fast the head is there, and the eyes before it; and how long a clip has to hold its head another way until that counts as where it looks: a nod stays a nod. */
const HEAD = 0.12, EYE = 0.03, KEPT = 0.3;
const DEG = Math.PI / 180;

/** How badly it is off: what it plays for a clip that is asked for, the first of these that was kept; where none was, the clip itself. */
export type AnimalCondition = 'whole' | 'hurt' | 'badly';
export const CONDITIONS: Record<AnimalCondition, Record<string, string[]>> = {
  whole: {},
  hurt: { Stand: ['IdleHurt'], Idle: ['IdleHurt'] },
  badly: { Stand: ['IdleBadly', 'IdleHurt'], Idle: ['IdleBadly', 'IdleHurt'], Walk: ['WalkBadly'], Trot: ['WalkBadly'], Canter: ['RunBadly', 'WalkBadly'], Run: ['RunBadly', 'WalkBadly'] },
};
/** Seconds: a flinch is there, begins to leave, and is over. */
const FLINCH = [0.07, 0.12, 0.5];

/**
 * An animal that moves, made of what was kept of one: bones and clips and nothing to draw. It takes no time worth speaking of,
 * and any number of them share their clips.
 *
 *   const data = animalData(new Animal({ species: 'sheep' }));
 *   const one = new AnimalFigure(data);
 *   one.play('Walk');
 *   for (const m of one.update(dt)) if (m.kind === 'bite') …
 */
export class AnimalFigure {
  /** The root of its bones, +Z ahead, in metres. */
  readonly object = new Group();
  readonly bones: Bone[];
  readonly skeleton: Skeleton;
  readonly mixer = new AnimationMixer(this.object);
  readonly places: Record<string, Object3D> = {};
  /** The clip that plays. */
  current: string | null = null;
  /** The point it looks at, in its own space; null: where its clip does. */
  watched: Vector3 | null = null;
  private action: AnimationAction | null = null;
  private goOn = true;
  private over = false;
  /** The turn that is laid over the head, and over the eyes on top of it; the way the clip has the head by and by; and what the clip has the bones at that were turned. */
  private turn = new Quaternion();
  private glance = new Quaternion();
  private kept: Quaternion | null = null;
  private lost = false;
  private own: [number, Quaternion][] = [];
  /** The clip that was asked for, and how: another may play for it (`condition`). */
  private asked = '';
  private how: AnimalPlay & { loop?: boolean } = {};
  private state: AnimalCondition = 'whole';
  /** The blows it still flinches from: where each came from, how hard, and how long ago. */
  private struck: { from: number; much: number; t: number }[] = [];

  constructor(readonly data: AnimalData) {
    const { names, parents, at } = data, inverses: Matrix4[] = [];
    this.bones = names.map((name, i) => {
      const b = new Bone(), up = parents[i];
      b.name = name;
      b.position.set(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]);
      if (up >= 0) b.position.sub(_v.set(at[up * 3], at[up * 3 + 1], at[up * 3 + 2]));
      inverses.push(new Matrix4().makeTranslation(-at[i * 3], -at[i * 3 + 1], -at[i * 3 + 2]));
      return b;
    });
    this.bones.forEach((b, i) => (parents[i] < 0 ? this.object : this.bones[parents[i]]).add(b));
    for (const p of data.places) {
      const o = new Object3D();
      o.name = 'at_' + p.name;
      o.position.fromArray(p.at);
      o.quaternion.fromArray(p.turn);
      this.bones[p.bone].add(o);
      this.places[p.name] = o;
    }
    this.object.updateMatrixWorld(true);
    this.skeleton = new Skeleton(this.bones, inverses);
    this.mixer.addEventListener('finished', (e) => { if (e.action === this.action) this.over = true; });
  }

  /** What it can play. */
  clip(name: string): AnimalKeptClip {
    const c = this.data.clips.find((x) => x.name === name);
    if (!c) throw new Error(`the ${this.data.config.species} was not kept with a clip "${name}" (it has ${this.data.clips.map((x) => x.name).join(', ')})`);
    return c;
  }
  play(asked: string, o: AnimalPlay & { at?: number; loop?: boolean } = {}): AnimationAction {
    const name = this.as(asked);
    this.asked = asked, this.how = o;
    const c = this.clip(name), next = this.mixer.clipAction(clipOf(c.data)), fade = o.fade ?? 0.25, was = this.action, loop = o.loop ?? c.loop;
    this.goOn = o.goOn !== false;
    this.over = false;
    next.reset();
    next.setLoop(loop ? LoopRepeat : LoopOnce, Infinity);
    next.clampWhenFinished = true;
    next.timeScale = o.speed ?? 1;
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.time = o.at ?? 0;
    next.play();
    if (was && was !== next) {
      if (fade > 0) was.crossFadeTo(next, fade, false);
      else was.stop();
    }
    this.action = next;
    this.current = name;
    return next;
  }
  /** What it plays for a clip as it is off now. */
  private as(name: string): string {
    return CONDITIONS[this.state][name]?.find((n) => this.data.clips.some((c) => c.name === n)) ?? name;
  }
  /** How badly it is off, from now on: what plays goes over into the clip for that, from the same moment of its round. */
  get condition(): AnimalCondition {
    return this.state;
  }
  set condition(to: AnimalCondition) {
    this.state = to;
    // (nothing is built again: what hangs on a bone of no size is not there)
    const { hurt, badly } = this.data.breaks;
    for (const b of hurt) this.bones[b].scale.setScalar(to === 'whole' ? 1 : 0);
    for (const b of badly) this.bones[b].scale.setScalar(to === 'badly' ? 0 : 1);
    if (!this.action || !this.current || this.as(this.asked) === this.current) return;
    const { action } = this, at = action.time / this.clip(this.current).duration;
    this.play(this.asked, { ...this.how, fade: 0.35, speed: action.timeScale, at: at * this.clip(this.as(this.asked)).duration });
  }
  /**
   * It flinches from a blow, over whatever plays, which goes on: from so many degrees to its left (0: from the front, 180: from
   * behind), and how hard, 1 as a rule and 1.5 at the most. Its feet stay where the clip has them.
   */
  flinch(from = 0, much = 1): void {
    this.struck.push({ from: from * DEG, much: clamp(much, 0, 1.5), t: 0 });
  }
  /** The clip that plays goes on at another speed from where it is; 0: it stands still. Whether one plays. */
  pace(speed: number): boolean {
    if (!this.action) return false;
    this.action.timeScale = speed;
    return true;
  }
  /** How many seconds into its clip it is. */
  get time(): number {
    return this.action?.time ?? 0;
  }
  /** Everything stops, and it stands as it was made. */
  stop(): void {
    this.bare();
    this.mixer.stopAllAction();
    this.action = this.current = null;
    this.over = false;
    this.watched = this.kept = null;
    this.asked = '';
    this.struck.length = 0;
    this.turn.identity();
    this.glance.identity();
  }
  /** So many seconds further; the marks of the clip that were passed on the way. */
  update(dt: number): { kind: string; clip: string; at: number }[] {
    const { action, current } = this, from = action?.time ?? 0;
    this.bare();
    this.mixer.update(dt);
    const passed = action && current ? marksPassed(this.clip(current).marks, from, action.time).map(([kind, at]) => ({ kind, clip: current, at })) : [];
    if (this.over) {
      this.over = false;
      const c = this.clip(current!);
      if (this.goOn && c.into && !c.loop && this.data.clips.some((x) => x.name === c.into)) this.play(c.into, { fade: 0.08 });
    }
    this.look(dt);
    this.jolt(dt);
    return passed;
  }
  /** Between its eyes, in its own space. */
  eye(out = new Vector3()): Vector3 {
    return this.from(this.data.look.head, out.fromArray(this.data.look.from));
  }

  /** What is at `v` from a bone's joint, as the bone has it now, in the figure's own space. */
  private from(bone: number, v: Vector3): Vector3 {
    for (let i = bone; i >= 0; i = this.data.parents[i]) { const b = this.bones[i]; v.multiply(b.scale).applyQuaternion(b.quaternion).add(b.position); }
    return v;
  }
  /** How a bone is turned in the figure's own space. */
  private turned(bone: number, out: Quaternion): Quaternion {
    out.identity();
    for (let i = bone; i >= 0; i = this.data.parents[i]) out.premultiply(this.bones[i].quaternion);
    return out;
  }
  /** A bone turned by `by`, which is said in the figure's own space. */
  private lay(bone: number, by: Quaternion): void {
    const q = this.bones[bone].quaternion, up = this.turned(this.data.parents[bone], _up);
    this.own.push([bone, q.clone()]);
    q.premultiply(up).premultiply(by).premultiply(up.invert());
  }
  /** The bones that were turned as the clip has them again: it does not write one that stays as it is. */
  private bare(): void {
    for (let i = this.own.length; i--; ) this.bones[this.own[i][0]].quaternion.copy(this.own[i][1]);
    this.own.length = 0;
  }
  /** What is left of the blows: the trunk gives way under them, and the head and the neck more; the ears go back, the tail in. */
  private jolt(dt: number): void {
    if (!this.struck.length) return;
    let ahead = 0, left = 0, all = 0;
    for (const s of this.struck) {
      s.t += dt;
      const k = s.much * smoothstep(0, FLINCH[0], s.t) * (1 - smoothstep(FLINCH[1], FLINCH[2], s.t));
      ahead += k * Math.cos(s.from), left += k * Math.sin(s.from), all += k;
    }
    this.struck = this.struck.filter((s) => s.t < FLINCH[2]);
    if (all <= 0) return;
    if (all > 1.5) (ahead *= 1.5 / all), (left *= 1.5 / all), (all = 1.5);
    const { front, back, tail, ears, legs } = this.data.gives, { neck, head } = this.data.look, fore = Math.max(0, ahead), hind = Math.max(0, -ahead);
    const stood = legs.map((b) => this.turned(b, new Quaternion()));
    this.give(front, 5 * fore + 2 * hind, -7 * left, 5 * left);
    this.give(back, 9 * hind, 6 * left, 0);
    legs.forEach((b, i) => {
      this.own.push([b, this.bones[b].quaternion.clone()]);
      this.bones[b].quaternion.copy(this.turned(this.data.parents[b], _up).invert()).multiply(stood[i]);
    });
    // (from the front the neck is drawn back and the chin in; from behind the rump goes under and the muzzle flies up; from a side the head goes away from it)
    this.give([...neck, head], 22 * hind, -24 * left, 10 * left);
    this.give(neck, 30 * fore, 0, 0);
    this.give([head], -34 * fore, 0, 0);
    for (const b of ears) this.give([b], 24 * all, 0, 0);
    this.give(tail, 24 * all, 0, 0);
  }
  /** A chain of bones turned over its length: so many degrees up (what points ahead), to the left, and over onto its right side. */
  private give(bones: number[], up: number, left: number, over: number): void {
    const by = _to.setFromAxisAngle(_v.set(0, 1, 0), left * DEG).multiply(_q.setFromAxisAngle(_v.set(1, 0, 0), -up * DEG)).multiply(_q.setFromAxisAngle(_v.set(0, 0, 1), over * DEG)), each = new Quaternion().slerp(by, 1 / bones.length);
    for (const b of bones) if (this.data.parents[b] >= 0) this.lay(b, each);
  }
  /** Neck, head and eyes to what is watched, over whatever plays: each bone of the neck takes its share, and the eyes are there first. */
  private look(dt: number): void {
    const { neck, head, eyes } = this.data.look, { watched, turn, glance } = this;
    if (!watched && 1 - Math.abs(turn.w) < 1e-9 && 1 - Math.abs(glance.w) < 1e-9) { turn.identity(); glance.identity(); return void (this.kept = null); }
    this.turned(head, _q);
    if (!this.kept) this.kept = _q.clone();
    else this.kept.slerp(_q, 1 - Math.exp(-dt / KEPT));
    const to = _to.identity(), way = _v.set(0, 0, 0);
    if (watched) {
      way.copy(watched).sub(this.eye(_from));
      const far = way.length();
      if (far > 1e-6) {
        way.multiplyScalar(1 / far);
        const angle = arc(this.kept, way, _q) / DEG, most = TURNS + BENDS * Math.min(3, neck.length);
        this.lost = angle > (this.lost ? FOUND : LOST);
        if (!this.lost) to.slerp(_q, angle > most ? most / angle : 1);
      }
    }
    turn.slerp(to, 1 - Math.exp(-dt / HEAD));
    // (what the head has not come to yet, or cannot, is the eyes')
    to.identity();
    if (watched && !this.lost && way.lengthSq() > 0) { const angle = arc(_up.copy(this.kept).premultiply(turn), way, _q) / DEG; to.slerp(_q, angle > EYES ? EYES / angle : 1); }
    glance.slerp(to, 1 - Math.exp(-dt / EYE));
    const each = _q.identity().slerp(turn, 1 / (neck.length + 1));
    for (const b of neck) this.lay(b, each);
    this.lay(head, each);
    for (const b of eyes) this.lay(b, glance);
  }
}
/** The marks a clip has come to between two moments of it, in their order; gone round, if the second is the smaller: those to the end, then those from the start (`marksPassed` in anim/gait.ts, for people). */
function marksPassed(marks: Record<string, number>, from: number, to: number): [string, number][] {
  if (from === to) return [];
  const lo = from > 0 ? from + 1e-6 : -1, all = Object.entries(marks).sort((a, b) => a[1] - b[1]);
  if (to > from) return all.filter(([, t]) => t > lo && t <= to + 1e-6);
  return [...all.filter(([, t]) => t > lo), ...(to > 0 ? all.filter(([, t]) => t <= to + 1e-6) : [])];
}
const _v = new Vector3(), _from = new Vector3(), _ahead = new Vector3(), _q = new Quaternion(), _to = new Quaternion(), _up = new Quaternion();
/** The turn from where a head that is turned so looks to a way that is asked for, and how far that is. */
function arc(head: Quaternion, way: Vector3, out: Quaternion): number {
  _ahead.set(0, 0, 1).applyQuaternion(head);
  out.setFromUnitVectors(_ahead, way);
  return 2 * Math.acos(Math.min(1, Math.abs(out.w)));
}
