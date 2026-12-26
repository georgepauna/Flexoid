import type { AnimationAction } from 'three';
import { CLIP_INFO, ClipName } from './anim/clips';
import { FACED, FACING_WAYS } from './anim/facing';
import { GAIT, GaitName, GAITS_AT } from './anim/going';
import { mannerOf, paceOf } from './anim/manner';
import { GRAVITY } from './anim/weight';
import { clamp, DEG, hyp, lerp, smoothstep } from './core/math';
import type { Flexoid, MixPart, PlayOptions } from './Flexoid';

/** What going faster comes to: a run that opens into longer and longer leaps, or a sprint and no more. */
export type Top = 'leaps' | 'sprint';
const SLOW: ClipName[] = ['Amble', 'Saunter', 'Walk', 'Stride', 'Jog', 'Run', 'Dash'];
const LADDER: Record<Top, ClipName[]> = { leaps: [...SLOW, 'Bounding', 'Soaring'], sprint: [...SLOW, 'Sprint'] };
/** The jump out of each gait, as the gait would have it and for height; the same on the spot. */
const LEAPS: Partial<Record<ClipName, Pair>> = {
  Amble: ['Hop', 'HopHigh'], Saunter: ['Hop', 'HopHigh'], Walk: ['Hop', 'HopHigh'], Stride: ['Hop', 'HopHigh'],
  Jog: ['Leap', 'LeapHigh'], Run: ['Leap', 'LeapHigh'],
  Dash: ['Bound', 'BoundHigh'], Sprint: ['Bound', 'BoundHigh'], Bounding: ['Bound', 'BoundHigh'], Soaring: ['Soar', 'SoarHigh'],
};
type Pair = [low: ClipName, high: ClipName];
const STANDING: Pair = ['Jump', 'JumpHigh'];
/** How much longer than its clip has it a leap over a gap may be in the air, to get further (`leap(far)`): past that no body throws itself. */
const HANG = 1.6;
/** The highest and the lowest jump that can be asked for, metres at 1.75 m. */
const HEIGHTS = [0.04, 3];
/** How much of its stride a step takes at the least, whichever way that comes to go; degrees a second the legs are turned about under the hips at the most; seconds in which the feet of two ways come to be on the ground together. */
const LEAST = 0.85, ROUND = 600, EVEN = 0.1;
/** Seconds one gait takes to become the next, and one that goes another way; a leap to hand the legs back; how far into its crouch a jump on the spot begins. */
const CHANGE = 0.18, TURNED = 0.28, OUT = 0.32, CROUCHED = 0.12, HASTE = 1.35, HURRY = 0.68;

export interface LocomotionOptions {
  /**
   * What the fastest going is. 'leaps' (default): past a fast run every step becomes a longer leap, four metres and more
   * at 8.6 m/s. 'sprint': it stays a man's sprint, 6.8 m/s and a little over.
   */
  top?: Top;
  /** The gaits it goes through, slowest first, in place of its own. */
  gaits?: ClipName[];
  /** What it does standing still. Default: Idle. */
  idle?: ClipName;
  /** Metres a second each second it picks up speed by, and loses it by (at 1.75 m; 9 and 16). `Infinity`: it is at the speed asked for at once. */
  accel?: number;
  brake?: number;
  /** How much the trunk leans into speeding up, slowing down and turning (1; 0: not at all). */
  lean?: number;
  /** False: one gait at a time, the nearest, and none blended with the next: for a figure far off. */
  blend?: boolean;
  /**
   * True: a stride is reckoned by how long this body's legs make it. False (default): by its height, a thirtieth or so more than that,
   * which a foot slips back where no `Planter` holds it. Going another way than it faces it is always the first.
   */
  fit?: boolean;
  /** Plays a clip, where something stands between this and the flexoid (it must pass `at` and `mirror` on). Default: `flexoid.play`. */
  play?: (name: ClipName, opts: PlayOptions) => AnimationAction | null;
}

interface Rung {
  name: ClipName;
  /** The gaits that are one way of going, and blend: the walks, the runs. */
  kind: string;
  /** Metres a second on this body, and metres a stride. */
  speed: number;
  stride: number;
  /** The way it goes, degrees to the left of the way it faces. */
  heading: number;
  /** How far the hips are turned with it, the same way counted. */
  hips: number;
  /** The moment of each half of the stride (of 0.5) at which a foot leaves the ground: in a walk the one behind, in a run the one that was down. */
  off: number;
}
/** The gaits that go one way, slowest first. */
interface Column { heading: number; rungs: Rung[] }

