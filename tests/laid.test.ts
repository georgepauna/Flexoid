import '../src/node';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { bones, clips, faceShapes, Figure, make, type Pose } from '../native/test/flexoid';
import { CLIP_INFO, Flexoid, Pointer } from '../src';
import { AIM_LINES } from '../src/world/aim';
import type { ClipName } from '../src/anim/clips';

// What a game lays over whatever a figure plays (native/include/flexoid.h, and here what it is in TypeScript): an aim, a head
// that watches, a hand sent to a point and feet on ground that is not level.

const DT = 1 / 60, D = Math.PI / 180, GAITS = [null, 'Walk', 'Run', 'StrafeLeft'] as const;
let kept: Uint8Array, plain: Flexoid;
beforeAll(() => { kept = make('{}', { levels: [3], clips: ['Idle', 'Walk', 'Run'] }).kept, plain = new Flexoid({}); }, 60000);
const figure = (): Figure => new Figure(kept, 5);
const steps = (f: Figure, n: number): void => { for (let i = 0; i < n; i++) f.update(DT); };
/** How a bone has moved from where it was made. */
const moved = (p: Pose, bone: string): Matrix4 => { const o = bones().indexOf(bone) * 12; return new Matrix4().fromArray([0, 1, 2, 3].flatMap((c) => [0, 1, 2].map((r) => p.bones[o + r * 4 + c]).concat(c === 3 ? 1 : 0))); };
const joint = (p: Pose, bone: string): Vector3 => plain.rig.joints[bone as 'Head'].clone().multiplyScalar(plain.rig.K).applyMatrix4(moved(p, bone));
const way = (yaw: number, pitch: number): Vector3 => new Vector3(Math.sin(yaw * D) * Math.cos(pitch * D), Math.sin(pitch * D), Math.cos(yaw * D) * Math.cos(pitch * D));
const launch = (clip: ClipName): number => CLIP_INFO[clip].marks!.find((m) => m.kind === 'launch')!.t;
const arm = (p: Pose, side: 'Left' | 'Right'): Vector3 => joint(p, `${side}Hand`).sub(joint(p, `${side}UpperArm`)).normalize();

