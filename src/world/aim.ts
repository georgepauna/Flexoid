import { Matrix4, Quaternion, Vector3 } from 'three';
import type { BoneName } from '../core/bones';
import type { AnimationAction, Bone, Object3D } from 'three';
import { clampShoulder, clampSpine, limiting } from '../anim/limits';
import { CLIP_INFO, type ClipName } from '../anim/clips';
import { clamp, DEG, hyp, smoothstep } from '../core/math';
import { clipsOwn, forget, madeOf, stillOurs, turnBone } from './legs';

/** What an `Aimer` needs of a character: a `Flexoid` is one. */
export interface Aiming {
  readonly object: Object3D;
  readonly grips: Record<'L' | 'R', Object3D>;
  getBone(name: BoneName): Bone;
}

const from = new Quaternion(), want = new Quaternion(), delta = new Quaternion(), root = new Quaternion(), rest = new Quaternion(), qa = new Quaternion(), qb = new Quaternion(), spineWas = new Quaternion(), chestWas = new Quaternion(), before = new Quaternion();
const all = new Quaternion();
const fwd = new Vector3(), up = new Vector3(), side = new Vector3(), now = new Vector3(), m = new Matrix4();
/** Upright along a line: `yaw` degrees to the left of straight ahead and `pitch` up. */
function along(out: Quaternion, yaw: number, pitch: number): Quaternion {
  const y = yaw * DEG, p = pitch * DEG;
  fwd.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
  side.set(Math.cos(y), 0, -Math.sin(y));
  up.crossVectors(fwd, side);
  return out.setFromRotationMatrix(m.makeBasis(side, up, fwd));
}

/**
 * What of a body is turned to aim: `barrel`, the trunk, until what is in the hand points along the line itself; `trunk`, the trunk by as
 * much as the line is off straight ahead, with both hands on one thing (a bow, a long hammer); `L`, `R`, `both`, the arm that throws,
 * casts or strikes, half of it from the trunk and the rest at the shoulder.
 */
export type AimWay = 'barrel' | 'trunk' | 'L' | 'R' | 'both';

/** The clips that have a gun or a crossbow on its line: its nose is what is aimed. */
const BARREL: readonly ClipName[] = ['AimPistol', 'FirePistol', 'AimRifle', 'FireRifle', 'AimKneel', 'FireKneel', 'AimCrossbow', 'ShootCrossbow', 'AimBehind', 'ShootBehind', 'AimGun', 'FireGun', 'ShoulderFire', 'DownFire', 'ViewFire', 'ViewFireAim'];
/** Where an arm points at the moment it sends something off, from its shoulder to its hand: degrees to the left and up. Anything else is taken to go straight ahead. */
export const AIM_LINES: Partial<Record<ClipName, readonly [yaw: number, pitch: number]>> = { Cast: [40, -15], WandCast: [-1, -5], Channel: [0, -7], CastQuick: [8, -5], BurstQuick: [0, -8], ChannelQuick: [0, -8] };

/** How a clip is aimed; null for one that sends nothing off and strikes nothing with a hand. */
export function aimWay(clip: ClipName): AimWay | null {
  if (BARREL.includes(clip)) return 'barrel';
  if (clip === 'Channel' || clip === 'ChannelQuick') return 'both';
  const { marks = [], hands } = CLIP_INFO[clip], does = (b: BoneName) => marks.some((m) => (m.kind === 'launch' || m.kind === 'strike') && m.bone === b), l = does('LeftHand'), r = does('RightHand');
  if (!l && !r) return null;
  return hands?.L?.grip === 'support' || hands?.R?.grip === 'support' || clip === 'Shoot' ? 'trunk' : l && r ? 'both' : l ? 'L' : 'R';
}