/** Past this far to a side it goes backwards, and it goes ahead again only once it is less than the other: between the two the hips would have to be both ways at once. */
const BACK = 108, FORTH = 98;
const wrap = (a: number) => (a > 180 || a <= -180 ? a - 360 * Math.ceil((a - 180) / 360) : a);
const ways = (heading: number) => Math.abs(heading) > 100;
const half = (down: number) => (down < 0.5 ? down : down - 0.5);

/**
 * Going on foot at any speed, from a slow amble to a run and into leaps: give it the speed you want each frame and
 * move the character at the speed it gives back. The gait is made for that speed (the two drawn next to it, blended
 * at the same moment of the stride), so the steps get longer and quicker as it goes faster and the feet stay where
 * they come down. It walks up to about 2.1 m/s and runs from there. It leans into speeding up, slowing down and turning.
 *
 *     const go = new Locomotion(flexoid);
 *     // each frame, before flexoid.update(dt):
 *     const speed = go.update(dt, wanted);
 *     character.position.addScaledVector(forward, speed * dt);
 *     character.position.y = ground + go.rise;
 *
 * `jump(height)` takes a jump at any speed, that high, off the next foot that is down for it, and comes back into the
 * gait in step; standing, it is one on the spot. `leap(3)` is one that flies three metres. `roll()` goes over the
 * shoulders and up into the gait again. Speeds are this body's own: the old and the heavy make less of each gait
 * (`speedOf`), in metres a second for a figure of its height.
 *
 * Whoever has somebody before them goes one way and faces another: set `heading` to the way it is to go, in degrees to the
 * left of the way it faces, and move the character along `way`, which follows it as fast as a body gets round.
 */
export class Locomotion {
  top: Top;
  readonly idle: ClipName;
  accel: number;
  brake: number;
  lean: number;
  blend: boolean;
  /** Its strides are as long as this body's legs make them: see `LocomotionOptions.fit`. */
  fit: boolean;
  /** The clip that has the most of the body, and whether both feet are off the ground in a leap. */
  clip: ClipName | '' = '';
  airborne = false;
  /** In a leap with both feet off the ground: the seconds until one comes down. 0 otherwise. */
  flight = 0;
  /**
   * In a jump: how far the body is above where its clips have it at this moment, metres (below it, in one lower than
   * they are drawn). Add it to the height the character is at. 0 otherwise.
   */
  rise = 0;
  /** The speed over the ground the feet are drawn for at this moment. */
  speed = 0;
  /** The way it is to go, degrees to the left of the way it faces: 90 to its left, 180 straight back. */
  heading = 0;
  /** The way over the ground the feet are drawn for at this moment, the same way counted: move the character along it. */
  way = 0;
  /**
   * How much of a gait's own stride is taken, where something else shortens it: the treads of a flight of stairs, a load
   * carried. The legs are played as fast as for the full stride and a `Planter` keeps the feet where they come down.
   */
  stride = 1;
  /** How long its steps are of what they are at the speed it goes, where a foot is to come down at one place (the edge it leaps from): shorter ones come as much quicker. */
  trim = 1;

  private own: ClipName[] | null;
  private play: NonNullable<LocomotionOptions['play']>;
  private action: AnimationAction | null = null;
  private doing: 'gait' | 'leap' | 'jump' | 'roll' = 'gait';
  /** Where in the stride it is, 0..1 from the left foot coming down. */
  private u = 0;
  /** How much of the gait each clip is. */
  private share = new Map<ClipName, number>();
  private kind = '';
  /** It goes backwards. */
  private back = false;
  private asked: { far?: number; height?: number } | 'roll' | null = null;
  private patience = 0;
  /** The jump it is in: its two clips and how much of the high one, seconds in the air and how many of them have gone, the foot it goes off, the moment of the stride it began at, and the seconds since it came down. */
  private arc: { pair: Pair; high: number; T: number; drawn: number; t: number; side: boolean; from: number; since: number } | null = null;
  private rate = 1;
  private hurry = 1;
  private pushed = 0;
  private yaw = NaN;
  private bank = 0;

  constructor(private flex: Flexoid, opts: LocomotionOptions = {}) {
    this.own = opts.gaits ?? null;
    this.top = opts.top ?? 'leaps';
    this.idle = opts.idle ?? 'Idle';
    this.accel = opts.accel ?? 9;
    this.brake = opts.brake ?? 16;
    this.lean = opts.lean ?? 1;
    this.blend = opts.blend ?? true;
    this.fit = opts.fit ?? false;
    this.play = opts.play ?? ((name, o) => flex.play(name, o));
  }

