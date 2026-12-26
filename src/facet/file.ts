import { BufferAttribute, BufferGeometry, DoubleSide, type Material, MeshStandardMaterial } from 'three';
import { facetLitOf, greyed } from './light';

/**
 * A faceted mesh as a file can hold it, for a reader that knows nothing of the look: three corners of its own for every
 * triangle, each with the triangle's one normal and its colour as it is drawn. (What glows of itself is not in it: a
 * file has no way to say that of a corner.) Null for a mesh of any other look.
 */
export function facetForFile(geometry: BufferGeometry, material: Material): { geometry: BufferGeometry; material: MeshStandardMaterial } | null {
  const how = facetLitOf.get(material), index = geometry.index?.array;
  if (!how || !index) return null;
  const from = material as MeshStandardMaterial, n = index.length, g = new BufferGeometry();
  // (a game build has gone round each triangle so that the corner that says it is the last)
  const at = (i: number, told: boolean) => index[told && how === 'told' ? i - (i % 3) + 2 : i];
  const own = (a: BufferAttribute, told = false): BufferAttribute => {
    const k = a.itemSize, out = new (a.array.constructor as new (n: number) => Float32Array)(n * k);
    for (let i = 0; i < n; i++) for (let q = 0; q < k; q++) out[i * k + q] = a.array[at(i, told) * k + q];
    return Object.assign(new BufferAttribute(out, k, a.normalized), { name: a.name });
  };
  const take = (...names: string[]) => { for (const name of names) if (geometry.getAttribute(name)) g.setAttribute(name, own(geometry.getAttribute(name) as BufferAttribute, name === 'normal')); };
  take('position', 'normal');
  const color = geometry.getAttribute('color') as BufferAttribute;
  if (how === 'told') g.setAttribute('color', own(color, true));
  else {
    const c = new Uint16Array(n * 3), { r, g: green, b } = from.color;
    for (let i = 0; i < n; i++) greyed(color.getX(index[i]) * r, color.getY(index[i]) * green, color.getZ(index[i]) * b).forEach((x, q) => (c[i * 3 + q] = Math.round(Math.min(1, Math.max(0, x)) * 65535)));
    g.setAttribute('color', new BufferAttribute(c, 3, true));
  }
  take('skinIndex', 'skinWeight');
  const { position, normal } = geometry.morphAttributes as { position?: BufferAttribute[]; normal?: BufferAttribute[] };
  if (position) g.morphAttributes.position = position.map((m) => own(m));
  if (normal) g.morphAttributes.normal = normal.map((m) => own(m, true));
  g.morphTargetsRelative = geometry.morphTargetsRelative;
  g.setIndex(new BufferAttribute(n > 65535 ? Uint32Array.from({ length: n }, (_, i) => i) : Uint16Array.from({ length: n }, (_, i) => i), 1));
  const plain = new MeshStandardMaterial({ name: from.name, vertexColors: true, roughness: 1, metalness: 0, side: from.side ?? DoubleSide, transparent: from.transparent, opacity: how === 'told' ? 1 : from.opacity, depthWrite: from.depthWrite });
  if (from.userData.kind) plain.userData = { paint: 0, kind: from.userData.kind, wear: 0, uvRepeat: 1 };
  return { geometry: g, material: plain };
}
