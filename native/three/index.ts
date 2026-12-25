// As much of three.js as Flexoid's generators stand on, for the C++ made from them: the maths, and geometries, materials,
// textures and a tree of bones that only hold what is put into them. Nothing here draws.
import { BufferGeometry } from './geometry';
import { Color, type ColorRepresentation, Matrix4, Quaternion, Sphere, Vector2, Vector3 } from './math';
export * from './math';
export * from './geometry';
export * from './shapes';

export const REVISION = '187';
export const FrontSide = 0, BackSide = 1, DoubleSide = 2;
export const RepeatWrapping = 1000, ClampToEdgeWrapping = 1001;
export const LinearFilter = 1006, LinearMipmapLinearFilter = 1008, UnsignedByteType = 1009, RGBAFormat = 1023;
export const NoToneMapping = 0, ACESFilmicToneMapping = 4, NeutralToneMapping = 7;

let made = 0;
/** What tells one thing from another: a running number here, where three.js throws dice. */
const nextId = (): string => `n${++made}`;

/** Something that can be listened to: a thing taken out of its scene, a material done with. */
interface Heard { type: string }
class Listened {
  private listeners: { type: string; hear: (e: Heard) => void }[] | null = null;
  addEventListener(type: string, hear: (e: Heard) => void): void { (this.listeners ??= []).push({ type, hear }); }
  dispatchEvent(e: Heard): void { if (this.listeners !== null) for (const l of this.listeners.slice()) if (l.type === e.type) l.hear(e); }
}

export class Texture {
  uuid = nextId();
  name = '';
  wrapS = ClampToEdgeWrapping;
  wrapT = ClampToEdgeWrapping;
  magFilter = LinearFilter;
  minFilter = LinearMipmapLinearFilter;
  anisotropy = 1;
  colorSpace = '';
  generateMipmaps = true;
  needsUpdate = false;
  dispose(): void {}
}
export class DataTexture extends Texture {
  image: { data: Uint8Array; width: number; height: number };
  constructor(data: Uint8Array, width: number, height: number, public format: number = RGBAFormat, public type: number = UnsignedByteType) {
    super();
    this.image = { data, width, height };
  }
}

/** What is asked of three.js's materials here: values, kept. */
export interface MaterialParameters {
  name?: string; color?: ColorRepresentation; roughness?: number; metalness?: number; emissive?: ColorRepresentation; emissiveIntensity?: number; map?: Texture | null; normalMap?: Texture | null; roughnessMap?: Texture | null; metalnessMap?: Texture | null; emissiveMap?: Texture | null;
  forceSinglePass?: boolean; transparent?: boolean; opacity?: number; depthWrite?: boolean; vertexColors?: boolean; side?: number; alphaTest?: number;
}
export class Material extends Listened {
  uuid = nextId();
  name = '';
  needsUpdate = false;
  toneMapped = true;
  transparent = false;
  opacity = 1;
  depthWrite = true;
  vertexColors = false;
  side = FrontSide;
  alphaTest = 0;
  visible = true;
  forceSinglePass = false;
  alphaToCoverage = false;
  shadowSide: number | null = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  userData: Record<string, any> = {};
  /** What the library's own shading puts into three.js's shaders is never asked for here; which shading it is, is told by the key. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onBeforeCompile: ((shader: any) => void) | null = null;
  customProgramCacheKey: (() => string) | null = null;
  dispose(): void { this.dispatchEvent({ type: 'dispose' }); }
}
export const ShaderChunk: Record<string, string> = {};
export class MeshStandardMaterial extends Material {
  color = new Color(0xffffff);
  roughness = 1;
  metalness = 0;
  emissive = new Color(0x000000);
  emissiveIntensity = 1;
  envMapIntensity = 1;
  map: Texture | null = null;
  normalMap: Texture | null = null;
  normalScale = new Vector2(1, 1);
  roughnessMap: Texture | null = null;
  metalnessMap: Texture | null = null;
  emissiveMap: Texture | null = null;
  constructor(o: MaterialParameters = {}) {
    super();
    if (o.name !== undefined) this.name = o.name;
    if (o.color !== undefined) this.color.set(o.color);
    if (o.roughness !== undefined) this.roughness = o.roughness;
    if (o.metalness !== undefined) this.metalness = o.metalness;
    if (o.emissive !== undefined) this.emissive.set(o.emissive);
    if (o.emissiveIntensity !== undefined) this.emissiveIntensity = o.emissiveIntensity;
    if (o.map !== undefined) this.map = o.map;
    if (o.normalMap !== undefined) this.normalMap = o.normalMap;
    if (o.roughnessMap !== undefined) this.roughnessMap = o.roughnessMap;
    if (o.metalnessMap !== undefined) this.metalnessMap = o.metalnessMap;
    if (o.emissiveMap !== undefined) this.emissiveMap = o.emissiveMap;
    if (o.forceSinglePass !== undefined) this.forceSinglePass = o.forceSinglePass;
    if (o.transparent !== undefined) this.transparent = o.transparent;
    if (o.opacity !== undefined) this.opacity = o.opacity;
    if (o.depthWrite !== undefined) this.depthWrite = o.depthWrite;
    if (o.vertexColors !== undefined) this.vertexColors = o.vertexColors;
    if (o.side !== undefined) this.side = o.side;
    if (o.alphaTest !== undefined) this.alphaTest = o.alphaTest;
  }
  /** What three.js copies: the values, the same textures; not who listens, nor what is put into its shader. */
  clone(): MeshStandardMaterial {
    const m = new MeshStandardMaterial();
    (m.name = this.name), (m.toneMapped = this.toneMapped), (m.transparent = this.transparent), (m.opacity = this.opacity), (m.depthWrite = this.depthWrite), (m.vertexColors = this.vertexColors), (m.side = this.side);
    (m.alphaTest = this.alphaTest), (m.visible = this.visible), (m.forceSinglePass = this.forceSinglePass), (m.alphaToCoverage = this.alphaToCoverage), (m.shadowSide = this.shadowSide), (m.userData = { ...this.userData });
    m.color.copy(this.color), m.emissive.copy(this.emissive), m.normalScale.copy(this.normalScale);
    (m.roughness = this.roughness), (m.metalness = this.metalness), (m.emissiveIntensity = this.emissiveIntensity), (m.envMapIntensity = this.envMapIntensity);
    (m.map = this.map), (m.normalMap = this.normalMap), (m.roughnessMap = this.roughnessMap), (m.metalnessMap = this.metalnessMap), (m.emissiveMap = this.emissiveMap);
    return m;
  }
}

