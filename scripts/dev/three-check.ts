// Holds the small three.js that the C++ is made from (native/three) against the real one: every method of its maths classes,
// and what a geometry works out, on numbers drawn by chance. All must be the same to the last bit:
//   npx tsx scripts/dev/three-check.ts
import * as real from 'three';
import * as own from '../../native/three';
import { rng } from '../../src/random';

type Lib = typeof own;
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const CLASSES = ['Vector2', 'Vector3', 'Vector4', 'Matrix3', 'Matrix4', 'Quaternion', 'Euler', 'Color', 'Sphere', 'Box3'] as const;
const FIELDS: Record<string, string[]> = { Vector2: ['x', 'y'], Vector3: ['x', 'y', 'z'], Vector4: ['x', 'y', 'z', 'w'], Quaternion: ['x', 'y', 'z', 'w'], Euler: ['x', 'y', 'z', 'order'], Color: ['r', 'g', 'b'], Matrix3: ['elements'], Matrix4: ['elements'], Sphere: ['center', 'radius'], Box3: ['min', 'max'] };
const kind = (v: Any) => CLASSES.find((c) => v instanceof (real as Any)[c] || v instanceof (own as Any)[c]);
/** A value as plain data, whichever of the two it is from. */
const plain = (v: Any): unknown => (v && typeof v === 'object' ? (Array.isArray(v) || ArrayBuffer.isView(v) ? Array.from(v as unknown as Any[], plain) : kind(v) ? Object.fromEntries(FIELDS[kind(v)!].map((f) => [f, plain(v[f])])) : v.array ? plain(v.array) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]))) : Object.is(v, -0) ? '-0' : typeof v === 'number' && Number.isNaN(v) ? 'NaN' : v);

