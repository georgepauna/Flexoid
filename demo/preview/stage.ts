// The picture: renderer, light, ink, and a camera that goes round a point.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { InkRenderer } from '../../src';
import type { Input } from './input';

export const SKY = '#a9d3de';

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly ink: InkRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
  readonly key = new THREE.DirectionalLight(0xfff4e8, 1.15);
  readonly rim = new THREE.DirectionalLight(0xdfe8ff, 0.7);
  /** Where the camera is going: it follows smoothly. Yaw 0 looks at the figure's front, as on a contact sheet. */
  readonly goal = { yaw: 0.45, pitch: 0.14, dist: 5, target: new THREE.Vector3(0, 0.9, 0) };
  readonly now = { yaw: 0.45, pitch: 0.14, dist: 5, target: new THREE.Vector3(0, 0.9, 0) };
  /** A camera that is told where it stands and what it looks at (a shot of a scene), in place of the one that goes round `goal`: set anew each frame it holds. */
  shot: { from: THREE.Vector3; at: THREE.Vector3; fov: number } | null = null;
  minDist = 0.6;
  maxDist = 12;
  /** CSS pixels at the top and the bottom of the picture that lie under the signs and the bar of the clip: the camera aims at the middle of what is left. */
  inset = { top: 0, bottom: 0 };
  /** How big what is looked at is, against a person: the lamp and its shadows go with it. */
  size = 1;
  /** How high the lamp hangs. Over a turntable lower than over a world: a face wants light under the brow, and it is the light the paint was made for (`src/paint.ts`). */
  lamp = 6;
  /** Part of the device's own resolution that is drawn. */
  scale = 1;
  fps = 60;
  ms = 16;
  triangles = 0;
  calls = 0;

  /** The picture is another size than it was. */
  onSize: () => void = () => {};
  private was = '';

  constructor(readonly canvas: HTMLCanvasElement) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.shadowMap.enabled = true;
    r.toneMapping = THREE.NeutralToneMapping;
    r.info.autoReset = false;
    this.ink = new InkRenderer(r);
    this.scene.background = new THREE.Color(SKY);
    this.scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 1.05;
    const key = this.key;
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 24 });
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.01;
    this.scene.add(key, key.target);
    this.rim.position.set(-3, 2.5, -3);
    this.scene.add(this.rim);
    // (a canvas that changes size is empty until it is drawn on: drawn at once, or it blinks while the panel is pulled up)
    new ResizeObserver(() => (this.resize(), this.render(0))).observe(canvas);
    this.resize();
  }

  resize(): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * this.scale);
    this.renderer.setSize(w, h, false);
    this.ink.setSize(w, h);
    this.camera.aspect = w / h;
    this.aim();
    if (this.was !== (this.was = `${w} ${h}`)) this.onSize();
  }
  /** The picture's middle moved to the middle of what the insets leave. */
  aim(): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, off = (this.inset.bottom - this.inset.top) / 2;
    if (off) this.camera.setViewOffset(w, h, 0, off, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }
  /** How far off the camera has to be for something `w` wide and `h` high to fill what the insets leave of the picture. */
  fit(w: number, h: number): number {
    const cw = this.canvas.clientWidth || 1, ch = this.canvas.clientHeight || 1, free = Math.max(ch * 0.4, ch - this.inset.top - this.inset.bottom);
    return Math.max((h * ch) / free, (w * ch) / cw) / 2 / Math.tan((this.camera.fov * Math.PI) / 360);
  }
  /** The lamp, its shadows and how near and far is seen, for something that much bigger or smaller than a person. */
  scaleTo(size: number): void {
    this.size = size;
    const c = this.key.shadow.camera, s = 4 * size;
    Object.assign(c, { left: -s, right: s, top: s, bottom: -s, near: 0.5 * size, far: 24 * size });
    c.updateProjectionMatrix();
    this.key.shadow.normalBias = 0.01 * size;
    this.camera.near = 0.05 * Math.min(1, size);
    this.camera.far = 200 * Math.max(1, size);
    this.aim();
  }

  /** The right stick, the triggers and the fingers move the camera in every view. */
  steer(input: Input, dt: number): void {
    const g = this.goal;
    g.yaw -= input.rx * 2.4 * dt + input.dragX * 0.006;
    g.pitch += input.ry * 1.5 * dt + input.dragY * 0.005;
    g.dist *= Math.exp((input.lt - input.rt) * 1.6 * dt) / input.pinch;
    this.clamp();
  }

  clamp(): void {
    const g = this.goal;
    g.pitch = THREE.MathUtils.clamp(g.pitch, -0.12, 1.45);
    g.dist = THREE.MathUtils.clamp(g.dist, this.minDist, this.maxDist);
  }

  /** `snap`: there at once, for a change of view. */
  place(yaw: number, pitch: number, dist: number, target: THREE.Vector3, snap = false): void {
    Object.assign(this.goal, { yaw, pitch, dist });
    this.goal.target.copy(target);
    this.clamp();
    if (snap) {
      Object.assign(this.now, { yaw: this.goal.yaw, pitch: this.goal.pitch, dist: this.goal.dist });
      this.now.target.copy(target);
    }
  }

  render(dt: number): void {
    const n = this.now, g = this.goal, k = 1 - Math.exp(-dt * 14);
    n.yaw += (g.yaw - n.yaw) * k;
    n.pitch += (g.pitch - n.pitch) * k;
    n.dist += (g.dist - n.dist) * k;
    n.target.lerp(g.target, k);
    const c = Math.cos(n.pitch), shot = this.shot, at = shot ? shot.at : n.target, fov = shot ? shot.fov : 30;
    if (shot) this.camera.position.copy(shot.from);
    else this.camera.position.set(n.target.x + Math.sin(n.yaw) * c * n.dist, n.target.y + Math.sin(n.pitch) * n.dist, n.target.z + Math.cos(n.yaw) * c * n.dist);
    this.camera.lookAt(at);
    if (this.camera.fov !== fov) (this.camera.fov = fov), this.camera.updateProjectionMatrix();
    // the lamp goes with what is looked at, so the shadow map stays on it
    const s = this.size;
    this.key.position.set(at.x + 3.5 * s, this.lamp * s, at.z + 2.5 * s);
    this.key.target.position.set(at.x, 0, at.z);
    this.renderer.info.reset();
    this.ink.render(this.scene, this.camera);
    this.triangles = this.renderer.info.render.triangles;
    this.calls = this.renderer.info.render.calls;
    if (dt > 0) {
      this.ms += (dt * 1000 - this.ms) * 0.06;
      this.fps = 1000 / this.ms;
    }
  }

  /** Where a point of the scene is on the glass, in CSS pixels; null behind the camera. */
  project(p: THREE.Vector3): { x: number; y: number } | null {
    const v = p.clone().project(this.camera);
    if (v.z > 1) return null;
    return { x: ((v.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - v.y) / 2) * this.canvas.clientHeight };
  }
}

