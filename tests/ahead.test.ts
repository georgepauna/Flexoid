import { describe, expect, it } from 'vitest';
import '../src/node';
import { Quaternion, Vector3 } from 'three';
import { CLIP_INFO, Flexoid, type BoneName, type ClipName } from '../src';

const DEG = Math.PI / 180;
const WEAPONS = ['CutQuick', 'HewQuick', 'StaffQuick', 'StabQuick'] as const, BARE = ['PunchQuick', 'CastQuick', 'BurstQuick'] as const;
const f = new Flexoid({}, { faceResolution: 32 });
const at = (b: BoneName): Vector3 => f.getBone(b).getWorldPosition(new Vector3());
const yaw = (v: Vector3): number => Math.atan2(v.x, v.z) / DEG;
const chest = (): number => yaw(new Vector3(0, 0, 1).transformDirection(f.getBone('Chest').matrixWorld));
const step = (): void => (f.update(1 / 60), f.object.updateMatrixWorld(true));

describe('blows and spells over a gait', () => {
  it('are marked for everything above the hips', () => {
    for (const n of [...WEAPONS, ...BARE, 'ChannelQuick'] as const) expect([n, CLIP_INFO[n].gesture, CLIP_INFO[n].squares]).toEqual([n, 'upper', true]);
  });

  it.each([...WEAPONS, ...BARE])('%s goes straight ahead, the trunk behind it, whichever way the legs go', (n) => {
    const mark = CLIP_INFO[n].marks![0], kinds: string[] = [];
    f.onMark = (m) => void kinds.push(m.kind);
    for (const gait of ['Walk', 'Run', 'PaceLeft', 'RunRight', 'PaceBack'] as const) for (const phase of [0.1, 0.35, 0.6, 0.85]) {
      f.stop(), f.play(gait, { fade: 0, at: phase * CLIP_INFO[gait].duration }), f.gesture(n, { fade: 0.1 });
      kinds.length = 0;
      let back = 0, on = 0, ahead = NaN;
      for (let t = 0; t < CLIP_INFO[n].duration; ) {
        step(), (t += 1 / 60);
        if (t < mark.t) back = Math.min(back, chest());
        else on = Math.max(on, chest());
        if (!(t >= mark.t - 1e-6 && Number.isNaN(ahead))) continue;
        const way = new Vector3();
        if ((WEAPONS as readonly string[]).includes(n)) way.set(0, 1, 0).transformDirection(f.grips.R.matrixWorld);
        else for (const side of n === 'BurstQuick' ? (['Left', 'Right'] as const) : (['Right'] as const)) way.add(at(`${side}Hand`).sub(at(`${side}UpperArm`)));
        ahead = yaw(way);
      }
      const where = `${n} over ${gait} at ${phase}`;
      expect(Math.abs(ahead), where).toBeLessThan(10);
      // (with the hips turned to the left for the steps, a waist does not go far to the right)
      expect(back, `${where}: wound up`).toBeLessThan(gait === 'PaceLeft' ? -4 : -15);
      expect(on - back, `${where}: and through`).toBeGreaterThan(gait === 'PaceLeft' ? 12 : 25);
      expect(kinds, where).toContain(mark.kind);
      expect(kinds, where).toContain('step');
    }
    f.onMark = null;
  });

  it('go on under a knock, which shows in the chest and the head', () => {
    const run = (knock: number | null): { marks: string[]; bones: Quaternion[][]; still: ClipName[] } => {
      const marks: string[] = [], bones: Quaternion[][] = [];
      f.stop(), f.play('Run', { fade: 0 }), f.gesture('CutQuick', { fade: 0.1 });
      f.onMark = (m) => void marks.push(m.kind);
      let still: ClipName[] = [];
      for (let i = 0; i < 52; i++) {
        if (i === 12 && knock !== null) f.bearing.jolt(knock);
        step(), bones.push([f.getBone('Chest'), f.getBone('Head')].map((b) => b.getWorldQuaternion(new Quaternion())));
        if (i === 42) still = f.gestures;
      }
      f.onMark = null;
      return { marks, bones, still };
    };
    const calm = run(null);
    for (const from of [0, 90, 180]) {
      const hit = run(from), off = (b: number, i: number): number => hit.bones[i][b].angleTo(calm.bones[i][b]) / DEG, most = (b: number): number => Math.max(...hit.bones.map((_, i) => off(b, i)));
      expect(hit.marks).toEqual(calm.marks);
      expect(hit.marks).toContain('strike');
      expect(hit.still).toEqual(['CutQuick']);
      expect(most(0)).toBeGreaterThan(5), expect(most(1)).toBeGreaterThan(9);
      expect(off(0, 11)).toBeLessThan(0.01), expect(off(1, 51)).toBeLessThan(1);
    }
    expect(() => f.bearing.jolt(NaN)).toThrow();
  });
});