  /** The gaits it goes through where it was given none of its own, slowest first. */
  static ladder(top: 'leaps' | 'sprint'): readonly ClipName[] {
    return LADDER[top];
  }
  /** The gaits it goes through, slowest first. */
  get gaits(): readonly ClipName[] {
    return this.own ?? Locomotion.ladder(this.top);
  }
  /** The speed this body walks at, where nobody hurries. */
  get walk(): number {
    return this.speedOf(this.gaits.includes('Walk') ? 'Walk' : this.gaits[0]);
  }
  /** The fastest it goes, the way it is to go. */
  get most(): number {
    const g = this.gaits, last = g[g.length - 1], off = Math.abs(wrap(this.heading));
    // (facing another way nobody runs as fast as looking where they go)
    if (off > 0) return lerp(this.mostOf(last), this.mostOf('RunLeft'), Math.min(off / 45, 1));
    return this.mostOf(last);
  }
  private mostOf(last: ClipName): number {
    return this.speedOf(last) * (last in GAIT || last in FACED ? 1.18 - 0.2 * mannerOf(this.flex.rig.params).old : 1.4);
  }
  /** A gait's speed over the ground on this body. */
  speedOf(name: ClipName): number {
    const info = CLIP_INFO[name], p = this.flex.rig.params, K = p.height / 1.75;
    // (what the baked clip says of itself, without baking it)
    if (info.paced) return info.speed! * paceOf(mannerOf(p)) * K;
    return ((this.flex.getClip(name).userData.speed as number | undefined) ?? info.speed ?? 0) * K;
  }
  /** In a leap or a roll: it will not change its mind until that is done. */
  get busy(): boolean {
    return this.doing !== 'gait';
  }
  /**
   * A jump as high as asked (metres the body is thrown up; left out, as high as its gait leaps by itself), at the next
   * moment a foot can push off for it: a quarter of a second or so, half of one at the most. Standing, one on the spot. How long it is in the
   * air follows from how high it goes, and how far it gets from that and the speed it runs at. In the air it holds
   * the split of its stride where it is low, and is tucked up with the arms thrown high where it is high.
   */
  jump(height?: number): void {
    if (!this.busy) (this.asked = { height }), (this.patience = 0.7);
  }
  /**
   * The same by its length: `far` is the metres it has to fly, where that is more than the leap of its gait
   * (`leapIn().air`, and no more than its `most`): it is in the air for as long as that takes at the speed it goes, and as much higher.
   */
  leap(far = 0): void {
    if (!this.busy) (this.asked = { far }), (this.patience = 0.7);
  }
  roll(): void {
    if (!this.busy) (this.asked = 'roll'), (this.patience = 0.6);
  }
  /** Something else was played on the flexoid: this begins again from whatever that left. */
  reset(): void {
    this.clip = '';
    this.action = null;
    this.doing = 'gait';
    this.asked = this.arc = null;
    this.airborne = false;
    this.flight = this.rise = 0;
    this.speed = 0;
    this.share.clear();
    this.kind = '';
    this.back = false;
    this.way = wrap(this.heading);
    this.flex.bearing.steer = 0;
    this.pull(0, 0);
  }
  /**
   * What a leap asked for now would be, in metres over the ground at the speed it goes: how far off its push-off is
   * (`to`), how far apart two chances to push off are (`step`: the feet come down where they come down, and a leap
   * begins on one of them), and how far it flies (`air`; `most`: at the furthest, asked for with `leap(far)`). Null
   * where it is not in a gait that has a leap, or is in one. For whoever has an edge to leap from: asked while the
   * push-off is still short of the edge and the one after is not.
   */
  leapIn(): { to: number; step: number; air: number; most: number } | null {
    const pair = this.leapsAt();
    if (this.busy || !pair || !this.speed) return null;
    const { off, air } = timing(pair[0]), v = this.u % 0.5, L = this.length();
    return { to: (v < GATHER * off ? off - v : off + 0.5 - v) * L, step: 0.5 * L, air: air * this.speed, most: HANG * air * this.speed };
  }
  private leapsAt(): Pair | undefined {
    let of: ClipName | undefined, most = 0;
    for (const [name, w] of this.share) if (w > most) (most = w), (of = name);
    return of && LEAPS[of];
  }

