import type { AnimationAction } from 'three';
import { CLIP_INFO, ClipName } from './anim/clips';
import type { Flexoid, PlayOptions } from './Flexoid';

/** A gait and the jump that is taken out of it without stopping. */
const LEAPS: Partial<Record<ClipName, ClipName>> = { Walk: 'Hop', Jog: 'Leap', Run: 'Leap', Sprint: 'Bound' };
/** How much longer than its clip has it a leap may be in the air, to get further (`leap(far)`): past that no body throws itself. */
const HANG = 1.6, G = 9.81;

export interface LocomotionOptions {
  /** The gaits it goes through, slowest first. Default: Walk, Jog, Run, Sprint. */
  gaits?: ClipName[];
  /** What it does standing still. Default: Idle. */
  idle?: ClipName;
  /** Plays a clip, where something stands between this and the flexoid (it must pass `at` and `mirror` on). Default: `flexoid.play`. */
  play?: (name: ClipName, opts: PlayOptions) => AnimationAction | null;
}

/**
 * Getting about at any speed without a break in the step: give it the speed you want each frame and move the character
 * at the speed it gives back. It picks the gait for that speed, plays it faster or slower to fit, and changes from one
 * gait to the next at the same moment of the stride, so no foot is ever jerked to another place. `leap()` takes a jump out
 * of whatever gait it is in, off the foot that is on the ground, and comes back into the gait in step (`leap(3)`: one that
 * flies three metres, and goes as high as that takes: see `rise`); `roll()` goes over the shoulders and up into it again. The speeds are this body's own (`getClip(name).userData.speed`: the old and the
 * heavy make less of each gait), in metres a second for a figure of its height.
 *
 *     const go = new Locomotion(flexoid);
 *     // each frame, before flexoid.update(dt):
 *     const speed = go.update(dt, wanted);
 *     character.position.addScaledVector(forward, speed * dt);
 */
export class Locomotion {
  readonly gaits: ClipName[];
  readonly idle: ClipName;
  /** The clip it is playing, and whether both feet are off the ground in a leap. */
  clip: ClipName | '' = '';
  airborne = false;
  /** In a leap with both feet off the ground: the seconds until one comes down. 0 otherwise. */
  flight = 0;
  /**
   * In a leap that flies further than its clip does (`leap(far)`): how far the body is above where the clip has it at
   * this moment, metres. It goes no faster through the air than it ran, so it is up for longer, and a thing that is up
   * for longer has been thrown higher: add this to the height the character is at. 0 otherwise.
   */
  rise = 0;
  /** The speed over the ground the feet are drawn for at this moment. */
  speed = 0;
  /**
   * How much of a gait's own stride is taken, where something else shortens it: the treads of a flight of stairs, a load
   * carried. The legs are played as fast as for the full stride and a `Planter` keeps the feet where they come down.
   */
  stride = 1;
  private action: AnimationAction | null = null;
  private doing: 'gait' | 'leap' | 'roll' = 'gait';
  private mirrored = false;
  private asked: 'leap' | 'roll' | null = null;
  private patience = 0;
  private far = 0;
  private hang = 1;
  private rate = 1;
  private play: NonNullable<LocomotionOptions['play']>;

  constructor(private flex: Flexoid, opts: LocomotionOptions = {}) {
    this.gaits = opts.gaits ?? ['Walk', 'Jog', 'Run', 'Sprint'];
    this.idle = opts.idle ?? 'Idle';
    this.play = opts.play ?? ((name, o) => flex.play(name, o));
  }

