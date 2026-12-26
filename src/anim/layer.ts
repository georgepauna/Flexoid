import { AnimationAction, AnimationClip, AnimationMixer, LoopOnce, LoopRepeat } from 'three';
import { BONE_NAMES, CLOTH_BONES, HANG_BONES, HELPER_BONES, LAP_BONES } from '../core/bones';
import type { ClipMark } from './gait';

/**
 * Which of a clip is laid over another: one arm or both, each with the neck and the head; the neck and the head alone;
 * or everything above the hips ('upper': both arms, the head, the spine and the chest, and what hangs on the body
 * for a hand to move, `HELPER_BONES`), for a hand that has to find a place on the body itself, a hilt at the hip,
 * whatever the gait does with the trunk.
 */
export type GesturePart = 'L' | 'R' | 'both' | 'head' | 'upper';

export interface GestureOptions {
  /** Seconds to come in and to go out. Default 0.25. */
  fade?: number;
  /** Default: as the clip says (`userData.loop`). A gesture that does not loop lets go by itself as it ends. */
  loop?: boolean;
  speed?: number;
  /** Default: as the clip says (`userData.gesture`), or both arms and the head. */
  part?: GesturePart;
  /**
   * Seconds into the clip at which it stays as it is until it is let go (`gesture(null)`): a salute held until it is
   * returned, a hand kept up, a finger that goes on pointing. Let go, it plays out from there: the arm comes down the
   * way the clip takes it down (dropped at once with `fade: 0`, or by a gesture that takes its arm).
   */
  hold?: number;
}

// (what hangs from the ears and the back of the head is the head's, what hangs round the neck the chest's; a belt's is the hips')
const HEAD = ['Neck', 'Head', ...HANG_BONES.filter((b) => /Tail|Earring/.test(b))], NECK = HANG_BONES.filter((b) => b.startsWith('Pendant'));
const GEAR: readonly string[] = HELPER_BONES;
// (the cloth that hangs on a leg is the leg's)
const LEGS: readonly string[] = [...CLOTH_BONES, ...LAP_BONES];
const HANGS: readonly string[] = HANG_BONES;
const arm = (side: 'Left' | 'Right'): string[] => [...BONE_NAMES.filter((b) => b.startsWith(side) && !/Leg|Foot|Toes/.test(b) && !GEAR.includes(b) && !LEGS.includes(b) && !HANGS.includes(b)), `${side}Grip`];
const PARTS: Record<GesturePart, Set<string>> = {
  head: new Set(HEAD),
  L: new Set([...HEAD, ...arm('Left')]),
  R: new Set([...HEAD, ...arm('Right')]),
  both: new Set([...HEAD, ...arm('Left'), ...arm('Right')]),
  // what hangs on the body and a hand moves (a scabbard laid level) goes with the hands that find it
  upper: new Set([...HEAD, ...arm('Left'), ...arm('Right'), 'Spine', 'Chest', ...NECK, ...GEAR]),
};

/** The bones and grip points a gesture of that part takes over: the hips, the legs and the cape are never among them, and the spine and the chest only for 'upper'. */
export function gestureBones(part: GesturePart = 'both'): string[] {
  return [...PARTS[part]];
}

const halves = new WeakMap<AnimationClip, Map<string, AnimationClip>>();

function half(clip: AnimationClip, part: GesturePart, upper: boolean): AnimationClip {
  let made = halves.get(clip);
  if (!made) halves.set(clip, (made = new Map()));
  const key = (upper ? 'upper:' : 'lower:') + part;
  let out = made.get(key);
  if (!out) {
    // a track is `<bone>.<property>`: the tracks are shared with the whole clip, not copied
    const tracks = clip.tracks.filter((t) => PARTS[part].has(t.name.slice(0, t.name.lastIndexOf('.'))) === upper);
    out = new AnimationClip(`${clip.name}:${key}`, clip.duration, tracks);
    out.userData = { ...clip.userData, of: clip.name, part };
    made.set(key, out);
  }
  return out;
}

/**
 * The arms and the head of a clip as a clip of their own: what is laid over a gait. `part` picks one arm, both, or
 * the head alone (the neck and the head come with an arm); by default what the clip says of itself (`userData.gesture`),
 * or both arms. Works on a baked clip and on one loaded from a file; asked twice, it gives the same clip.
 */
export function upperBody(clip: AnimationClip, part: GesturePart = (clip.userData?.gesture as GesturePart | undefined) ?? 'both'): AnimationClip {
  return half(clip, part, true);
}

/** The rest of a clip: the trunk, the hips, the legs and the cape, and whatever arm the part leaves out. */
export function lowerBody(clip: AnimationClip, part: GesturePart = 'both'): AnimationClip {
  return half(clip, part, false);
}

