import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import '../src/node';
import { BoneName, Flexoid, PRESETS, Ragdoll } from '../src';

const DT = 1 / 60;
const at = (f: Flexoid, bone: BoneName) => f.getBone(bone).getWorldPosition(new Vector3());
const LIMBS: [BoneName, BoneName, BoneName][] = [
  ['LeftUpperArm', 'LeftLowerArm', 'LeftHand'], ['RightUpperArm', 'RightLowerArm', 'RightHand'],
  ['LeftUpperLeg', 'LeftLowerLeg', 'LeftFoot'], ['RightUpperLeg', 'RightLowerLeg', 'RightFoot'],
];
/** The axis a limb folds on, in its upper bone (see `Ragdoll`): the fold must go one way round it. */
const HINGE = [new Vector3(0, -1, 0), new Vector3(0, 1, 0), new Vector3(1, 0, 0), new Vector3(1, 0, 0)];

/** Stands a flexoid up, shoves it, and lets it fall; `each` sees every frame. */
function fall(dir: [number, number, number], speed: number, bone: BoneName = 'Chest', each?: (f: Flexoid, doll: Ragdoll, t: number) => void, clip: 'Idle' | 'Walk' = 'Idle') {
  const f = new Flexoid(PRESETS.Scrapper), doll = new Ragdoll(f);
  f.play(clip, { fade: 0 });
  for (let i = 0; i < 10; i++) (f.update(DT), doll.update(DT));
  doll.start(speed ? { blow: { bone, dir: new Vector3(...dir), speed } } : {});
  let rest = -1;
  for (let i = 1; i <= 240 && rest < 0; i++) {
    f.update(DT);
    doll.update(DT);
    each?.(f, doll, i * DT);
    if (doll.atRest) rest = i * DT;
  }
  return { f, doll, rest };
}