  /** A gait's speed over the ground on this body. */
  speedOf(name: ClipName): number {
    return ((this.flex.getClip(name).userData.speed as number | undefined) ?? CLIP_INFO[name].speed ?? 0) * (this.flex.rig.params.height / 1.75);
  }
  /** In a leap or a roll: it will not change its mind until that is done. */
  get busy(): boolean {
    return this.doing !== 'gait';
  }
  /**
   * A jump at the next moment a foot can push off for it: within a fifth of a second. Standing, the jump on the spot.
   * `far`: the metres it has to fly, where that is more than the leap of its gait (`leapIn().air`, and no more than
   * its `most`): it is in the air for as long as that takes at the speed it goes, and `rise` is how much higher.
   */
  leap(far = 0): void {
    if (!this.busy) (this.asked = 'leap'), (this.patience = 0.6), (this.far = far);
  }
  roll(): void {
    if (!this.busy) (this.asked = 'roll'), (this.patience = 0.6);
  }
  /** Something else was played on the flexoid: this begins again from whatever that left. */
  reset(): void {
    this.clip = '';
    this.action = null;
    this.doing = 'gait';
    this.asked = null;
    this.airborne = false;
    this.flight = this.rise = 0;
    this.hang = 1;
    this.speed = 0;
  }
  /**
   * What a leap asked for now would be, in metres over the ground at the speed it goes: how far off its push-off is
   * (`to`), how far apart two chances to push off are (`step`: the feet come down where they come down, and a leap
   * begins on one of them; `own` of that is the leap's own run-up, which a shorter `stride` does not shorten), and how
   * far it flies (`air`; `most`: at the furthest, asked for with `leap(far)`). Null where it is not in a gait that has a
   * leap, or is in one. For whoever has an edge to leap from: asked while the push-off is still short of the edge and
   * the one after is not.
   */
  leapIn(): { to: number; step: number; own: number; air: number; most: number } | null {
    const a = this.action, gait = this.clip as ClipName, leap = LEAPS[gait];
    if (this.busy || !a || !leap || !this.gaits.includes(gait)) return null;
    const info = CLIP_INFO[leap], marks = info.marks ?? [], up = marks.find((m) => m.kind === 'leap')?.t, down = marks.find((m) => m.kind === 'land')?.t;
    if (up === undefined || down === undefined) return null;
    const stride = CLIP_INFO[(info.from as ClipName) ?? 'Run'].duration, off = up / stride - 0.04, into = this.phase() % 0.5, own = this.speedOf(leap);
    const half = (0.5 * a.getClip().duration * this.speed) / Math.max(a.timeScale, 1e-3);
    // (begun at once, the leap is joined where the stride is; else at the next foot down, from its beginning)
    return { to: into < off ? (up - into * stride) * own : ((0.5 - into) / 0.5) * half + up * own, step: (1 - 2 * off) * half + off * stride * own, own: off * stride * own, air: (down - up) * own, most: HANG * (down - up) * own };
  }

  private start(name: ClipName, opts: PlayOptions): void {
    this.action = this.play(name, opts);
    this.clip = name;
  }
  /** Where in its stride the gait is, 0..1 from the left foot coming down; as the body goes, so with a mirrored clip the right. */
  private phase(): number {
    const a = this.action;
    if (!a || !this.gaits.includes(this.clip as ClipName)) return 0;
    return (a.time / a.getClip().duration + (this.mirrored ? 0.5 : 0)) % 1;
  }
  private gaitFor(want: number): ClipName {
    const g = this.gaits, s = g.map((n) => this.speedOf(n));
    if (want < s[0] * 0.2) return this.idle;
    let i = Math.max(0, g.indexOf(this.clip as ClipName));
    // it stays in the gait it has until the speed is clearly another's
    while (i < g.length - 1 && want > Math.sqrt(s[i] * s[i + 1]) * (g[i] === this.clip ? 1.06 : 1)) i++;
    while (i > 0 && want < Math.sqrt(s[i] * s[i - 1]) * (g[i] === this.clip ? 0.94 : 1)) i--;
    return g[i];
  }

