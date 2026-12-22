import { describe, expect, it } from 'vitest';
import { Box3, Group, Mesh, Object3D, PerspectiveCamera, Ray, SkinnedMesh, Vector3 } from 'three';
import '../src/node';
import { ARM_CUT } from '../src/game/arms';
import { FirstPerson, Flexoid, FlexoidConfig, getProp, GUN_IDS, GUNS, localWorker, makeProp, packGame, packProps, PRESETS, propPart, propParts, propSpots, PropPack, propPackData, unpackGame, unpackProps } from '../src';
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

describe('guns that work', () => {
  const THINGS = [...GUN_IDS, 'fraggrenade', 'smokegrenade', 'flashgrenade', 'breachcharge'] as const;
  const drawn = (o: Object3D) => {
    const out: Mesh[] = [];
    o.traverse((m) => (m as Mesh).isMesh && out.push(m as Mesh));
    return out;
  };
  // a line through a thing: how far along it the first of its triangles is (null: nothing in the way)
  const along = (g: Group, at: number[], way: number[]) => {
    g.updateMatrixWorld(true);
    const ray = new Ray(new Vector3(...at), new Vector3(...way).normalize()), v = [new Vector3(), new Vector3(), new Vector3()], hit = new Vector3();
    let near: number | null = null;
    for (const m of drawn(g)) {
      const ix = m.geometry.index!, pos = m.geometry.getAttribute('position');
      if (m.name.endsWith('_dot')) continue;
      for (let i = 0; i < ix.count; i += 3) {
        v.forEach((p, k) => p.fromBufferAttribute(pos, ix.getX(i + k)).applyMatrix4(m.matrixWorld));
        if (ray.intersectTriangle(v[0], v[1], v[2], false, hit)) near = Math.min(near ?? Infinity, hit.distanceTo(ray.origin));
      }
    }
    return near;
  };

  it('have parts that move by themselves, in the materials of the rest, and points that are where they say', () => {
    for (const id of THINGS) {
      const g = makeProp(id), moves = getProp(id)!.moves!, parts = propParts(g), spots = propSpots(id)!;
      expect(Object.keys(parts).sort(), id).toEqual(Object.keys(moves).sort());
      // one material a channel, whichever part it is on
      const mats = new Map<string, unknown>();
      for (const m of drawn(g)) expect(mats.get(m.userData.channel) ?? (mats.set(m.userData.channel, m.material), m.material), m.name).toBe(m.material);
      for (const name of Object.keys(moves)) {
        const node = parts[name], rest = new Box3().setFromObject(node), others = new Box3().setFromObject(drawn(g).find((m) => m.parent === g)!);
        propPart(g, name, 1);
        const now = new Box3().setFromObject(node);
        expect(now.min.distanceTo(rest.min) + now.max.distanceTo(rest.max), `${id}: ${name} moves`).toBeGreaterThan(0.002);
        expect(new Box3().setFromObject(drawn(g).find((m) => m.parent === g)!).equals(others)).toBe(true);
        propPart(g, name, 0);
        expect(new Box3().setFromObject(node).min.distanceTo(rest.min), `${id}: ${name} comes home`).toBeLessThan(1e-9);
      }
      if (!(id in GUNS)) continue;
      const box = new Box3().setFromObject(g);
      // the muzzle is the foremost of it; a shot leaves with nothing before it, and the eye sees down the sight line
      expect(Math.abs(box.max.z - spots.muzzle[2]), `${id}: muzzle`).toBeLessThan(0.004);
      expect(along(g, spots.muzzle.map((v, k) => v + (k === 2 ? 0.003 : 0)), [0, 0, 1]), id).toBeNull();
      for (const [x, y] of [[0, 0.0015], [0.002, 0.0015], [-0.002, 0.0015]]) if (id !== 'marksman') expect(along(g, [spots.eye[0] + x, spots.eye[1] + y, spots.eye[2]], spots.look), `${id}: sight line`).toBeNull();
      // (of the telescope, a cross is on it: what is a hair off is free)
      if (id === 'marksman') expect(along(g, [0.004, spots.eye[1] + 0.004, spots.eye[2]], spots.look)).toBeNull();
      // where a hand goes there is something to take
      for (const [spot, part] of [['magazine', 'magazine'], ['handle', 'handle']] as const) if (parts[part]) expect(new Box3().setFromObject(parts[part]).distanceToPoint(new Vector3(...spots[spot])), `${id}: ${spot}`).toBeLessThan(0.012);
      expect(box.distanceToPoint(new Vector3(...spots.fore)), id).toBeLessThan(0.002);
    }
  });

  it('come out of a pack on one material, with their parts, or whole as one mesh', () => {
    const near = new PropPack(unpackProps(packProps(propPackData(['carbine', 'pumpgun', 'fraggrenade'], { lod: 0, atlas: 512, sharp: false }))));
    expect(near.keys).toEqual(['carbine', 'pumpgun', 'fraggrenade']);
    for (const id of ['carbine', 'pumpgun', 'fraggrenade'] as const) for (const mirror of [false, true]) {
      const g = near.make(id, { mirror })!, one = makeProp(id, { mirror });
      expect(Object.keys(propParts(g)).sort(), id).toEqual(Object.keys(getProp(id)!.moves!).sort());
      for (const m of drawn(g)) expect(m.material).toBe(near.material);
      for (const k of [0, 1]) for (const name of Object.keys(propParts(g))) {
        const a = new Box3().setFromObject(propPart(g, name, k)!), b = new Box3().setFromObject(propPart(one, name, k)!);
        expect(a.min.distanceTo(b.min) + a.max.distanceTo(b.max), `${id}: ${name} at ${k}`).toBeLessThan(0.002);
      }
    }
    const far = new PropPack(propPackData(GUN_IDS.map((id) => ({ id, whole: true })), { lod: 2 }));
    for (const id of GUN_IDS) {
      const all = drawn(far.make(id)!), alone = new Box3().setFromObject(makeProp(id)), box = new Box3().setFromObject(all[0]);
      expect(all.length, id).toBe(1);
      expect(all[0].geometry.index!.count / 3, id).toBeLessThan(1100);
      expect(Math.abs(box.max.z - alone.max.z) + Math.abs(box.min.z - alone.min.z), id).toBeLessThan(0.01);
    }
  });
});
