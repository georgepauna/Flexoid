import '../../src/node';
// How near the hands are to where a view clip has them on its gun: the furthest the other hand's grip point is from its place on the fore-end, and the gun from
// where the clip wants it, in millimetres, and how far the sight line is off the middle before `FirstPerson` puts it there.
//   npx tsx scripts/dev/viewfit.ts [gun,…] [height,…]
import { Matrix4, Quaternion, Vector3 } from 'three';
import { Flexoid, GunId, GUNS, GUN_IDS, handOnGun, makeProp } from '../../src';
const [guns = GUN_IDS.join(), heights = '1.6,1.75,1.9'] = process.argv.slice(2);
for (const h of heights.split(',').map(Number)) {
  const f = new Flexoid({ body: { height: h } }, { game: { only: 'arms', lod: 3 } });
  for (const id of guns.split(',') as GunId[]) {
    const gun = makeProp(id), row: string[] = [];
    f.armed(id).hold(gun, 'R', { fingers: false });
    for (const clip of ['ViewIdle', 'ViewFireAim', 'ViewSprint'] as const) {
      f.play(clip, { fade: 0 }), f.update(0), f.object.updateMatrixWorld(true);
      const at = handOnGun(id, 'fore'), want = new Matrix4().compose(at.p, at.q, new Vector3(1, 1, 1)).premultiply(gun.matrixWorld), p = new Vector3(), q = new Quaternion(), s = new Vector3(), p2 = new Vector3(), q2 = new Quaternion();
      want.decompose(p, q, s), f.grips.L.matrixWorld.decompose(p2, q2, s);
      const d = p2.clone().sub(p), root = f.bones.LeftUpperArm.getWorldPosition(new Vector3());
      const eye = new Vector3(...GUNS[id].eye).applyMatrix4(gun.matrixWorld).sub(f.eyePoint());
      row.push(`${clip}: hand ${(d.length() * 1000).toFixed(0)} mm (${d.toArray().map((v) => (v * 1000).toFixed(0))}), shoulder to place ${p.distanceTo(root).toFixed(2)} m, bone turn ${((f.bones.LeftHand.getWorldQuaternion(new Quaternion()).angleTo(q2)) * 57.3).toFixed(0)}` + (clip === 'ViewFireAim' ? `, eye off ${(Math.hypot(eye.x, eye.y) * 1000).toFixed(1)} mm` : ''));
    }
    console.log(h, id, '\n   ' + row.join('\n   '));
    f.release('R');
  }
}
