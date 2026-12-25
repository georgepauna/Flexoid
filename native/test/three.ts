// What native/src/three took over from three.js against three.js itself: every method of its vectors, matrices, turns and
// colours that it has, what a geometry works out, the solids and curves, the tree of objects and the mixer. The library's own
// areas go through most of it as well, but only where a figure happens to go. This is Node's half; native/src/test/area_three.cpp
// is the same for the C++, line for line. How both are called: native/test/notes.ts. A line is a class and a key in it a method.
//
// Each method is tried on numbers drawn by chance, among them the odd ones where it has a way of its own (`draws`). A method that
// C++ does not have, because nobody uses it, is no gap; one that is new there belongs here too. Not held against each other:
// - a colour that cannot be read: three.js says so on the console and leaves the colour as it was, the C++ refuses it;
// - what bounds a geometry in a copy of it: the copy of three.js has it as well, that of the C++ works it out again when asked;
// - materials (native/src/materials.h, in the areas world and export) and the writer of GLB files (gltf.h, in export).
import {
  type AnimationAction, AnimationClip, AnimationMixer, Bone, Box3, BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, ColorManagement, CylinderGeometry, Euler, type EulerOrder, ExtrudeGeometry,
  Group, LinearSRGBColorSpace, LoopOnce, LoopRepeat, Matrix3, Matrix4, Mesh, NoColorSpace, Object3D, Path, PlaneGeometry, Quaternion, QuaternionKeyframeTrack, setConsoleFunction, Shape, ShapeUtils, Skeleton, SkinnedMesh,
  Sphere, SRGBColorSpace, Vector2, Vector3, Vector4, VectorKeyframeTrack,
} from 'three';
import { rng } from '../../src/random';
import { area, type Job, Log, type Notes, refusal } from './notes';

// (it says of each `rgba` that it takes no alpha)
setConsoleFunction(() => {});

const TIMES = 300, ORDERS: EulerOrder[] = ['XYZ', 'YXZ', 'ZXY', 'ZYX', 'YZX', 'XZY'];
const STYLES = ['#8af', 'rgb(12, 200, 34)', 'rgb(12%, 20%, 34.5%)', 'hsl(210, 40%, 55%)', 'teal', '#FFffFF', 'rgba(300, 20, 5, 0.5)', 'hsla(-30, 120%, 5%, .2)', 'RebeccaPurple', '', 'rgb(1, 2)', 'hsl(48.5, 0%, 30%)'];

type Chance = () => number;
const vec = (r: Chance): Vector3 => new Vector3((r() - 0.5) * 4, (r() - 0.5) * 4, (r() - 0.5) * 4);
const turned = (r: Chance): Quaternion => { const about = vec(r).normalize(); return new Quaternion().setFromAxisAngle(about, (r() - 0.5) * 6); };
const sized = (r: Chance): Vector3 => new Vector3(0.5 + r(), 0.5 + r(), 0.5 + r());
const placed = (r: Chance): Matrix4 => { const at = vec(r), q = turned(r), s = sized(r); return new Matrix4().compose(at, q, s); };
const around = (r: Chance): Box3 => { const a = vec(r), b = vec(r); return new Box3(a.clone().min(b), a.clone().max(b)); };