  private rungs(): Rung[] {
    const K = this.flex.rig.params.height / 1.75;
    const of = (name: ClipName): Rung => {
      const speed = this.speedOf(name), way = this.blend && name in GAIT ? GAITS_AT[name as GaitName][0] : name;
      return { name, kind: way === 'leap' ? 'run' : way, speed, stride: speed * CLIP_INFO[name].duration, heading: 0, hips: 0, off: name in GAIT ? half(GAIT[name as GaitName].down) : 0.25 };
    };
    const aside = (name: ClipName, i: number): Rung => {
      const speed = this.speedOf(name), info = CLIP_INFO[name];
      return { name, kind: this.blend ? (i ? 'run' : 'walk') : name, speed, stride: speed * info.duration, heading: info.heading!, hips: FACED[name].hips, off: half(FACED[name].down) };
    };
    const key = `${this.gaits.join()} ${this.blend} ${K} ${paceOf(mannerOf(this.flex.rig.params))}`;
    if (key !== this.key) (this.key = key), (this.ladder = this.gaits.map(of)), (this.asides = FACING_WAYS.map((names) => names.map(aside)).map((rungs) => ({ heading: rungs[0].heading, rungs })));
    return this.ladder;
  }
  private key = '';
  private ladder: Rung[] = [];
  private asides: Column[] = [];
  /** The one or two ways there are gaits for that the way it goes lies between, and how far it is from the first to the second. */
  private columns(): { of: Column[]; t: number } {
    const all = this.rungs(), way = this.way, off = Math.abs(way);
    this.back = this.back ? off > FORTH : off > BACK;
    if (!off) return { of: [{ heading: 0, rungs: all }], t: 0 };
    const near = (deg: number) => (deg ? this.asides.find((c) => c.heading === (deg === 180 || way > 0 ? deg : -deg))! : { heading: 0, rungs: all });
    const [a, b] = this.back ? [135, 180] : off < 45 ? [0, 45] : [45, 90], t = clamp((off - a) / (b - a), 0, 1);
    if (!this.blend) return { of: [near(t < 0.5 ? a : b)], t: 0 };
    return t <= 0 ? { of: [near(a)], t: 0 } : t >= 1 ? { of: [near(b)], t: 0 } : { of: [near(a), near(b)], t };
  }
  /** How far the legs of a gait are turned from the way they were drawn for, degrees: past the last way there is, there is no other to blend with. */
  private steers(heading: number): number {
    const off = Math.abs(this.way), s = this.way < 0 ? -1 : 1;
    return !this.blend ? 0 : ways(heading) ? s * Math.min(0, off - 135) : s * Math.max(0, off - 90);
  }
  /** How far a stride goes, metres; `now`: at the rate it goes at this moment of it. */
  private length(now = false): number {
    const { on, off } = this.evens(), down = this.u % 0.5 < off;
    let L = 0, sum = 0, hips = 0, full = 0;
    // (what is mixed is how the bones are turned: the hips come to lie between, and the strides are added up as they lie to them)
    if (this.way) {
      for (const r of this.every()) {
        const w = this.share.get(r.name) ?? 0;
        (hips += w * r.hips), (sum += w);
      }
      (hips = sum ? hips / sum : 0), (sum = 0);
    }
    for (const r of this.way ? this.every() : this.rungs()) {
      const w = this.share.get(r.name) ?? 0;
      if (!this.way) L += w * r.stride;
      // (of a gait that goes another way, as much as it goes this one)
      else if (w) L += w * r.stride * Math.cos((r.heading - r.hips + hips + this.flex.bearing.steer - this.way) * DEG) * (now ? 1 + on * ((down ? r.off / off : (0.5 - r.off) / (0.5 - off)) - 1) : 1);
      (sum += w), (full += w * r.stride);
    }
    // (told all at once to go another way, its steps are still those of the old one for a moment, and come to little or less than nothing the new way: it goes on at the pace of its steps, and slips)
    if (now) L = Math.max(L, LEAST * full);
    // (a stride is as long as this body's legs make it, which its height alone does not say; ahead it goes by that unless told to `fit`)
    const { rig } = this.flex, legs = lerp(1, (rig.K * 1.75) / rig.params.height, this.fit ? 1 : Math.min(1, Math.abs(this.way) / 5));
    return (sum ? L / sum : 1) * legs * this.stride * this.trim;
  }