describe('an aim over whatever plays', () => {
  it('has a spell leave the hand on the line asked for, standing and over a gait', () => {
    for (const clip of ['Cast', 'WandCast'] as const) for (const gait of GAITS) for (const [yaw, pitch] of [[0, 0], [0, 35], [0, -50], [30, 20], [-30, -20]]) {
      const f = figure();
      f.aim(yaw, pitch);
      if (gait) f.play(gait, { fade: 0 }), f.gesture(clip, { fade: 0 });
      else f.play(clip, { fade: 0 });
      steps(f, Math.round(launch(clip) / DT));
      expect(arm(f.pose(), 'Right').angleTo(way(yaw, pitch)) / D, `${clip} over ${gait}, ${yaw} and ${pitch}`).toBeLessThan(3);
    }
  });
  it('holds a crossbow on its line 35 degrees up and 50 down, and turns the arms by as much', () => {
    for (const gait of GAITS) {
      const lines: Vector3[] = [];
      for (const pitch of [0, 35, -50]) {
        const f = figure();
        f.aim(0, pitch);
        if (gait) f.play(gait, { fade: 0 }), f.gesture('AimCrossbow', { fade: 0 });
        else f.play('AimCrossbow', { fade: 0 });
        steps(f, 40);
        const p = f.pose(), g = p.grips, barrel = new Vector3(g[12 + 2], g[12 + 6], g[12 + 10]);
        expect(barrel.angleTo(way(0, pitch)) / D, `over ${gait}, ${pitch}`).toBeLessThan(1);
        expect(f.aimShort()).toBeLessThan(1);
        lines.push(arm(p, 'Left'));
      }
      // (seen from the side: the arm in front points a little across)
      const up = (v: Vector3): number => Math.atan2(v.y, v.z) / D;
      expect(Math.abs(up(lines[1]) - up(lines[0]) - 35), `arm up over ${gait}`).toBeLessThan(3);
      expect(Math.abs(up(lines[0]) - up(lines[2]) - 50), `arm down over ${gait}`).toBeLessThan(3);
    }
  });
  it('goes to a point that moves, says how far it falls short, and leaves alone what has nothing to aim', () => {
    const f = figure(), other = figure(), at = (i: number): [number, number, number] => [i / 60 - 0.3, 0.6 + i / 60, 3];
    f.play('Walk', { fade: 0 }), f.gesture('AimCrossbow', { fade: 0 });
    for (let i = 0; i < 90; i++) f.aimAt(at(i)), f.update(DT);
    const g = f.pose().grips, from = new Vector3(g[12 + 3], g[12 + 7], g[12 + 11]);
    expect(new Vector3(g[12 + 2], g[12 + 6], g[12 + 10]).angleTo(new Vector3(...at(89)).sub(from)) / D).toBeLessThan(2);
    expect(f.aimShort()).toBeLessThan(1);
    f.aim(-60, 0), steps(f, 30);
    expect(f.aimShort()).toBeGreaterThan(20);
    for (const x of [f, other]) x.stop(), x.play('Run', { fade: 0 });
    f.aim(20, 30), steps(f, 20), steps(other, 20);
    expect([...f.pose().bones]).toEqual([...other.pose().bones]);
  });
  it('knows of every clip what it aims with, and where the arm of a spell points by itself', () => {
    const aims = Object.fromEntries(clips().map((c) => [c.name, c.aims]));
    expect(aims).toMatchObject({ AimCrossbow: 'barrel', FireRifle: 'barrel', Shoot: 'trunk', GreatSlash: 'trunk', Cast: 'R', Throw: 'R', Punch: 'R', Channel: 'both', Walk: '', Kick: '', Drink: '' });
    for (const [clip, [yaw, pitch]] of Object.entries(AIM_LINES) as [ClipName, readonly [number, number]][]) {
      const f = new Flexoid({}), t = CLIP_INFO[clip].marks?.find((m) => m.kind === 'launch')?.t ?? 0;
      f.play(clip, { fade: 0, at: t }), f.update(0), f.object.updateMatrixWorld(true);
      const line = new Vector3();
      for (const s of aims[clip] === 'both' ? (['Left', 'Right'] as const) : (['Right'] as const)) line.add(f.getBone(`${s}Hand`).getWorldPosition(new Vector3()).sub(f.getBone(`${s}UpperArm`).getWorldPosition(new Vector3())).normalize());
      expect(line.angleTo(way(yaw, pitch)) / D, clip).toBeLessThan(2);
    }
  });
  it('is the other way round for a left-hander', () => {
    const f = new Flexoid({ leftHanded: true }), aim = new Pointer(f);
    f.play('Cast', { fade: 0 }), (aim.on = true), (aim.yaw = 20), (aim.pitch = 30);
    for (let i = 0; i < Math.round(launch('Cast') / DT); i++) f.update(DT), aim.update(DT);
    f.object.updateMatrixWorld(true);
    expect(f.getBone('LeftHand').getWorldPosition(new Vector3()).sub(f.getBone('LeftUpperArm').getWorldPosition(new Vector3())).angleTo(way(20, 30)) / D).toBeLessThan(3);
  });
});

