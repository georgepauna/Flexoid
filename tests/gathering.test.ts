import { type Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CLIP_INFO, type ClipName, Flexoid } from '../src';
import { HIDE } from '../src/anim/gathering';

const show = (f: Flexoid, clip: ClipName, t: number): void => { f.play(clip, { fade: 0, at: Math.min(t, CLIP_INFO[clip].duration - 1e-4) }), f.update(0), f.object.updateMatrixWorld(true); };
const at = (o: { getWorldPosition(v: Vector3): Vector3 }): Vector3 => o.getWorldPosition(new Vector3());
const WORK = ['Chop', 'Mine', 'Gather', 'Skin'] as const, FEET = ['LeftFoot', 'RightFoot'] as const;

describe('wood, ore, herbs and hides', () => {
  const f = new Flexoid({}, { game: { lod: 3 } });
  const turns = (clip: ClipName, t: number): Map<string, Quaternion> => (show(f, clip, t), new Map(Object.entries(f.bones).map(([n, b]) => [n, b.quaternion.clone()])));

  it('has a way into each stroke and out of it that meet it where it begins, and stand easy at the other end', () => {
    for (const work of WORK) {
      const [ready, end] = [`${work}Ready`, `${work}End`] as ClipName[], loop = turns(work, 0), feet = FEET.map((b) => at(f.bones[b]));
      expect([CLIP_INFO[ready].holds, CLIP_INFO[ready].into, CLIP_INFO[work].loop, CLIP_INFO[end].from], work).toEqual([true, work, true, work]);
      if (work !== 'Skin') expect(Math.max(CLIP_INFO[ready].duration, CLIP_INFO[end].duration), work).toBeLessThanOrEqual(0.6);
      for (const [clip, t] of [[ready, 9], [end, 0]] as [ClipName, number][]) {
        // (what hangs on a body and swings goes on swinging)
        for (const [bone, q] of turns(clip, t)) if (!/Cape|Pendant|Belt|Earring|Tail/.test(bone)) expect((q.angleTo(loop.get(bone)!) * 180) / Math.PI, `${clip}: ${bone}`).toBeLessThan(6);
        FEET.forEach((b, i) => expect(at(f.bones[b]).distanceTo(feet[i]), `${clip}: ${b}`).toBeLessThan(0.02));
      }
      for (const [clip, t] of [[ready, 0], [end, 9]] as [ClipName, number][]) {
        show(f, clip, t);
        expect(at(f.bones.Hips).y, `${clip}: on its feet`).toBeGreaterThan(0.88);
        expect(Math.abs(at(f.bones.LeftFoot).z - at(f.bones.RightFoot).z), `${clip}: side by side`).toBeLessThan(0.08);
      }
    }
  });

  it('skins on both knees, the knife low before them and the other hand drawing the hide off it, whatever their size', () => {
    for (const height of [1.6, 1.75, 1.9]) {
      const one = new Flexoid({ body: { height } }, { game: { lod: 3 } });
      const cuts = CLIP_INFO.Skin.marks!.filter((m) => m.kind === 'strike').map((m) => m.t), apart: number[] = [];
      expect(cuts.length).toBe(3);
      for (let t = 0; t < CLIP_INFO.Skin.duration; t += 0.1) {
        show(one, 'Skin', t);
        const knife = at(one.grips.R), other = at(one.grips.L);
        expect(knife.y, `${height} at ${t.toFixed(1)}`).toBeGreaterThan(0.1), expect(knife.y).toBeLessThan(0.4);
        expect(Math.hypot(knife.x - HIDE[0], knife.z - HIDE[2]), `${height} at ${t.toFixed(1)}`).toBeLessThan(0.24);
        for (const side of ['Left', 'Right'] as const) expect(at(one.bones[`${side}LowerLeg`]).y, `${height}: the ${side} knee`).toBeLessThan(0.16);
        apart.push(other.y - knife.y);
      }
      expect(Math.max(...apart) - Math.min(...apart), `${height}: the hide is drawn up`).toBeGreaterThan(0.12);
    }
  });
});