/** What a method is tried on, the `i`-th time: one of each kind or more. */
function draws(i: number) {
  const r = rng(i * 7919 + 13), n = () => (r() - 0.5) * 4;
  const d = {
    i, a2: new Vector2(n(), n()), b2: new Vector2(n(), n()), a: vec(r), b: vec(r), c: vec(r), u: vec(r).normalize(), w: vec(r).normalize(), a4: new Vector4(n(), n(), n(), n()), b4: new Vector4(n(), n(), n(), n()),
    m3: new Matrix3().fromArray(Array.from({ length: 9 }, n)), any: new Matrix4().fromArray(Array.from({ length: 16 }, n)), m: placed(r), o: placed(r), q: turned(r), p: turned(r), turn: new Matrix4(),
    e: new Euler(n(), n(), n(), ORDERS[i % 6]), k: new Color(r(), r(), r()), l: new Color(r(), r(), r()), ball: new Sphere(vec(r), r()), box: around(r), other: around(r),
    x: n(), y: n(), z: n(), part: r(), at: Math.floor(r() * 3), hex: Math.floor(r() * 0x1000000), list: Array.from({ length: 60 }, n), floats: Float32Array.from({ length: 60 }, n), points: [vec(r), vec(r), vec(r)],
  };
  // of sixteen each is odd in a way of its own: nothing at all, twice the same, just the other way round, flat, grey, straight up
  switch (i % 16) {
    case 0: d.a.set(0, 0, 0), d.a2.set(0, 0), d.a4.set(0, 0, 0, 0), d.q.set(0, 0, 0, 0); break;
    case 1: d.b.copy(d.a), d.p.copy(d.q), d.w.copy(d.u), d.b2.copy(d.a2), d.l.copy(d.k), d.o.copy(d.m); break;
    case 2: d.w.copy(d.u).negate(), d.p.set(-d.q.x, -d.q.y, -d.q.z, -d.q.w); break;
    case 3: d.m.scale(new Vector3(1, 0, 1)), d.m3.multiplyScalar(0), d.any.multiplyScalar(0); break;
    case 4: d.box.makeEmpty(); break;
    case 5: d.k.setRGB(d.part, d.part, d.part); break;
    case 6: d.k.setRGB(d.x, d.y, d.z); break;
    case 7: d.p.set(d.q.x + 1e-5, d.q.y, d.q.z, d.q.w); break;
    case 8: d.m.scale(new Vector3(-1, 1, 1)); break;
    case 9: d.c.copy(d.b); break;
    case 10: d.u.set(0, i % 32 === 10 ? 1 : 0, i % 32 === 10 ? 0 : 1), d.c.copy(d.b).addScaledVector(d.u, 2); break;
    case 14: d.q.set(i % 3 === 0 ? 1 : 0, i % 3 === 1 ? 1 : 0, i % 3 === 2 ? 1 : 0, 0); break;
  }
  // (a quarter turn about one axis, where two of three angles do the same)
  if (i % 16 === 11) d.turn.makeRotationX(Math.PI / 2);
  else if (i % 16 === 12) d.turn.makeRotationY(Math.PI / 2);
  else if (i % 16 === 13) d.turn.makeRotationZ(-Math.PI / 2);
  else d.turn.makeRotationFromQuaternion(d.q);
  return d;
}
type Draws = ReturnType<typeof draws>;
/** A value as `Log` takes it: most of three.js's say what is in them themselves. */
const told = (v: unknown): unknown => (v instanceof Sphere ? [v.center, v.radius] : v instanceof Box3 ? [v.min, v.max] : v);
const methods = (name: string, of: Record<string, (d: Draws) => unknown>, times = TIMES): Job => [name, (to) => {
  for (const [key, f] of Object.entries(of)) { const log = new Log(); for (let i = 0; i < times; i++) log.add(told(f(draws(i)))); to.say(key, log); }
}];

