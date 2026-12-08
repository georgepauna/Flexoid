import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import '../src/node';
import { CLIP_INFO, Cloth, Flexoid, PRESETS, Ragdoll } from '../src';

const DT = 1 / 60;
const run = (f: Flexoid, cloth: Cloth, secs: number, each?: () => void) => {
  for (let i = 0; i < secs * 60; i++) (f.update(DT), each?.(), cloth.update(DT), f.object.updateWorldMatrix(true, true));
};
/** A point as the chest sees it: x to its left, y up its spine, z out of its front. */
const fromChest = (f: Flexoid, p: Vector3) => p.clone().sub(f.getBone('Chest').getWorldPosition(new Vector3())).applyQuaternion(f.getBone('Chest').getWorldQuaternion(new Quaternion()).invert());

describe('a cape and a hem as cloth', () => {
  // a robe to the ankles and a cape to the calves
  const f = new Flexoid(PRESETS.Wizard), cloth = new Cloth(f), K = f.rig.K;

  it('hangs down the back at rest, trails when the body goes, and is the same every time', () => {
    expect(cloth.has).toEqual({ cape: true, hem: true });
    f.play('Idle', { fade: 0 });
    run(f, cloth, 1.5);
    const P = cloth.points, rest = P[4].clone();
    for (let i = 1; i < 5; i++) expect(P[i].y, `joint ${i} below the one above`).toBeLessThan(P[i - 1].y - 0.1 * K);
    expect(Math.hypot(P[4].x - P[0].x, P[4].z - P[0].z), 'straight down').toBeLessThan(0.2 * K);
    // the bones are where the points are
    expect(f.getBone('Cape4').getWorldPosition(new Vector3()).distanceTo(P[3])).toBeLessThan(0.01);
    // carried through the scene at a run, it streams out behind, and it comes down again when the body stops
    run(f, cloth, 1.5, () => (f.object.position.z += 3.5 * DT));
    expect(P[0].z - P[4].z, 'trails').toBeGreaterThan(0.35 * K);
    expect(P[4].y, 'lifted').toBeGreaterThan(rest.y + 0.08 * K);
    run(f, cloth, 2);
    expect(P[0].z - P[4].z, 'hangs again').toBeLessThan(0.22 * K);
    // the same on a body that stays on the spot and is said to be going
    const g = new Flexoid(PRESETS.Wizard), other = new Cloth(g), twice = new Cloth(new Flexoid(PRESETS.Wizard));
    for (const [h, c] of [[g, other], [(twice as any).flex as Flexoid, twice]] as const) {
      h.play('Run', { fade: 0 });
      c.going.set(0, 0, CLIP_INFO.Run.speed!);
      run(h, c, 1.5);
    }
    expect(other.points[0].z - other.points[4].z).toBeGreaterThan(0.3 * K);
    for (let i = 0; i < 5; i++) expect(other.points[i].distanceTo(twice.points[i])).toBeLessThan(1e-9);
  });

  it('stays out of the back and off the ground through a run, a crouch and a kick, and the hem within its room', () => {
    f.object.position.set(0, 0, 0);
    cloth.reset();
    for (const clip of ['Run', 'Crouch', 'Kick', 'Sit'] as const) {
      f.play(clip, { fade: 0 });
      cloth.going.set(0, 0, CLIP_INFO[clip].speed ?? 0);
      run(f, cloth, 1.2);
      for (let n = 0; n < 30; n++) {
        run(f, cloth, 1 / 60);
        for (let i = 1; i < 5; i++) {
          expect(cloth.points[i].y, `${clip}: joint ${i} over the ground`).toBeGreaterThan(0.02 * K);
          const c = fromChest(f, cloth.points[i]);
          if (c.y > -0.26 * K && c.y < 0.3 * K) expect(c.z, `${clip}: joint ${i} behind the back`).toBeLessThan(-0.1 * K);
        }
        for (const s of ['Left', 'Right'] as const) {
          // the hem's bone is off its shin by no more than the cloth leaves room for
          const off = 2 * Math.acos(Math.min(1, Math.abs(f.getBone(`${s}Hem`).quaternion.w)));
          expect(off, `${clip}: ${s} hem`).toBeLessThan(0.75);
        }
      }
    }
    // switched off, the bones are the clip's again: the hem its shin
    cloth.on = false;
    run(f, cloth, 0.1);
    expect(Math.abs(f.getBone('LeftHem').quaternion.w)).toBeCloseTo(1, 6);
    cloth.on = true;
  });

  it('lies down with a body that lies', () => {
    cloth.going.set(0, 0, 0);
    f.play('Idle', { fade: 0 });
    const doll = new Ragdoll(f);
    run(f, cloth, 0.3, () => doll.update(DT));
    // shoved from behind: down on its front, the cape over its back
    doll.start({ blow: { bone: 'Chest', dir: new Vector3(0, 0, 1), speed: 3 } });
    run(f, cloth, 3.5, () => doll.update(DT));
    const chest = f.getBone('Chest').getWorldPosition(new Vector3()).y;
    for (let i = 1; i < 5; i++) expect(cloth.points[i].y, `joint ${i} down with it`).toBeLessThan(chest + 0.22 * K);
    expect(cloth.points[4].y, 'its end on the ground or on the legs').toBeLessThan(0.3 * K);
  });
});
