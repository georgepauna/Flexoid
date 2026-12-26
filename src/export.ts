import { AnimationClip, Bone, Box3, BufferAttribute, BufferGeometry, DataTexture, Material, Matrix4, Mesh, MeshStandardMaterial, Object3D, PixelFormat, Quaternion, Skeleton, SkinnedMesh, Texture, Vector3 } from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { BONE_NAMES, BONE_PARENT, CLOTH_BONES, HANG_BONES, HELPER_BONES, LAP_BONES, TURN_BONES } from './core/bones';
import { facetForFile } from './facet/file';
import { Flexoid } from './Flexoid';
import { ClipName } from './anim/clips';
import { firstOf } from './game/lend';
import { INK_ID } from './ink';
import { HAIRS, UV_UNIT } from './core/builder';
import { GRIP_NAMES } from './hold';
import { hyp } from './core/math';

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
  /**
   * 'used' leaves out the finger bones that no vertex is weighted to, with
   * their animation tracks, and the tracks of the cape and of the helper
   * bones (`HELPER_BONES`) where the outfit hangs nothing on them. The
   * body's 22 bones, the cape's 4 and the 7 helpers always stay, so files of
   * different characters made alike have the same bones. Default: 'used' for
   * a game build made with `bones: 'few'` (72 bones), 'all' otherwise (90).
   */
  bones?: 'all' | 'used';
  /** false leaves the face's normal map out: it is half the weight of a face and cannot be seen from a few metres. Default true. */
  faceNormalMap?: boolean;
  /** Side of the painted face in the file, pixels: 256 is plenty at game distance. Default: as built (1024). Not for a game build, whose face is in its atlas. */
  faceResolution?: number;
  /**
   * One mesh per material instead of one per colour channel: meshes that
   * differ in colour only go out as one, their colours in the vertices
   * (`COLOR_0`), a third to a quarter of the draw calls. The channels can no
   * longer be recoloured or hidden one by one in what loads the file. A game
   * build is one mesh already. Default false.
   */
  merge?: boolean;
  /**
   * Smaller numbers: positions, normals and skin weights as 16-bit integers,
   * joints as bytes; about two thirds of the geometry's size, nothing to see.
   * The file then requires `KHR_mesh_quantization`, which three.js, Babylon,
   * Godot, Unity (glTFast) and Blender read. Default false.
   */
  quantize?: boolean;
  /**
   * false leaves out the number that says which surface a vertex belongs to (`_INKID`; a byte,
   * stored as four). A game build and a merged mesh carry it so that `InkRenderer`, or an
   * outline shader of your own, still draws lines between their pieces. Default true.
   */
  inkIds?: boolean;
  /**
   * false writes the face shapes for every vertex of their mesh, for a loader that cannot read sparse
   * accessors. As it is, a .glb lists only the vertices a shape moves: on a game build, which is one
   * mesh, that is the difference between a few kilobytes and a third of the file. Default true.
   */
  sparse?: boolean;
  /** Leave the meshes out: a file with the skeleton and the clips only, to share between bodies (see `exportClips`). The carry points and what the hands hold stay out too. */
  skeletonOnly?: boolean;
}

/** The first 22 bones: the body. Fingers and the cape come after. */
const BODY_BONES = BONE_NAMES.indexOf('Cape1');

/** What two meshes must share to go out as one: everything about their materials but the colour. */
function sameLook(m: MeshStandardMaterial): string {
  const glow = m.emissiveIntensity > 0 && m.emissive.getHex() ? m.emissive.getHexString() : '';
  return [m.userData.kind ?? m.name, m.userData.wear ?? 0, m.map?.uuid, m.normalMap?.uuid, m.transparent ? m.opacity : 1, m.side, m.roughness, m.metalness, glow].join(' ');
}

/** Four weights as 16-bit fractions that add up to exactly one, as glTF asks of normalized weights. */
function packWeights(w: number[], out: Uint16Array, at: number): void {
  const sum = w[0] + w[1] + w[2] + w[3] || 1;
  let left = 65535, most = 0;
  for (let k = 0; k < 4; k++) {
    out[at + k] = Math.floor((w[k] / sum) * 65535);
    left -= out[at + k];
    if (w[k] > w[most]) most = k;
  }
  out[at + most] += left;
}

