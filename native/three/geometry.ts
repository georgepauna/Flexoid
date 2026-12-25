// Geometries that hold arrays, and the little three.js r187 works out on them. (MIT, © 2010-2026 three.js authors: LICENSE)
import { Box3, Matrix3, Matrix4, Sphere, Vector3 } from './math';

export type TypedArray = Float32Array | Uint8Array | Uint16Array | Uint32Array;
const _vector = new Vector3(), _box = new Box3();

export class BufferAttribute {
  name = '';
  count: number;
  needsUpdate = false;
  constructor(public array: TypedArray, public itemSize: number, public normalized: boolean = false) {
    this.count = array.length / itemSize;
  }
  private of(v: number): number { return !this.normalized ? v : this.array instanceof Uint8Array ? Math.max(v / 255, -1) : this.array instanceof Uint16Array ? Math.max(v / 65535, -1) : v; }
  private as(v: number): number { return !this.normalized ? v : this.array instanceof Uint8Array ? Math.round(v * 255) : this.array instanceof Uint16Array ? Math.round(v * 65535) : v; }
  getComponent(i: number, c: number): number { return this.of(this.array[i * this.itemSize + c]); }
  getX(i: number): number { return this.of(this.array[i * this.itemSize]); }
  getY(i: number): number { return this.of(this.array[i * this.itemSize + 1]); }
  getZ(i: number): number { return this.of(this.array[i * this.itemSize + 2]); }
  getW(i: number): number { return this.of(this.array[i * this.itemSize + 3]); }
  setX(i: number, x: number): this { this.array[i * this.itemSize] = this.as(x); return this; }
  setXYZ(i: number, x: number, y: number, z: number): this {
    i *= this.itemSize;
    this.array[i] = this.as(x), this.array[i + 1] = this.as(y), this.array[i + 2] = this.as(z);
    return this;
  }
  clone(): BufferAttribute { const a = new BufferAttribute(this.array.slice() as TypedArray, this.itemSize, this.normalized); a.name = this.name; return a; }
}

export class Float32BufferAttribute extends BufferAttribute {
  constructor(array: Float32Array | number[], itemSize: number) { super(new Float32Array(array), itemSize); }
}

export class BufferGeometry {
  name = '';
  index: BufferAttribute | null = null;
  attributes: Record<string, BufferAttribute> = {};
  morphAttributes: Record<string, BufferAttribute[] | undefined> = {};
  morphTargetsRelative = false;
  boundingBox: Box3 | null = null;
  boundingSphere: Sphere | null = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  userData: Record<string, any> = {};
  getIndex(): BufferAttribute | null { return this.index; }
  setIndex(index: BufferAttribute | number[] | null): this {
    if (Array.isArray(index)) {
      let wide = false;
      for (const i of index) if (i >= 65535) wide = true;
      this.index = new BufferAttribute(wide ? new Uint32Array(index) : new Uint16Array(index), 1);
    } else this.index = index;
    return this;
  }
  getAttribute(name: string): BufferAttribute { return this.attributes[name]; }
  setAttribute(name: string, a: BufferAttribute): this { this.attributes[name] = a; return this; }
  deleteAttribute(name: string): this { delete this.attributes[name]; return this; }
  applyMatrix4(matrix: Matrix4): this {
    const position = this.attributes.position, normal = this.attributes.normal;
    if (position !== undefined) for (let i = 0; i < position.count; i++) { _vector.fromBufferAttribute(position, i).applyMatrix4(matrix); position.setXYZ(i, _vector.x, _vector.y, _vector.z); }
    if (normal !== undefined) {
      const m = new Matrix3().getNormalMatrix(matrix);
      for (let i = 0; i < normal.count; i++) { _vector.fromBufferAttribute(normal, i).applyMatrix3(m).normalize(); normal.setXYZ(i, _vector.x, _vector.y, _vector.z); }
    }
    if (this.boundingBox !== null) this.computeBoundingBox();
    if (this.boundingSphere !== null) this.computeBoundingSphere();
    return this;
  }
  scale(x: number, y: number, z: number): this { return this.applyMatrix4(new Matrix4().makeScale(x, y, z)); }
  computeBoundingBox(): void { const box = (this.boundingBox ??= new Box3()); if (this.attributes.position) box.setFromBufferAttribute(this.attributes.position); }
  computeBoundingSphere(): void {
    const sphere = (this.boundingSphere ??= new Sphere()), position = this.attributes.position;
    if (!position) return;
    const center = sphere.center;
    _box.setFromBufferAttribute(position);
    _box.getCenter(center);
    let most = 0;
    for (let i = 0; i < position.count; i++) most = Math.max(most, center.distanceToSquared(_vector.fromBufferAttribute(position, i)));
    sphere.radius = Math.sqrt(most);
  }
  computeVertexNormals(): void {
    const index = this.index, position = this.attributes.position;
    if (position === undefined) return;
    let normal = this.attributes.normal;
    if (normal === undefined || normal.count !== position.count) this.setAttribute('normal', (normal = new BufferAttribute(new Float32Array(position.count * 3), 3)));
    else for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 0, 0);
    const pA = new Vector3(), pB = new Vector3(), pC = new Vector3(), nA = new Vector3(), nB = new Vector3(), nC = new Vector3(), cb = new Vector3(), ab = new Vector3();
    for (let i = 0, n = index ? index.count : position.count; i < n; i += 3) {
      const vA = index ? index.getX(i) : i, vB = index ? index.getX(i + 1) : i + 1, vC = index ? index.getX(i + 2) : i + 2;
      pA.fromBufferAttribute(position, vA);
      pB.fromBufferAttribute(position, vB);
      pC.fromBufferAttribute(position, vC);
      cb.subVectors(pC, pB);
      ab.subVectors(pA, pB);
      cb.cross(ab);
      // (corners nobody shares take the normal as it is: added to a nought, a minus nought would lose its sign)
      if (!index) { for (let k = 0; k < 3; k++) normal.setXYZ(i + k, cb.x, cb.y, cb.z); continue; }
      nA.fromBufferAttribute(normal, vA).add(cb);
      nB.fromBufferAttribute(normal, vB).add(cb);
      nC.fromBufferAttribute(normal, vC).add(cb);
      normal.setXYZ(vA, nA.x, nA.y, nA.z);
      normal.setXYZ(vB, nB.x, nB.y, nB.z);
      normal.setXYZ(vC, nC.x, nC.y, nC.z);
    }
    for (let i = 0; i < normal.count; i++) { _vector.fromBufferAttribute(normal, i).normalize(); normal.setXYZ(i, _vector.x, _vector.y, _vector.z); }
  }
  clone(): BufferGeometry {
    const g = new BufferGeometry();
    g.name = this.name;
    if (this.index) g.index = this.index.clone();
    for (const name of Object.keys(this.attributes)) g.attributes[name] = this.attributes[name].clone();
    for (const name of Object.keys(this.morphAttributes)) g.morphAttributes[name] = this.morphAttributes[name]!.map((a) => a.clone());
    g.morphTargetsRelative = this.morphTargetsRelative;
    g.userData = this.userData;
    return g;
  }
  dispose(): void {}
}