/** A canvas drawn once, as a texture in the colours it was drawn in. */
export function drawn(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** What a figure is turned on, a metre and a bit from its middle to its rim, marked every five degrees and where its front is. */
export function turntable(): THREE.Mesh {
  const map = drawn(512, 512, (g) => {
    g.fillStyle = '#f7f5ea';
    g.fillRect(0, 0, 512, 512);
    g.translate(256, 256);
    g.strokeStyle = '#16181b';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(0, 0, 251, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 72; i++) {
      g.lineWidth = i % 6 ? 1.5 : 4;
      g.beginPath();
      g.moveTo(0, i % 6 ? 236 : 222);
      g.lineTo(0, 250);
      g.stroke();
      g.rotate(Math.PI / 36);
    }
    g.fillStyle = '#ffd21f';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-18, 190);
    g.lineTo(18, 190);
    g.lineTo(0, 224);
    g.closePath();
    g.fill();
    g.stroke();
  });
  const m = new THREE.Mesh(new THREE.CircleGeometry(1.05, 72), new THREE.MeshStandardMaterial({ roughness: 1, map }));
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  m.userData.noInk = true;
  return m;
}

/** A floor of metre squares, every fifth line heavier: something to judge a stride against. */
export function gridFloor(size: number, color = '#6f7985', line = '#59636f'): THREE.Mesh {
  const tex = drawn(640, 640, (g) => {
    g.fillStyle = color;
    g.fillRect(0, 0, 640, 640);
    g.strokeStyle = line;
    for (let i = 0; i <= 5; i++) {
      g.lineWidth = i % 5 ? 2 : 6;
      g.beginPath();
      g.moveTo(i * 128, 0);
      g.lineTo(i * 128, 640);
      g.moveTo(0, i * 128);
      g.lineTo(640, i * 128);
      g.stroke();
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(size / 5, size / 5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.userData.noInk = true;
  return floor;
}

/** Words lying on the floor at a place, read from the -Z side looking towards +Z: the way the world is first seen. */
export function floorLabel(text: string, x = 0, z = 0, size = 0.5, color = '#252b31'): THREE.Mesh {
  const tex = drawn(512, 96, (g) => {
    g.font = '700 64px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(text.toUpperCase(), 256, 50, 500);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size * 5.33, size), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.set(-Math.PI / 2, 0, Math.PI);
  m.position.set(x, 0.006, z);
  m.userData.noInk = true;
  return m;
}