const turned = (L: Lib, r: () => number) => new L.Quaternion().setFromAxisAngle(new L.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), (r() - 0.5) * 6);
const make = (L: Lib, c: string, r: () => number): Any => {
  const n = () => (r() - 0.5) * 4;
  switch (c) {
    case 'Vector2': return new L.Vector2(n(), n());
    case 'Vector3': return new L.Vector3(n(), n(), n());
    case 'Vector4': return new L.Vector4(n(), n(), n(), n());
    case 'Matrix3': return new L.Matrix3().set(n(), n(), n(), n(), n(), n(), n(), n(), n());
    case 'Matrix4': return new L.Matrix4().compose(new L.Vector3(n(), n(), n()), turned(L, r), new L.Vector3(0.5 + r(), 0.5 + r(), 0.5 + r()));
    case 'Quaternion': return turned(L, r);
    case 'Euler': return new L.Euler(n(), n(), n(), ['XYZ', 'YXZ', 'ZXY', 'ZYX', 'YZX', 'XZY'][Math.floor(r() * 6)] as 'XYZ');
    case 'Color': return new L.Color(r(), r(), r());
    case 'Sphere': return new L.Sphere(new L.Vector3(n(), n(), n()), r());
    default: { const a = new L.Vector3(n(), n(), n()), b = new L.Vector3(n(), n(), n()); return new L.Box3(a.clone().min(b), a.max(b)); }
  }
};
// what a method is given: a class, a number, or something of its own
const V3 = 'Vector3', M4 = 'Matrix4', Q = 'Quaternion', num = 'number', list = 'list', at = 'attribute', idx = 'index';
const SAME = new Set(['add', 'sub', 'copy', 'dot', 'cross', 'distanceTo', 'distanceToSquared', 'min', 'max', 'multiply', 'divide', 'equals', 'angleTo', 'premultiply', 'union', 'copyLinearToSRGB']);
const TWO = new Set(['addVectors', 'subVectors', 'crossVectors', 'multiplyMatrices', 'multiplyQuaternions']);
const GIVEN: Record<string, string[]> = {
  set: [num, num, num, num], setX: [num], setY: [num], setZ: [num], setComponent: [idx, num], getComponent: [idx], multiplyScalar: [num], divideScalar: [num], addScalar: [num], subScalar: [num], setLength: [num], addScaledVector: [V3, num], applyMatrix3: ['Matrix3'], applyMatrix4: [M4], applyQuaternion: [Q], applyAxisAngle: ['unit', num], transformDirection: [M4],
  clampScalar: ['low', 'high'], clampLength: ['small', 'high'], lerpVectors: [V3, V3, num], setFromMatrixPosition: [M4], setFromMatrixColumn: [M4, idx], fromArray: [list], fromBufferAttribute: [at, idx], getNormalMatrix: [M4], setFromMatrix4: [M4], makeBasis: [V3, V3, V3], makeTranslation: [num, num, num], makeScale: [num, num, num], makeRotationX: [num], makeRotationY: [num], makeRotationZ: [num], makeRotationFromEuler: ['Euler'], makeRotationFromQuaternion: [Q], extractRotation: [M4], scale: [V3], setPosition: [V3], compose: [V3, Q, V3], decompose: [V3, Q, V3], lookAt: [V3, V3, V3],
  setFromEuler: ['Euler'], setFromRotationMatrix: [M4], setFromAxisAngle: ['unit', num], setFromUnitVectors: ['unit', 'unit'], setFromQuaternion: [Q], slerpQuaternions: [Q, Q, 'part'], rotateTowards: [Q, 'part'], expandByPoint: [V3], setFromPoints: ['points'], setFromBufferAttribute: [at], getCenter: [V3], getSize: [V3], setHex: ['hex'], setRGB: ['part', 'part', 'part'], setHSL: ['part', 'part', 'part'], setStyle: ['style'], setColorName: ['name'], getHSL: ['hsl'],
};
const NOT = new Set(['constructor', 'toWorking']);
const TIMES = 300, faults: string[] = [];
let checked = 0;
for (const c of CLASSES) {
  for (const m of Object.getOwnPropertyNames((own as Any)[c].prototype)) {
    if (NOT.has(m)) continue;
    const given = m === 'set' && c === 'Matrix3' ? Array(9).fill(num) : m === 'set' && c === 'Matrix4' ? Array(16).fill(num) : m === 'set' && c === 'Sphere' ? [V3, num] : m === 'set' && c === 'Box3' ? [V3, V3] : m === 'set' && c === 'Color' ? ['style'] : m === 'set' && c === 'Euler' ? [num, num, num] : m === 'lerp' || m === 'slerp' ? [c, 'part'] : SAME.has(m) ? [c] : TWO.has(m) ? [c, c] : GIVEN[m] ?? [];
    checked++;
    for (let i = 0; i < TIMES; i++) {
      const run = (L: Lib): string => {
        const r = rng(i * 7919 + 13), self = make(L, c, r);
        const args = given.map((g): Any => {
          const v = r();
          switch (g) {
            case num: return (v - 0.5) * 6;
            case 'part': return v;
            case 'low': return -0.7;
            case 'high': return 0.9;
            case 'small': return 0.1;
            case idx: return Math.floor(v * (c === 'Vector2' ? 2 : 3));
            case list: return Array.from({ length: 16 }, () => r() * 3 - 1);
            case at: return new L.BufferAttribute(new Float32Array(Array.from({ length: 60 }, () => r() * 3 - 1)), 4);
            case 'unit': return (make(L, V3, r) as Any).normalize();
            case 'points': return [make(L, V3, r), make(L, V3, r), make(L, V3, r)];
            case 'hex': return Math.floor(v * 0x1000000);
            case 'style': return ['#' + Math.floor(v * 0x1000000).toString(16).padStart(6, '0'), '#8af', 'rgb(12, 200, 34)', 'rgb(12%, 20%, 34.5%)', 'hsl(210, 40%, 55%)', 'teal', '#FFffFF'][i % 7];
            case 'name': return ['red', 'Teal', 'rebeccapurple'][i % 3];
            case 'hsl': return { h: 0, s: 0, l: 0 };
            default: return make(L, g, r);
          }
        });
        let out: Any;
        try { out = self[m](...args); } catch (e) { out = `throws ${(e as Error).message}`; }
        return JSON.stringify([plain(out), plain(self), plain(args)]);
      };
      const a = run(real as Any), b = run(own);
      if (a !== b) { faults.push(`${c}.${m} (${i}): three.js ${a.slice(0, 160)} here ${b.slice(0, 160)}`); break; }
    }
  }
}
// geometries: normals, spheres, moving, copying
for (let i = 0; i < 40; i++) {
  const run = (L: Lib) => {
    const r = rng(i + 1), n = 30, g = new L.BufferGeometry(), pos = new Float32Array(Array.from({ length: n * 3 }, () => r() * 2 - 1));
    g.setAttribute('position', new L.BufferAttribute(pos, 3));
    g.setAttribute('color', new L.BufferAttribute(new Uint8Array(Array.from({ length: n * 3 }, () => Math.floor(r() * 256))), 3, true));
    if (i % 2) g.setIndex(Array.from({ length: 60 }, () => Math.floor(r() * n)));
    g.computeVertexNormals(), g.computeBoundingSphere(), g.applyMatrix4(make(L, M4, r)), g.scale(1.2, 0.8, 1.1);
    const c = g.clone();
    c.computeBoundingSphere(), c.computeVertexNormals();
    const o = new L.Object3D(), p = new L.Object3D(), t = new L.Object3D();
    o.name = 'o', p.name = 'p', o.add(p), p.add(t);
    for (const x of [o, p, t]) x.position.copy(make(L, V3, r)), x.quaternion.copy(make(L, Q, r));
    o.updateMatrixWorld(true);
    return JSON.stringify([g.attributes.position.array, g.attributes.normal.array, plain(g.boundingSphere), plain(c.attributes.normal.array), plain(c.boundingSphere), c.getAttribute('color').getY(3), g.index ? plain(g.index.array) : null, plain(t.matrixWorld), plain(t.getWorldQuaternion(new L.Quaternion())), o.getObjectByName('p') === p]);
  };
  const a = run(real as Any), b = run(own);
  if (a !== b) { faults.push(`geometry ${i}`); break; }
}
// shapes: boxes, cylinders and cones, planes, outlines drawn out (with holes, with a bevel), curves
const shape = (g: Any) => [plain(g.attributes.position.array), plain(g.attributes.normal.array), plain(g.attributes.uv.array), g.index ? plain(g.index.array) : null];
const SHAPES: Record<string, (L: Any, r: () => number, i: number) => unknown> = {
  box: (L, r) => shape(new L.BoxGeometry(r(), r() * 2, r())),
  plane: (L, r) => shape(new L.PlaneGeometry(r(), r())),
  cylinder: (L, r, i) => shape(new L.CylinderGeometry(i % 5 ? r() : 0, i % 7 ? r() : 0, r(), 3 + Math.floor(r() * 20), 1 + (i % 2))),
  extrude: (L, r, i) => {
    const n = 3 + Math.floor(r() * 12), way = i % 2 ? 1 : -1, ring = (cx: number, cy: number, s: number, k: number, w: number) => Array.from({ length: k }, (_, j) => { const a = (w * j * Math.PI * 2) / k, q = s * (0.6 + 0.4 * r()); return new L.Vector2(cx + q * Math.cos(a), cy + q * Math.sin(a)); });
    const pts = ring(0, 0, 1, n, way), s = new L.Shape(i % 3 ? pts : [...pts, new L.Vector2(pts[0].x, pts[0].y), new L.Vector2(pts[0].x, pts[0].y)]);
    if (i % 4 === 1) s.holes.push(new L.Path(ring(0.05, 0, 0.2, 5, r() < 0.5 ? 1 : -1)));
    if (i % 8 === 5) s.holes.push(new L.Path(ring(-0.25, 0.02, 0.05, 4, 1)));
    return shape(new L.ExtrudeGeometry(s, i % 3 === 0 ? { depth: r(), bevelEnabled: false, curveSegments: 1 } : { depth: r(), bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelOffset: i % 2 ? -0.02 : 0, bevelSegments: 1 + (i % 3), curveSegments: 1 }));
  },
  curve: (L, r, i) => {
    const c = new L.CatmullRomCurve3(Array.from({ length: 2 + Math.floor(r() * 7) }, () => make(L, V3, r)), i % 4 === 0, (['centripetal', 'chordal', 'catmullrom'] as const)[i % 3], 0.5);
    return [plain(c.getPoints(23)), plain(c.getPoint(0.37)), c.getLength(), plain(c.getTangent(0)), plain(c.getTangent(0.4)), plain(c.getTangent(1))];
  },
  // what hangs on what: handed over in its place, moved along its own ways, turned to look
  material: (L, r) => {
    const map = new L.Texture(), o: Any = { name: 'cloth', color: Math.floor(r() * 0xffffff), roughness: r(), metalness: r(), emissive: Math.floor(r() * 0xffffff), emissiveIntensity: r() * 2, transparent: r() < 0.5, opacity: r(), depthWrite: r() < 0.5, vertexColors: r() < 0.5, side: Math.floor(r() * 3), alphaTest: r(), forceSinglePass: r() < 0.5 };
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) if (r() < 0.5) o[k] = map;
    const m = new L.MeshStandardMaterial(o), said = (q: Any): unknown[] => [
      ...['name', 'roughness', 'metalness', 'emissiveIntensity', 'envMapIntensity', 'transparent', 'opacity', 'depthWrite', 'vertexColors', 'side', 'alphaTest', 'visible', 'toneMapped', 'forceSinglePass', 'alphaToCoverage', 'shadowSide'].map((k) => String(q[k])),
      ...['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap'].map((k) => q[k] === map), ...q.color.toArray(), ...q.emissive.toArray(), q.normalScale.x, q.normalScale.y, JSON.stringify(q.userData), q === m, q.color === m.color,
    ];
    (m.shadowSide = r() < 0.5 ? null : 1), (m.alphaToCoverage = r() < 0.5), (m.toneMapped = r() < 0.5), (m.visible = r() < 0.5), (m.envMapIntensity = r()), m.normalScale.set(r(), r()), (m.userData.kind = 'x');
    let gone = 0;
    m.addEventListener('dispose', () => gone++);
    const c = m.clone();
    c.dispose();
    return [...said(m), ...said(c), gone];
  },
  tree: (L, r) => {
    const all = Array.from({ length: 5 }, () => { const o = new L.Object3D(); o.position.copy(make(L, V3, r)), o.quaternion.copy(make(L, Q, r)), o.scale.fromArray([1, 1, 1].map(() => 0.5 + r())); return o; }), [a, b, c, d, e] = all, out: unknown[] = [];
    let gone = 0;
    d.addEventListener('removed', () => gone++);
    a.add(b, e), b.add(c), c.add(d), e.attach(d), d.translateX(r()), d.translateY(r()), d.translateZ(r()), b.lookAt(make(L, V3, r)), c.applyMatrix4(make(L, M4, r));
    out.push(plain(c.localToWorld(make(L, V3, r))), plain(d.worldToLocal(make(L, V3, r))));
    e.clear(), a.updateMatrixWorld(true);
    return [out, gone, all.map((o) => [plain(o.position), plain(o.quaternion), plain(o.scale), plain(o.matrixWorld), o.children.length])];
  },
  // clips over one another, as chance has it: started, faded, warped, stopped, forgotten, and every bone after every step
  mixer: (L, r, i) => {
    const root = new L.Group(), bones = Array.from({ length: 4 }, (_, k) => { const b = new L.Bone(); b.name = `b${k}`; b.position.copy(make(L, V3, r)), b.quaternion.copy(make(L, Q, r)); return b; });
    root.add(bones[0]), bones[0].add(bones[1], bones[2]), bones[2].add(bones[3]);
    const clips = Array.from({ length: 4 }, (_, k) => {
      const long = 0.4 + r(), tracks: Any[] = [];
      bones.forEach((b, j) => {
        const n = 1 + Math.floor(r() * 9), times = Array.from({ length: n }, (_, t) => (n === 1 ? 0 : (t / (n - 1)) * long));
        if (r() < 0.8) tracks.push(new L.QuaternionKeyframeTrack(`b${j}.quaternion`, times, times.flatMap(() => (make(L, Q, r) as Any).toArray())));
        if (r() < 0.4) tracks.push(new L.VectorKeyframeTrack(`b${j}.${r() < 0.5 ? 'position' : 'scale'}`, times, times.flatMap(() => (make(L, V3, r) as Any).toArray())));
      });
      return new L.AnimationClip(`c${k}`, i % 3 ? long : -1, tracks);
    });
    const mixer = new L.AnimationMixer(root), out: unknown[] = [], any = () => mixer.clipAction(clips[Math.floor(r() * 4)]);
    for (const type of ['finished', 'loop']) mixer.addEventListener(type, (e: Any) => out.push([type, e.action.getClip().name, e.direction ?? 0, e.loopDelta ?? 0]));
    for (let step = 0; step < 60; step++) {
      const a = any(), b = any(), d = r() * 0.5;
      switch (Math.floor(r() * 16)) {
        case 0: case 1: case 2: a.play(); break;
        case 3: a.reset().fadeIn(d).play(); break;
        case 4: a.fadeOut(d); break;
        case 5: a.play(), b.play(), a.crossFadeTo(b, d, r() < 0.5); break;
        case 6: a.setLoop(r() < 0.5 ? real.LoopOnce : real.LoopRepeat, 1 + Math.floor(r() * 3)); break;
        case 7: a.clampWhenFinished = r() < 0.5; break;
        case 8: a.setEffectiveWeight(r()); break;
        case 9: a.setEffectiveTimeScale(r() * 3 - 1); break;
        case 10: a.stop(); break;
        case 11: a.halt(d); break;
        case 12: a.startAt(mixer.time + d); break;
        case 13: a.time = d, a.paused = false, a.enabled = true; break;
        case 14: if (r() < 0.3) mixer.stopAllAction(); else a.setDuration(0.2 + d); break;
        default: mixer.uncacheClip(a.getClip()); break;
      }
      mixer.update(r() < 0.1 ? 0 : r() * 0.2 * (r() < 0.1 ? -1 : 1));
      out.push(bones.map((b) => [plain(b.position), plain(b.quaternion), plain(b.scale)]), a.isRunning(), a.time, a.getEffectiveWeight(), a.getEffectiveTimeScale());
    }
    return out;
  },
};
for (const [name, f] of Object.entries(SHAPES)) for (let i = 0; i < TIMES; i++) {
  const run = (L: Any) => { try { return JSON.stringify(f(L, rng(i * 31 + 5), i)); } catch (e) { return `throws ${(e as Error).message}`; } };
  const a = run(real), b = run(own);
  if (i === 0) checked++;
  if (a !== b) { let at = 0; while (a[at] === b[at]) at++; faults.push(`${name} (${i}): three.js ${a.slice(Math.max(0, at - 40), at + 60)} here ${b.slice(Math.max(0, at - 40), at + 60)}`); break; }
}
for (const f of faults) console.log(f);
console.log(`${checked} methods and shapes, ${faults.length ? `${faults.length} not as three.js has them` : 'all as three.js has them'}`);
process.exitCode = faults.length ? 1 : 0;