const _position = new Vector3(), _scale = new Vector3(), _q = new Quaternion(), _m = new Matrix4(), _v = new Vector3(), _up = new Vector3(0, 1, 0);
let objects = 0;
export class Object3D extends Listened {
  id = ++objects;
  uuid = nextId();
  name = '';
  parent: Object3D | null = null;
  children: Object3D[] = [];
  position = new Vector3();
  quaternion = new Quaternion();
  scale = new Vector3(1, 1, 1);
  matrix = new Matrix4();
  matrixWorld = new Matrix4();
  visible = true;
  castShadow = false;
  receiveShadow = false;
  frustumCulled = true;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  userData: Record<string, any> = {};
  add(...objects: Object3D[]): this { for (const o of objects) { o.removeFromParent(); o.parent = this; this.children.push(o); } return this; }
  remove(...objects: Object3D[]): this { for (const o of objects) { const i = this.children.indexOf(o); if (i !== -1) { o.parent = null; this.children.splice(i, 1); o.dispatchEvent({ type: 'removed' }); } } return this; }
  removeFromParent(): this { if (this.parent !== null) this.parent.remove(this); return this; }
  getObjectByName(name: string): Object3D | undefined {
    if (this.name === name) return this;
    for (const c of this.children) { const found = c.getObjectByName(name); if (found !== undefined) return found; }
    return undefined;
  }
  clear(): this { return this.remove(...this.children.slice()); }
  /** Makes it this one's child and leaves it where it is in the world. */
  attach(object: Object3D): this {
    this.updateWorldMatrix(true, false);
    const m = new Matrix4().copy(this.matrixWorld).invert();
    if (object.parent !== null) { object.parent.updateWorldMatrix(true, false); m.multiply(object.parent.matrixWorld); }
    object.applyMatrix4(m);
    this.add(object);
    object.updateWorldMatrix(false, true);
    return this;
  }
  applyMatrix4(m: Matrix4): void { this.updateMatrix(); this.matrix.premultiply(m); this.matrix.decompose(this.position, this.quaternion, this.scale); }
  private translate(axis: Vector3, distance: number): this { this.position.add(axis.applyQuaternion(this.quaternion).multiplyScalar(distance)); return this; }
  translateX(distance: number): this { return this.translate(_v.set(1, 0, 0), distance); }
  translateY(distance: number): this { return this.translate(_v.set(0, 1, 0), distance); }
  translateZ(distance: number): this { return this.translate(_v.set(0, 0, 1), distance); }
  localToWorld(v: Vector3): Vector3 { this.updateWorldMatrix(true, false); return v.applyMatrix4(this.matrixWorld); }
  worldToLocal(v: Vector3): Vector3 { this.updateWorldMatrix(true, false); return v.applyMatrix4(_m.copy(this.matrixWorld).invert()); }
  lookAt(target: Vector3): void {
    this.updateWorldMatrix(true, false);
    _position.setFromMatrixPosition(this.matrixWorld);
    this.quaternion.setFromRotationMatrix(_m.lookAt(target, _position, _up));
    if (this.parent !== null) this.quaternion.premultiply(_q.setFromRotationMatrix(_m.extractRotation(this.parent.matrixWorld)).invert());
  }
  getWorldPosition(target: Vector3): Vector3 { this.updateWorldMatrix(true, false); return target.setFromMatrixPosition(this.matrixWorld); }
  getWorldQuaternion(target: Quaternion): Quaternion { this.updateWorldMatrix(true, false); this.matrixWorld.decompose(_position, target, _scale); return target; }
  traverse(callback: (o: Object3D) => void): void { callback(this); for (const c of this.children) c.traverse(callback); }
  updateMatrix(): void { this.matrix.compose(this.position, this.quaternion, this.scale); }
  private place(): void {
    this.updateMatrix();
    if (this.parent === null) this.matrixWorld.copy(this.matrix);
    else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
  }
  updateMatrixWorld(_force?: boolean): void { this.place(); for (const c of this.children) c.updateMatrixWorld(true); }
  updateWorldMatrix(parents: boolean, children: boolean): void {
    if (parents && this.parent !== null) this.parent.updateWorldMatrix(true, false);
    this.place();
    if (children) for (const c of this.children) c.updateWorldMatrix(false, true);
  }
}
export class Group extends Object3D {}
export class Bone extends Object3D { readonly isBone = true; }
export class Skeleton {
  dispose(): void {}
  constructor(public bones: Bone[], public boneInverses: Matrix4[] = bones.map((b) => new Matrix4().copy(b.matrixWorld).invert())) {}
}
export class Mesh extends Object3D {
  readonly isMesh = true;
  morphTargetInfluences: number[] | undefined = undefined;
  morphTargetDictionary: Record<string, number> | undefined = undefined;
  constructor(public geometry: BufferGeometry = new BufferGeometry(), public material: Material | Material[] = new MeshStandardMaterial()) { super(); this.updateMorphTargets(); }
  updateMorphTargets(): void {
    const keys = Object.keys(this.geometry.morphAttributes);
    if (!keys.length) return;
    const of = this.geometry.morphAttributes[keys[0]];
    if (of === undefined) return;
    const how: number[] = [], names: Record<string, number> = {};
    for (let i = 0; i < of.length; i++) { how.push(0); names[of[i].name || String(i)] = i; }
    this.morphTargetInfluences = how, this.morphTargetDictionary = names;
  }
}
export class SkinnedMesh extends Mesh {
  readonly isSkinnedMesh = true;
  skeleton!: Skeleton;
  bindMatrix = new Matrix4();
  bindMatrixInverse = new Matrix4();
  boundingSphere: Sphere | null = null;
  bind(skeleton: Skeleton, bindMatrix: Matrix4 = this.matrixWorld): void { this.skeleton = skeleton; this.bindMatrix.copy(bindMatrix); this.bindMatrixInverse.copy(bindMatrix).invert(); }
}

