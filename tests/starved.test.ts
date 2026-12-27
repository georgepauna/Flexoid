import { type Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import '../src/node';
import { CLIP_INFO, type ClipName, Flexoid } from '../src';

// Somebody out of their mind with hunger (src/anim/starved.ts): one clip begins where the one before it ends, the food comes to the mouth, and they come back.

const at = (o: Object3D): Vector3 => new Vector3().setFromMatrixPosition(o.matrixWorld);
const show = (f: Flexoid, clip: ClipName, t: number): void => { f.play(clip, { fade: 0, at: Math.min(t, CLIP_INFO[clip].duration - 1e-4) }), f.update(0), f.object.updateMatrixWorld(true); };
const BODY = ['Hips', 'Chest', 'Head', 'LeftLowerLeg', 'RightLowerLeg', 'LeftFoot', 'RightFoot', 'LeftHand', 'RightHand'] as const;

describe('the starved', () => {
  const f = new Flexoid({}, { game: { lod: 3 } });
  const pose = (clip: ClipName, t: number): Vector3[] => (show(f, clip, t), BODY.map((b) => at(f.bones[b])));
  const face = (): Vector3 => new Vector3(0, 0, 1).transformDirection(f.bones.Head.matrixWorld);

  it('goes on from one clip to the next without a jump', () => {
    for (const [a, ta, b, tb] of [['StarvedIdle', 0, 'StarvedGrab', 0], ['StarvedGrab', 9, 'StarvedIdle', 0], ['StarvedBite', 9, 'StarvedIdle', 0], ['StarvedBiteReady', 9, 'StarvedBiteHold', 0], ['StarvedBiteHold', 0, 'StarvedBiteStrike', 0], ['StarvedIdle', 0, 'StarvedGrabReady', 0], ['StarvedGrabReady', 9, 'StarvedGrabHold', 0], ['StarvedGrabHold', 0, 'StarvedGrabStrike', 0], ['StarvedGrabStrike', 9, 'StarvedIdle', 0], ['StarvedDazed', 0, 'KneesUp', 0], ['StarvedDazed', 0, 'HandUpTake', 0], ['StarvedIdle', 0, 'StarvedEatDown', 0], ['StarvedEatDown', 9, 'StarvedEat', 0], ['StarvedEat', 0, 'StarvedEatUp', 0], ['StarvedEatUp', 9, 'StarvedIdle', 0], ['StarvedEat', 0, 'StarvedReturn', 0], ['StarvedReturn', 9, 'StarvedDazed', 0]] as [ClipName, number, ClipName, number][]) {
      const to = pose(b, tb);
      pose(a, ta).forEach((v, i) => expect(v.distanceTo(to[i]), `${a} to ${b}: ${BODY[i]}`).toBeLessThan(0.06));
    }
  });

  it('eats with one hand and the other, from the ground to the mouth', () => {
    const low = { L: 9, R: 9 }, near = { L: 9, R: 9 };
    for (let t = 0; t < CLIP_INFO.StarvedEat.duration; t += 0.1) {
      show(f, 'StarvedEat', t);
      const head = at(f.bones.Head);
      for (const [k, bone] of [['L', 'LeftHand'], ['R', 'RightHand']] as const) low[k] = Math.min(low[k], at(f.bones[bone]).y), near[k] = Math.min(near[k], at(f.bones[bone]).distanceTo(head));
    }
    for (const k of ['L', 'R'] as const) expect(low[k], k).toBeLessThan(0.2), expect(near[k], k).toBeLessThan(0.25);
  });

  it('comes back: the hands stop, the weight goes onto the heels, and the head comes up last', () => {
    const far = (a: number, b: number): number => { const [p, q] = [a, b].map((t) => pose('StarvedReturn', t)[8]); return p.distanceTo(q); };
    expect([far(0, 0.6) > 0.2, far(2.6, 2.9) < 0.05]).toEqual([true, true]);
    const [hips] = pose('StarvedReturn', 1.7), down = face().y, [sat] = pose('StarvedReturn', 4.3), still = face().y;
    show(f, 'StarvedReturn', 5.6);
    expect([hips.y - sat.y > 0.06, down < -0.35, still < -0.25, Math.abs(face().y) < 0.12]).toEqual([true, true, true, true]);
    expect([CLIP_INFO.StarvedReturn.holds, CLIP_INFO.StarvedReturn.into]).toEqual([true, 'StarvedDazed']);
  });

  it('bites with the head, after the hands have hold', () => {
    const { marks } = CLIP_INFO.StarvedBite, strike = marks!.find((m) => m.kind === 'strike')!;
    expect([strike.bone, marks!.filter((m) => m.kind === 'reach').every((m) => m.t < strike.t)]).toEqual(['Head', true]);
  });
});
