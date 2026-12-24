import { Bone, BufferAttribute, Matrix4, Object3D, SkinnedMesh, Sphere, Vector3 } from 'three';

/**
 * How far from its hips a skinned mesh can come in any pose. A bone turns and does not stretch, so a point stays as
 * near the joint it hangs on as it was made, and that joint as near the hips as the bones between them are long.
 */
export function reachOf(mesh: SkinnedMesh, hips: Bone): number {
  const { bones, boneInverses } = mesh.skeleton, n = bones.length;
  // where each joint was when the mesh was made, and how far from the hips the way through the bones is
  const at = new Float64Array(n * 3), far = new Float64Array(n), v = new Vector3(), m = new Matrix4();
  boneInverses.forEach((b, i) => v.setFromMatrixPosition(m.copy(b).invert()).toArray(at, i * 3));
  const place = new Map(bones.map((b, i) => [b as Object3D, i])), h = place.get(hips) ?? 0;
  for (let i = 0; i < n; i++)
    for (let b = i; b !== h; ) {
      let up = bones[b].parent;
      while (up && !place.has(up)) up = up.parent;
      const a = up ? place.get(up)! : h;
      far[i] += Math.hypot(at[b * 3] - at[a * 3], at[b * 3 + 1] - at[a * 3 + 1], at[b * 3 + 2] - at[a * 3 + 2]);
      b = a;
    }
  const g = mesh.geometry, p = g.getAttribute('position'), si = g.getAttribute('skinIndex') as BufferAttribute, sw = g.getAttribute('skinWeight') as BufferAttribute;
  if (!n || !si || !sw) return Infinity;
  let most = 0;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(mesh.bindMatrix);
    for (let k = 0; k < 4; k++) {
      if (!sw.getComponent(i, k)) continue;
      const b = si.getComponent(i, k), x = v.x - at[b * 3], y = v.y - at[b * 3 + 1], z = v.z - at[b * 3 + 2], d = far[b] + Math.sqrt(x * x + y * y + z * z);
      if (d > most) most = d;
    }
  }
  // (and what a face shape or a pose that shifts a joint adds)
  return most * 1.08;
}

/**
 * The room a skinned mesh of a figure takes, wherever the figure has gone: a sphere about its hips as they are now,
 * as wide as the mesh can reach in any pose. three.js asks a mesh for it to leave out what the camera (or a light's)
 * does not see, to sort, and to find what a ray meets; without one it skins every vertex on the processor to make its
 * own, which holds for the pose of that moment alone.
 */
export class FigureSphere extends Sphere {
  /** How much further a bone that a clip stretches takes it (a spout, a tongue): `reachOf` counts on bones that only turn. */
  more = 0;
  constructor(mesh: SkinnedMesh, hips: Bone) {
    super();
    const centre = new Vector3();
    let radius = -1;
    // (the reach is worked out when it is first asked for: a figure made and never drawn does without)
    Object.defineProperty(this, 'center', { get: () => centre.setFromMatrixPosition(hips.matrixWorld).applyMatrix4(mesh.bindMatrixInverse) });
    Object.defineProperty(this, 'radius', { get: () => (radius < 0 ? (radius = reachOf(mesh, hips)) : radius) + this.more });
  }
  /** A copy of the mesh has bones of its own, which this does not know: it is never left out, until `cullFigure` has been told of it. */
  clone(): this {
    return new Sphere(this.center.clone(), Infinity) as this;
  }
}

/**
 * Let the renderer leave out a figure that the camera does not see, whatever pose it is in. A `Flexoid` has this done
 * already; a copy of one (`SkeletonUtils.clone`) or one loaded from a GLB wants it done once:
 *
 *   cullFigure(SkeletonUtils.clone(hero.object));
 */
export function cullFigure<T extends Object3D>(object: T): T {
  object.traverse((o) => {
    const mesh = o as SkinnedMesh;
    if (!mesh.isSkinnedMesh || !mesh.skeleton) return;
    const hips = mesh.skeleton.bones.find((b) => b.name === 'Hips');
    if (!hips) return;
    mesh.boundingSphere = new FigureSphere(mesh, hips);
    mesh.frustumCulled = true;
  });
  return object;
}
