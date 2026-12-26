import * as THREE from 'three';
import { facetLit } from '../src/facet/light';
import { netTexture, PAINT_FRAGMENT, PAINT_VERTEX, shaped, told } from '../src/facet/paint';

/**
 * Places for the faceted look to stand in, of the same big triangles: `fire`, at night, with the light of a fire low on
 * the figure's right and cold light from behind on its left; `field`, trodden earth by day, and `meadow`, grass. For
 * looking at the look only.
 */
export type StageName = 'fire' | 'field' | 'meadow';
const rnd = (n: number) => ((s) => s - Math.floor(s))(Math.sin(n * 127.1 + 11.3) * 43758.5453);

/** A sheet of uneven triangles, `at` giving each corner's place and `hue` each triangle's colour from its middle. */
function patch(nx: number, ny: number, w: number, h: number, at: (x: number, y: number, r: number) => [number, number, number], hue: (x: number, y: number, r: number) => THREE.Color, lit: boolean): THREE.Mesh {
  const pos: number[] = [], col: number[] = [], P = (i: number, j: number): [number, number] => {
    const k = i * 131 + j * 17, edge = i === 0 || j === 0 || i === nx || j === ny ? 0 : 0.5; // (more, and some would be turned over and lit from below)
    return [((i + edge * (rnd(k) - 0.5) + (j & 1 ? 0.5 : 0)) / nx - 0.5) * w, ((j + edge * (rnd(k + 0.5) - 0.5)) / ny - 0.5) * h];
  };
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const [a, b, c, d] = [P(i, j), P(i + 1, j), P(i, j + 1), P(i + 1, j + 1)], both = j & 1 ? [[a, b, d], [a, d, c]] : [[a, b, c], [b, d, c]];
      both.forEach((t, n) => {
        const r = rnd(i * 7.7 + j * 91.3 + n * 3.1), x = (t[0][0] + t[1][0] + t[2][0]) / 3, y = (t[0][1] + t[1][1] + t[2][1]) / 3, k = hue(x, y, r);
        for (const p of t) pos.push(...at(p[0], p[1], rnd(p[0] * 91.7 + p[1] * 37.1))), col.push(k.r, k.g, k.b);
      });
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  // (in the paint the figures are painted in: the last corner speaks, as WebGL has it)
  const nor = g.getAttribute('normal').array, uv = new Float32Array((pos.length / 3) * 2);
  for (let v = 0; v < pos.length / 3; v += 3) {
    const n = [nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]] as const, own = told(pos, v + 2, v, v + 1, ...n, lit ? 3 : 2), form = shaped(pos, v + 2, v, v + 1, ...n, own);
    for (let k = 0; k < 3; k++) (uv[(v + k) * 2] = form), (uv[(v + k) * 2 + 1] = own);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const flat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, depthWrite: false });
  flat.onBeforeCompile = (s) => {
    s.uniforms.uNet = { value: netTexture() };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${PAINT_VERTEX}`).replace('#include <begin_vertex>', '#include <begin_vertex>\npainted( uv, position, normal );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>${PAINT_FRAGMENT}`).replace('#include <alphamap_fragment>', 'diffuseColor.rgb *= paint( diffuseColor.rgb );');
  };
  const m = new THREE.Mesh(g, lit ? facetLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })) : flat);
  m.receiveShadow = lit;
  m.userData.noInk = true;
  return m;
}
/** A flame of big triangles, `h` high, standing on its origin: tongues round a bright middle, each side its own colour. */
export function flame(h: number): THREE.Mesh {
  const pos: number[] = [], col: number[] = [], tongues = [[0, 0, 1, 0.2, 0], [0.09, 0.03, 0.62, 0.13, 0.6], [-0.1, 0.02, 0.7, 0.13, 1.7], [0.02, -0.08, 0.5, 0.12, 2.9], [-0.03, 0.09, 0.42, 0.12, 4.1]];
  tongues.forEach(([x, z, tall, r, turn], n) => {
    const N = 5, rows = [[0, 0.02], [0.16, 0.8], [0.34, 1], [0.6, 0.55], [1, 0]];
    const P = (i: number, j: number) => {
      const [y, w] = rows[i], a = ((j + (i & 1 ? 0.5 : 0)) / N) * Math.PI * 2 + turn, sway = 0.07 * Math.sin(y * 5 + n * 1.7) * y;
      return [(x * (1 - 0.3 * y) + w * r * (0.8 + 0.4 * rnd(i * 7 + (j % N) * 3 + n * 11)) * Math.cos(a) + sway) * h, y * tall * h, (z + w * r * Math.sin(a) + 0.6 * sway) * h];
    };
    for (let i = 0; i + 1 < rows.length; i++)
      for (let j = 0; j < N; j++)
        for (const t of [[P(i, j), P(i + 1, j), P(i, j + 1)], [P(i, j + 1), P(i + 1, j), P(i + 1, j + 1)]]) {
          const y = (t[0][1] + t[1][1] + t[2][1]) / 3 / h, q = Math.min(1, y * 1.15 + 0.35 * (rnd(i * 3.1 + j * 7.7 + n * 1.3 + t[1][0] * 90) - 0.4) + (n ? 0.22 : 0));
          const c = q < 0.4 ? mix('#ffedc4', '#ffc67a', Math.max(0, q) / 0.4) : mix('#ffc67a', '#ec7c33', (q - 0.4) / 0.6);
          for (const p of t) pos.push(...p), col.push(c.r, c.g, c.b);
        }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide, transparent: true, opacity: 0.93 }));
  m.userData.noInk = true;
  return m;
}
const mix = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), Math.min(1, Math.max(0, t)));

