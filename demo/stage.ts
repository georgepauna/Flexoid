import * as THREE from 'three';

/**
 * Two places for the faceted look to stand in, of the same big triangles: `fire`, at night, with the light of a fire low
 * on the figure's right and cold light from behind on its left; and `field`, by day. For looking at the look only.
 */
export type StageName = 'fire' | 'field';
const rnd = (n: number) => ((s) => s - Math.floor(s))(Math.sin(n * 127.1 + 11.3) * 43758.5453);

/** A sheet of uneven triangles, `at` giving each corner's place and `hue` each triangle's colour from its middle. */
function patch(nx: number, ny: number, w: number, h: number, at: (x: number, y: number, r: number) => [number, number, number], hue: (x: number, y: number, r: number) => THREE.Color, lit: boolean): THREE.Mesh {
  const pos: number[] = [], col: number[] = [], P = (i: number, j: number): [number, number] => {
    const k = i * 131 + j * 17, edge = i === 0 || j === 0 || i === nx || j === ny ? 0 : 0.72;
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
  const m = new THREE.Mesh(g, lit ? new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, side: THREE.DoubleSide }) : new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, depthWrite: false }));
  m.receiveShadow = lit;
  m.userData.noInk = true;
  return m;
}
const mix = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), Math.min(1, Math.max(0, t)));

/** Dress a scene as a place, its lamps too: `key` is the fire or the sun, `rim` what comes from behind. `cam` is where it is looked at from. */
export function stage(name: StageName, scene: THREE.Scene, key: THREE.DirectionalLight, rim: THREE.DirectionalLight, cam: THREE.PerspectiveCamera): void {
  const fire = name === 'fire', yaw = Math.atan2(cam.position.x, cam.position.z), turn = new THREE.Group();
  turn.rotation.y = yaw;
  scene.add(turn);
  scene.background = new THREE.Color(fire ? '#05070d' : '#9fb9c9');
  // behind it, always square to the camera
  const back = patch(26, 18, 13, 8, (x, y) => [x, y + 2.2, -4.2], (x, y, r) => {
    const k = 0.86 + 0.28 * r;
    if (!fire) return mix('#d9dfd8', '#5d93bd', (y + 2.2) / 5 + 0.25 * (r - 0.5)).multiplyScalar(k);
    const glow = Math.exp(-((x + 2.6) ** 2) / 1.3 - ((y + 1.9) ** 2) / 2.2), cold = Math.exp(-((x - 1.1) ** 2) / 1.6 - ((y - 0.2) ** 2) / 3);
    return mix('#04060b', '#0b1c38', cold * 1.1).lerp(new THREE.Color('#b0560f'), Math.min(0.85, glow)).multiplyScalar(k);
  }, false);
  back.renderOrder = -1;
  turn.add(back);
  turn.add(patch(44, 44, 9, 9, (x, z, r) => [x, 0.02 * (r - 0.5) - 0.012, z], (_x, _z, r) => mix(fire ? '#3a2c22' : '#a08a5e', fire ? '#4d3a2a' : '#c2ab7a', r), true));
  const at = (l: THREE.DirectionalLight, x: number, y: number, z: number) => l.position.set(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  if (fire) {
    at(key, -3.6, 1.5, 1.15);
    key.color.set('#ffb277');
    key.intensity = 3.6;
    at(rim, 3.2, 2.6, -1.6);
    rim.color.set('#7ea6f2');
    rim.intensity = 2.4;
    // (what comes back off the ground and out of the dark)
    const sky = new THREE.HemisphereLight('#7f93b4', '#6e5340', 0.75);
    scene.add(sky);
    const fill = new THREE.DirectionalLight('#c3cfe6', 1.05);
    at(fill, 1.1, 2.4, 4);
    scene.add(fill);
    scene.environmentIntensity = 0.05;
  } else {
    at(key, -2.6, 4.4, 2.6);
    key.color.set('#fff0d8');
    key.intensity = 3.1;
    at(rim, 3, 3, -3);
    rim.color.set('#bcd8ff');
    rim.intensity = 0.8;
    scene.add(new THREE.HemisphereLight('#bcd4ea', '#a08c62', 1.15));
    scene.environmentIntensity = 0.18;
  }
}