describe('a head that watches', () => {
  const nose = (p: Pose): Vector3 => new Vector3(0, 0, 1).applyQuaternion(new Quaternion().setFromRotationMatrix(moved(p, 'Head')));
  /** How far the head is off what it watches, and how far the eyes are turned in it. */
  const off = (f: Figure, at: Vector3): number => { const p = f.pose(); return nose(p).angleTo(at.clone().sub(new Vector3(...p.eye))) / D; };

  it('turns 60 degrees to either side and 30 up and down, in a fifth of a second, and the eyes with it', () => {
    for (const clip of ['Walk', 'Run', 'Lie'] as const) for (const [yaw, pitch] of [[60, 0], [-60, 0], [0, 30], [0, -30], [60, 30], [-60, -30]]) {
      const f = figure(), still = figure();
      for (const x of [f, still]) x.play(clip, { fade: 0 }), steps(x, 30);
      // (to the sides and up of the way it looks: one that lies looks at the sky)
      const p = f.pose(), head = new Quaternion().setFromRotationMatrix(moved(p, 'Head')), to = way(yaw, pitch);
      const at = (clip === 'Lie' ? to.applyQuaternion(head) : to).multiplyScalar(3).add(new Vector3(...p.eye)), first = off(f, at);
      f.watch([at.x, at.y, at.z]);
      steps(f, 12);
      expect(off(f, at), `${clip} ${yaw}/${pitch} after 0.2 s`).toBeLessThan(0.1 * first + 4);
      steps(f, 60);
      expect(off(f, at), `${clip} ${yaw}/${pitch}`).toBeLessThan(5);
      // the eyes look out of the head at it, not further round
      const face = f.pose().face;
      for (const s of ['lookLeft', 'lookRight']) expect(face[faceShapes().indexOf(s)], `${clip} ${yaw}/${pitch} ${s}`).toBeLessThan(0.45);
      // and it goes back to its clip
      f.watchOff(), steps(f, 60), steps(still, 132);
      expect(nose(f.pose()).angleTo(nose(still.pose())) / D, `${clip} let go`).toBeLessThan(1);
    }
  });
  it('has the chest help where it is asked to, lets go of what is behind, and leaves an aim alone', () => {
    const turn = (p: Pose): number => { const v = new Vector3(0, 0, 1).transformDirection(moved(p, 'Chest')); return Math.atan2(v.x, v.z) / D; };
    const [f, helped, behind, still] = [figure(), figure(), figure(), figure()];
    for (const x of [f, helped, behind, still]) x.play('Walk', { fade: 0 });
    f.watch([3, 1.6, 0.4]), helped.watch([3, 1.6, 0.4], 1), behind.watch([0.3, 1.6, -3]);
    for (const x of [f, helped, behind, still]) steps(x, 60);
    expect(turn(f.pose()) - turn(still.pose())).toBeCloseTo(0, 3);
    expect(turn(helped.pose()) - turn(still.pose())).toBeGreaterThan(15);
    expect(nose(behind.pose()).angleTo(nose(still.pose())) / D).toBeLessThan(1);
    for (const x of [f, helped]) x.gesture('AimCrossbow', { fade: 0 }), x.aim(0, 20), steps(x, 60);
    expect(arm(helped.pose(), 'Left').angleTo(arm(f.pose(), 'Left')) / D).toBeLessThan(0.5);
  });
});

describe('a hand sent to a point', () => {
  it('is there with all its weight, half way with half, and back with its clip when it is let go', () => {
    for (const clip of ['Idle', 'Walk'] as const) for (const [side, hand] of [['Left', 'L'], ['Right', 'R']] as const) for (const [x, y, z] of [[0.3, 1.1, 0.3], [0.05, 1.3, 0.4], [0.45, 1.6, 0.2], [0.25, 1.0, 0.2]]) {
      const f = figure(), still = figure(), to = new Vector3(hand === 'L' ? x : -x, y, z);
      for (const g of [f, still]) g.play(clip, { fade: 0 });
      f.reach(hand, [to.x, to.y, to.z]), steps(f, 5), steps(still, 5);
      const p = f.pose(), own = joint(still.pose(), `${side}Hand`), elbow = joint(p, `${side}LowerArm`), shoulder = joint(p, `${side}UpperArm`);
      expect(joint(p, `${side}Hand`).distanceTo(to), `${clip} ${hand} ${x},${y},${z}`).toBeLessThan(0.02);
      // the elbow hangs under the line from shoulder to hand, or out to its side: never over it and in
      const mid = shoulder.clone().lerp(to, 0.5), bend = elbow.clone().sub(mid);
      expect(Math.max(-bend.y, bend.x * (hand === 'L' ? 1 : -1)), `${clip} ${hand} ${x},${y},${z}: the elbow`).toBeGreaterThan(0);
      f.reach(hand, [to.x, to.y, to.z], 0.5), f.update(0);
      const half = joint(f.pose(), `${side}Hand`);
      expect(half.distanceTo(to)).toBeLessThan(own.distanceTo(to));
      expect(half.distanceTo(own)).toBeLessThan(own.distanceTo(to));
      f.reachOff(hand), f.update(DT), still.update(DT);
      expect(joint(f.pose(), `${side}Hand`).distanceTo(joint(still.pose(), `${side}Hand`))).toBeLessThan(1e-6);
    }
  });
});