  /** The gait for a speed: how much of each clip, come to over `dt` seconds. `aim`: the speed it is on its way to. */
  private shares(speed: number, aim: number, dt: number): void {
    const { of: cols, t } = this.columns(), lead = cols[t < 0.5 ? 0 : 1].rungs, kinds = [...new Set(lead.map((r) => r.kind))];
    const of = (kind: string, rungs = lead) => rungs.filter((r) => r.kind === kind);
    // it walks or it runs: from one to the other quickly, and not back until the speed is clearly the other's
    let i = kinds.indexOf(this.kind);
    const settled = i >= 0;
    if (i < 0) i = 0;
    const edge = (j: number) => Math.sqrt(of(kinds[j]).at(-1)!.speed * of(kinds[j + 1])[0].speed);
    while (i < kinds.length - 1 && aim > edge(i) * (settled ? 1.05 : 1)) i++;
    while (i > 0 && aim < edge(i - 1) * (settled ? 0.95 : 1)) i--;
    this.kind = kinds[i];
    const goal = new Map<ClipName, number>();
    // what goes each way at this speed: the two gaits next to it, the stride they make together and how the hips lie in it
    // (gaits of somebody's own that do not blend with these are gone in by themselves)
    const next = cols.filter((c) => of(this.kind, c.rungs).length).map(({ heading, rungs }) => {
      const set = of(this.kind, rungs);
      let j = 0;
      while (j < set.length - 2 && speed > set[j + 1].speed) j++;
      const a = set[j], b = set[Math.min(j + 1, set.length - 1)], k = a === b ? 0 : clamp((speed - a.speed) / (b.speed - a.speed), 0, 1);
      return { a, b, k, heading: Math.abs(heading), stride: lerp(a.stride, b.stride, k), hips: Math.abs(lerp(a.hips, b.hips, k)) * (ways(heading) ? -1 : 1) };
    });
    // so much of the second way that the two together go the way asked
    let part = 0;
    if (next.length > 1) {
      const [m, n] = next, way = Math.abs(this.way), goes = (p: number) => {
        const x = (m.heading - m.hips) * DEG, y = (n.heading - n.hips) * DEG, u = (1 - p) * m.stride, v = p * n.stride;
        return lerp(m.hips, n.hips, p) + Math.atan2(u * Math.sin(x) + v * Math.sin(y), u * Math.cos(x) + v * Math.cos(y)) / DEG;
      };
      for (let i = 0, by = 0.5; i < 12; i++, by /= 2) if (goes(part + by) < way) part += by;
    }
    next.forEach(({ a, b, k }, i) => {
      const p = i ? part : 1 - part;
      goal.set(a.name, p * (1 - k));
      if (a !== b) goal.set(b.name, p * k);
    });
    const all = this.every();
    // (a way that has nothing to do with the last one takes longer to come to: every step is another, and a foot has as much as a metre to go)
    const now = this.share.size === 0 || dt === Infinity, turns = [...this.share.keys()].some((n) => !cols.some((c) => c.rungs.some((r) => r.name === n))), most = dt / (turns ? TURNED : CHANGE);
    // (then all of them come to it together: each at a pace of its own, those that go are gone at once and what is left leaps to be the whole)
    let far = 0;
    if (turns) for (const r of all) far = Math.max(far, Math.abs((goal.get(r.name) ?? 0) - (this.share.get(r.name) ?? 0)));
    const by = far <= most ? 1 : most / far;
    for (const r of all) {
      const to = goal.get(r.name) ?? 0, was = this.share.get(r.name) ?? 0, w = now ? to : turns ? was + by * (to - was) : was + clamp(to - was, -most, most);
      if (w > 1e-4) this.share.set(r.name, w);
      else this.share.delete(r.name);
    }
    let steer = 0, sum = 0;
    for (const [name, w] of this.share) (steer += w * this.steers(CLIP_INFO[name].heading ?? 0)), (sum += w);
    const lies = this.flex.bearing.steer, to = steer / sum;
    this.flex.bearing.steer = now ? to : lies + clamp(to - lies, -ROUND * dt, ROUND * dt);
    const even = this.blend ? Math.min(1, Math.abs(this.way) / 5) : 0;
    this.even = now ? even : this.even + clamp(even - this.even, -dt / EVEN, dt / EVEN);
  }
  private even = 0;
  /**
   * Gaits that are down for longer and shorter are mixed foot on the ground with foot on the ground and flight with flight: each
   * a little ahead of the stride or behind it. Straight ahead they go by the stride alone, and it comes in over the first degrees.
   */
  private evens(): { on: number; off: number } {
    const on = this.even;
    let off = 0, sum = 0;
    if (on) for (const r of this.every()) {
      const w = this.share.get(r.name) ?? 0;
      (off += w * r.off), (sum += w);
    }
    return { on: sum ? on : 0, off: sum ? off / sum : 0.25 };
  }
  private every(): Rung[] {
    return [...this.rungs(), ...this.asides.flatMap((c) => c.rungs)];
  }
  /** What plays: the gait at its moment of the stride, and the jump over as much of it as it has. */
  private put(over = 0, fade = 0.25): void {
    const parts: MixPart[] = [];
    let sum = 0;
    for (const w of this.share.values()) sum += w;
    const { on, off } = this.evens(), v = this.u % 0.5, all = on ? this.every() : [];
    const at = (name: ClipName) => {
      if (!on) return this.u;
      const own = all.find((r) => r.name === name)!.off;
      return this.u + on * ((v < off ? (v * own) / off : own + ((v - off) * (0.5 - own)) / (0.5 - off)) - v);
    };
    if (over < 1) for (const [name, w] of this.share) parts.push({ name, weight: ((1 - over) * w) / sum, time: at(name) * CLIP_INFO[name].duration });
    if (over > 0) parts.push(...this.arcParts(over));
    this.lay(parts, fade);
  }
  private arcParts(over: number): MixPart[] {
    const a = this.arc!;
    return a.pair.map((name, i) => {
      const { up, down, off, stride } = timing(name), v = (this.u + (a.side ? 0.5 : 0)) % 1;
      const time = this.doing === 'jump' ? (this.airborne ? up + ((down - up) * a.t) / a.T : a.since > 0 ? down + a.since : a.from) : this.airborne ? up + ((down - up) * a.t) / a.T : a.since > 0 ? down + (v - 0.5) * stride : Math.min(v, off) * stride;
      return { name, weight: over * (i ? a.high : 1 - a.high), time: Math.min(time, CLIP_INFO[name].duration), mirror: a.side };
    });
  }
  private lay(parts: MixPart[], fade: number): void {
    const most = parts.reduce((a, b) => (b.weight > a.weight ? b : a));
    // (come to from something else, the clip goes by whoever stands between)
    if (!this.action || !this.mixing) this.action = this.play(most.name, { fade, at: most.time, mirror: most.mirror ?? false });
    this.mixing = true;
    if (!this.action) return void (this.clip = most.name);
    this.action = this.flex.mix(parts, fade);
    this.clip = this.flex.playing ?? most.name;
  }
  private mixing = false;
  private start(name: ClipName, opts: PlayOptions): void {
    this.mixing = false;
    this.action = this.play(name, opts);
    this.clip = name;
    this.share.clear();
    this.kind = '';
    this.back = false;
    this.flex.bearing.steer = 0;
  }