// ---- numbers ---------------------------------------------------------------------------------------------------------------
const three = (d: Draws, size: number) => new BufferAttribute(d.floats, size);
const NUMBERS: Job[] = [
  methods('Vector2', {
    make: (d) => new Vector2(d.x, d.y), set: (d) => d.a2.set(d.x, d.y), clone: (d) => d.a2.clone(), copy: (d) => d.a2.copy(d.b2), add: (d) => d.a2.add(d.b2), sub: (d) => d.a2.sub(d.b2),
    addVectors: (d) => d.a2.addVectors(d.b2, new Vector2(d.x, d.y)), subVectors: (d) => d.a2.subVectors(d.b2, new Vector2(d.x, d.y)), multiplyScalar: (d) => d.a2.multiplyScalar(d.x), divideScalar: (d) => d.a2.divideScalar(d.x),
    min: (d) => d.a2.min(d.b2), max: (d) => d.a2.max(d.b2), floor: (d) => d.a2.floor(), round: (d) => d.a2.round(), dot: (d) => d.a2.dot(d.b2), lengthSq: (d) => d.a2.lengthSq(), length: (d) => d.a2.length(),
    normalize: (d) => d.a2.normalize(), fromArray: (d) => d.a2.fromArray(d.list, 5), toArray: (d) => d.a2.toArray(d.list, 5), 'toArray.new': (d) => d.a2.toArray(), 'toArray.grows': (d) => d.a2.toArray([], 0),
    fromBufferAttribute: (d) => d.a2.fromBufferAttribute(three(d, 2), d.at), equals: (d) => d.a2.equals(d.b2),
    plus: (d) => d.a2.clone().add(d.b2), minus: (d) => d.a2.clone().sub(d.b2), times: (d) => d.a2.clone().multiplyScalar(d.x),
  }),
  methods('Vector3', {
    make: (d) => new Vector3(d.x, d.y), set: (d) => d.a.set(d.x, d.y, d.z), setX: (d) => d.a.setX(d.x), setY: (d) => d.a.setY(d.x), setZ: (d) => d.a.setZ(d.x), setComponent: (d) => d.a.setComponent(d.at, d.x),
    getComponent: (d) => d.a.getComponent(d.at), refused: (d) => refusal(() => void d.a.getComponent(3 + d.at)), clone: (d) => d.a.clone(), copy: (d) => d.a.copy(d.b), add: (d) => d.a.add(d.b), addScalar: (d) => d.a.addScalar(d.x),
    addVectors: (d) => d.a.addVectors(d.b, d.c), addScaledVector: (d) => d.a.addScaledVector(d.b, d.x), sub: (d) => d.a.sub(d.b), subScalar: (d) => d.a.subScalar(d.x), subVectors: (d) => d.a.subVectors(d.b, d.c),
    multiply: (d) => d.a.multiply(d.b), multiplyScalar: (d) => d.a.multiplyScalar(d.x), divide: (d) => d.a.divide(d.b), divideScalar: (d) => d.a.divideScalar(d.x), applyMatrix3: (d) => d.a.applyMatrix3(d.m3),
    applyMatrix4: (d) => d.a.applyMatrix4(d.m), 'applyMatrix4.any': (d) => d.a.applyMatrix4(d.any), applyQuaternion: (d) => d.a.applyQuaternion(d.q), applyAxisAngle: (d) => d.a.applyAxisAngle(d.u, d.x),
    transformDirection: (d) => d.a.transformDirection(d.m), min: (d) => d.a.min(d.b), max: (d) => d.a.max(d.b), clampScalar: (d) => d.a.clampScalar(-0.7, 0.9), clampLength: (d) => d.a.clampLength(0.1, 0.9),
    floor: (d) => d.a.floor(), round: (d) => d.a.round(), negate: (d) => d.a.negate(), dot: (d) => d.a.dot(d.b), lengthSq: (d) => d.a.lengthSq(), length: (d) => d.a.length(), normalize: (d) => d.a.normalize(),
    setLength: (d) => d.a.setLength(d.x), lerp: (d) => d.a.lerp(d.b, d.part), lerpVectors: (d) => d.a.lerpVectors(d.b, d.c, d.part), cross: (d) => d.a.cross(d.b), crossVectors: (d) => d.a.crossVectors(d.b, d.c),
    angleTo: (d) => d.a.angleTo(d.b), distanceTo: (d) => d.a.distanceTo(d.b), distanceToSquared: (d) => d.a.distanceToSquared(d.b), setFromMatrixPosition: (d) => d.a.setFromMatrixPosition(d.m),
    setFromMatrixColumn: (d) => d.a.setFromMatrixColumn(d.m, d.at), equals: (d) => d.a.equals(d.b), fromArray: (d) => d.a.fromArray(d.list, 7), 'fromArray.floats': (d) => d.a.fromArray(d.floats, 7), toArray: (d) => d.a.toArray(d.list, 7),
    'toArray.new': (d) => d.a.toArray(), 'toArray.floats': (d) => d.a.toArray(d.floats, 7), fromBufferAttribute: (d) => d.a.fromBufferAttribute(three(d, 3), d.at),
    plus: (d) => d.a.clone().add(d.b), minus: (d) => d.a.clone().sub(d.b), less: (d) => d.a.clone().negate(), times: (d) => d.a.clone().multiplyScalar(d.x),
  }),
  methods('Vector4', {
    make: (d) => new Vector4(d.x, d.y), set: (d) => d.a4.set(d.x, d.y, d.z, d.part), clone: (d) => d.a4.clone(), copy: (d) => d.a4.copy(d.b4), 'copy.three': (d) => d.a4.copy(d.a as unknown as Vector4), addVectors: (d) => d.a4.addVectors(d.b4, d.a4),
    subVectors: (d) => d.a4.subVectors(d.b4, d.a4), multiplyScalar: (d) => d.a4.multiplyScalar(d.x), divideScalar: (d) => d.a4.divideScalar(d.x), applyMatrix4: (d) => d.a4.applyMatrix4(d.any), min: (d) => d.a4.min(d.b4),
    max: (d) => d.a4.max(d.b4), floor: (d) => d.a4.floor(), round: (d) => d.a4.round(), dot: (d) => d.a4.dot(d.b4), lengthSq: (d) => d.a4.lengthSq(), length: (d) => d.a4.length(), normalize: (d) => d.a4.normalize(),
    fromArray: (d) => d.a4.fromArray(d.list, 9), toArray: (d) => d.a4.toArray(d.list, 9), fromBufferAttribute: (d) => d.a4.fromBufferAttribute(three(d, 4), d.at),
  }),
  methods('Matrix3', {
    make: () => new Matrix3(), set: (d) => { const l = d.list; return d.m3.set(l[0], l[1], l[2], l[3], l[4], l[5], l[6], l[7], l[8]); }, identity: (d) => d.m3.identity(), clone: (d) => d.m3.clone(), copy: (d) => d.m3.copy(new Matrix3().fromArray(d.list)),
    setFromMatrix4: (d) => d.m3.setFromMatrix4(d.any), multiplyScalar: (d) => d.m3.multiplyScalar(d.x), determinant: (d) => d.m3.determinant(), invert: (d) => d.m3.invert(), transpose: (d) => d.m3.transpose(),
    getNormalMatrix: (d) => d.m3.getNormalMatrix(d.m), fromArray: (d) => d.m3.fromArray(d.list, 11),
  }),
  methods('Matrix4', {
    make: () => new Matrix4(), set: (d) => { const l = d.list; return d.m.set(l[0], l[1], l[2], l[3], l[4], l[5], l[6], l[7], l[8], l[9], l[10], l[11], l[12], l[13], l[14], l[15]); }, identity: (d) => d.m.identity(), clone: (d) => d.m.clone(),
    copy: (d) => d.m.copy(d.any), makeBasis: (d) => d.m.makeBasis(d.a, d.b, d.c), extractRotation: (d) => d.o.extractRotation(d.m), makeRotationFromEuler: (d) => d.m.makeRotationFromEuler(d.e),
    makeRotationFromQuaternion: (d) => d.m.makeRotationFromQuaternion(d.q), lookAt: (d) => d.m.lookAt(d.b, d.c, d.u), multiply: (d) => d.m.multiply(d.any), premultiply: (d) => d.m.premultiply(d.any), multiplyMatrices: (d) => d.any.multiplyMatrices(d.m, d.o),
    multiplyScalar: (d) => d.m.multiplyScalar(d.x), determinant: (d) => d.any.determinant(), determinantAffine: (d) => d.m.determinantAffine(), transpose: (d) => d.any.transpose(), setPosition: (d) => d.m.setPosition(d.a),
    'setPosition.numbers': (d) => d.m.setPosition(d.x, d.y, d.z), invert: (d) => d.m.invert(), 'invert.any': (d) => d.any.invert(), scale: (d) => d.m.scale(d.a), getMaxScaleOnAxis: (d) => d.m.getMaxScaleOnAxis(),
    makeTranslation: (d) => d.m.makeTranslation(d.a), 'makeTranslation.numbers': (d) => d.m.makeTranslation(d.x, d.y, d.z), makeRotationX: (d) => d.m.makeRotationX(d.x), makeRotationY: (d) => d.m.makeRotationY(d.x), makeRotationZ: (d) => d.m.makeRotationZ(d.x),
    makeScale: (d) => d.m.makeScale(d.x, d.y, d.z), compose: (d) => d.m.compose(d.a, d.q, d.b), decompose: (d) => (d.m.decompose(d.a, d.q, d.b), [d.a, d.q, d.b]), 'decompose.any': (d) => (d.any.decompose(d.a, d.q, d.b), [d.a, d.q, d.b]),
    equals: (d) => d.m.equals(d.o), fromArray: (d) => d.m.fromArray(d.list, 11), toArray: (d) => d.m.toArray(d.list, 11), 'toArray.new': (d) => d.m.toArray(), times: (d) => d.m.clone().multiply(d.o),
  }),
  methods('Quaternion', {
    make: (d) => new Quaternion(d.x, d.y), set: (d) => d.q.set(d.x, d.y, d.z, d.part), clone: (d) => d.q.clone(), copy: (d) => d.q.copy(d.p), setFromEuler: (d) => d.q.setFromEuler(d.e), setFromAxisAngle: (d) => d.q.setFromAxisAngle(d.u, d.x),
    setFromRotationMatrix: (d) => d.p.setFromRotationMatrix(d.turn), setFromUnitVectors: (d) => d.q.setFromUnitVectors(d.u, d.w), angleTo: (d) => d.q.angleTo(d.p), rotateTowards: (d) => d.q.rotateTowards(d.p, d.part), identity: (d) => d.q.identity(),
    invert: (d) => d.q.invert(), conjugate: (d) => d.q.conjugate(), dot: (d) => d.q.dot(d.p), lengthSq: (d) => d.q.lengthSq(), length: (d) => d.q.length(), normalize: (d) => d.q.set(d.x * d.q.x, d.x * d.q.y, d.x * d.q.z, d.x * d.q.w).normalize(),
    multiply: (d) => d.q.multiply(d.p), premultiply: (d) => d.q.premultiply(d.p), multiplyQuaternions: (d) => d.q.multiplyQuaternions(d.p, d.q), slerp: (d) => d.q.slerp(d.p, d.part), 'slerp.none': (d) => d.q.slerp(d.p, 0), 'slerp.all': (d) => d.q.slerp(d.p, 1),
    slerpQuaternions: (d) => d.q.slerpQuaternions(d.p, d.q, d.part), equals: (d) => d.q.equals(d.p), fromArray: (d) => d.q.fromArray(d.list, 13), toArray: (d) => d.q.toArray(d.list, 13), 'toArray.new': (d) => d.q.toArray(),
    fromBufferAttribute: (d) => d.q.fromBufferAttribute(three(d, 4), d.at), times: (d) => d.q.clone().multiply(d.p),
    slerpFlat: (d) => { d.q.toArray(d.list, 8), d.p.toArray(d.floats, 12); Quaternion.slerpFlat(d.list, 4, d.list, 8, d.floats as unknown as number[], 12, d.part); return d.list; },
  }),
  methods('Euler', {
    make: (d) => new Euler(d.x, d.y), set: (d) => d.e.set(d.x, d.y, d.z), 'set.order': (d) => d.e.set(d.x, d.y, d.z, 'ZYX'), clone: (d) => d.e.clone(), copy: (d) => d.e.copy(new Euler(d.x, d.y, d.z, 'YZX')), setFromRotationMatrix: (d) => d.e.setFromRotationMatrix(d.turn),
    'setFromRotationMatrix.order': (d) => d.e.setFromRotationMatrix(d.turn, ORDERS[(d.i + 1) % 6]), setFromQuaternion: (d) => d.e.setFromQuaternion(d.p), 'setFromQuaternion.order': (d) => d.e.setFromQuaternion(d.p, 'YXZ'),
  }),
  methods('Color', {
    make: () => new Color(), 'make.style': (d) => new Color(STYLES[d.i % STYLES.length]), 'make.hex': (d) => new Color(d.hex), set: (d) => d.k.set(d.l), 'set.style': (d) => d.k.set(STYLES[d.i % STYLES.length]), 'set.hex': (d) => d.k.set(d.hex),
    'set.numbers': (d) => d.k.set(d.x, d.y, d.z), setHex: (d) => d.k.setHex(d.hex), 'setHex.linear': (d) => d.k.setHex(d.hex, LinearSRGBColorSpace), setRGB: (d) => d.k.setRGB(d.x, d.y, d.z), 'setRGB.srgb': (d) => d.k.setRGB(d.x, d.y, d.z, SRGBColorSpace),
    setHSL: (d) => d.k.setHSL(d.x, d.part, d.y), 'setHSL.srgb': (d) => d.k.setHSL(d.x, d.part, d.y, SRGBColorSpace), setStyle: (d) => d.k.setStyle(`#${d.hex.toString(16).padStart(6, '0')}`), 'setStyle.linear': (d) => d.k.setStyle(STYLES[d.i % STYLES.length], LinearSRGBColorSpace),
    setColorName: (d) => d.k.setColorName(['red', 'Teal', 'rebeccapurple', 'lightgoldenrodyellow'][d.i % 4]), toWorking: (d) => ColorManagement.colorSpaceToWorking(d.k, SRGBColorSpace), clone: (d) => d.k.clone(), copy: (d) => d.k.copy(d.l),
    copyLinearToSRGB: (d) => d.k.copyLinearToSRGB(d.l), convertLinearToSRGB: (d) => d.k.convertLinearToSRGB(), getHex: (d) => d.k.getHex(), 'getHex.linear': (d) => d.k.getHex(LinearSRGBColorSpace), getHexString: (d) => d.k.getHexString(),
    'getHexString.linear': (d) => d.k.getHexString(LinearSRGBColorSpace), getHSL: (d) => { const h = d.k.getHSL({ h: 0, s: 0, l: 0 }); return [h.h, h.s, h.l]; }, 'getHSL.srgb': (d) => { const h = d.k.getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace); return [h.h, h.s, h.l]; },
    multiplyScalar: (d) => d.k.multiplyScalar(d.x), lerp: (d) => d.k.lerp(d.l, d.part), equals: (d) => d.k.equals(d.l), fromArray: (d) => d.k.fromArray(d.list, 7), toArray: (d) => d.k.toArray(d.list, 7), 'toArray.new': (d) => d.k.toArray(),
    fromBufferAttribute: (d) => d.k.fromBufferAttribute(three(d, 3), d.at), none: (d) => d.k.setHex(d.hex, NoColorSpace),
  }),
  methods('Sphere', { set: (d) => d.ball.set(d.a, d.x), clone: (d) => d.ball.clone(), copy: (d) => new Sphere().copy(d.ball), applyMatrix4: (d) => d.ball.applyMatrix4(d.m) }),
  methods('Box3', {
    make: () => new Box3(), set: (d) => d.box.set(d.a, d.b), setFromBufferAttribute: (d) => d.box.setFromBufferAttribute(three(d, 3)), setFromPoints: (d) => d.box.setFromPoints(d.points), clone: (d) => d.box.clone(), copy: (d) => d.box.copy(d.other),
    makeEmpty: (d) => d.box.makeEmpty(), isEmpty: (d) => d.box.isEmpty(), 'isEmpty.set': (d) => d.box.set(d.a, d.b).isEmpty(), getCenter: (d) => d.box.getCenter(d.a), getSize: (d) => d.box.getSize(d.a), expandByPoint: (d) => d.box.expandByPoint(d.a),
    union: (d) => d.box.union(d.other), applyMatrix4: (d) => d.box.applyMatrix4(d.m),
  }),
];

