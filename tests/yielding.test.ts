import { type Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import '../src/node';
import { CLIP_INFO, type ClipName, Flexoid } from '../src';

// Giving up and running away (src/anim/yielding.ts): down on both knees, the three ways of waiting there, bound, up again; the flight and the hand that stops it.

const at = (o: Object3D): Vector3 => (o.updateWorldMatrix(true, false), new Vector3().setFromMatrixPosition(o.matrixWorld));
const show = (f: Flexoid, clip: ClipName, t: number): void => { f.play(clip, { fade: 0, at: Math.min(t, CLIP_INFO[clip].duration - 1e-4) }), f.update(0), f.object.updateMatrixWorld(true); };
const BODY = ['Hips', 'Chest', 'Head', 'LeftLowerLeg', 'RightLowerLeg', 'LeftFoot', 'RightFoot', 'LeftHand', 'RightHand'] as const;
const LEAN = 12;

describe('giving up', () => {
  const f = new Flexoid({}, { game: { lod: 3 } });
  const pose = (clip: ClipName, t: number): Vector3[] => (show(f, clip, t), BODY.map((b) => at(f.bones[b])));
  const head = (clip: ClipName, t: number): { up: number; nod: number } => {
    show(f, clip, t);
    const v = new Vector3(0, 0, 1).transformDirection(f.bones.Head.matrixWorld);
    return { up: at(f.bones.Head).y, nod: (Math.asin(v.y) * 180) / Math.PI };
  };

  it('goes down in one move, lets go on the way, and every clip begins where the one before it ends', () => {
    const { marks, holds, into } = CLIP_INFO.Yield;
    expect([holds, into, marks!.filter((m) => m.kind === 'release').length]).toEqual([true, 'YieldHold', 2]);
    expect(marks!.find((m) => m.kind === 'release')!.t).toBeLessThan(marks!.find((m) => m.kind === 'land')!.t);
    for (const [a, ta, b, tb] of [['Yield', 9, 'YieldHold', 0], ['YieldHold', 0, 'YieldBound', 0], ['YieldHold', 0, 'YieldRise', 0], ['YieldBound', 9, 'YieldKept', 0]] as [ClipName, number, ClipName, number][]) {
      const to = pose(b, tb);
      pose(a, ta).forEach((v, i) => expect(v.distanceTo(to[i]), `${a} to ${b}: ${BODY[i]}`).toBeLessThan(0.05));
    }
    // on both knees with the hands over the shoulders; and up again, on its feet
    const [, chest, , l, r, , , lh, rh] = pose('Yield', 9);
    expect(Math.max(l.y, r.y)).toBeLessThan(0.16);
    expect(Math.min(lh.y, rh.y)).toBeGreaterThan(chest.y + 0.1);
    expect(pose('YieldRise', 9)[2].y).toBeGreaterThan(1.4);
  });

  it('waits in three ways nobody takes for one another: upright, as told, and sunk down', () => {
    const [hard, told, afraid] = (['YieldHard', 'YieldHold', 'YieldAfraid'] as const).map((clip) => {
      const D = CLIP_INFO[clip].duration, all = Array.from({ length: 24 }, (_, i) => head(clip, (i * D) / 24));
      const mean = (k: 'up' | 'nod') => all.reduce((s, v) => s + v[k], 0) / all.length;
      return { up: mean('up'), nod: mean('nod'), moves: Math.max(...all.map((v) => v.nod)) - Math.min(...all.map((v) => v.nod)) };
    });
    expect(hard.up).toBeGreaterThan(afraid.up + 0.05);
    expect(told.up).toBeGreaterThan(afraid.up + 0.05);
    expect(hard.nod).toBeGreaterThan(afraid.nod + LEAN);
    expect(told.moves, 'up at them and down again').toBeGreaterThan(LEAN);
  });

  it('is bound by another: the hands are at the wrists, whatever the size of the two', () => {
    const [w] = CLIP_INFO.BindHands.with!, [back] = CLIP_INFO.YieldBound.with!, [from, to] = CLIP_INFO.BindHands.loops!;
    expect([w.clip, back.clip, back.left + w.left, back.ahead + w.ahead, back.yaw]).toEqual(['YieldBound', 'BindHands', 0, 0, 0]);
    expect(CLIP_INFO.YieldBound.loops).toEqual([from, to]);
    for (const [binds, kneels] of [[1.75, 1.75], [1.9, 1.6], [1.6, 1.9]]) {
      const a = new Flexoid({ body: { height: binds } }, { game: { lod: 3 } }), b = new Flexoid({ body: { height: kneels } }, { game: { lod: 3 } });
      b.object.position.set(w.left, 0, w.ahead);
      for (const t of [from, (from + to) / 2, to]) {
        show(a, 'BindHands', t), show(b, 'YieldBound', t);
        const wrists = [at(b.bones.LeftHand), at(b.bones.RightHand)];
        // (from wrist to wrist: a palm is 8 cm of it)
        for (const h of ['LeftHand', 'RightHand'] as const) expect(Math.min(...wrists.map((v) => v.distanceTo(at(a.bones[h])))), `${binds} binds ${kneels}: ${h} at ${t}`).toBeLessThan(0.15);
      }
    }
  });
});

describe('running away', () => {
  const f = new Flexoid({}, { game: { lod: 3 } });
  const face = (clip: ClipName, t: number): number => {
    show(f, clip, t);
    const v = new Vector3(0, 0, 1).transformDirection(f.bones.Head.matrixWorld);
    return (Math.atan2(v.x, v.z) * 180) / Math.PI;
  };
  it('looks back over the shoulder once a round, and ahead for most of it', () => {
    const { duration, speed, loop } = CLIP_INFO.FleeRun, yaw = Array.from({ length: 48 }, (_, i) => face('FleeRun', (i * duration) / 48));
    expect([loop, speed! > CLIP_INFO.Run.speed!]).toEqual([true, true]);
    expect(Math.max(...yaw)).toBeGreaterThan(75);
    expect(yaw.filter((v) => Math.abs(v) < 20).length / yaw.length).toBeGreaterThan(0.5);
  });
  it('is stopped and turned right round with the hands up, its feet standing where they are put', () => {
    const { turn, duration, marks } = CLIP_INFO.FleeCaught;
    expect([turn, marks![0].kind]).toEqual([180, 'struck']);
    show(f, 'FleeCaught', 9);
    expect(Math.min(at(f.bones.LeftHand).y, at(f.bones.RightHand).y)).toBeGreaterThan(at(f.bones.Hips).y + 0.2);
    // (as a game turns the character: evenly over the clip)
    const foot = (b: 'LeftToes' | 'RightToes', t: number): Vector3 => ((f.object.rotation.y = (Math.PI * t) / duration), show(f, 'FleeCaught', t), at(f.bones[b]).setY(0));
    for (const [b, a, z] of [['RightToes', 0.3, 0.5], ['LeftToes', 0.58, 0.9], ['RightToes', 0.98, 1.55]] as const) expect(foot(b, a).distanceTo(foot(b, z)), `${b} from ${a} to ${z}`).toBeLessThan(0.05);
  });
});