/** The halves made of a clip so far, to uncache them with it. */
export function halvesOf(clip: AnimationClip): AnimationClip[] {
  return [...(halves.get(clip)?.values() ?? [])];
}

/** One side of a gesture as a clip of its own: its arms (and for 'upper' the trunk), or its neck and head. Null where the clip has no such tracks. */
function piece(clip: AnimationClip, part: GesturePart, which: 'arms' | 'head'): AnimationClip | null {
  let made = halves.get(clip);
  if (!made) halves.set(clip, (made = new Map()));
  const key = `${which}:${part}`;
  let out = made.get(key);
  if (!out) {
    const tracks = clip.tracks.filter((t) => ((b) => PARTS[part].has(b) && HEAD.includes(b) === (which === 'head'))(t.name.slice(0, t.name.lastIndexOf('.'))));
    out = new AnimationClip(`${clip.name}:${key}`, clip.duration, tracks);
    out.userData = { ...clip.userData, of: clip.name, part };
    made.set(key, out);
  }
  return out.tracks.length ? out : null;
}

const ARMS: Record<GesturePart, string> = { L: 'L', R: 'R', both: 'LR', upper: 'LR', head: '' };
/** Two gestures that cannot be laid over a body together: they want the same arm, or the trunk, or both are of the head alone. */
export function gesturesClash(a: GesturePart, b: GesturePart): boolean {
  if (a === 'upper' || b === 'upper') return true;
  if (!ARMS[a] && !ARMS[b]) return true;
  return [...ARMS[a]].some((side) => ARMS[b].includes(side));
}

/** Whether a gesture has something of a part of the body; any has, where none is named. */
const has = (l: { part: GesturePart }, part?: GesturePart): boolean => !part || l.part === part || gesturesClash(l.part, part);

const FULL = 1e4;
const ease = (x: number): number => x * x * (3 - 2 * x);

interface Layer {
  clip: AnimationClip;
  /** What is handed out: the arms' action, or the head's where the gesture is of the head alone. */
  action: AnimationAction;
  arms: AnimationAction | null;
  head: AnimationAction | null;
  part: GesturePart;
  fade: number;
  /** How much of its arms it has, and of the head, 0 to 1. */
  level: number;
  nod: number;
  out: boolean;
  /** Where in the clip it stays until it is let go, seconds. */
  hold?: number;
  /** The last moment the clip marks on a bone of its part, seconds: it does not let go before that (the stone leaves a hand that is still the gesture's). */
  last: number;
}

/**
 * Lays gestures over whatever a mixer plays: a wave over a walk, a phone at the ear over a run. The gesture's arms and
 * head take the place of the gait's, and the trunk and the legs go on as they were.
 *
 *   const gestures = new Gestures(mixer);
 *   gestures.play(clips.Wave);          // over the walk that is playing
 *   gestures.play(clips.Nod);           // and a nod with it: the two want nothing of each other's
 *   gestures.update(dt);                // every frame, before mixer.update(dt)
 *
 * Several go together where each has its own arm: one arm and the other, an arm and the head. One that wants an arm
 * that is taken (or the trunk, with 'upper') sends the one that has it away (`gesturesClash`). The neck and the head
 * come with an arm, and there is one head: it goes with the gesture that came last, and back to the one before when
 * that ends.
 *
 * It works by weight: a gesture's actions play only their own bones, far heavier than what is under them, so nothing
 * about the actions under them has to change, and they may cross-fade as they like meanwhile.
 */
export class Gestures {
  private layers: Layer[] = [];

  constructor(readonly mixer: AnimationMixer) {}

  /** The gesture that came last and is not yet letting go: its whole clip, its action (of the arms, or of the head alone) and its part. */
  get current(): { clip: AnimationClip; action: AnimationAction; part: GesturePart } | null {
    return this.all[this.all.length - 1] ?? null;
  }
  /** Every gesture playing and not yet letting go, the oldest first. */
  get all(): { clip: AnimationClip; action: AnimationAction; part: GesturePart }[] {
    return this.layers.filter((l) => !l.out).map((l) => ({ clip: l.clip, action: l.action, part: l.part }));
  }

  /** How much of the trunk is with gestures that face where the figure does, 0 to 1 (`ClipInfo.squares`). */
  get square(): number {
    let w = 0;
    for (const l of this.layers) if (l.part === 'upper' && l.clip.userData?.squares) w += Gestures.weight(l.level);
    return w / (1 + w);
  }