// ---- geometry --------------------------------------------------------------------------------------------------------------
const shape = (g: BufferGeometry): unknown[] => [...['position', 'normal', 'uv'].map((k) => g.getAttribute(k)?.array ?? []), g.index ? g.index.array : []];
/** Triangles by chance, with corners that several share or without; every third with normals. */
function heap(r: Chance, i: number): BufferGeometry {
  const g = new BufferGeometry(), floats = () => new BufferAttribute(Float32Array.from({ length: 90 }, () => r() * 2 - 1), 3);
  g.setAttribute('position', floats());
  if (i % 3 === 0) g.setAttribute('normal', floats());
  if (i % 2) g.setIndex(Array.from({ length: 60 }, () => Math.floor(r() * 30)));
  return g;
}
const heaps = (of: Record<string, (g: BufferGeometry, r: Chance) => unknown>): Job => ['geometry', (to) => {
  for (const [key, f] of Object.entries(of)) { const log = new Log(); for (let i = 0; i < 100; i++) { const r = rng(i + 1), g = heap(r, i); log.add(f(g, r), shape(g), told(g.boundingBox), told(g.boundingSphere)); } to.say(key, log); }
}];
const solids = (name: string, f: (r: Chance, i: number) => unknown, times = TIMES): [string, (to: Notes) => void] => [name, (to) => { const log = new Log(); for (let i = 0; i < times; i++) log.add(f(rng(i * 31 + 5), i)); to.say(name, log); }];
/** Corners in a ring, near enough to a circle. */
const ring = (r: Chance, cx: number, cy: number, s: number, n: number, way: number): Vector2[] => Array.from({ length: n }, (_, j) => { const a = (way * j * Math.PI * 2) / n, q = s * (0.6 + 0.4 * r()); return new Vector2(cx + q * Math.cos(a), cy + q * Math.sin(a)); });
/** An outline, some with their first corner once more at the end, some with a hole or two. */
function outline(r: Chance, i: number): Shape {
  const n = 3 + Math.floor(r() * 12), pts = ring(r, 0, 0, 1, n, i % 2 ? 1 : -1), s = new Shape(i % 3 ? pts : [...pts, pts[0].clone(), pts[0].clone()]);
  if (i % 4 === 1) { const way = r() < 0.5 ? 1 : -1; s.holes.push(new Path(ring(r, 0.05, 0, 0.2, 5, way))); }
  if (i % 8 === 5) s.holes.push(new Path(ring(r, -0.25, 0.02, 0.05, 4, 1)));
  return s;
}
function curve(r: Chance, i: number): CatmullRomCurve3 {
  const n = 2 + Math.floor(r() * 7);
  return new CatmullRomCurve3(Array.from({ length: n }, () => vec(r)), i % 4 === 0, (['centripetal', 'chordal', 'catmullrom'] as const)[i % 3], i % 5 ? 0.5 : 0.2);
}
const SOLIDS = [
  solids('boxGeometry', (r) => { const w = r(), h = r() * 2, d = r(); return shape(new BoxGeometry(w, h, d)); }),
  solids('planeGeometry', (r) => { const w = r(), h = r(); return shape(new PlaneGeometry(w, h)); }),
  solids('cylinderGeometry', (r, i) => { const top = i % 5 ? r() : 0, foot = i % 7 ? r() : 0, h = r(), n = 3 + Math.floor(r() * 20); return shape(new CylinderGeometry(top, foot, h, n, 1 + (i % 2))); }),
  solids('getPoints', (r, i) => { const s = outline(r, i); return [s.getPoints(), s.holes.map((h) => h.getPoints())]; }),
  solids('extrudeGeometry', (r, i) => {
    const s = outline(r, i), depth = r();
    return shape(new ExtrudeGeometry(s, i % 3 === 0 ? { depth, bevelEnabled: false, curveSegments: 1 } : { depth, bevelEnabled: true, bevelThickness: 0.02, ...(i % 5 ? { bevelSize: 0.02 } : {}), bevelOffset: i % 2 ? -0.02 : 0, bevelSegments: 1 + (i % 3), curveSegments: 1 }));
  }),
  solids('earcut', (r, i) => { const s = outline(r, i); return ShapeUtils.triangulateShape(s.getPoints(), s.holes.map((h) => h.getPoints())).flat(); }),
  solids('curve', (r, i) => { const c = curve(r, i); return [c.getPoints(23), c.getPoint(0), c.getPoint(0.37), c.getPoint(1), c.getLength(), c.getTangent(0), c.getTangent(0.4), c.getTangent(1)]; }),
];

