import { AnimationClip } from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { Animal } from './Animal';

export interface AnimalExportOptions {
  /** Which clips the file has. Default: all of them. */
  animations?: string[] | 'all' | 'none';
}
/** The animal as a binary glTF: its meshes, its skeleton with the anchors, and its clips, each with what it says of itself as extras. In Node, import `flexoid/node` first. */
export async function exportAnimal(animal: Animal, o: AnimalExportOptions = {}): Promise<ArrayBuffer> {
  const names = o.animations === 'none' ? [] : !o.animations || o.animations === 'all' ? animal.clipNames : o.animations, animations: AnimationClip[] = names.map((n) => animal.getClip(n)), at = animal.object.position.clone(), turn = animal.object.quaternion.clone(), parent = animal.object.parent;
  // (as it stands, wherever it is and whatever it does)
  const was = Object.values(animal.bones).map((b) => ({ b, p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() })), { skel } = animal.inside;
  skel.names.forEach((n, i) => {
    const b = animal.bones[n], up = skel.parent[i];
    b.position.copy(skel.at[i]);
    if (up >= 0) b.position.sub(skel.at[up]);
    b.position.multiplyScalar(animal.scale);
    b.quaternion.identity();
    b.scale.set(1, 1, 1);
  });
  animal.object.removeFromParent();
  animal.object.position.set(0, 0, 0);
  animal.object.quaternion.identity();
  animal.object.name ||= animal.species.id;
  animal.object.updateMatrixWorld(true);
  try {
    return (await new GLTFExporter().parseAsync(animal.object, { binary: true, animations, onlyVisible: true })) as ArrayBuffer;
  } finally {
    animal.object.position.copy(at);
    animal.object.quaternion.copy(turn);
    parent?.add(animal.object);
    for (const { b, p, q, s } of was) b.position.copy(p), b.quaternion.copy(q), b.scale.copy(s);
    animal.object.updateMatrixWorld(true);
  }
}