/** Dress a scene as a place, its lamps too: `key` is the fire or the sun, `rim` what comes from behind. `cam` is where it is looked at from. */
export function stage(name: StageName, scene: THREE.Scene, key: THREE.DirectionalLight, rim: THREE.DirectionalLight, cam: THREE.PerspectiveCamera): void {
  const fire = name === 'fire', [dark, pale] = fire ? ['#292a12', '#46421c'] : name === 'field' ? ['#6d5636', '#9a7d50'] : ['#4c5029', '#77743f'], yaw = Math.atan2(cam.position.x, cam.position.z), turn = new THREE.Group();
  turn.rotation.y = yaw;
  scene.add(turn);
  scene.background = new THREE.Color(fire ? '#05070d' : '#9fb9c9');
  // behind it, always square to the camera
  const back = patch(84, 60, 13, 8, (x, y) => [x, y + 2.2, -4.2], (x, y, r) => {
    if (!fire) return mix('#a9bcc4', '#2f6ca6', (y + 2.1) / 2.6 + 0.35 * (r - 0.5)).multiplyScalar(0.72 + 0.16 * r);
    const glow = Math.exp(-((x + 2.4) ** 2) / 0.7 - ((y + 2.6) ** 2) / 1.5), cold = Math.exp(-((x - 0.7) ** 2) / 0.9 - ((y - 0.8) ** 2) / 1.3);
    return mix('#05070c', '#0d2549', cold).lerp(new THREE.Color('#c0701f'), Math.min(0.9, glow)).multiplyScalar(0.75 + 0.5 * r);
  }, false);
  back.renderOrder = -1;
  turn.add(back);
  // (all but level by a fire that is hardly higher than it: a slope of a few degrees is black there)
  turn.add(patch(110, 110, 9, 9, (x, z, r) => [x, (fire ? 0.003 : 0.014) * (r - 0.5) - 0.012, z], (x, z, r) => {
    const near = fire ? Math.exp(-((x + 1.6) ** 2) / 0.9 - ((z - 0.4) ** 2) / 2) : 0, far = fire ? Math.exp(-Math.max(0, -z) / 1.1) : 1;
    return mix(dark, pale, 0.2 + 0.6 * r).lerp(new THREE.Color('#8a4c14'), 0.8 * near).multiplyScalar(fire ? (0.3 + 2.6 * near) * far : 1);
  }, true));
  const at = (l: THREE.DirectionalLight, x: number, y: number, z: number) => l.position.set(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  if (fire) {
    at(key, -3.7, 0.7, -1.2);
    key.color.set('#ffbe8a');
    key.intensity = 4.6;
    // (the fire itself, near the ground: it is strongest there and falls off upwards)
    const coals = new THREE.PointLight('#ff8f3e', 8, 4.5, 2.2);
    coals.position.set(-1.45, 0.4, 0.2);
    coals.castShadow = true;
    coals.shadow.mapSize.set(2048, 2048);
    coals.shadow.normalBias = 0.01;
    turn.add(coals);
    at(rim, 3.6, 2.4, -0.6);
    rim.color.set('#8ea4cc');
    rim.intensity = 1.8;
    // (what comes back off the ground and out of the dark)
    const sky = new THREE.HemisphereLight('#7f90b0', '#6a5646', 0.8);
    scene.add(sky);
    const fill = new THREE.DirectionalLight('#a4b8dc', 0.75);
    at(fill, 1.5, 2.4, 4);
    scene.add(fill);
    scene.environmentIntensity = 0.05;
  } else {
    at(key, -3.4, 3.8, 1.6);
    key.color.set('#fff0d8');
    key.intensity = 3.1;
    at(rim, 3, 3, -3);
    rim.color.set('#bcd8ff');
    rim.intensity = 0.8;
    scene.add(new THREE.HemisphereLight('#bcd4ea', pale, 0.85));
    scene.environmentIntensity = 0.1;
  }
}