// ---- the tree of objects ---------------------------------------------------------------------------------------------------
/** Five of them, each somewhere: b and e under a, c under b, d by itself. */
function tree(r: Chance): Object3D[] {
  const all = [...'abcde'].map((name) => { const o = new Object3D(); o.name = name, o.position.copy(vec(r)), o.quaternion.copy(turned(r)), o.scale.copy(sized(r)); return o; });
  all[0].add(all[1]), all[0].add(all[4]), all[1].add(all[2]);
  return all;
}
type Tree = (all: Object3D[], r: Chance) => unknown;
const TREE: Record<string, Tree> = {
  add: ([a, b, c, d]) => { c.add(d), a.add(c), b.add(a.children[1]); },
  remove: ([a, b, , , e]) => { a.remove(b), a.remove(b), a.remove(e); },
  removeFromParent: ([, b, , d]) => { b.removeFromParent(), d.removeFromParent(); },
  clear: ([a]) => { a.clear(); },
  attach: ([a, , c, d, e]) => { e.attach(d), a.attach(c), d.attach(c); },
  getObjectByName: ([a]) => ['a', 'c', 'e', 'd'].map((n) => a.getObjectByName(n)?.name ?? 'none'),
  traverse: ([a, , c, d]) => { let said = ''; c.add(d), a.traverse((o) => (said += o.name)); return said; },
  applyMatrix4: ([a, , c], r) => { a.applyMatrix4(placed(r)), c.applyMatrix4(placed(r)); },
  translate: ([a, b, c], r) => { a.translateX(r()), b.translateY(r()), c.translateZ(r()); },
  localToWorld: ([, , c], r) => c.localToWorld(vec(r)),
  worldToLocal: ([, , c], r) => c.worldToLocal(vec(r)),
  lookAt: ([a, b], r) => { a.lookAt(vec(r)), b.lookAt(vec(r)); },
  getWorldPosition: ([, , c]) => c.getWorldPosition(new Vector3()),
  getWorldQuaternion: ([, , c]) => c.getWorldQuaternion(new Quaternion()),
  updateMatrix: ([a]) => { a.updateMatrix(); },
  updateMatrixWorld: ([a]) => { a.updateMatrixWorld(true); },
  updateWorldMatrix: ([, b]) => { b.updateWorldMatrix(true, true); },
};
const objects: Job = ['Object3D', (to) => {
  for (const [key, f] of Object.entries(TREE)) {
    const log = new Log();
    for (let i = 0; i < 100; i++) { const r = rng(i * 53 + 7), all = tree(r); log.add(f(all, r) ?? 'done', ...all.flatMap((o) => [o.position, o.quaternion, o.scale, o.matrix, o.matrixWorld, o.children.map((c) => c.name).join(''), o.parent?.name ?? 'none'])); }
    to.say(key, log);
  }
}];
const skinned: Job = ['Skeleton', (to) => {
  const bones = new Log(), bound = new Log(), by = new Log();
  for (let i = 0; i < 100; i++) {
    const r = rng(i * 59 + 3), all = Array.from({ length: 4 }, () => { const b = new Bone(); b.position.copy(vec(r)), b.quaternion.copy(turned(r)); return b; });
    all[0].add(all[1]), all[1].add(all[2]), all[0].add(all[3]), all[0].updateMatrixWorld(true);
    const s = new Skeleton(all), own = new Skeleton(all, [placed(r), placed(r), placed(r), placed(r)]);
    bones.add(s.boneInverses, own.boneInverses, s.bones.length);
    const mesh = new SkinnedMesh();
    // (without a matrix three.js works the bones out anew, which are up to date)
    mesh.position.copy(vec(r)), mesh.updateMatrixWorld(true), mesh.bind(s), bound.add(mesh.bindMatrix, mesh.bindMatrixInverse, s.boneInverses);
    mesh.bind(own, placed(r)), by.add(mesh.bindMatrix, mesh.bindMatrixInverse, mesh.skeleton.boneInverses);
  }
  to.say('boneInverses', bones), to.say('bind', bound), to.say('bind.matrix', by);
  const g = new BufferGeometry(), named = ['smile', '', 'blink'];
  g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3)), (g.morphAttributes.position = named.map((name) => { const a = new BufferAttribute(new Float32Array(9), 3); a.name = name; return a; }));
  const mesh = new Mesh(g);
  // (by their numbers: JavaScript puts a name that is a number first)
  to.say('morphs', mesh.morphTargetInfluences, Object.entries(mesh.morphTargetDictionary!).sort(([, a], [, b]) => a - b).flat());
}];