  /** The trunk's lean: how it speeds up, and how it turns. */
  private pull(ahead: number, aside: number): void {
    const b = this.flex.bearing.pull;
    (b.ahead = ahead), (b.aside = aside);
  }
  private feel(dt: number, was: number): void {
    if (dt <= 0) return;
    const K = this.flex.rig.params.height / 1.75, e = this.flex.object.matrixWorld.elements, yaw = Math.atan2(e[8], e[10]);
    let turn = isNaN(this.yaw) ? 0 : yaw - this.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn)) / dt;
    this.yaw = yaw;
    const k = 1 - Math.exp(-dt / 0.09), grip = this.airborne ? 0 : 1;
    this.pushed += (clamp((this.speed - was) / dt / K, -14, 10) * grip - this.pushed) * k;
    this.bank += (clamp((turn * this.speed) / GRAVITY / K, -0.5, 0.5) * grip - this.bank) * k;
    const tip = this.lean * this.pushed * (this.pushed > 0 ? 1.5 : 1), a = this.way * DEG;
    this.pull(this.way ? tip * Math.cos(a) : tip, this.lean * this.bank * 26 + (this.way ? tip * Math.sin(a) : 0));
  }

  /**
   * Call each frame before the flexoid's own `update`, with the speed wanted; gives the speed to move at. `now`: it is
   * moved at that speed by something else, and only the legs are to go with it.
   */
  update(dt: number, want: number, now = false): number {
    const was = this.speed;
    this.go(dt, Math.max(0, want), now);
    this.feel(dt, was);
    return this.speed;
  }

  private go(dt: number, want: number, now: boolean): void {
    const K = this.flex.rig.params.height / 1.75;
    // (baked again for new proportions, the clip goes on in another action)
    if (this.action) this.action = this.flex.renewed(this.action);
    if (this.doing === 'roll') {
      const a = this.action;
      if (a && a.time < a.getClip().duration - Math.max(dt * a.timeScale, 1e-3)) return;
      this.doing = 'gait';
      this.u = 0;
      this.mixing = false;
      if (want > 0.14 * K) return this.shares(this.speed, Math.max(want, this.speed), Infinity), this.put(0, 0.2);
      return this.start(this.idle, { fade: 0.25 }), void (this.speed = 0);
    }
    if (this.asked && (this.patience -= dt) < 0) this.asked = null;
    const moving = this.share.size > 0;
    if (this.asked === 'roll') {
      this.asked = null;
      if (CLIP_INFO.Roll) {
        this.doing = 'roll';
        // rolled at the speed it came in with, as far as a roll can be hurried or held back
        const own = this.speedOf('Roll');
        this.rate = clamp(this.speed / own, 0.8, 1.3);
        this.start('Roll', { fade: 0.12, speed: this.rate });
        this.speed = own * this.rate;
        return;
      }
    }
    if (this.doing === 'jump') return this.spring(dt, want);
    const asked = this.asked as { far?: number; height?: number } | null;
    if (!moving && asked) {
      this.asked = null;
      this.doing = 'jump';
      this.speed = 0;
      this.arc = this.arcOf(STANDING, asked.height, 0, false, CROUCHED);
      this.mixing = false;
      return this.lay(this.arcParts(1), 0.12);
    }

    // ---- the speed: as fast as a body picks it up and loses it ----
    if (this.doing === 'leap' && this.airborne) return this.fly(dt, want);
    if (!moving && want < 0.14 * K) {
      if (this.clip !== this.idle) this.start(this.idle, { fade: 0.25 });
      this.speed = 0;
      return;
    }
    const most = this.most * this.stride, up = this.accel * K * dt, down = this.brake * K * dt;
    want = Math.min(want, most);
    let speed = this.toward(want, up, down, now || !moving);
    if (now) speed = want;
    // (it comes to a stand out of a slow step, not out of a run)
    if (want < 0.14 * K && speed < 0.45 * K && this.doing === 'gait') {
      this.start(this.idle, { fade: 0.3 });
      this.speed = 0;
      return;
    }
    // ---- the gait for it, and the stride that takes it that far ----
    const first = !moving;
    this.shares(speed / this.stride, Math.max(want, speed) / this.stride, first ? Infinity : dt);
    // (no gait is played slower than it can be watched: a run sets off at half a jog)
    const least = this.columns().of.flatMap((c) => c.rungs).find((r) => r.kind === this.kind)!;
    speed = Math.max(speed, (least.kind === 'walk' ? 0.35 : 0.5) * least.speed * this.stride);
    this.speed = speed;
    // the first step: the body is over one foot and the other is on its way past it, which is nearest to standing
    // (standing on the right leg, as Idle does, it is the left that goes first)
    if (first) this.u = least.name in GAIT ? 0.5 + GAIT[least.name as GaitName].down * 0.5 : least.name in FACED ? 0.5 + FACED[least.name].down * 0.5 : 0;
    // (told to jump, its steps up to the push are shorter and quicker: it is off the ground the sooner)
    if (asked && asked.far === undefined) this.hurry = this.kind === 'walk' ? HURRY : 0.85;
    else if (this.doing === 'gait' || this.arc?.since) this.hurry = Math.min(1, this.hurry + dt / 0.2);
    const step = (speed * dt) / this.length(true) / this.hurry;
    if (asked && this.doing === 'gait') {
      const pair = this.leapsAt(), v = this.u % 0.5;
      if (pair && v < GATHER * timing(pair[0]).off) {
        this.asked = null;
        this.doing = 'leap';
        this.arc = this.arcOf(pair, asked.height, asked.far ?? 0, this.u >= 0.5, v);
      }
    }
    if (this.doing === 'leap') return this.strides(step, dt);
    this.u = (this.u + step) % 1;
    this.put(0);
  }

  /** The speed a moment later, and the way with it: a body that is to go another way gets round as fast as it picks up speed and loses it. */
  private toward(want: number, up: number, down: number, now: boolean): number {
    const to = wrap(this.heading), a = (to - this.way) * DEG;
    if (!a || now) return (this.way = to), clamp(want, this.speed - down, this.speed + up);
    let ahead = want * Math.cos(a) - this.speed, aside = want * Math.sin(a);
    const l = hyp(ahead, aside), k = Math.min(1, (ahead < 0 ? down : up) / Math.max(l, 1e-9));
    (ahead = this.speed + ahead * k), (aside *= k);
    const speed = hyp(ahead, aside);
    // (one that turns back on itself is at a stand for a moment, and sets off the other way)
    if (want > 0 && (k === 1 || (ahead < 0.5 * (this.flex.rig.params.height / 1.75) && Math.cos(a) < 0.3))) return (this.way = to), speed;
    this.way = wrap(this.way + Math.atan2(aside, ahead) / DEG);
    return speed;
  }

  /** A jump `height` metres high or `far` metres long, out of the clips that are drawn for it. */
  private arcOf(pair: Pair, height: number | undefined, far: number, side: boolean, from: number): NonNullable<Locomotion['arc']> {
    const K = this.flex.rig.params.height / 1.75, low = timing(pair[0]).air, top = timing(pair[1]).air;
    // (each step of a run is a leap already: a jump out of one is no shorter than that)
    let own = 0, sum = 0;
    for (const [name, w] of this.share) (sum += w), (own += name in GAIT ? w * Math.max(0, 0.5 - GAIT[name as GaitName].down) * GAIT[name as GaitName].time : 0);
    const T0 = sum ? own / sum : 0;
    const T = Math.max(T0 && 1.12 * T0, height !== undefined ? aloft(clamp(height / K, HEIGHTS[0], HEIGHTS[1]), pair === STANDING) : clamp(far / Math.max(this.speed, 1e-3), low, HANG * low));
    const high = clamp((T * T - low * low) / (top * top - low * low), 0, 1);
    return { pair, high, T, drawn: lerp(low * low, top * top, high), t: 0, side, from, since: 0 };
  }
  /** Off the ground: how far above its clips the body is, for being up for longer than they are (a thrown thing's height). */
  private aloft(): void {
    const a = this.arc!, k = a.t / a.T;
    this.flight = a.T - a.t;
    this.rise = 0.5 * GRAVITY * (this.flex.rig.params.height / 1.75) * (a.T * a.T - a.drawn) * k * (1 - k);
  }
  private landed(over: number): void {
    const a = this.arc!;
    this.airborne = false;
    this.flight = this.rise = 0;
    a.since = Math.max(over, 1e-6);
  }

  /** In a leap with a foot on the ground: the strides up to the push, and the first after it. */
  private strides(step: number, dt: number): void {
    const a = this.arc!, off = timing(a.pair[0]).off, half = a.side ? 0.5 : 0;
    const v = (this.u + half) % 1;
    if (!a.since) {
      if (v + step < off) {
        this.u = (this.u + step) % 1;
        return this.put(smoothstep(0, 1, (v + step - a.from) / (off - a.from)));
      }
      // it pushes off
      a.t = Math.min(((v + step - off) / Math.max(step, 1e-6)) * dt, a.T);
      this.u = (off + half) % 1;
      this.airborne = true;
      this.aloft();
      return this.put(1);
    }
    a.since += dt;
    this.u = (this.u + step) % 1;
    const left = 1 - smoothstep(0, 1, a.since / OUT);
    if (left <= 0 || (this.u + half) % 1 < 0.5) (this.arc = null), (this.doing = 'gait');
    this.put(this.arc ? left : 0);
  }
  private fly(dt: number, want: number): void {
    const a = this.arc!;
    a.t += dt;
    if (a.t >= a.T) {
      this.landed(a.t - a.T);
      this.u = (0.5 + (a.side ? 0.5 : 0)) % 1;
      // (it comes down into the gait it goes on in)
      this.shares(this.speed / this.stride, Math.max(want, this.speed) / this.stride, Infinity);
      this.u = (this.u + (this.speed * a.since) / this.length()) % 1;
    } else this.aloft();
    this.put(1);
  }
  /** The jump on the spot: its crouch, its flight and its landing, and off again from that where it is to go. */
  private spring(dt: number, want: number): void {
    const a = this.arc!, up = timing(a.pair[0]).up;
    if (this.airborne) {
      a.t += dt;
      if (a.t >= a.T) this.landed(a.t - a.T);
      else this.aloft();
    } else if (!a.since) {
      // (told to jump it is quicker about its crouch than one that takes its time over it)
      a.from += dt * (a.from < 0.4 ? 1.7 : HASTE);
      if (a.from >= up) (this.airborne = true), (a.t = Math.min((a.from - up) / HASTE, a.T)), this.aloft();
    } else a.since += dt;
    const K = this.flex.rig.params.height / 1.75, end = Math.max(...a.pair.map((n) => CLIP_INFO[n].duration - timing(n).down));
    if (a.since > (want > 0.14 * K ? 0.2 : end)) {
      this.doing = 'gait';
      this.arc = null;
      this.mixing = false;
      if (want <= 0.14 * K) this.start(this.idle, { fade: 0.25 });
      return;
    }
    this.lay(this.arcParts(1), 0.12);
  }
}