  /** Call each frame before the flexoid's own `update`, with the speed wanted; gives the speed to move at. */
  update(dt: number, want: number): number {
    // (baked again for new proportions, the clip goes on in another action)
    const a = this.action && (this.action = this.flex.renewed(this.action));
    if (this.busy && a) {
      const clip = a.getClip(), marks = CLIP_INFO[this.clip as ClipName].marks ?? [];
      const up = marks.find((m) => m.kind === 'leap')?.t, down = marks.find((m) => m.kind === 'land')?.t;
      const flew = this.airborne;
      this.airborne = this.doing === 'leap' && up !== undefined && down !== undefined && a.time >= up && a.time < down;
      // one that has further to fly than its clip does is up for as long as that takes: the clip is played that much
      // slower while no foot is down, and the body is that much higher than the clip has it (a thrown thing's height)
      if (this.airborne && !flew) this.hang = Math.min(Math.max(this.far / Math.max((down! - up!) * this.speedOf(this.clip as ClipName), 1e-3), 1), HANG);
      const rate = (a.timeScale = this.rate / (this.airborne ? this.hang : 1)), now = this.airborne ? (Math.min(a.time + dt * rate, down!) - up!) / rate : 0;
      this.flight = this.airborne ? (down! - a.time) / rate : 0;
      this.rise = this.airborne ? 0.5 * G * (this.flex.rig.params.height / 1.75) * Math.max(0, 1 - rate * rate) * now * ((down! - up!) / rate - now) : 0;
      if (a.time < clip.duration - Math.max(dt * a.timeScale, 1e-3)) return this.speed;
      // done: into the gait where the clip leaves the feet
      const gait = want > 0.2 ? this.gaitFor(want) : this.idle, was = this.doing;
      this.doing = 'gait';
      this.airborne = false;
      this.flight = this.rise = 0;
      this.hang = 1;
      if (gait === this.idle) this.start(gait, { fade: 0.25 });
      else this.start(gait, { fade: was === 'leap' ? 0.12 : 0.2, mirror: this.mirrored, at: 0 });
    }
    const moving = this.gaits.includes(this.clip as ClipName);
    if (this.asked && (this.patience -= dt) < 0) this.asked = null;
    if (this.asked === 'roll' && CLIP_INFO.Roll) {
      this.asked = null;
      this.doing = 'roll';
      this.mirrored = false;
      // rolled at the speed it came in with, as far as a roll can be hurried or held back
      const own = this.speedOf('Roll'), rate = (this.rate = Math.min(Math.max(this.speed / own, 0.8), 1.3));
      this.start('Roll', { fade: 0.12, speed: rate });
      return (this.speed = own * rate);
    }
    if (this.asked === 'leap') {
      const leap = moving ? LEAPS[this.clip as ClipName] : undefined;
      if (!moving) {
        this.asked = null;
        this.doing = 'leap';
        this.mirrored = false;
        this.rate = 1;
        this.far = 0;
        this.start('Jump', { fade: 0.1 });
        return (this.speed = 0);
      }
      if (leap) {
        // the leap begins as its gait goes: it is joined at the same moment of the stride, while the foot that will push off is still down
        const info = CLIP_INFO[leap], stride = CLIP_INFO[(info.from as ClipName) ?? 'Run'].duration;
        const off = (info.marks?.find((m) => m.kind === 'leap')?.t ?? 0) / stride - 0.04;
        const u = this.phase(), side = u >= 0.5;
        const into = u - (side ? 0.5 : 0);
        if (into < off) {
          const rate = (this.rate = Math.min(Math.max(this.speed / Math.max(this.speedOf(leap), 0.1), 0.85), 1.15));
          this.asked = null;
          this.doing = 'leap';
          this.mirrored = side;
          this.start(leap, { fade: 0.1, mirror: side, at: into * stride, speed: rate });
          return (this.speed = this.speedOf(leap) * rate);
        }
      }
    }
    const gait = this.gaitFor(want);
    if (gait !== this.clip) {
      const u = this.phase();
      if (gait === this.idle) this.start(gait, { fade: 0.25 });
      // the next gait is joined at the moment of the stride this one is in
      else this.start(gait, { fade: 0.22, mirror: false, at: moving ? u * CLIP_INFO[gait].duration : 0 });
      this.mirrored = false;
    }
    if (gait === this.idle) return (this.speed = 0);
    const own = this.speedOf(gait) * this.stride, rate = Math.min(Math.max(want / own, 0.45), 1.4);
    if (this.action) this.action.timeScale = rate;
    return (this.speed = own * rate);
  }
}