/**
 * The meshes as the file is to have them, where that is not as they are:
 * merged by material, with quantized attributes, on a skeleton without the
 * finger bones nothing uses. `kept` names the bones whose tracks are worth
 * writing. The character itself is left alone but for unused bones taken out
 * of the hierarchy, which `restore` puts back.
 */
function prepare(flexoid: Flexoid, meshes: SkinnedMesh[], merge: boolean, quantize: boolean, prune: boolean): { meshes: SkinnedMesh[]; kept: Set<string> | null; restore: () => void } {
  if (!merge && !quantize && !prune) return { meshes, kept: null, restore: () => {} };
  const undo: (() => void)[] = [];
  // a surface number for every mesh of the figure, the same in every merged group: skin and face are one
  const surfaces = new Map<string, number>();
  const inkOf = (name: string): number => {
    const key = name === 'body_head' ? 'body_skin' : name;
    let id = surfaces.get(key);
    if (id === undefined) surfaces.set(key, (id = surfaces.size % 126));
    return id + (name === 'body_head' || name === 'body_ear' || name === 'body_earIn' ? 128 : 0);
  };
  // fingers go when nothing hangs on them; the cape's bones stay in the skeleton whatever is worn,
  // so every file made this way has the same bones and can share clips, and only their tracks go
  const isCape = BONE_NAMES.map((n) => n.startsWith('Cape'));
  // so do the bones of what a hand moves on the body (a scabbard, a coat's front): their tracks go where the outfit hangs nothing on them
  // (and those a long hem hangs on and comes down on a lifted thigh with: a file with a robe and one without have the same skeleton)
  const CLOTH: readonly string[] = [...HELPER_BONES, ...CLOTH_BONES, ...LAP_BONES, ...HANG_BONES, ...TURN_BONES.flatMap(([cap, half]) => [cap, half])];
  const isHelper = BONE_NAMES.map((n) => CLOTH.includes(n));
  const used = BONE_NAMES.map((_, i) => !prune || i < BODY_BONES || isCape[i] || isHelper[i]);
  // a carry point or a thing that is out as an object rides on its bone without a vertex
  const moved = BONE_NAMES.map((n, i) => isHelper[i] && flexoid.bones[n].children.some((o) => !(o as Bone).isBone && o.visible));
  let cape = !prune;
  if (prune) {
    for (const m of meshes) {
      const si = m.geometry.getAttribute('skinIndex'), sw = m.geometry.getAttribute('skinWeight');
      for (let v = 0; v < si.count; v++)
        for (let k = 0; k < 4; k++)
          if (sw.getComponent(v, k) > 0) {
            const b = si.getComponent(v, k);
            if (isCape[b]) cape = true;
            used[b] = moved[b] = true;
          }
    }
    // a bone that stays keeps the chain it hangs on
    BONE_NAMES.forEach((n, i) => {
      if (used[i]) for (let p = BONE_PARENT[n]; p; p = BONE_PARENT[p]) used[BONE_NAMES.indexOf(p)] = true;
    });
  }
  // Quantized positions are fractions of one box round the whole figure; the
  // bind matrices put them back, which every engine honours on a skinned mesh
  // (a transform on the mesh's own node is ignored there).
  const fold = new Matrix4(), unfold = new Matrix4();
  let unit = 1;
  if (quantize) {
    const box = new Box3();
    for (const m of meshes) box.union(_box.setFromBufferAttribute(m.geometry.getAttribute('position') as BufferAttribute));
    const half = box.getSize(new Vector3()).multiplyScalar(0.5);
    const side = Math.max(half.x, half.y, half.z) * 1.0001;
    fold.makeScale(side, side, side).setPosition(box.getCenter(new Vector3()));
    unit = 1 / side;
    unfold.copy(fold).invert();
  }
  const to = new Int32Array(BONE_NAMES.length);
  const bones: Bone[] = [];
  const inverses: Matrix4[] = [];
  BONE_NAMES.forEach((n, i) => {
    if (!used[i]) return;
    to[i] = bones.length;
    bones.push(flexoid.bones[n]);
    inverses.push(flexoid.skeleton.boneInverses[i].clone().multiply(fold));
  });
  const skeleton = new Skeleton(bones, inverses);
  undo.push(() => skeleton.dispose());

  const groups = new Map<string, SkinnedMesh[]>();
  for (const m of meshes) {
    const key = merge ? sameLook(m.material as MeshStandardMaterial) : m.uuid;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(m);
  }
  const names = new Set<string>();
  const out: SkinnedMesh[] = [];
  const v = new Vector3();
  for (const list of groups.values()) {
    const one = list.length === 1;
    const mat = list[0].material as MeshStandardMaterial;
    const at = [0];
    for (const m of list) at.push(at[at.length - 1] + m.geometry.getAttribute('position').count);
    const n = at[list.length];
    const g = new BufferGeometry();
    // an attribute of the whole group: `fill` writes one vertex; a mesh on its own keeps what needs no change
    const put = (name: string, array: Float32Array | Int16Array | Uint16Array | Uint8Array, size: number, normalized: boolean, fill: (src: BufferAttribute, m: SkinnedMesh, i: number, o: number) => void) => {
      list.forEach((m, k) => {
        const src = m.geometry.getAttribute(name) as BufferAttribute;
        for (let i = 0; i < src.count; i++) fill(src, m, i, (at[k] + i) * size);
      });
      g.setAttribute(name, new BufferAttribute(array, size, normalized));
    };
    const copy = (name: string, size: number) => {
      const first = list[0].geometry.getAttribute(name) as BufferAttribute | undefined;
      if (!first) return;
      if (one) return void g.setAttribute(name, first);
      const array = new Float32Array(n * size);
      put(name, array, size, false, (src, _m, i, o) => {
        for (let c = 0; c < size; c++) array[o + c] = src.getComponent(i, c);
      });
    };
    if (quantize) {
      const pos = new Int16Array(n * 3), nor = new Int16Array(n * 3);
      put('position', pos, 3, true, (src, _m, i, o) => v.fromBufferAttribute(src, i).applyMatrix4(unfold).multiplyScalar(32767).round().toArray(pos, o));
      put('normal', nor, 3, true, (src, _m, i, o) => v.fromBufferAttribute(src, i).normalize().multiplyScalar(32767).round().toArray(nor, o));
    } else {
      copy('position', 3);
      copy('normal', 3);
    }
    // the face shapes go with their vertices, in the units of the positions; a mesh of the group without them stays still
    const shaped = (m: SkinnedMesh) => (m.geometry.morphAttributes.position as BufferAttribute[] | undefined) ?? [];
    const shapes = [...new Set(list.flatMap((m) => shaped(m).map((a) => a.name)))];
    if (shapes.length) {
      g.morphAttributes.position = shapes.map((name) => {
        const moved = new Float32Array(n * 3);
        list.forEach((m, k) => {
          const src = shaped(m).find((a) => a.name === name);
          if (src) for (let i = 0; i < src.array.length; i++) moved[at[k] * 3 + i] = src.array[i] * unit;
        });
        const shape = new BufferAttribute(moved, 3);
        shape.name = name;
        return shape;
      });
      // and which way the skin faces then (what a shape does to its colour glTF has no common way to say)
      const turns = (m: SkinnedMesh) => (m.geometry.morphAttributes.normal as BufferAttribute[] | undefined) ?? [];
      if (list.some((m) => turns(m).length))
        g.morphAttributes.normal = shapes.map((name) => {
          const turned = new Float32Array(n * 3);
          list.forEach((m, k) => {
            const src = turns(m).find((a) => a.name === name);
            if (src) turned.set(src.array, at[k] * 3);
          });
          return Object.assign(new BufferAttribute(turned, 3), { name });
        });
      g.morphTargetsRelative = true;
    }
    copy('uv', 2);
    if (one) copy('tangent', 4);
    // what `InkRenderer` draws lines between: a game build says so itself, merged meshes are told apart here
    if (one && list[0].geometry.getAttribute(INK_ID)) g.setAttribute(INK_ID, list[0].geometry.getAttribute(INK_ID));
    else if (!one) {
      const ink = new Uint8Array(n);
      list.forEach((m, k) => ink.fill(inkOf(m.name), at[k], at[k + 1]));
      g.setAttribute(INK_ID, new BufferAttribute(ink, 1));
    }
    if (!one) {
      // the colour of each piece goes into its vertices, over the painted shading; two bytes a channel, for the dark end
      const col = new Uint16Array(n * 3);
      list.forEach((m, k) => {
        const c = (m.material as MeshStandardMaterial).color, src = m.geometry.getAttribute('color') as BufferAttribute | undefined;
        for (let i = at[k]; i < at[k + 1]; i++) {
          col[i * 3] = Math.round(c.r * (src ? src.getX(i - at[k]) : 1) * 65535);
          col[i * 3 + 1] = Math.round(c.g * (src ? src.getY(i - at[k]) : 1) * 65535);
          col[i * 3 + 2] = Math.round(c.b * (src ? src.getZ(i - at[k]) : 1) * 65535);
        }
      });
      g.setAttribute('color', new BufferAttribute(col, 3, true));
    } else if (list[0].geometry.getAttribute('color')) g.setAttribute('color', list[0].geometry.getAttribute('color'));
    const bytes = quantize || list[0].geometry.getAttribute('skinIndex').array instanceof Uint8Array;
    const si = bytes ? new Uint8Array(n * 4) : new Uint16Array(n * 4);
    const float = list[0].geometry.getAttribute('skinWeight').array instanceof Float32Array;
    const w = [0, 0, 0, 0];
    if (float && quantize) {
      // 16 bits, not 8: a hem a metre from its bones moves a millimetre and more for one part in 255, into the line drawn on it
      const sw = new Uint16Array(n * 4);
      put('skinWeight', sw, 4, true, (src, _m, i, o) => {
        for (let c = 0; c < 4; c++) w[c] = src.getComponent(i, c);
        packWeights(w, sw, o);
      });
    } else if (float) copy('skinWeight', 4);
    else {
      const sw = new Uint8Array(n * 4);
      put('skinWeight', sw, 4, true, (src, _m, i, o) => {
        for (let c = 0; c < 4; c++) sw[o + c] = src.array[i * 4 + c];
      });
    }
    const weight = g.getAttribute('skinWeight');
    put('skinIndex', si, 4, false, (src, _m, i, o) => {
      for (let c = 0; c < 4; c++) si[o + c] = weight.array[o + c] ? to[src.array[i * 4 + c]] : 0;
    });
    if (one) g.setIndex(list[0].geometry.index);
    else {
      let count = 0;
      for (const m of list) count += m.geometry.index!.count;
      const idx = n > 65535 ? new Uint32Array(count) : new Uint16Array(count);
      let o = 0;
      list.forEach((m, k) => {
        const src = m.geometry.index!.array;
        for (let i = 0; i < src.length; i++) idx[o++] = src[i] + at[k];
      });
      g.setIndex(new BufferAttribute(idx, 1));
    }
    let material = mat, name = list[0].name;
    if (!one) {
      material = mat.clone();
      material.color.set(0xffffff);
      material.vertexColors = true;
      name = String(mat.userData.kind ?? 'mesh');
      for (let k = 2; names.has(name); k++) name = `${mat.userData.kind}_${k}`;
      material.name = name;
      undo.push(() => material.dispose());
    }
    names.add(name);
    const mesh = new SkinnedMesh(g, material);
    mesh.name = name;
    // what the ink pass is told about a piece goes into the file with it (merged pieces say it per vertex)
    if (one) mesh.userData = list[0].userData;
    mesh.bind(skeleton, new Matrix4());
    undo.push(() => g.dispose());
    out.push(mesh);
  }
  BONE_NAMES.forEach((n, i) => {
    if (used[i]) return;
    const bone = flexoid.bones[n], parent = bone.parent as Object3D | null;
    if (!parent) return;
    const at = parent.children.indexOf(bone);
    parent.children.splice(at, 1);
    undo.push(() => void parent.children.splice(Math.min(at, parent.children.length), 0, bone));
  });
  return { meshes: out, kept: prune ? new Set(BONE_NAMES.filter((_, i) => used[i] && (cape || !isCape[i]) && (moved[i] || !isHelper[i]))) : null, restore: () => undo.reverse().forEach((f) => f()) };
}
const _box = new Box3();