  /** Lay a clip's arms and head over what plays. A gesture that was playing lets go as this one comes in if the two clash, and stays if they do not. */
  play(clip: AnimationClip, opts: GestureOptions = {}): AnimationAction {
    const part = opts.part ?? (clip.userData?.gesture as GesturePart | undefined) ?? 'both';
    const loop = opts.loop ?? !!clip.userData?.loop;
    let layer = this.layers.find((l) => l.clip === clip && l.part === part);
    for (const l of this.layers) if (l !== layer && gesturesClash(l.part, part)) l.out = true;
    if (layer) this.layers.splice(this.layers.indexOf(layer), 1);
    else {
      const a = piece(clip, part, 'arms'), h = piece(clip, part, 'head');
      const arms = a ? this.mixer.clipAction(a) : null, head = h ? this.mixer.clipAction(h) : null;
      // (a clip with nothing of the part in it is played whole, as it always was)
      layer = { clip, action: arms ?? head ?? this.mixer.clipAction(upperBody(clip, part)), arms, head, part, fade: 0, level: 0, nod: 0, out: false, last: 0 };
      for (const m of (clip.userData?.marks as ClipMark[] | undefined) ?? []) if (PARTS[part].has(m.bone)) layer.last = Math.max(layer.last, m.t);
      if (!arms && !head) layer.arms = layer.action;
    }
    this.layers.push(layer);
    layer.out = false;
    layer.fade = opts.fade ?? 0.25;
    layer.hold = opts.hold === undefined || loop ? undefined : Math.max(0, Math.min(opts.hold, clip.duration));
    for (const action of [layer.arms, layer.head]) {
      if (!action) continue;
      action.reset();
      action.setLoop(loop ? LoopRepeat : LoopOnce, Infinity);
      action.clampWhenFinished = true;
      action.timeScale = opts.speed ?? 1;
      action.play();
    }
    if (layer.fade <= 0) this.update(0);
    else this.weigh(layer);
    return layer.action;
  }

  /** Those that play go on at another speed from where they are. With a `part`, only the gestures that have something of it. False where there is none. */
  pace(speed: number, part?: GesturePart): boolean {
    if (!(speed >= 0 && speed < Infinity)) throw new Error(`a gesture goes at a speed of 0 or more, not ${speed}`);
    const those = this.layers.filter((l) => !l.out && has(l, part));
    for (const l of those) for (const h of [l.arms, l.head]) h && (h.timeScale = speed);
    return those.length > 0;
  }

  /** Let go: the arms and the head go back to what plays under the gesture. `fade` 0 drops it at once. With a `part`, only the gestures that have something of it. */
  stop(fade?: number, part?: GesturePart): void {
    for (const l of this.layers) {
      if (!has(l, part)) continue;
      if (fade !== undefined) l.fade = fade;
      // (one that is held goes on from where it was held, and lets go as it ends)
      if (l.hold !== undefined && !l.out && fade !== 0) {
        l.hold = undefined;
        for (const h of [l.arms, l.head]) h && (h.paused = false);
      } else l.out = true;
    }
    if (fade === 0) this.update(0);
  }

  /** Call every frame before the mixer's own update. */
  update(dt: number): void {
    for (const l of this.layers) {
      const a = l.action;
      // the head keeps time with the arms, wherever a caller has put them
      if (l.head && l.head !== a) l.head.time = a.time;
      // (one that is held comes to that moment and no further, until it is let go: a mark right behind it would be told twice)
      if (l.hold !== undefined && a.time + dt * this.mixer.timeScale * a.timeScale >= l.hold) for (const h of [l.arms, l.head]) h && ((h.time = l.hold), (h.paused = true));
      // a gesture that ends starts to let go in time to be gone as it does, or, played fast, once its last mark is told: it is then gone a little after
      else if (!l.out && a.loop === LoopOnce && a.time >= Math.max(l.clip.duration - l.fade * Math.abs(a.timeScale), l.last)) l.out = true;
    }
    // one head: the last gesture that has one and is not letting go
    const heads = this.layers.filter((l) => !l.out && l.head), owner = heads[heads.length - 1];
    for (const l of this.layers) {
      const to = (now: number, on: boolean, fade: number) => (fade > 0 ? Math.max(0, Math.min(1, now + ((on ? 1 : -1) * dt) / fade)) : on ? 1 : 0);
      l.level = to(l.level, !l.out, l.fade);
      // (a head handed over to a gesture that came after goes in the time that one comes in)
      l.nod = to(l.nod, l === owner, l === owner || l.out || !owner ? l.fade : owner.fade);
      this.weigh(l);
      if (l.out && l.level === 0 && l.nod === 0) (l.arms?.stop(), l.head?.stop());
    }
    this.layers = this.layers.filter((l) => !(l.out && l.level === 0 && l.nod === 0));
  }

  private weigh(l: Layer): void {
    l.arms?.setEffectiveWeight(Gestures.weight(l.level));
    l.head?.setEffectiveWeight(Gestures.weight(l.nod));
  }

  /** The weight that gives a gesture this share (0..1) of its bones over actions that weigh 1 together. */
  private static weight(level: number): number {
    const e = ease(level);
    return e >= 1 - 1 / FULL ? FULL : e / (1 - e);
  }
}