/**
 * A gun held on its target whatever the legs do: the whole of a body above the hips, arms, gun and head as the clip has
 * them on each other, is turned at the waist until the barrel points where it is told. Laid over `AimGun` (or any clip
 * that has a gun in its hands), standing or as a gesture over a gait, it takes out what the hips put into the barrel and
 * puts in the target:
 *
 *     go.update(dt, speed);                       // Locomotion: Walk, Sneak, StrafeLeft …
 *     flexoid.gesture('AimGun');                  // once: the arms, the trunk and the head over the gait
 *     const aim = new Aimer(flexoid);             // once
 *     flexoid.update(dt);
 *     aim.yaw = …; aim.pitch = …;                 // every frame: degrees to the figure's left, and up
 *     aim.update();
 *     feet.update(dt);                            // a Planter after it, as ever
 *
 * The barrel is then on that line exactly while the waist can follow: 40 degrees up, 60 down, 60 to the left and 15 to the right of where
 * the figure faces (it stands with its left side ahead). Past that it stops where a back stops, and `short` says by how
 * much it misses: turn the figure itself towards what it aims at, as the legs of a gait want anyway.
 */
export class Aimer {
  /** Where the barrel points, degrees from where the figure faces: to its left, and up. */
  yaw = 0;
  pitch = 0;
  /** Leant out of cover: degrees over to its left (minus: to its right), about the line of the barrel, which stays on its target. 25 is far out. */
  lean = 0;
  /** How much of it is laid on, 0 to 1: for easing it in and out with the gesture under it. */
  weight = 1;
  /** By how many degrees the barrel missed what was asked, after the last `update`. */
  short = 0;
  /** What is turned; and for all but the barrel, where that points by itself (`AIM_LINES`), degrees to the left and up. */
  way: AimWay = 'barrel';
  line: readonly [yaw: number, pitch: number] = [0, 0];
  /** How much the arm goes by where it points itself and not by `line`, 0 to 1: at the moment of a throw it is on the line asked for however a gait has the chest under it. */
  home = 0;

  /** `hand`: the one that has the gun (`L` for a left-hander). */
  constructor(private f: Aiming, public hand: 'L' | 'R' = 'R') {}

  /** After `flexoid.update(dt)`, every frame. */
  update(): void {
    const spine = this.f.getBone('Spine'), chest = this.f.getBone('Chest'), grip = this.f.grips[this.hand];
    clipsOwn(spine);
    clipsOwn(chest);
    this.short = 0;
    const arms = (['Left', 'Right'] as const).map((s) => this.f.getBone(`${s}UpperArm`));
    for (const a of arms) if (stillOurs(a)) clipsOwn(a), forget(a);
    if (this.weight <= 0) return void (forget(spine), forget(chest));
    this.f.object.updateWorldMatrix(true, true);
    // the way it should lie, in the scene: along the line asked for, upright but for the lean
    this.f.object.getWorldQuaternion(root);
    const D = DEG, barrel = this.way === 'barrel';
    along(want, this.yaw, this.pitch).multiply(qa.setFromAxisAngle(up.set(0, 0, 1), -this.lean * D)).premultiply(root);
    // the way it lies: its barrel, and upright about it (how the clip has the gun laid over is the clip's)
    if (barrel) {
      now.set(0, 0, 1).applyQuaternion(grip.getWorldQuaternion(from)).applyQuaternion(qa.copy(root).invert());
      side.set(now.z, 0, -now.x).normalize();
      up.crossVectors(now, side);
      from.setFromRotationMatrix(m.makeBasis(side, up, now));
    } else along(from, this.line[0], this.line[1]);
    from.premultiply(root);
    delta.copy(want).multiply(from.invert());
    if (this.weight < 1) delta.slerp(rest.identity(), 1 - this.weight);
    all.copy(delta);
    if (!barrel && this.way !== 'trunk') delta.slerp(rest.identity(), 0.5);
    // the waist takes half of the turn and the chest the rest of it, and all that hangs on the chest goes along
    spineWas.copy(spine.quaternion);
    chestWas.copy(chest.quaternion);
    const hips = spine.parent!.getWorldQuaternion(qb);
    before.copy(hips).multiply(spine.quaternion).multiply(chest.quaternion);
    want.copy(delta).multiply(before);
    qa.copy(hips).multiply(spine.quaternion);
    spine.quaternion.copy(delta.slerp(rest.identity(), 0.5).multiply(qa)).premultiply(from.copy(hips).invert());
    chest.quaternion.copy(hips).multiply(spine.quaternion).invert().multiply(want);
    if (limiting.on) clampSpine(spine.quaternion, chest.quaternion);
    // what a back would not do
    from.copy(hips).multiply(spine.quaternion).multiply(chest.quaternion);
    this.short = from.angleTo(want) / D;
    spine.updateWorldMatrix(false, true);
    madeOf(spine, spineWas);
    madeOf(chest, chestWas);
    if (!barrel && this.way !== 'trunk') {
      // and what the trunk has not done of it, the arm does at its shoulder: the line from there to the hand is turned by just as much as was asked
      const rests = all.multiply(from.multiply(before.invert()).invert()), acts = (i: number) => this.way !== (i ? 'L' : 'R');
      if (this.home > 0) {
        // (of two arms, the line between them)
        now.set(0, 0, 0);
        for (const [i, a] of arms.entries()) if (acts(i)) now.add(this.f.getBone(i ? 'RightHand' : 'LeftHand').getWorldPosition(side).sub(a.getWorldPosition(up)).normalize());
        along(want, this.yaw, this.pitch);
        rests.premultiply(qa.setFromUnitVectors(now.normalize().applyQuaternion(rests), fwd.applyQuaternion(root)).slerp(rest.identity(), 1 - this.home * this.weight));
      }
      this.short = 0;
      for (const [i, a] of arms.entries()) {
        if (!acts(i)) continue;
        spineWas.copy(a.quaternion);
        turnBone(a, rests);
        if (limiting.on) {
          chestWas.copy(a.quaternion);
          clampShoulder(i === 1, a.parent!.quaternion, a.quaternion);
          this.short = Math.max(this.short, chestWas.angleTo(a.quaternion) / D);
          a.updateWorldMatrix(false, true);
        }
        madeOf(a, spineWas);
      }
    }
    if (this.short < 0.01) this.short = 0;
  }