/** A painted texture at a smaller size: each pixel the mean of the block it stands for. */
function shrink(tex: Texture, size: number, unit: boolean): Texture {
  const { data, width, height } = tex.image as { data: Uint8Array; width: number; height: number };
  const f = Math.round(width / size);
  if (!data || f < 2) return tex;
  const w = Math.floor(width / f), h = Math.floor(height / f);
  const out = new Uint8Array(w * h * 4);
  const sum = [0, 0, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      sum.fill(0);
      for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) for (let c = 0; c < 4; c++) sum[c] += data[((y * f + j) * width + x * f + i) * 4 + c];
      for (let c = 0; c < 4; c++) sum[c] /= f * f;
      if (unit) {
        // a normal map: the mean of unit vectors is shorter than one
        const l = hyp(sum[0] - 127.5, sum[1] - 127.5, sum[2] - 127.5) || 1;
        for (let c = 0; c < 3; c++) sum[c] = 127.5 + ((sum[c] - 127.5) / l) * 127.5;
      }
      for (let c = 0; c < 4; c++) out[(y * w + x) * 4 + c] = Math.round(sum[c]);
    }
  const small = new DataTexture(out, w, h, tex.format as PixelFormat, tex.type);
  small.name = tex.name;
  small.wrapS = tex.wrapS;
  small.wrapT = tex.wrapT;
  small.magFilter = tex.magFilter;
  small.minFilter = tex.minFilter;
  small.generateMipmaps = tex.generateMipmaps;
  small.colorSpace = tex.colorSpace;
  small.flipY = tex.flipY;
  small.needsUpdate = true;
  return small;
}

