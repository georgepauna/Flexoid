import { AnimationAction, AnimationClip, AnimationMixer, LoopOnce, LoopRepeat } from 'three';
import { BONE_NAMES, HELPER_BONES } from '../core/bones';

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
}

const HEAD = ['Neck', 'Head'];
const GEAR: readonly string[] = HELPER_BONES;
const arm = (side: 'Left' | 'Right'): string[] => [...BONE_NAMES.filter((b) => b.startsWith(side) && !/Leg|Foot|Toes/.test(b) && !GEAR.includes(b)), `${side}Grip`];
const PARTS: Record<GesturePart, Set<string>> = {
  head: new Set(HEAD),
  L: new Set([...HEAD, ...arm('Left')]),
  R: new Set([...HEAD, ...arm('Right')]),
  both: new Set([...HEAD, ...arm('Left'), ...arm('Right')]),
  // what hangs on the body and a hand moves (a scabbard laid level) goes with the hands that find it
  upper: new Set([...HEAD, ...arm('Left'), ...arm('Right'), 'Spine', 'Chest', ...GEAR]),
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

const FULL = 1e4;
const ease = (x: number): number => x * x * (3 - 2 * x);

interface Layer {
  clip: AnimationClip;
  action: AnimationAction;
  part: GesturePart;
  fade: number;
  level: number;
  out: boolean;
}

/**
 * Lays gestures over whatever a mixer plays: a wave over a walk, a phone at the ear over a run. The gesture's arms and
 * head take the place of the gait's, and the trunk and the legs go on as they were.
 *
 *   const gestures = new Gestures(mixer);
 *   gestures.play(clips.Wave);          // over the walk that is playing
 *   gestures.update(dt);                // every frame, before mixer.update(dt)
 *
 * It works by weight: a gesture's action plays only its own bones, far heavier than what is under it, so nothing
 * about the actions under it has to change, and they may cross-fade as they like meanwhile.
 */
export class Gestures {
  private layers: Layer[] = [];

  constructor(readonly mixer: AnimationMixer) {}

  /** The gesture playing and not yet letting go: its whole clip, its action (of the arms and head alone) and its part. */
  get current(): { clip: AnimationClip; action: AnimationAction; part: GesturePart } | null {
    const layer = this.layers.find((l) => !l.out);
    return layer ? { clip: layer.clip, action: layer.action, part: layer.part } : null;
  }

  /** Lay a clip's arms and head over what plays. Another gesture that was playing lets go as this one comes in. */
  play(clip: AnimationClip, opts: GestureOptions = {}): AnimationAction {
    const part = opts.part ?? (clip.userData?.gesture as GesturePart | undefined) ?? 'both';
    const action = this.mixer.clipAction(upperBody(clip, part));
    const loop = opts.loop ?? !!clip.userData?.loop;
    for (const l of this.layers) l.out = true;
    let layer = this.layers.find((l) => l.action === action);
    if (!layer) this.layers.push((layer = { clip, action, part, fade: 0, level: 0, out: false }));
    layer.out = false;
    layer.fade = opts.fade ?? 0.25;
    if (layer.fade <= 0) layer.level = 1;
    action.reset();
    action.setLoop(loop ? LoopRepeat : LoopOnce, Infinity);
    action.clampWhenFinished = true;
    action.timeScale = opts.speed ?? 1;
    action.setEffectiveWeight(Gestures.weight(layer.level));
    action.play();
    return action;
  }

  /** Let go: the arms and the head go back to what plays under the gesture. `fade` 0 drops it at once. */
  stop(fade?: number): void {
    for (const l of this.layers) {
      l.out = true;
      if (fade !== undefined) l.fade = fade;
    }
    if (fade === 0) this.update(0);
  }

  /** Call every frame before the mixer's own update. */
  update(dt: number): void {
    for (const l of this.layers) {
      const a = l.action;
      // a gesture that ends starts to let go in time to be gone as it does
      if (!l.out && a.loop === LoopOnce && a.time >= l.clip.duration - l.fade * Math.abs(a.timeScale)) l.out = true;
      l.level = l.fade > 0 ? Math.max(0, Math.min(1, l.level + ((l.out ? -1 : 1) * dt) / l.fade)) : l.out ? 0 : 1;
      if (l.out && l.level === 0) a.stop();
      else a.setEffectiveWeight(Gestures.weight(l.level));
    }
    this.layers = this.layers.filter((l) => !(l.out && l.level === 0));
  }

  /** The weight that gives a gesture this share (0..1) of its bones over actions that weigh 1 together. */
  private static weight(level: number): number {
    const e = ease(level);
    return e >= 1 - 1 / FULL ? FULL : e / (1 - e);
  }
}