/** Values over time for one property of one bone (`Hips.quaternion`), both as 32-bit floats. */
export class KeyframeTrack {
  times: Float32Array;
  values: Float32Array;
  constructor(public name: string, times: Float32Array | number[], values: Float32Array | number[]) {
    this.times = times instanceof Float32Array ? times : new Float32Array(times);
    this.values = values instanceof Float32Array ? values : new Float32Array(values);
  }
  clone(): KeyframeTrack { return new KeyframeTrack(this.name, this.times.slice(), this.values.slice()); }
  getValueSize(): number { return this.values.length / this.times.length; }
}
export class QuaternionKeyframeTrack extends KeyframeTrack {}
export class VectorKeyframeTrack extends KeyframeTrack {}
export class AnimationClip {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  userData: Record<string, any> = {};
  constructor(public name: string, public duration: number, public tracks: KeyframeTrack[]) {
    if (duration < 0) { this.duration = 0; for (const t of tracks) this.duration = Math.max(this.duration, t.times[t.times.length - 1]); }
  }
}

export * from './mixer';

/** What `styleScene` sets of a scene, its lamps and whatever draws it. */
export type ToneMapping = number;
export class Scene extends Object3D { environment: Texture | null = null; environmentIntensity = 1; }
export class DirectionalLight extends Object3D { intensity = 1; readonly shadow = { radius: 1, bias: 0, normalBias: 0 }; }
export class WebGLRenderer { toneMapping: ToneMapping = 0; toneMappingExposure = 1; }
