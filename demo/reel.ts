// Dev tool: clips as strips of moments, all from one figure, so that the whole library can be looked through in minutes.
// A sheet (`sheet.ts`) shows a few pictures as the page draws them; this has no ink and shows how things move.
// scripts/reel.cjs drives it: node scripts/reel.cjs outdir [clips,…|group:Work] [--yaw 30] [--config Scrapper] [--n 12] [--rows 6] [--over CarryBlade,CarryShield] [--prefer sword]
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { cordsOf, CLIP_INFO, ClipName, Flexoid, FlexoidConfig, PRESETS, PropId } from '../src';

interface Reel { clips: ClipName[]; yaw: number[]; config: string | FlexoidConfig; n: number; w: number; h: number; dist: number; y: number; ahead: boolean; over?: ClipName[]; prefer?: PropId[] }

let f: Flexoid | null = null, of = '';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
document.body.append(renderer.domElement);
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#aab3bb');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.75;
const key = new THREE.DirectionalLight('#fff4e2', 2.4);
key.position.set(1.6, 3.4, 2.2);
key.castShadow = true;
key.shadow.mapSize.set(512, 512);
scene.add(key);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshStandardMaterial({ color: '#8f99a3', roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground, new THREE.GridHelper(8, 16, '#6d7780', '#7d8790').translateY(0.002));
const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 40);

(window as any).reel = async (r: Reel) => {
  const key = JSON.stringify(r.config);
  if (key !== of) {
    if (f) scene.remove(f.object);
    f = new Flexoid(typeof r.config === 'string' ? PRESETS[r.config] : r.config, { game: { lod: 1 }, faceResolution: 128 });
    await f.ready;
    f.expression.blinking = f.expression.wandering = false;
    scene.add(f.object);
    of = key;
  }
  const g = f!, rows = r.clips.length * r.yaw.length, W = r.n * r.w, H = rows * r.h, tall = g.rig.params.height / 1.75;
  renderer.setPixelRatio(1);
  renderer.setSize(W, H);
  renderer.setScissorTest(true);
  camera.aspect = r.w / r.h;
  camera.updateProjectionMatrix();
  let row = 0;
  for (const name of r.clips) {
    const info = CLIP_INFO[name], T = info.duration, a = g.play(name, { fade: 0 }), props = g.propsFor(name, { prefer: r.prefer });
    // gestures over it, each with what it was drawn for
    const over = (r.over ?? []).map((n) => ({ a: g.gesture(n, { fade: 0 })!, T: CLIP_INFO[n].duration, props: g.propsFor(n, { prefer: r.prefer }) }));
    for (const yaw of r.yaw) {
      const c = (yaw * Math.PI) / 180, at = new THREE.Vector3(0, r.y * tall, 0);
      camera.position.set(-Math.sin(c), 0.12, Math.cos(c)).multiplyScalar(r.dist * tall).add(at);
      camera.lookAt(at);
      // (a rope goes by what was before: with one in hand the clip is played up to each moment, a loop from a round before)
      const roped = props.some((p) => cordsOf(p.object).length);
      let was = info.loop ? -T : 0;
      if (roped) {
        a.time = 0;
        for (const p of props) g.propAt(p, 0), cordsOf(p.object).forEach((c) => c.settle());
        g.update(0);
      }
      for (let i = 0; i < r.n; i++) {
        const now = info.loop ? (T * i) / r.n : ((T - 1e-3) * i) / (r.n - 1);
        if (roped)
          for (const steps = Math.max(1, Math.round((now - was) * 60)), by = (now - was) / steps; was < now - 1e-6; was += by) {
            a.time = (((was + by) % T) + T) % T;
            a.timeScale = 0;
            for (const p of props) g.propAt(p, a.time);
            g.update(by);
          }
        a.time = now;
        for (const o of over) o.a.time = now % o.T;
        g.mixer.update(0);
        if (!roped) g.update(0);
        for (const p of props) g.propAt(p, a.time);
        for (const o of over) for (const p of o.props) g.propAt(p, o.a.time);
        g.object.updateMatrixWorld(true);
        const box: [number, number, number, number] = [i * r.w, H - (row + 1) * r.h, r.w, r.h];
        renderer.setViewport(...box);
        renderer.setScissor(...box);
        renderer.render(scene, camera);
      }
      const label = document.createElement('div');
      label.className = 'label';
      label.textContent = `${[name, ...(r.over ?? [])].join(' + ')} ${T.toFixed(1)}s${info.loop ? ' loop' : ''}`;
      label.style.top = `${row * r.h + 3}px`;
      document.body.append(label);
      row++;
    }
    for (const p of [...props, ...over.flatMap((o) => o.props)]) (g.holding(p.hand) === p.object && g.release(p.hand), p.object.removeFromParent());
    g.gesture(null, { fade: 0 });
    a.stop();
  }
};
(window as any).unlabel = () => document.querySelectorAll('.label').forEach((l) => l.remove());
(window as any).ready = Flexoid.animations.map((n) => [n, CLIP_INFO[n]?.group]);
