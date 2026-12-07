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
});
