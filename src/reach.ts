import { Bone, BufferAttribute, Matrix4, Object3D, SkinnedMesh, Vector3 } from 'three';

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