describe('rag doll', () => {
  it('shoved from standing it comes to rest on the ground, the same way every time', () => {
    const height = new Map<number, number>(), was: Vector3[] = [];
    let fastest = 0, low = Infinity, stretch = 0, off = 0, back = Infinity;
    const lens: number[] = [];
    const first = fall([0, 0, -1], 4, 'Chest', (f, doll) => {
      doll.points.forEach((p, i) => {
        if (!height.has(i)) height.set(i, p.at.y);
        if (was[i]) fastest = Math.max(fastest, p.at.distanceTo(was[i]) / DT - Math.sqrt(2 * 9.81 * Math.max(height.get(i)!, 0)));
        was[i] = p.at.clone();
        low = Math.min(low, p.at.y - p.radius);
        // the skeleton is where the points are (the head's point is the middle of the head, not a joint)
        if (p.bone !== 'Head') off = Math.max(off, at(f, p.bone).distanceTo(p.at));
      });
      LIMBS.forEach(([a, b, c], k) => {
        const A = at(f, a), B = at(f, b), C = at(f, c);
        // a stick keeps its length
        for (const [n, len] of [[2 * k, A.distanceTo(B)], [2 * k + 1, B.distanceTo(C)]] as const) {
          lens[n] ??= len;
          stretch = Math.max(stretch, Math.abs(len / lens[n] - 1));
        }
        // and a knee or an elbow folds the way it does, never the other
        const fold = B.clone().sub(A).normalize().cross(C.clone().sub(B).normalize());
        const hinge = HINGE[k].clone().applyQuaternion(f.getBone(a).getWorldQuaternion(new Quaternion()));
        if (fold.length() > 0.4) back = Math.min(back, fold.normalize().dot(hinge));
      });
    });
    expect(first.rest).toBeGreaterThan(0);
    expect(first.rest).toBeLessThan(3.2);
    expect(low).toBeGreaterThan(-0.005);
    expect(at(first.f, 'Head').y).toBeLessThan(0.35);
    expect(at(first.f, 'Hips').y).toBeLessThan(0.35);
    // nothing in the ground and nothing left in the air
    expect(Math.min(...first.doll.points.map((p) => p.at.y - p.radius))).toBeLessThan(0.01);
    expect(off).toBeLessThan(0.04);
    expect(stretch).toBeLessThan(0.03);
    expect(back).toBeGreaterThan(0.5);
    // no point faster than the shove and its fall from where it started allow
    expect(fastest).toBeLessThan(4 + 1);
    const again = fall([0, 0, -1], 4);
    expect(again.rest).toBe(first.rest);
    first.doll.points.forEach((p, i) => expect(p.at.distanceTo(again.doll.points[i].at)).toBe(0));
  });

  it('knows how it lies, and the clip that gets up takes the body back', () => {
    const onBack = fall([0, 0, -1], 4), onFront = fall([0, 0, 1], 4, 'Chest', undefined, 'Walk');
    expect(onBack.doll.lies().on).toBe('back');
    expect(onBack.doll.lies().clip).toBe('GetUp');
    expect(onFront.doll.lies().on).toBe('front');
    expect(onFront.doll.lies().clip).toBe('GetUpFront');
    for (const { f, doll } of [onBack, onFront]) {
      const lies = doll.lies(), hips = at(f, 'Hips'), chest = at(f, 'Chest');
      f.object.position.copy(lies.at);
      f.object.rotation.set(0, lies.yaw, 0);
      f.play(lies.clip, { fade: 0 });
      f.update(0);
      // the clip's first frame lies over the doll: hips on hips, the trunk the same way along the ground
      const clipHips = at(f, 'Hips'), clipChest = at(f, 'Chest');
      expect(Math.hypot(clipHips.x - hips.x, clipHips.z - hips.z)).toBeLessThan(0.02);
      expect(clipChest.sub(clipHips).setY(0).normalize().dot(chest.clone().sub(hips).setY(0).normalize())).toBeGreaterThan(0.98);
      doll.release(0.3);
      // no jump as the doll lets go
      doll.update(0);
      expect(at(f, 'Hips').distanceTo(hips)).toBeLessThan(0.01);
      expect(at(f, 'Chest').distanceTo(chest)).toBeLessThan(0.02);
      for (let i = 0; i < 30; i++) (f.update(DT), doll.update(DT));
      expect(doll.active).toBe(false);
      // and then the bones are the clip's again
      const ours = (['Hips', 'Chest', 'Head', 'LeftHand', 'RightFoot'] as BoneName[]).map((bone) => at(f, bone));
      const g = new Flexoid(PRESETS.Scrapper);
      g.object.position.copy(lies.at);
      g.object.rotation.set(0, lies.yaw, 0);
      g.play(lies.clip, { fade: 0 });
      g.update(0.5);
      (['Hips', 'Chest', 'Head', 'LeftHand', 'RightFoot'] as BoneName[]).forEach((bone, i) => expect(at(g, bone).distanceTo(ours[i])).toBeLessThan(0.002));
    }
  });

  it('just let go, and thrown, it still ends on the ground and still', () => {
    const limp = fall([0, 0, 0], 0);
    expect(limp.rest).toBeGreaterThan(0);
    expect(at(limp.f, 'Head').y).toBeLessThan(0.45);
    const f = new Flexoid(PRESETS.Scrapper), doll = new Ragdoll(f);
    f.play('Fall', { fade: 0 });
    f.object.position.y = 1.5;
    for (let i = 0; i < 5; i++) (f.update(DT), doll.update(DT));
    doll.start({ velocity: new Vector3(2, -3, 0) });
    let low = Infinity;
    for (let i = 0; i < 240 && !doll.atRest; i++) {
      f.update(DT);
      doll.update(DT);
      for (const p of doll.points) low = Math.min(low, p.at.y - p.radius);
    }
    expect(doll.atRest).toBe(true);
    expect(low).toBeGreaterThan(-0.005);
    expect(at(f, 'Hips').y).toBeLessThan(0.35);
    expect(at(f, 'Hips').x).toBeGreaterThan(0.3);
  });
  it('lies against what is solid, flat on its back or its front, and ends where a stump does', () => {
    const facing = (doll: Ragdoll) => {
      const at = (bone: BoneName) => doll.points.find((p) => p.bone === bone)!.at;
      return at('LeftUpperArm').clone().sub(at('RightUpperArm')).cross(at('Neck').clone().sub(at('Chest'))).normalize().y;
    };
    const run = (f: Flexoid, doll: Ragdoll, blow: [BoneName, number, number, number, number], each?: () => void) => {
      for (let i = 0; i < 6; i++) (f.update(DT), doll.update(DT));
      doll.start({ blow: { bone: blow[0], dir: new Vector3(blow[1], blow[2], blow[3]), speed: blow[4] } });
      for (let i = 0; i < 360 && !doll.atRest; i++) (f.update(DT), doll.update(DT), each?.());
      expect(doll.atRest).toBe(true);
    };
    // shoved back into a box, a post beside it, and a wall that is only the terrain's height
    const f = new Flexoid(PRESETS.Scrapper);
    const box = { at: new Vector3(0, 0, -1), size: new Vector3(1.2, 0.6, 0.6) }, post = { at: new Vector3(0.5, 0, 0.4), radius: 0.2, height: 2 };
    const doll = new Ragdoll(f, { ground: (x, _z, from) => ((h) => (from !== undefined && h > from + 0.36 ? 0 : h))(x < -0.7 ? 2 : 0) });
    doll.solids = [box, post];
    f.play('Idle', { fade: 0 });
    let deepest = 0;
    run(f, doll, ['Chest', -0.6, 0, -1, 4], () => {
      for (const p of doll.points) {
        const dx = Math.abs(p.at.x - box.at.x) - box.size.x / 2, dz = Math.abs(p.at.z - box.at.z) - box.size.z / 2, dy = p.at.y - box.size.y;
        deepest = Math.max(deepest, Math.min(-dx, -dz, -dy) + p.radius, post.radius + p.radius - Math.hypot(p.at.x - post.at.x, p.at.z - post.at.z), -0.7 + p.radius - p.at.x);
      }
    });
    expect(deepest).toBeLessThan(0.02);
    // a fall that used to end on its side
    const g = new Flexoid(PRESETS.Knight), side = new Ragdoll(g);
    g.play('Idle', { fade: 0, at: 0.78 });
    run(g, side, ['Hips', 1, 0, 0, 5]);
    expect(Math.abs(facing(side))).toBeGreaterThan(0.6);
    // a leg that ends below the knee: nothing of the doll goes on past the stump
    const h = new Flexoid({ ...PRESETS.Scrapper, missing: { leg: 'L', legAt: 'shin' } }), cut = new Ragdoll(h);
    h.play('Idle', { fade: 0 });
    const far = (doll: Ragdoll, a: BoneName, b: BoneName) => doll.points.find((p) => p.bone === a)!.at.distanceTo(doll.points.find((p) => p.bone === b)!.at);
    run(h, cut, ['Chest', 0, 0, -1, 4], () => {
      expect(far(cut, 'LeftLowerLeg', 'LeftFoot')).toBeLessThan(0.5 * far(cut, 'RightLowerLeg', 'RightFoot'));
      expect(far(cut, 'LeftFoot', 'LeftToes')).toBeLessThan(1e-6);
    });
  });
});