  /** Gives the trunk back to the clip. */
  release(): void {
    for (const b of ['Spine', 'Chest', 'LeftUpperArm', 'RightUpperArm'] as const) if (stillOurs(this.f.getBone(b))) clipsOwn(this.f.getBone(b)), forget(this.f.getBone(b));
  }
}

/** What a `Pointer` needs of a character: a `Flexoid` is one. */
export interface Pointing extends Aiming {
  /** What plays, and what is laid over it. */
  readonly playing: ClipName | null;
  readonly gestures: ClipName[];
  readonly clipTime: number;
  readonly clipMirrored: boolean;
  readonly gestureActions: AnimationAction[];
}

/** Past so much to a side a target is behind, and the arms go back to their clip; and are aimed again once it is less than the other: degrees. */
const LOST = 120, FOUND = 100;
/** Seconds before a launch from which the arm goes over to its line, how long it stays on it, and in how many it leaves it again; and how soon it is on it in a clip with no such moment. */
const HOMES = 0.3, HOLDS = 0.06, LEAVES = 0.35, COMES = 0.25;
/** Seconds: how soon an aim is laid on and let go of, and how soon it follows one that has jumped; and degrees a second that it keeps up with. */
const EASE = 0.07, FOLLOW = 0.05, SWINGS = 180;

/**
 * What a body sends off, or strikes with, aimed at a point or by two angles, whatever clip has it: a crossbow, a bow, a spell, a thrown
 * stone, a blow. Which clip is playing or laid over says how (`aimWay`), and a clip that has nothing to aim is left as it is:
 * an aim can stay set all through a fight.
 *
 *     const aim = new Pointer(flexoid);
 *     aim.at = target;                            // a point in the scene, and it may move; or aim.yaw = …, aim.pitch = …, aim.on = true
 *     flexoid.update(dt);
 *     aim.update(dt);
 */
export class Pointer {
  /** What is aimed at, a point in the scene; null: `yaw` and `pitch` say where, while `on`. */
  at: Vector3 | null = null;
  on = false;
  /** Degrees to the left of where the figure faces, and up from the level. With a point given, what that comes to. */
  yaw = 0;
  pitch = 0;
  /** What does it. */
  readonly aimer: Aimer;
  private way: AimWay | null = null;
  private lost = false;
  /** Where the line begins, in the figure's own frame: the grip, or the shoulder. (It moves with the trunk: the last frame's is this one's.) */
  private readonly start = new Vector3();

  constructor(private f: Pointing) {
    this.aimer = new Aimer(f);
    this.aimer.weight = 0;
  }

  /** By how many degrees the body fell short of what was asked, after the last `update`. */
  get short(): number {
    return this.aimer.short;
  }