describe('ground that is not level', () => {
  it('has the feet that bear weight on it, wherever the game has the figure', () => {
    const steep = Math.tan(20 * D), heel = plain.rig.joints.LeftToes.y * plain.rig.K;
    const lands: [string, (x: number, z: number) => number, (x: number, z: number) => number][] = [
      ['a slope', (x, z) => steep * (0.6 * x + 0.8 * z), (x, z) => steep * (0.6 * x + 0.8 * z)],
      // (flights along +Z of steps of 18 by 30 cm, and the line along them through the middles of the treads)
      ['a flight', (_x, z) => 0.18 * Math.floor(z / 0.3), (_x, z) => 0.18 * (z / 0.3 - 0.5)],
      ['a flight down', (_x, z) => -0.18 * Math.floor(z / 0.3), (_x, z) => -0.18 * (z / 0.3 - 0.5)],
    ];
    for (const [land, height, line] of lands) for (const [clip, speed] of [['Idle', 0], ['Walk', 1.1], ['Run', 3]] as const) {
      const f = figure();
      let z = 0.45, bears = 0;
      f.ground(height), f.go(speed);
      for (let i = 0; i < 200; i++) {
        z += f.going().speed * DT;
        f.place([0.2, line(0.2, z), z], 0);
        f.update(DT);
        const p = f.pose();
        if (i > 60) for (const [k, side] of (['Left', 'Right'] as const).entries()) {
          if (!p.stands[k]) continue;
          // the ball of a foot whose sole lies on the ground is as high over it as over a floor; one that has only its heel down yet, higher
          const ball = joint(p, `${side}Toes`).add(new Vector3(0.2, line(0.2, z), z)), up = (ball.y - height(ball.x, ball.z)) * (land === 'a slope' ? Math.cos(20 * D) : 1) - heel;
          expect(up, `${land}, ${clip}, step ${i}`).toBeGreaterThan(-0.02);
          if (clip === 'Idle') expect(up, `${land}, ${clip}, step ${i}`).toBeLessThan(0.02);
          bears++;
        }
      }
      expect(bears, `${land}, ${clip}`).toBeGreaterThan(20);
    }
  });
  it('is let go of, and the feet are where the clip has them', () => {
    const f = figure(), still = figure();
    for (const x of [f, still]) x.play('Idle', { fade: 0 });
    f.ground((x) => 0.2 * x), f.place([4, 0.8, 0], 0), steps(f, 30), steps(still, 30);
    expect(joint(f.pose(), 'LeftFoot').distanceTo(joint(still.pose(), 'LeftFoot'))).toBeGreaterThan(0.01);
    f.groundOff(), steps(f, 60), steps(still, 60);
    expect(joint(f.pose(), 'LeftFoot').distanceTo(joint(still.pose(), 'LeftFoot'))).toBeLessThan(1e-3);
    expect(f.pose().stands).toEqual([false, false]);
  });
});
