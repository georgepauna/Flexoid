// src/cull.ts, whose sphere works itself out whenever it is looked at: here the renderer says when (`now`), once a frame.
import { type Bone, type Object3D, type SkinnedMesh, Sphere } from 'three';
import { reachOf } from '../../src/reach';

export { reachOf };
export class FigureSphere extends Sphere {
  more = 0;
  private reach = -1;
  constructor(private readonly mesh: SkinnedMesh, private readonly hips: Bone) { super(); }
  now(): this {
    if (this.reach < 0) this.reach = reachOf(this.mesh, this.hips);
    this.center.setFromMatrixPosition(this.hips.matrixWorld).applyMatrix4(this.mesh.bindMatrixInverse);
    this.radius = this.reach + this.more;
    return this;
  }
}
export function cullFigure<T extends Object3D>(object: T): T {
  object.traverse((o) => {
    const mesh = o as unknown as SkinnedMesh;
    if (!mesh.isSkinnedMesh || !mesh.skeleton) return;
    const hips = mesh.skeleton.bones.find((b) => b.name === 'Hips');
    if (!hips) return;
    mesh.boundingSphere = new FigureSphere(mesh, hips);
    mesh.frustumCulled = true;
  });
  return object;
}