/** Seconds in the air for a jump so high (metres at 1.75 m): up and down again, and on the spot, where the landing is taken deep in the knees, a little further down than up. */
function aloft(height: number, deep: boolean): number {
  return Math.sqrt((2 * height) / GRAVITY) + Math.sqrt((2 * (height + (deep ? Math.min(0.25, 0.07 + 0.3 * height) : 0))) / GRAVITY);
}
/** The part of the way to the push-off that a leap may still be joined in: later than that there is no time to gather for it, and it goes off the next foot. */
const GATHER = 0.6;
const TIMES = new Map<ClipName, { up: number; down: number; air: number; off: number; stride: number }>();
/** When a jump's clip leaves the ground and meets it, and for one out of a gait the seconds of that gait's stride and the moment of it (0..1) the foot pushes off. */
function timing(name: ClipName): { up: number; down: number; air: number; off: number; stride: number } {
  let t = TIMES.get(name);
  if (!t) {
    const info = CLIP_INFO[name], at = (kind: string) => info.marks!.find((m) => m.kind === kind)!.t, up = at('leap'), down = at('land');
    const stride = info.from ? CLIP_INFO[info.from as ClipName].duration : 1;
    TIMES.set(name, (t = { up, down, air: down - up, off: up / stride, stride }));
  }
  return t;
}