  /** After `flexoid.update(dt)`, every frame. */
  update(dt: number): void {
    const { f, aimer } = this, e = (s: number) => (dt > 0 ? 1 - Math.exp(-dt / s) : 0);
    // what there is to aim: the gesture that came last of those that do, or else the clip under them
    let way: AimWay | null = null, line: readonly [number, number] = [0, 0], turned = false, home = 0, soon = 0;
    const names = f.gestures, actions = f.gestureActions;
    for (let i = names.length - 1; i >= -1 && !way; i--) {
      const clip = i < 0 ? f.playing : names[i];
      if (!clip || !(way = aimWay(clip))) continue;
      turned = i < 0 ? f.clipMirrored : !!actions[i]?.getClip().userData?.mirrored;
      line = AIM_LINES[clip] ?? line;
      if (!AIM_LINES[clip]) continue;
      // (one that sends nothing off at a moment of its own comes onto its line and stays there)
      const m = CLIP_INFO[clip].marks?.find((m) => m.kind === 'launch'), late = m ? (i < 0 ? f.clipTime : (actions[i]?.time ?? 0)) - m.t : 0;
      home = m ? smoothstep(0, 1, late < 0 ? 1 + late / HOMES : 1 - (late - HOLDS) / LEAVES) : 1;
      soon = m ? 0 : COMES;
    }
    const begins = !aimer.weight || !this.way;
    if (begins) aimer.home = soon ? 0 : home;
    else if (way !== this.way) aimer.home *= 1 - e(EASE);
    else aimer.home = soon ? aimer.home + (home - aimer.home) * e(soon) : home;
    if (turned) (line = [-line[0], line[1]]), (way = way === 'L' ? 'R' : way === 'R' ? 'L' : way);
    const wants = !!(this.at || this.on);
    if (!aimer.weight) {
      if (!wants || !way) return void ((this.way = null), aimer.update());
      this.lost = false;
    }
    if (way && (begins || way === this.way)) {
      this.way = aimer.way = way;
      aimer.hand = turned ? 'L' : 'R';
      aimer.line = begins ? line : [aimer.line[0] + (line[0] - aimer.line[0]) * e(EASE), aimer.line[1] + (line[1] - aimer.line[1]) * e(EASE)];
    }
    f.object.updateWorldMatrix(true, true);
    if (begins) this.origin();
    if (this.at) {
      now.copy(this.at).sub(f.object.localToWorld(fwd.copy(this.start))).applyQuaternion(f.object.getWorldQuaternion(root).invert());
      this.yaw = Math.atan2(now.x, now.z) / DEG;
      this.pitch = Math.atan2(now.y, hyp(now.x, now.z)) / DEG;
    }
    this.lost = Math.abs(this.yaw) > (this.lost ? FOUND : LOST);
    // (a line that is no longer to be followed is let go of from where it was)
    const goes = wants && !this.lost && way === this.way;
    if (goes) {
      // (what moves no faster than a target does is kept up with; a jump is eased)
      const k = begins ? 1 : e(FOLLOW), nears = (d: number): number => (Math.abs(d) * k > SWINGS * dt ? d * k : clamp(d, -SWINGS * dt, SWINGS * dt));
      aimer.yaw += nears(clamp(this.yaw, -90, 90) - aimer.yaw);
      aimer.pitch += nears(clamp(this.pitch, -85, 85) - aimer.pitch);
    }
    aimer.weight += ((goes ? 1 : 0) - aimer.weight) * e(EASE);
    if (goes ? aimer.weight > 0.999 : aimer.weight < 0.002) aimer.weight = goes ? 1 : 0;
    aimer.update();
    this.origin();
  }

  private origin(): void {
    const { f, way, aimer } = this;
    if (way === 'barrel') f.grips[aimer.hand].getWorldPosition(this.start);
    else {
      f.getBone('LeftUpperArm').getWorldPosition(this.start);
      f.getBone('RightUpperArm').getWorldPosition(now);
      if (way === 'R') this.start.copy(now);
      else if (way !== 'L') this.start.lerp(now, 0.5);
    }
    f.object.worldToLocal(this.start);
  }

  /** Gives the trunk and the arms back to the clip at once. */
  release(): void {
    this.at = null;
    this.on = this.lost = false;
    this.way = null;
    this.aimer.weight = 0;
    this.aimer.release();
  }
}