// ---- the mixer -------------------------------------------------------------------------------------------------------------
/** Clips over one another as chance has it: started, faded, warped, put in step, stopped, forgotten; and after each step what every bone is, and what each action says of itself. */
function mixer(to: Notes, from: number): void {
  const bent = new Log(), heard = new Log(), says = new Log();
  for (let i = from; i < from + 25; i++) {
    const r = rng(i * 31 + 5), root = new Group(), bones = Array.from({ length: 4 }, (_, k) => { const b = new Bone(); b.name = `b${k}`, b.position.copy(vec(r)), b.quaternion.copy(turned(r)); return b; });
    root.add(bones[0]), bones[0].add(bones[1]), bones[0].add(bones[2]), bones[2].add(bones[3]);
    const clips = Array.from({ length: 4 }, (_, k) => {
      const long = 0.4 + r(), tracks: (QuaternionKeyframeTrack | VectorKeyframeTrack)[] = [];
      for (let j = 0; j < 4; j++) {
        const n = 1 + Math.floor(r() * 9), times = Array.from({ length: n }, (_, t) => (n === 1 ? 0 : (t / (n - 1)) * long));
        if (r() < 0.8) tracks.push(new QuaternionKeyframeTrack(`b${j}.quaternion`, times, times.flatMap(() => turned(r).toArray())));
        if (r() < 0.4) { const what = r() < 0.5 ? 'position' : 'scale'; tracks.push(new VectorKeyframeTrack(`b${j}.${what}`, times, times.flatMap(() => vec(r).toArray()))); }
      }
      return new AnimationClip(`c${k}`, i % 3 ? long : -1, tracks);
    });
    const m = new AnimationMixer(root), any = (): AnimationAction => m.clipAction(clips[Math.floor(r() * 4)]);
    let deaf = false;
    m.addEventListener('finished', (e) => heard.add('finished', e.action.getClip().name, e.direction, 0));
    m.addEventListener('loop', (e) => heard.add('loop', e.action.getClip().name, 0, e.loopDelta));
    const also = (): void => { if (!deaf) heard.add('also'); };
    m.addEventListener('loop', also);
    heard.add(m.getRoot() === root, m.existingAction(clips[0]) === null, clips.map((c) => [c.duration, c.tracks.length, c.tracks.map((t) => [t.name, t.getValueSize()])]));
    for (let step = 0; step < 60; step++) {
      const a = any(), b = any(), d = r() * 0.5;
      switch (Math.floor(r() * 24)) {
        case 0: case 1: case 2: a.play(); break;
        case 3: a.reset().fadeIn(d).play(); break;
        case 4: a.fadeOut(d); break;
        case 5: { const warp = r() < 0.5; a.play(), b.play(), a.crossFadeTo(b, d, warp); break; }
        case 6: { const once = r() < 0.5; a.setLoop(once ? LoopOnce : LoopRepeat, 1 + Math.floor(r() * 3)); break; }
        case 7: a.clampWhenFinished = r() < 0.5; break;
        case 8: a.setEffectiveWeight(r()); break;
        case 9: a.setEffectiveTimeScale(r() * 3 - 1); break;
        case 10: a.stop(); break;
        case 11: a.halt(d); break;
        case 12: a.startAt(m.time + d); break;
        case 13: a.time = d, a.paused = false, a.enabled = true; break;
        case 14: if (r() < 0.3) m.stopAllAction(); else a.setDuration(0.2 + d); break;
        case 15: m.uncacheClip(a.getClip()); break;
        case 16: { const warp = r() < 0.5; a.play(), b.play(), a.crossFadeFrom(b, d, warp); break; }
        case 17: a.syncWith(b); break;
        case 18: { const slow = r() * 2, fast = r() * 2; a.warp(slow, fast, d); break; }
        case 19: a.stopFading(), b.stopWarping(); break;
        case 20: if (r() < 0.2) m.setTime(r()); break;
        case 21: m.timeScale = 0.5 + r(); break;
        case 22: if (r() < 0.2) deaf = true, m.removeEventListener('loop', also); break;
        default: a.play(), b.play();
      }
      const back = r() < 0.1, still = r() < 0.1, dt = r() * 0.2;
      m.update(still ? 0 : back ? -dt : dt);
      for (const x of bones) bent.add(x.position, x.quaternion, x.scale);
      const found = m.existingAction(a.getClip());
      says.add(a.isRunning(), a.isScheduled(), a.time, a.timeScale, a.weight, a.paused, a.enabled, a.getEffectiveWeight(), a.getEffectiveTimeScale(), found === a, a.getMixer() === m, m.time);
    }
  }
  to.say('bones', bent), to.say('heard', heard), to.say('says', says);
}

// ---- all of it -------------------------------------------------------------------------------------------------------------
area('three', (): Job[] => [
  ...NUMBERS,
  heaps({
    computeVertexNormals: (g) => { g.computeVertexNormals(); }, computeBoundingBox: (g) => { g.computeBoundingBox(); }, computeBoundingSphere: (g) => { g.computeBoundingSphere(); },
    applyMatrix4: (g, r) => { g.computeBoundingBox(), g.computeBoundingSphere(), g.applyMatrix4(placed(r)); }, scale: (g) => { g.computeVertexNormals(), g.scale(1.2, 0.8, 1.1); },
    clone: (g) => { const c = g.clone(); c.applyMatrix4(new Matrix4().makeScale(2, 2, 2)); return shape(c); },
    setIndex: (g, r) => { const far = r() < 0.5 ? 65534 : 65535; g.setIndex([0, 1, far]); return g.index!.array instanceof Uint32Array; },
  }),
  ...SOLIDS, objects, skinned,
  ...Array.from({ length: 12 }, (_, k): Job => [`AnimationMixer ${k}`, (to) => mixer(to, k * 25)]),
]);
