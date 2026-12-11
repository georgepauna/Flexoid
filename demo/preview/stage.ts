// The picture: renderer, light, ink, and a camera that goes round a point.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { InkRenderer } from '../../src';
import type { Input } from './input';

export const SKY = '#aab3bd';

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
  /** CSS pixels at the top and the bottom of the picture that lie under the bar and the strips: the camera aims at the middle of what is left. */
  inset: { top: number; bottom: number; right?: number } = { top: 0, bottom: 0 };
  /** Part of the device's own resolution that is drawn. */
  scale = 1;
  fps = 60;
  ms = 16;
  triangles = 0;
  calls = 0;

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
    new ResizeObserver(() => this.resize()).observe(canvas);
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
  }
  /** The picture's middle moved to the middle of what the insets leave. */
  aim(): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, off = (this.inset.bottom - this.inset.top) / 2, across = (this.inset.right ?? 0) / 2;
    if (off || across) this.camera.setViewOffset(w, h, across, off, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }
  /** How much further off the camera has to be for what filled the whole picture to fill what the insets leave. */
  get room(): number {
    const h = this.canvas.clientHeight || 1;
    return h / Math.max(h * 0.4, h - this.inset.top - this.inset.bottom);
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
    this.key.position.set(at.x + 3.5, 6, at.z + 2.5);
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

  /**
   * A small picture of another scene, inked, as an image: drawn into a corner of the canvas and copied out before
   * the frame proper is drawn over it.
   */
  snapshot(scene: THREE.Scene, camera: THREE.PerspectiveCamera, w: number, h: number, out = 1): string {
    const r = this.renderer, pr = r.getPixelRatio();
    this.ink.setSize(w, h);
    r.setViewport(0, 0, w, h);
    r.setScissor(0, 0, w, h);
    r.setScissorTest(true);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const inked = this.ink.enabled;
    this.ink.enabled = true;
    this.ink.render(scene, camera);
    this.ink.enabled = inked;
    // drawn larger than it is kept: the lines are as wide in pixels at any size, and would fill a small picture
    const cv = document.createElement('canvas');
    cv.width = Math.round(w * out);
    cv.height = Math.round(h * out);
    const g = cv.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(r.domElement, 0, r.domElement.height - Math.round(h * pr), Math.round(w * pr), Math.round(h * pr), 0, 0, cv.width, cv.height);
    r.setScissorTest(false);
    this.resize();
    return cv.toDataURL('image/webp', 0.82);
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
