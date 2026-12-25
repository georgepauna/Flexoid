import { Bone, Object3D, SkinnedMesh, Sphere, Vector3 } from 'three';
import { reachOf } from './reach';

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
