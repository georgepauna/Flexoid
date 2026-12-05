import { AnimationClip, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { BONE_NAMES } from './core/bones';
import { Flexoid } from './Flexoid';
import { ClipName } from './anim/clips';

export interface ExportOptions {
  /** Which built-in animations to embed. Default: all of them. */
  animations?: ClipName[] | 'all' | 'none';
  /** Extra clips of your own to embed. */
  extraClips?: AnimationClip[];
  /** true → one binary .glb (default). false → .gltf JSON with embedded buffers. */
  binary?: boolean;
  /** Write vertex tangents so every engine shades the normal maps identically. Default true. */
  tangents?: boolean;
  /**
   * Write the face shapes as morph targets (`mouthOpen`, `blink`), for a mouth and eyelids that move in the
   * engine: `new Expression(gltf.scene)` drives them in three.js. Default: only if the character's
   * `expression` is already in use.
   */
  face?: boolean;
}

/**
 * Export the character, in its current outfit, as glTF 2.0: skinned meshes on
 * one shared skeleton in the T-pose, PBR materials, and the animations as
 * clips. Opens in Blender, Unity, Godot, Unreal, three.js, Babylon…
 *
 * In Node, install the small polyfill first: `import 'flexoid/node'`.
 */
export async function exportGLTF(flexoid: Flexoid, options: ExportOptions = {}): Promise<ArrayBuffer | object> {
  const names = options.animations === 'none' ? [] : !options.animations || options.animations === 'all' ? Flexoid.animations.filter((n) => n !== 'TPose') : options.animations;
  const clips = [...names.map((n) => flexoid.getClip(n)), ...(options.extraClips ?? [])];

  if (options.face) void flexoid.expression;
  // Export from the rest pose and with a still face, then put the live pose back.
  const saved = BONE_NAMES.map((n) => {
    const b = flexoid.bones[n];
    return { p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() };
  });
  const root = flexoid.object;
  const rootSaved = { p: root.position.clone(), q: root.quaternion.clone(), s: root.scale.clone(), parent: root.parent };
  flexoid.resetPose();
  root.position.set(0, 0, 0);
  root.quaternion.identity();
  root.scale.set(1, 1, 1);
  if (rootSaved.parent) rootSaved.parent.remove(root);
  root.updateMatrixWorld(true);
  const faces: [Mesh, number[]][] = [];
  root.traverse((o) => {
    const shown = (o as Mesh).morphTargetInfluences;
    if (!shown) return;
    faces.push([o as Mesh, [...shown]]);
    shown.fill(0);
  });
  // Normal-mapped meshes get explicit tangents for the export (and the matching
  // green-channel sign), so importers do not have to derive a tangent space.
  const tangentMeshes: Mesh[] = [];
  if (options.tangents !== false)
    root.traverse((o) => {
      const mesh = o as Mesh;
      const mat = mesh.material as MeshStandardMaterial | undefined;
      if (!mesh.isMesh || !mat?.normalMap || !mesh.geometry.index || mesh.geometry.getAttribute('tangent')) return;
      mesh.geometry.computeTangents();
      // poles have no UV area: give them any unit tangent perpendicular to the normal
      const tan = mesh.geometry.getAttribute('tangent');
      const nor = mesh.geometry.getAttribute('normal');
      const n = new Vector3();
      const t = new Vector3();
      for (let i = 0; i < tan.count; i++) {
        t.fromBufferAttribute(tan, i);
        const w = tan.getW(i);
        if (t.lengthSq() > 0.25 && Math.abs(Math.abs(w) - 1) < 1e-3 && isFinite(t.x + t.y + t.z)) continue;
        n.fromBufferAttribute(nor, i);
        t.set(1, 0, 0);
        if (Math.abs(n.x) > 0.9) t.set(0, 1, 0);
        t.addScaledVector(n, -t.dot(n)).normalize();
        tan.setXYZW(i, t.x, t.y, t.z, 1);
      }
      mat.normalScale.y = Math.abs(mat.normalScale.y);
      tangentMeshes.push(mesh);
    });
  try {
    const exporter = new GLTFExporter();
    // skeleton first, then the meshes, all as scene roots: the layout Blender and game engines expect
    const nodes = [flexoid.bones.Root, ...root.children.filter((o) => o !== flexoid.bones.Root)];
    // with several roots the exporter wants one clip list per root; the clips drive the skeleton
    const animations = nodes.map((_, i) => (i === 0 ? clips : [])) as any;
    return await exporter.parseAsync(nodes as any, { binary: options.binary ?? true, animations, onlyVisible: true });
  } finally {
    for (const mesh of tangentMeshes) {
      mesh.geometry.deleteAttribute('tangent');
      const mat = mesh.material as MeshStandardMaterial;
      mat.normalScale.y = -Math.abs(mat.normalScale.y);
    }
    for (const [mesh, shown] of faces) shown.forEach((v, i) => (mesh.morphTargetInfluences![i] = v));
    if (rootSaved.parent) rootSaved.parent.add(root);
    root.position.copy(rootSaved.p as Vector3);
    root.quaternion.copy(rootSaved.q as Quaternion);
    root.scale.copy(rootSaved.s as Vector3);
    BONE_NAMES.forEach((n, i) => {
      const b = flexoid.bones[n];
      b.position.copy(saved[i].p);
      b.quaternion.copy(saved[i].q);
      b.scale.copy(saved[i].s);
    });
    root.updateMatrixWorld(true);
  }
}

/** Export as a binary .glb. */
export async function exportGLB(flexoid: Flexoid, options: Omit<ExportOptions, 'binary'> = {}): Promise<ArrayBuffer> {
  return (await exportGLTF(flexoid, { ...options, binary: true })) as ArrayBuffer;
}
