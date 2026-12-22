import { describe, expect, it } from 'vitest';
import { Mesh, PerspectiveCamera, SkinnedMesh, Vector3 } from 'three';
import '../src/node';
import { ARM_CUT } from '../src/game/arms';
import { FirstPerson, Flexoid, FlexoidConfig, localWorker, makeProp, packGame, PRESETS, unpackGame } from '../src';
import { BODIES, check } from './kit';

const arms = (config: FlexoidConfig, more = {}) => new Flexoid(config, { game: { only: 'arms', ...more } });
const meshes = (f: Flexoid) => {
  const out: SkinnedMesh[] = [];
  f.object.traverse((o) => o instanceof SkinnedMesh && out.push(o));
  return out;
};

describe("one's own arms", () => {
  // a coat with elbow pads and gloves; bare arms; the largest and the smallest body
  const people: [string, FlexoidConfig][] = [['Operator', PRESETS.Operator], ['Boxer', PRESETS.Boxer], ['smallest', { body: BODIES.smallest, parts: { top: 'jacket', gloves: 'tactical' } }], ['largest', { body: BODIES.largest }]];

  it.each(people)('are one mesh, cut across the upper arm and closed there: %s', (name, config) => {
    for (const lod of [0, 1] as const) {
      const f = arms(config, { lod }), all = meshes(f), what = `${name} at level ${lod}`;
      check(f, what);
      expect(all.map((m) => m.name), what).toEqual(['game_opaque']);
      if (lod) expect(f.stats().triangles, what).toBeLessThanOrEqual(8000);
      const pos = all[0].geometry.getAttribute('position'), ix = all[0].geometry.index!, K = f.rig.K;
      const cut = (['Left', 'Right'] as const).map((s) => {
        const a = f.rig.joints[`${s}UpperArm`].x, b = f.rig.joints[`${s}LowerArm`].x;
        return Math.abs(a + (b - a) * ARM_CUT) * K;
      });
      const at = (v: number) => (pos.getX(v) > 0 ? pos.getX(v) - cut[0] : -pos.getX(v) - cut[1]);
      for (let v = 0; v < pos.count; v++) expect(at(v), what).toBeGreaterThan(-1e-5);
      // both hands are there
      expect(Math.max(...Array.from({ length: pos.count }, (_, v) => pos.getX(v)))).toBeGreaterThan(f.rig.joints.LeftHand.x * K);
      expect(Math.min(...Array.from({ length: pos.count }, (_, v) => pos.getX(v)))).toBeLessThan(f.rig.joints.RightHand.x * K);
      // closed: a line from the trunk down the middle of each arm meets the lid
      for (const s of [1, -1]) {
        const c = s > 0 ? cut[0] : cut[1], y = f.rig.joints.LeftUpperArm.y * K, z = f.rig.joints.LeftUpperArm.z * K;
        let hit = false;
        for (let t = 0; t < ix.count && !hit; t += 3) {
          const v = [0, 1, 2].map((k) => ix.getX(t + k));
          if (!v.every((q) => pos.getX(q) * s > 0 && Math.abs(Math.abs(pos.getX(q)) - c) < 1e-5)) continue;
          const side = (a: number, b: number) => (pos.getY(b) - pos.getY(a)) * (z - pos.getZ(a)) - (pos.getZ(b) - pos.getZ(a)) * (y - pos.getY(a));
          const d = [side(v[0], v[1]), side(v[1], v[2]), side(v[2], v[0])];
          hit = d.every((x) => x >= 0) || d.every((x) => x <= 0);
        }
        expect(hit, `${what}: the ${s > 0 ? 'left' : 'right'} arm is closed`).toBe(true);
      }
    }
  });

  it('come out of a worker and a pack as they are, and hold a thing', async () => {
    const f = arms(PRESETS.Operator, { lod: 1 }), data = Flexoid.gameData(PRESETS.Operator, { only: 'arms', lod: 1 });
    const kept = Flexoid.fromGameData(unpackGame(packGame(data))), made = new Flexoid(PRESETS.Operator, { game: { only: 'arms', lod: 1 }, worker: localWorker() });
    await made.ready;
    const of = (g: Flexoid) => [...(meshes(g)[0].geometry.getAttribute('position').array as Float32Array)];
    expect(of(kept)).toEqual(of(f));
    expect(of(made)).toEqual(of(f));
    // and beside the whole figure, on its skeleton
    const both = new Flexoid(PRESETS.Operator, { game: [{ lod: 3 }, { only: 'arms', lod: 1 }] });
    both.setLevel(1);
    expect(of(both)).toEqual(of(f));
    const gun = makeProp('rifle');
    kept.hold(gun, 'R');
    kept.play('AimRifle', { fade: 0 });
    kept.update(0);
    expect(gun.parent).toBe(kept.grips.R);
  });

  it('are shown from between their own eyes, facing the way the camera looks', () => {
    const f = arms(PRESETS.Operator, { lod: 1 }), view = new FirstPerson(f), camera = new PerspectiveCamera(), v = new Vector3();
    camera.position.set(3, 2, 1);
    camera.rotation.set(0.2, 1, 0);
    camera.add(view.object);
    for (const clip of ['AimRifle', 'Crouch'] as const) {
      f.play(clip, { fade: 0 });
      view.update(0.1);
      camera.updateMatrixWorld(true);
      expect(f.eyePoint().distanceTo(camera.position), clip).toBeLessThan(1e-4);
    }
    expect(v.set(0, 0, 1).transformDirection(f.object.matrixWorld).dot(camera.getWorldDirection(new Vector3()))).toBeCloseTo(1, 5);
    expect((view.object.getObjectByName('game_opaque') as Mesh).isMesh).toBe(true);
  });
});