/**
 * A shape that moves a few vertices of a mesh (a face, on a character that is one mesh) is written for every
 * vertex of it. Here such accessors become sparse ones, which list only what moves, and the buffer is packed
 * again without the rest.
 */
function sparseShapes(glb: ArrayBuffer): ArrayBuffer {
  const head = new DataView(glb);
  const jsonLength = head.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jsonLength)));
  const shapes = new Set<number>();
  for (const mesh of json.meshes ?? []) for (const p of mesh.primitives) for (const t of p.targets ?? []) for (const a of Object.values(t)) shapes.add(a as number);
  if (!shapes.size) return glb;
  const bin = new Uint8Array(glb, 28 + jsonLength, head.getUint32(20 + jsonLength, true));
  const users = new Map<number, number>();
  for (const a of json.accessors ?? []) if (a.bufferView !== undefined) users.set(a.bufferView, (users.get(a.bufferView) ?? 0) + 1);
  // what each shape moves; it stays as it is where a list would be no smaller, or its view is shared
  const lists = new Map<number, { at: Uint16Array | Uint32Array; by: Float32Array }>();
  for (const i of shapes) {
    const a = json.accessors[i];
    const view = json.bufferViews[a.bufferView];
    if (!view || a.sparse || a.componentType !== 5126 || a.type !== 'VEC3' || users.get(a.bufferView) !== 1 || (view.byteStride ?? 12) !== 12) continue;
    const from = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const all = new Float32Array(bin.slice(from, from + a.count * 12).buffer);
    const moved: number[] = [];
    for (let v = 0; v < a.count; v++) if (all[v * 3] || all[v * 3 + 1] || all[v * 3 + 2]) moved.push(v);
    // a sparse accessor lists one vertex at least
    if (!moved.length) moved.push(0);
    const at = a.count > 65535 ? new Uint32Array(moved) : new Uint16Array(moved);
    if (moved.length * (12 + at.BYTES_PER_ELEMENT) >= a.count * 12) continue;
    const by = new Float32Array(moved.length * 3);
    moved.forEach((v, k) => by.set(all.subarray(v * 3, v * 3 + 3), k * 3));
    lists.set(i, { at, by });
  }
  if (!lists.size) return glb;
  const gone = new Set([...lists.keys()].map((i) => json.accessors[i].bufferView as number));
  const parts: Uint8Array[] = [];
  const views: object[] = [];
  let length = 0;
  const add = (bytes: Uint8Array, def: object = {}): number => {
    const pad = (4 - (length % 4)) % 4;
    parts.push(new Uint8Array(pad), bytes);
    views.push({ ...def, buffer: 0, byteOffset: length + pad, byteLength: bytes.byteLength });
    length += pad + bytes.byteLength;
    return views.length - 1;
  };
  const now = new Map<number, number>();
  json.bufferViews.forEach((view: { byteOffset?: number; byteLength: number }, i: number) => {
    if (!gone.has(i)) now.set(i, add(bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength), view));
  });
  const bytes = (a: Uint16Array | Uint32Array | Float32Array) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  json.accessors.forEach((a: any, i: number) => {
    const list = lists.get(i);
    if (list) {
      delete a.bufferView;
      delete a.byteOffset;
      a.sparse = { count: list.at.length, indices: { bufferView: add(bytes(list.at)), componentType: list.at instanceof Uint32Array ? 5125 : 5123 }, values: { bufferView: add(bytes(list.by)) } };
    } else if (a.bufferView !== undefined) a.bufferView = now.get(a.bufferView);
  });
  for (const image of json.images ?? []) if (image.bufferView !== undefined) image.bufferView = now.get(image.bufferView);
  json.bufferViews = views;
  parts.push(new Uint8Array((4 - (length % 4)) % 4));
  length += (4 - (length % 4)) % 4;
  json.buffers[0].byteLength = length;
  // the file again: its header, the JSON padded with spaces to a multiple of four, the buffer
  const text = new TextEncoder().encode(JSON.stringify(json));
  const padded = text.length + ((4 - (text.length % 4)) % 4);
  const out = new Uint8Array(28 + padded + length).fill(0x20, 20 + text.length, 20 + padded);
  const dv = new DataView(out.buffer);
  out.set(new Uint8Array(glb, 0, 12));
  dv.setUint32(8, out.length, true);
  dv.setUint32(12, padded, true);
  dv.setUint32(16, 0x4e4f534a, true);
  out.set(text, 20);
  dv.setUint32(20 + padded, length, true);
  dv.setUint32(24 + padded, 0x004e4942, true);
  let o = 28 + padded;
  for (const part of parts) {
    out.set(part, o);
    o += part.length;
  }
  return out.buffer;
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
  let clips = [...names.map((n) => flexoid.getClip(n)), ...(options.extraClips ?? [])];

  if (options.face) {
    void flexoid.expression;
    // a game build is made again with its face shapes, which a worker takes a moment over
    await flexoid.ready;
  }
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
  // what the file is to carry of the face: swapped in for the time of the export
  const swaps: (() => void)[] = [];
  // (what a shape does to the colour of the skin glTF has no common way to say)
  for (const [mesh] of faces) {
    const of = mesh.geometry.morphAttributes, hue = of.color;
    if (hue) delete of.color, swaps.push(() => void (of.color = hue));
  }
  if (!flexoid.gameOptions)
    for (const o of root.children) {
      const mat = (o as Mesh).material as MeshStandardMaterial | undefined;
      // (the relief of a real surface is the cloth's own, and stays as it is)
      if (!mat?.normalMap || o.name !== 'body_head') continue;
      const { map, normalMap } = mat;
      swaps.push(() => void ((mat.map = map), (mat.normalMap = normalMap)));
      if (options.faceResolution && map) mat.map = shrink(map, options.faceResolution, false);
      mat.normalMap = options.faceNormalMap === false ? null : options.faceResolution ? shrink(normalMap, options.faceResolution, true) : normalMap;
      for (const t of [mat.map, mat.normalMap]) if (t && t !== map && t !== normalMap) swaps.push(() => t.dispose());
    }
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
  // a game build's face and its things are drawn with copies of the figure's material: one in the file
  root.traverse((o) => {
    const mesh = o as Mesh, own = mesh.isMesh && mesh.material;
    if (!own || firstOf(mesh) === own) return;
    mesh.material = firstOf(mesh);
    swaps.push(() => void (mesh.material = own));
  });
  // a faceted figure's triangles say what they are to this library's own shader: in a file each has it on all its corners
  const plain = new Map<Material, MeshStandardMaterial>();
  root.traverse((o) => {
    const mesh = o as Mesh, { geometry, material } = mesh, as = mesh.isMesh && mesh.visible ? facetForFile(geometry, material as Material) : null;
    if (!as) return;
    const one = plain.get(material as Material) ?? as.material;
    plain.set(material as Material, one);
    (mesh.geometry = as.geometry), (mesh.material = one);
    swaps.push(() => ((mesh.geometry = geometry), (mesh.material = material), as.geometry.dispose()));
  });
  const skinned = root.children.filter((o) => (o as SkinnedMesh).isSkinnedMesh && o.visible) as SkinnedMesh[];
  // what only this library's own shaders read stays out of a file, and hairs on a sheet get a place on the hair's tile
  for (const m of skinned) {
    const g = m.geometry, uv = g.getAttribute('uv'), flow = g.getAttribute('flow'), shade = g.getAttribute('shade');
    if (shade) g.deleteAttribute('shade'), swaps.push(() => g.setAttribute('shade', shade));
    if (!flow) continue;
    const at = Float32Array.from(uv.array), k = (0.0011 / UV_UNIT) * (((firstOf(m) as MeshStandardMaterial).userData.uvRepeat as number) ?? 1);
    for (let i = 0; i < at.length; i += 2) if (at[i] >= HAIRS - 4) at[i] = (at[i] - HAIRS) * k % 64;
    g.deleteAttribute('flow');
    g.setAttribute('uv', new BufferAttribute(at, 2));
    swaps.push(() => (g.setAttribute('flow', flow), g.setAttribute('uv', uv)));
  }
  const prune = (options.bones ?? (flexoid.gameOptions?.bones === 'few' ? 'used' : 'all')) === 'used';
  const ready = prepare(flexoid, skinned, !!options.merge && !flexoid.gameOptions, !!options.quantize, prune);
  const kept = ready.kept;
  if (options.inkIds === false)
    for (const m of ready.meshes) {
      const ids = m.geometry.getAttribute(INK_ID);
      if (!ids) continue;
      m.geometry.deleteAttribute(INK_ID);
      swaps.push(() => m.geometry.setAttribute(INK_ID, ids));
    }
  // a file of clips to share holds nothing of one outfit: no place to keep things, nothing in a hand
  if (options.skeletonOnly)
    for (const o of [...Object.values(flexoid.carry).map((c) => c.node), ...Object.values(flexoid.grips).flatMap((g) => g.children)]) {
      if (!o.visible) continue;
      o.visible = false;
      swaps.push(() => void (o.visible = true));
    }
  // a file of clips to share serves characters with a cape too, and whatever they hang at the hip or on the back
  if (kept && options.skeletonOnly) for (const n of BONE_NAMES) if (n.startsWith('Cape') || ([...HELPER_BONES, ...CLOTH_BONES, ...LAP_BONES, ...HANG_BONES, ...TURN_BONES.flat()] as string[]).includes(n)) kept.add(n);
  // the grip points turn with their hands' tools, and what a clip says of itself (its moments, its seat) goes with it
  if (kept) {
    for (const grip of Object.values(GRIP_NAMES)) kept.add(grip);
    clips = clips.map((c) => Object.assign(new AnimationClip(c.name, c.duration, c.tracks.filter((t) => kept.has(t.name.slice(0, t.name.indexOf('.'))))), { userData: c.userData }));
  }
  try {
    const exporter = new GLTFExporter();
    // skeleton first, then the meshes, all as scene roots: the layout Blender and game engines expect
    const nodes = [flexoid.bones.Root, ...(options.skeletonOnly ? [] : [...ready.meshes, ...root.children.filter((o) => o !== flexoid.bones.Root && !(o as SkinnedMesh).isSkinnedMesh)])];
    // with several roots the exporter wants one clip list per root; the clips drive the skeleton
    const animations = (nodes.length === 1 ? clips : nodes.map((_, i) => (i === 0 ? clips : []))) as any;
    // what a game needs to share clips between bodies (see exportClips)
    flexoid.bones.Root.userData.flexoid = flexoid.stance;
    const file = await exporter.parseAsync(nodes as any, { binary: options.binary ?? true, animations, onlyVisible: true });
    return (options.binary ?? true) && options.sparse !== false ? sparseShapes(file as ArrayBuffer) : file;
  } finally {
    delete flexoid.bones.Root.userData.flexoid;
    ready.restore();
    swaps.reverse().forEach((f) => f());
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

/**
 * The clips alone, as a .glb that holds the skeleton and no mesh: one file for
 * every body with the same skeleton, so each person's file carries only their
 * mesh (`exportGLB(person, { animations: 'none' })`).
 *
 * Two bodies have the same skeleton when their `stance.skeleton` is equal; then
 * the clips fit as they are. For a body of other proportions, pass each clip
 * through `fitClip` with the two stances. Every exported file carries its
 * stance in the Root node's extras (`extras.flexoid`, `userData.flexoid` once
 * three has loaded it), so a game can do this at load time.
 */
export async function exportClips(flexoid: Flexoid, options: Pick<ExportOptions, 'animations' | 'extraClips' | 'bones'> = {}): Promise<ArrayBuffer> {
  return (await exportGLTF(flexoid, { ...options, binary: true, skeletonOnly: true, tangents: false })) as ArrayBuffer;
}
