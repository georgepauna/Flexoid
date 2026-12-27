import { describe, expect, it } from 'vitest';
import { type Object3D, Vector3 } from 'three';
import '../src/node';
import { CLIP_INFO, type ClipName, Flexoid } from '../src';

const at = (o: Object3D): Vector3 => new Vector3().setFromMatrixPosition(o.matrixWorld);
const show = (f: Flexoid, clip: ClipName, t: number): void => { f.play(clip, { fade: 0, at: Math.min(t, CLIP_INFO[clip].duration - 1e-4) }), f.update(0), f.object.updateMatrixWorld(true); };

describe('blood lost, and what is done about it', () => {
  const f = new Flexoid({}, { game: { lod: 3 } });

  it('sits down before it goes over, where a blow throws one flat', () => {
    // the trunk is still upright over the heels when the hips are down
    const upright = (clip: ClipName, t: number) => { show(f, clip, t); const hips = at(f.bones.Hips); return { hips: hips.y, up: at(f.bones.Neck).sub(hips).normalize().y }; };
    for (const [clip, t] of [['Faint', 2.05], ['FaintWalk', 2.15]] as const) {
      const { hips, up } = upright(clip, t);
      expect(hips, clip).toBeLessThan(0.42), expect(up, clip).toBeGreaterThan(0.75);
      const end = upright(clip, CLIP_INFO[clip].duration);
      expect(end.hips, clip).toBeLessThan(0.25), expect(Math.abs(end.up), clip).toBeLessThan(0.4);
    }
    const t = CLIP_INFO.Knockdown.marks!.find((m) => m.kind === 'land')!.t;
    expect(upright('Knockdown', t).up).toBeLessThan(0.5);
  });

  it('is told of: what follows what, what goes over a gait, how fast the weak and the hurt walk', () => {
    expect(CLIP_INFO.Faint.into).toBe('Fainted'), expect(CLIP_INFO.FaintWalk.into).toBe('Fainted'), expect(CLIP_INFO.FaintWalk.from).toBe('WeakWalk');
    expect(CLIP_INFO.RiseWeak).toMatchObject({ from: 'Fainted', into: 'WeakStand' });
    for (const n of ['TendHold', 'StitchHold'] as const) expect(CLIP_INFO[n].from).toBe('MendHold');
    for (const n of ['BandageArmHold', 'BandageSideHold', 'HoldStiff', 'CastFails', 'CastStaffFails'] as const) expect(CLIP_INFO[n].gesture, n).toBe('upper');
    expect(CLIP_INFO.HoldSide.gesture).toBe('L');
    for (const n of ['WeakWalk', 'HurtWalk'] as const) expect(CLIP_INFO[n].speed, n).toBeGreaterThan(1), expect(CLIP_INFO[n].speed, n).toBeLessThan(2);
    // one bandage of one's own is about 3 s with the cloth once twice round
    expect(CLIP_INFO.BandageArmReady.duration + CLIP_INFO.BandageArmHold.duration + CLIP_INFO.BandageArmEnd.duration).toBeCloseTo(3.05, 1);
  });

  it('has the hand that winds at the arm, the side and the thigh that are bound', () => {
    const near = (bone: 'LeftUpperArm' | 'RightUpperLeg', end: 'LeftLowerArm' | 'RightLowerLeg') => { const a = at(f.bones[bone]), b = at(f.bones[end]).sub(a), p = at(f.bones.RightMiddleProximal).sub(a), u = Math.min(1, Math.max(0, p.dot(b) / b.lengthSq())); return p.distanceTo(b.multiplyScalar(u)); };
    for (let t = 0; t < 1.6; t += 0.2) {
      show(f, 'BandageArmHold', t), expect(near('LeftUpperArm', 'LeftLowerArm'), `arm ${t}`).toBeLessThan(0.24);
      show(f, 'BandageThighHold', t), expect(near('RightUpperLeg', 'RightLowerLeg'), `thigh ${t}`).toBeLessThan(0.24);
    }
  });
});
