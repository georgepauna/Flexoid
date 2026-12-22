import * as THREE from 'three';
import { celled } from '../src/cel';
import { photoOf, resolveStyle, StyleOption, surfaceKind } from '../src/style';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * A clearing in a wood at dusk, for a figure to stand in: old trunks either side, ferns, roots and stones at its edge,
 * paler and paler trees behind in the mist, and fireflies. All of it is code. It is drawn as the figure is: modelled
 * for a real style, painted for a storybook, flat for a cartoon. The figure stands at the origin and faces +Z.
 */
const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Bark, earth or moss as a picture: a few layers of streaks and flecks over one colour. */
function picture(kind: 'bark' | 'earth', real: number, tone: string): THREE.CanvasTexture {
  const w = 512, c = document.createElement('canvas'), r = rng(kind === 'bark' ? 7 : 19);
  c.width = c.height = w;
  const g = c.getContext('2d')!;
  g.fillStyle = tone;
  g.fillRect(0, 0, w, w);
  const n = kind === 'bark' ? 260 + 900 * real : 500 + 9000 * real;
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * w, dark = r() > 0.42;
    g.globalAlpha = (0.05 + 0.16 * r()) * (dark ? 1 : 0.7);
    if (kind === 'bark') {
      g.strokeStyle = dark ? '#120b06' : r() > 0.6 ? '#7d8a55' : '#a58b68';
      g.lineWidth = 1 + r() * (real ? 5 : 9);
      const a = 10 * (r() - 0.5), b = 16 * (r() - 0.5), e = 12 * (r() - 0.5), l = 60 + 90 * r();
      // (what runs over the edge comes in again at the other)
      for (const y0 of [y, y - w]) g.beginPath(), g.moveTo(x, y0), g.bezierCurveTo(x + a, y0 + 30, x + b, y0 + 60, x + e, y0 + l), g.stroke();
    } else {
      g.fillStyle = dark ? '#1c1a10' : r() > 0.5 ? '#59622f' : '#8b7248';
      g.beginPath();
      g.ellipse(x, y, (real ? 1.5 + 5 * r() : 8 + 26 * r()), (real ? 1 + 2.5 * r() : 3 + 8 * r()), r() * 3, 0, 7);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** A trunk or a branch: a tube of changing girth along a line, fluted, spreading into its roots at the foot. */
function limb(points: THREE.Vector3[], r0: number, r1: number, o: { flute?: number; flare?: number; seed?: number; rows?: number; cols?: number } = {}): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points), rows = o.rows ?? 26, cols = o.cols ?? 18, seed = o.seed ?? 0;
  const frames = curve.computeFrenetFrames(rows, false), pos: number[] = [], uv: number[] = [], idx: number[] = [], len = curve.getLength(), p = new THREE.Vector3();
  for (let i = 0; i <= rows; i++) {
    const f = i / rows;
    curve.getPointAt(f, p);
    for (let j = 0; j <= cols; j++) {
      const a = (j / cols) * Math.PI * 2, foot = (o.flare ?? 0) * Math.exp((-f * len) / 0.28);
      const r = (r0 + (r1 - r0) * Math.pow(f, 0.8)) * (1 + (o.flute ?? 0.08) * Math.sin(a * 5 + seed + f * 3) + 0.05 * Math.sin(a * 2 + seed * 2 + f * 11) + foot * (0.6 + 0.5 * Math.sin(a * 5 + seed)));
      const x = Math.cos(a) * r, y = Math.sin(a) * r, N = frames.normals[i], B = frames.binormals[i];
      pos.push(p.x + N.x * x + B.x * y, p.y + N.y * x + B.y * y, p.z + N.z * x + B.z * y);
      uv.push((j / cols) * 2, (f * len) / 1.1);
      if (i < rows && j < cols) {
        const k = i * (cols + 1) + j;
        idx.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A leaf blade, bent along its length; `w` its half-width. */
function blade(len: number, w: number, bend: number, rows = 4): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], uv: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const f = i / rows, hw = w * Math.pow(Math.sin(Math.PI * Math.min(1, f * 0.86 + 0.12)), 0.8) * (f === 1 ? 0 : 1), y = len * f * Math.cos(bend * f * 0.7), z = len * f * Math.sin(bend * f * 0.7);
    pos.push(-hw, y, z, 0, y, z - hw * 0.4, hw, y, z);
    uv.push(0, f, 0.5, f, 1, f);
    if (i < rows) for (const q of [0, 1]) idx.push(i * 3 + q, i * 3 + q + 1, i * 3 + q + 3, i * 3 + q + 1, i * 3 + q + 4, i * 3 + q + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A fern: fronds out of one crown, each a bowed rib with leaflets down both sides. */
function fern(r: () => number, size: number, fine: number): THREE.BufferGeometry {
  const all: THREE.BufferGeometry[] = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), fronds = 9, pairs = Math.round(8 + 8 * fine);
  for (let i = 0; i < fronds; i++) {
    const turn = (i / fronds) * Math.PI * 2 + 0.5 * r(), L = size * (0.7 + 0.45 * r()), rise = 0.75 + 0.35 * r();
    for (let k = 1; k <= pairs; k++) {
      const f = k / pairs, a = rise + 0.25 - 1.6 * f, out = L * f * 0.74, y = L * (1.35 * rise * f - 0.92 * f * f), w = L * 0.3 * Math.sin(Math.PI * Math.min(1, f * 0.88 + 0.12)) ** 0.8;
      for (const s of k === pairs ? [0] : [-1, 1]) {
        const g = blade(s ? w : L * 0.12, (L / pairs) * 0.52, 0.5, 2);
        q.setFromEuler(e.set(Math.PI / 2 - a * 0.6, 0, 0));
        g.applyMatrix4(m.makeRotationZ(s ? -s * 1.2 : 0)).applyMatrix4(m.makeRotationFromQuaternion(q)).applyMatrix4(m.makeTranslation(0, y, out)).applyMatrix4(m.makeRotationY(turn));
        all.push(g);
      }
    }
  }
  return mergeGeometries(all)!;
}

export interface Forest {
  group: THREE.Group;
  /** The fireflies drift, the lantern's light flickers. Seconds. */
  update(t: number): void;
  /** Puts the lantern's light at a place in the scene, or takes it away. */
  light(at: THREE.Vector3 | null): void;
  /** What goes with it on the scene: its mist, and lamps turned down to dusk. Call after `styleScene`. */
  dress(scene: THREE.Scene, key: THREE.DirectionalLight, rim: THREE.DirectionalLight): void;
  dispose(): void;
}

export function forest(style: StyleOption): Forest {
  const s = resolveStyle(style), kind = surfaceKind(s.surface), real = photoOf(s.surface), flat = kind === 'flat', r = rng(4242), group = new THREE.Group(), away: { dispose(): void }[] = [];
  const mist = new THREE.Color(kind === 'real' ? '#7d8f82' : flat ? '#2f6f78' : '#3a7472'), deep = new THREE.Color(kind === 'real' ? '#26322a' : flat ? '#113a42' : '#102f33');
  const paint = (color: string, o: { map?: THREE.Texture; side?: THREE.Side; far?: number; bump?: number } = {}) => {
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).lerp(mist, o.far ?? 0), map: flat ? null : (o.map ?? null), roughness: 1, side: o.side ?? THREE.FrontSide });
    if (o.map && real) (m.bumpMap = o.map), (m.bumpScale = o.bump ?? 4);
    if (kind === 'flat' || kind === 'painted') celled(m, kind);
    away.push(m);
    return m;
  };
  const put = (g: THREE.BufferGeometry, m: THREE.Material, o: { ink?: boolean; cast?: boolean } = {}) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = true;
    mesh.castShadow = !!o.cast;
    mesh.userData.noInk = !o.ink;
    group.add(mesh);
    away.push(g);
    return mesh;
  };
  const drawn = kind !== 'real';
  const bark = picture('bark', real, '#ffffff'), earth = picture('earth', real, '#ffffff');
  earth.repeat.set(5, 5);
  away.push(bark, earth);

  // the sky seen through the trees: light low down, dark overhead
  const dome = new THREE.Mesh(new THREE.SphereGeometry(24, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: mist }, b: { value: deep } },
    vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 a; uniform vec3 b; varying vec3 p; void main() { float h = normalize(p).y; float k = smoothstep(0.02, 0.42, h + 0.1 * abs(p.x) / 24.0); gl_FragColor = vec4(mix(a * 1.12, b, k), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  dome.userData.noInk = 'clear';
  group.add(dome);
  away.push(dome.geometry, dome.material);

  // the ground: a trodden path with grass either side of it, rising a little to the trees
  const land = new THREE.PlaneGeometry(26, 26, 130, 130).rotateX(-Math.PI / 2), at = land.attributes.position, tint = new Float32Array(at.count * 3), P = [new THREE.Color(kind === 'real' ? '#54442f' : flat ? '#836843' : '#6b553b'), new THREE.Color(kind === 'real' ? '#3b4424' : flat ? '#2f6b40' : '#2f5230')], col = new THREE.Color();
  const height = (x: number, z: number) => {
    const off = Math.hypot(x * 0.95, Math.max(0, Math.abs(z) - 1.2) * 0.35), rise = THREE.MathUtils.smoothstep(off, 1.0, 5);
    return 0.55 * rise + (0.03 * Math.sin(x * 2.3 + z) + 0.03 * Math.sin(z * 3.1 - x * 1.4)) * THREE.MathUtils.smoothstep(off, 0.9, 1.6) - 0.004;
  };
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), z = at.getZ(i);
    at.setY(i, height(x, z));
    const path = Math.hypot(x + 0.16 * Math.sin(z * 1.7) + 0.05 * Math.sin(z * 6 + x * 5), Math.max(0, Math.abs(z) - 1.6) * 0.3), k = THREE.MathUtils.smoothstep(path, flat ? 1.12 : 0.85, flat ? 1.2 : 1.45);
    col.copy(P[0]).lerp(P[1], k).toArray(tint, i * 3);
  }
  land.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  land.computeVertexNormals();
  const soil = paint('#ffffff', { map: earth, bump: 3 });
  soil.vertexColors = true;
  put(land, soil);

  // two old trees that frame the clearing, with a bough of each over it and roots across the edge of the path
  const wood = kind === 'real' ? '#4a4030' : flat ? '#6d4a33' : '#5f4634', trunk = paint(wood, { map: bark, bump: 8 }), old: THREE.BufferGeometry[] = [];
  for (const [side, x, z] of [[-1, -1.08, -1.25], [1, 1.12, -1.35]] as const) {
    const y = height(x, z) - 0.15;
    old.push(limb([V(x, y, z), V(x + 0.1 * side, y + 0.9, z - 0.05), V(x + 0.05 * side, y + 1.9, z), V(x + 0.16 * side, y + 3.1, z - 0.1), V(x + 0.3 * side, y + 4.6, z)], 0.3, 0.2, { flute: 0.1, flare: 0.9, seed: side * 2 + 3, rows: 46, cols: 30 }));
    old.push(limb([V(x + 0.05 * side, y + 1.75, z), V(x - 0.35 * side, y + 2.25, z + 0.05), V(x - 0.75 * side, y + 2.5, z + 0.1), V(x - 1.35 * side, y + 2.95, z)], 0.13, 0.03, { seed: 5 }));
    old.push(limb([V(x - 0.45 * side, y + 2.3, z + 0.05), V(x - 0.62 * side, y + 2.75, z), V(x - 0.6 * side, y + 3.3, z)], 0.055, 0.02, { seed: 6 }));
    for (const [a, len, w] of [[0.35, 1.25, 0.1], [1.0, 1.35, 0.085], [-0.35, 0.9, 0.09], [1.7, 0.9, 0.08]] as const) {
      const dx = -side * Math.cos(a), dz = Math.sin(a), at2 = (d: number, h: number, sway = 0) => V(x + dx * d + dz * sway, height(x + dx * d, z + dz * d) + h, z + dz * d + dx * side * sway);
      old.push(limb([at2(0.12, 0.32), at2(0.36, 0.13, 0.05), at2(len * 0.6, 0.05, -0.08), at2(len * 0.82, 0.03, 0.06), at2(len, -0.05, -0.04)], w * 1.25, w * 0.3, { flute: 0.12, seed: a * 7 }));
    }
  }
  put(mergeGeometries(old)!, trunk, { ink: drawn, cast: true });

  // the trees behind, row by row into the mist
  for (const [row, z, n, far] of [[0, -3.8, 6, 0.28], [1, -6, 8, 0.5], [2, -9, 11, 0.7], [3, -13, 14, 0.84]] as const) {
    const trees: THREE.BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5 + 0.55 * (r() - 0.5)) / n - 0.5) * (7 + 5.5 * row), w = 0.085 + 0.085 * r() + 0.02 * row, lean = 0.5 * (r() - 0.5);
      if (row === 0 && Math.abs(x) < 0.75) continue;
      trees.push(limb([V(x, -0.1, z + 0.8 * (r() - 0.5)), V(x + lean * 0.3, 1.7, z), V(x + lean, 3.6, z), V(x + lean * 1.2, 7, z)], w, w * 0.7, { flare: 0.7, seed: i, rows: 18, cols: 10 }));
      const up = 1.7 + 1.5 * r(), to = r() > 0.5 ? 1 : -1;
      trees.push(limb([V(x + lean * 0.4, up, z), V(x + lean * 0.5 + to * 0.35, up + 0.4, z), V(x + lean * 0.5 + to * 0.95, up + 1.0, z)], w * 0.38, w * 0.1, { rows: 8, cols: 6 }));
    }
    put(mergeGeometries(trees)!, paint(kind === 'real' ? '#2c2f28' : flat ? '#1f4d50' : '#23433f', { map: row < 2 ? bark : undefined, far }));
  }

  // leaves in masses: over the clearing, and as bushes at its edge
  const leaf = blade(0.12, 0.034, 0.7, 3), greens = kind === 'real' ? ['#2f4322', '#3c5226', '#25361e'] : flat ? ['#24683f', '#184f3a', '#347c42'] : ['#27573a', '#1c4231', '#3c6a36'];
  const mass = (places: { at: THREE.Vector3; r: THREE.Vector3; n: number; far?: number; size: number }[], shade: number) => {
    const total = places.reduce((a, p) => a + p.n, 0), mesh = new THREE.InstancedMesh(leaf, paint('#ffffff', { side: THREE.DoubleSide }), total), o = new THREE.Object3D(), c = new THREE.Color(), u = new THREE.Vector3();
    let k = 0;
    for (const p of places) for (let i = 0; i < p.n; i++) {
      u.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
      o.position.copy(p.at).add(V(u.x * p.r.x, u.y * p.r.y, u.z * p.r.z).multiplyScalar(0.66 + 0.36 * r()));
      o.rotation.set(r() * 2 - 1 + 1.8, r() * 6.3, r() * 1.2 - 0.6);
      o.scale.setScalar(p.size * (0.7 + 0.7 * r()));
      o.updateMatrix();
      mesh.setMatrixAt(k, o.matrix);
      // (lit on top, dark below)
      c.set(greens[Math.floor(r() * 3)]).multiplyScalar((0.55 + 0.6 * THREE.MathUtils.smoothstep(u.y, -0.8, 0.9)) * shade).lerp(mist, p.far ?? 0);
      mesh.setColorAt(k++, c);
    }
    mesh.userData.noInk = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  // (what fills the masses, so that leaves stand on something)
  const heart = (places: { at: THREE.Vector3; r: THREE.Vector3; far?: number }[], color: string) => places.forEach((p) => {
    const g = mergeVertices(new THREE.IcosahedronGeometry(1, 4).deleteAttribute('uv').deleteAttribute('normal')), q = g.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const n = V(q.getX(i), q.getY(i), q.getZ(i)), b = 0.7 + 0.08 * Math.sin(n.x * 7 + p.at.x * 5) * Math.sin(n.y * 8 + 1) + 0.05 * Math.sin(n.z * 11 + p.at.y);
      q.setXYZ(i, n.x * p.r.x * b, n.y * p.r.y * b, n.z * p.r.z * b);
    }
    g.computeVertexNormals();
    g.translate(p.at.x, p.at.y, p.at.z);
    put(g, paint(color, { far: p.far }));
  });
  const crowns = [], bushes = [];
  for (const [x, y, z, w] of [[-1.7, 2.35, -1.0, 0.75], [-0.85, 2.4, -1.5, 0.52], [-0.2, 2.72, -2.0, 0.6], [0.55, 2.74, -2.0, 0.6], [1.0, 2.4, -1.5, 0.5], [1.8, 2.3, -1.0, 0.75], [-2.4, 1.9, -1.7, 0.7], [2.5, 1.9, -1.8, 0.7]] as const) crowns.push({ at: V(x, y, z), r: V(w, w * 0.5, w * 0.55), n: flat ? 420 : 620, size: 1.15 });
  for (let i = 0; i < 13; i++) {
    const x = (i / 12 - 0.5) * 9.5, w = 0.5 + 0.35 * r(), z = -2.7 - 1.3 * r() + (Math.abs(x) > 2 ? 0.8 : 0);
    if (Math.abs(x) < 0.9) continue;
    bushes.push({ at: V(x, height(x, z) + w * 0.45, z), r: V(w, w * 0.75, w * 0.6), n: flat ? 480 : 700, size: 1.0, far: 0.08 });
  }
  // (and a thicket behind them, so that no bare ground runs off into the mist)
  for (let i = 0; i < 16; i++) {
    const x = (i / 15 - 0.5) * 13, w = 0.7 + 0.4 * r(), z = -4.6 - 0.8 * r();
    bushes.push({ at: V(x, height(x, z) + w * 0.35, z), r: V(w, w * 0.8, w * 0.6), n: flat ? 240 : 420, size: 1.3, far: 0.3 });
  }
  heart(crowns, greens[1]), heart(bushes, greens[1]);
  mass(crowns, 0.8), mass(bushes, 0.9);

  // ferns, grass and stones at the edge of the path
  const plant = paint(kind === 'real' ? '#4a6a2c' : flat ? '#347c42' : '#3f7038', { side: THREE.DoubleSide }), ferns: THREE.BufferGeometry[] = [];
  for (const [x, z, w] of [[-0.95, 1.0, 0.5], [1.02, 1.15, 0.5], [-1.25, 0.55, 0.52], [-1.7, 0.95, 0.62], [1.4, 0.7, 0.55], [1.85, 0.15, 0.62], [-1.0, -0.75, 0.42], [1.05, -1.1, 0.42], [-2.2, 0.2, 0.7], [2.3, 0.9, 0.7], [-1.35, 1.45, 0.5], [1.5, 1.5, 0.5], [-0.7, -1.9, 0.4], [0.8, -2.2, 0.4]] as const) ferns.push(fern(r, w, kind === 'real' ? 1 : 0.35).translate(x, height(x, z) - 0.02, z));
  put(mergeGeometries(ferns)!, plant, { cast: true });
  const grass = blade(0.13, 0.0065, 0.9, 3), tufts = kind === 'real' ? 5200 : 2600, sward = new THREE.InstancedMesh(grass, paint('#ffffff', { side: THREE.DoubleSide }), tufts), o = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0, k = 0; k < tufts && i < 60000; i++) {
    const x = (r() - 0.5) * 6.4, z = (r() - 0.6) * 6, path = Math.hypot(x, Math.max(0, Math.abs(z) - 1.6) * 0.3);
    if (r() > THREE.MathUtils.smoothstep(path, 0.95, 1.5) || Math.sin(x * 3.1) * Math.sin(z * 2.7 + 1) < -0.25 + 0.4 * r()) continue;
    o.position.set(x, height(x, z) - 0.01, z), o.rotation.set((r() - 0.5) * 0.7, r() * 6.3, (r() - 0.5) * 0.7), o.scale.set(1.2, 0.5 + 0.9 * r(), 1).multiplyScalar(kind === 'real' ? 0.85 : 1.15), o.updateMatrix();
    sward.setMatrixAt(k, o.matrix), sward.setColorAt(k++, c.set(greens[Math.floor(r() * 3)]).multiplyScalar(1.1));
  }
  (sward.userData.noInk = true), (sward.receiveShadow = true), group.add(sward);
  const stones: THREE.BufferGeometry[] = [];
  for (const [x, z, w] of [[-0.75, 0.75, 0.075], [0.62, 0.62, 0.05], [0.85, -0.35, 0.09], [-0.95, 0.1, 0.05], [0.4, 1.05, 0.06], [-0.3, 1.2, 0.045], [-0.6, -0.9, 0.06]] as const) {
    const g = mergeVertices(new THREE.IcosahedronGeometry(w, 3).deleteAttribute('normal')), q = g.attributes.position;
    for (let i = 0; i < q.count; i++) q.setXYZ(i, q.getX(i) * (1.25 + 0.2 * Math.sin(q.getZ(i) * 60 + x * 9)), q.getY(i) * 0.5, q.getZ(i) * (1 + 0.15 * Math.sin(q.getX(i) * 50 + z * 9)));
    g.computeVertexNormals();
    stones.push(g.translate(x, height(x, z) + w * 0.12, z));
  }
  put(mergeGeometries(stones)!, paint(kind === 'real' ? '#5d5a50' : '#7b7d74', { map: earth }), { ink: drawn, cast: true });
  away.push(leaf, grass);

  // fireflies: a bright grain in a soft ball of light
  const spots = 42, fly = new THREE.BufferGeometry(), home = Array.from({ length: spots }, () => V((r() - 0.5) * 4.6, 0.25 + 1.9 * r(), -2.2 + 2.9 * r()));
  fly.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(spots * 3), 3));
  const dot = document.createElement('canvas');
  dot.width = dot.height = 64;
  const g2 = dot.getContext('2d')!, halo = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  halo.addColorStop(0, '#fffbe0'), halo.addColorStop(0.16, '#ffe27a'), halo.addColorStop(0.3, 'rgba(255,200,70,.3)'), halo.addColorStop(1, 'rgba(255,180,40,0)');
  g2.fillStyle = halo, g2.fillRect(0, 0, 64, 64);
  const glow = new THREE.CanvasTexture(dot), sparks = new THREE.Points(fly, new THREE.PointsMaterial({ map: glow, size: 0.085, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  sparks.userData.noInk = true;
  sparks.frustumCulled = false;
  group.add(sparks);
  // the lantern: its light, and the bloom of it in the damp air
  const lamp = new THREE.PointLight('#ffae4a', 0, 6, 1.1), bloom = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: '#ffa51e', transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
  bloom.scale.setScalar(1.5), (bloom.visible = false), (bloom.userData.noInk = true);
  group.add(lamp, bloom);
  away.push(fly, glow, sparks.material, bloom.material);

  let lit = 0;
  const out: Forest = {
    group,
    update(t) {
      const q = fly.attributes.position as THREE.BufferAttribute;
      home.forEach((h, i) => q.setXYZ(i, h.x + 0.16 * Math.sin(t * 0.5 + i * 2.1), h.y + 0.1 * Math.sin(t * 0.8 + i * 1.3), h.z + 0.14 * Math.cos(t * 0.4 + i)));
      q.needsUpdate = true;
      lamp.intensity = lit * (1 + 0.05 * Math.sin(t * 9) * Math.sin(t * 5.3 + 1));
    },
    light(at) {
      lit = at ? (kind === 'real' ? 1.7 : flat ? 0.7 : 1.0) : 0;
      // (a little before the glass: from inside it, it would burn out the lantern itself)
      if (at) lamp.position.copy(at).add(V(0.05, 0.02, 0.2)), bloom.position.copy(at);
      bloom.visible = !!at;
      lamp.intensity = lit;
    },
    dress(scene, key, rim) {
      scene.fog = kind === 'real' ? new THREE.Fog(mist, 4.8, 19) : null;
      scene.environmentIntensity *= kind === 'real' ? 0.6 : flat ? 0.85 : 0.75;
      key.intensity *= kind === 'real' ? 0.55 : 0.85;
      key.color.set(kind === 'real' ? '#e8efe6' : '#ffeed2');
      rim.color.set('#9fe0dc');
    },
    dispose: () => away.forEach((d) => d.dispose()),
  };
  out.update(0);
  return out;
}
