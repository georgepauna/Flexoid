import {
  Camera,
  Color,
  DepthTexture,
  DoubleSide,
  HalfFloatType,
  Material,
  Mesh,
  NearestFilter,
  NoBlending,
  Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  UnsignedIntType,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

export interface InkOptions {
  /** Line colour. */
  color?: string;
  /** Width of the lines inside the figure, in CSS pixels. */
  thickness?: number;
  /** How much heavier the outer silhouette is drawn. */
  silhouette?: number;
  /** 0 = lines only where materials meet … 1 = also along every crease. */
  creases?: number;
  /** Lines drawn into the hollows of a surface (between muscles, in folds of cloth): 0 = none … 1 = heavy. */
  valleys?: number;
}

/**
 * A vertex attribute that splits one mesh into surfaces: a number from 0 to 125 per vertex, the same
 * on every corner of a triangle, plus 128 where hollows are not to be drawn. A game build carries it,
 * so the lines between its pieces are drawn although it is one mesh.
 */
export const INK_ID = 'inkId';
/** The same attribute as three's glTF loader names it in a file that was exported with it. */
const INK_ID_LOADED = '_inkid';
const inkIds = (o: Mesh) => (o.geometry.getAttribute(INK_ID) ? INK_ID : o.geometry.getAttribute(INK_ID_LOADED) ? INK_ID_LOADED : null);

const INK_VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
varying vec3 vN;
#ifdef INK_IDS
attribute float INK_IDS;
varying float vId;
#endif
void main() {
#ifdef INK_IDS
  vId = INK_IDS;
#endif
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vN = normalize(transformedNormal);
}`;

const INK_FRAG = /* glsl */ `
uniform float uId;
varying vec3 vN;
#ifdef INK_IDS
varying float vId;
#endif
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  float id = uId;
#ifdef INK_IDS
  // uId is the first of the mesh's own run of ids
  float own = floor(vId + 0.5);
  float painted = step(127.5, own);
  id = (mod(uId * 255.0 - 1.0 + own - 128.0 * painted, 126.0) + 1.0 + 128.0 * painted) / 255.0;
#endif
  gl_FragColor = uId > 0.0 ? vec4(n * 0.5 + 0.5, id) : vec4(0.0);
}`;

const POST_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const POST_FRAG = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tInk;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform float uNear;
uniform float uFar;
uniform float uThick;
uniform float uSil;
uniform float uCrease;
uniform float uValley;
uniform float uProj;
uniform vec3 uInk;
varying vec2 vUv;

// alpha holds the surface id (1..127), plus 128 where hollows are not to be drawn
float sid(float a) {
  float v = a * 255.0;
  return v - 128.0 * step(127.5, v);
}

float lin(float d) {
  float z = d * 2.0 - 1.0;
  return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
}

void main() {
  vec4 col = texture2D(tColor, vUv);
  vec4 i0 = texture2D(tInk, vUv);
  float z0 = lin(texture2D(tDepth, vUv).x);
  vec3 n0 = i0.rgb * 2.0 - 1.0;
  float inner = 0.0;
  float outer = 0.0;
  for (int k = 0; k < 8; k++) {
    float a = float(k) * 0.7853982;
    vec2 dir = vec2(cos(a), sin(a));
    vec2 uv = vUv + dir * uTexel * uThick;
    vec4 s = texture2D(tInk, uv);
    float z = lin(texture2D(tDepth, uv).x);
    float any = step(0.002, max(s.a, i0.a));
    float both = step(0.002, min(s.a, i0.a));
    // where two materials meet
    float e = step(0.5, abs(sid(s.a) - sid(i0.a)));
    // a step in depth: one thing in front of another; grazing surfaces are given slack
    float slack = 1.0 + 6.0 * (1.0 - abs(n0.z));
    e = max(e, any * smoothstep(0.012, 0.03, abs(z - z0) / (min(z, z0) * slack)));
    // creases
    vec3 n1 = s.rgb * 2.0 - 1.0;
    e = max(e, both * uCrease * smoothstep(0.55, 1.0, 1.0 - dot(n0, n1)));
    inner += e;
    // the outer silhouette is heavier: look further out for the edge of the figure
    vec4 so = texture2D(tInk, vUv + dir * uTexel * uThick * uSil);
    outer += step(0.002, abs(step(0.002, so.a) - step(0.002, i0.a)));
  }
  // a pixel that only just touches an edge gets a lighter stroke: cheap anti-aliasing
  float edge = smoothstep(0.4, 3.2, max(inner, outer));
  // hollows: where the surface normals lean towards each other over about a centimetre
  if (uValley > 0.0 && i0.a > 0.002 && i0.a < 0.499) {
    float rad = clamp(0.0075 * uProj / z0, 1.5, 16.0);
    float div = 0.0;
    float n = 0.0;
    for (int k = 0; k < 8; k++) {
      float a = float(k) * 0.7853982 + 0.3927;
      vec2 dir = vec2(cos(a), sin(a));
      vec2 uv = vUv + dir * uTexel * rad;
      vec4 s = texture2D(tInk, uv);
      float z = lin(texture2D(tDepth, uv).x);
      float same = step(abs(sid(s.a) - sid(i0.a)), 0.5) * (1.0 - smoothstep(0.006, 0.015, abs(z - z0) / z0));
      div += dot(s.rg * 2.0 - 1.0, dir) * same;
      n += same;
    }
    float v = step(5.5, n) * smoothstep(0.12, 0.2, -div / max(n, 1.0));
    edge = max(edge, uValley * v);
  }
  vec3 rgb = mix(col.rgb, uInk, edge);
  gl_FragColor = vec4(rgb, max(col.a, edge));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * Draws a scene with comic-book ink lines: a heavy outline round every figure
 * and finer lines wherever two materials meet or one surface passes in front
 * of another. It is a screen-space effect, so it works on any mesh without
 * extra geometry and costs one extra pass.
 *
 *   const ink = new InkRenderer(renderer);
 *   ink.setSize(width, height);
 *   // each frame, instead of renderer.render(scene, camera):
 *   ink.render(scene, camera);
 *
 * Give an object `userData.noInk = true` to keep it free of lines (floors,
 * backdrops), give meshes the same `userData.ink` string to treat them as
 * one surface with no line between them, and set `userData.inkValleys = false`
 * on a mesh whose lines are already drawn in its texture (a Flexoid's face).
 */
export class InkRenderer {
  enabled = true;
  private color: WebGLRenderTarget;
  private ink: WebGLRenderTarget;
  private post: ShaderMaterial;
  private quad: Mesh;
  private quadScene = new Scene();
  private quadCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mats = new WeakMap<Object3D, ShaderMaterial>();
  private counts = new WeakMap<object, number>();
  private size = new Vector2(1, 1);
  private thickness: number;

  constructor(
    private renderer: WebGLRenderer,
    options: InkOptions = {},
  ) {
    this.thickness = options.thickness ?? 1.1;
    this.color = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
    this.ink = new WebGLRenderTarget(1, 1, { minFilter: NearestFilter, magFilter: NearestFilter });
    this.ink.depthTexture = new DepthTexture(1, 1, UnsignedIntType);
    this.post = new ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: this.color.texture },
        tInk: { value: this.ink.texture },
        tDepth: { value: this.ink.depthTexture },
        uTexel: { value: new Vector2(1, 1) },
        uNear: { value: 0.1 },
        uFar: { value: 100 },
        uThick: { value: 1 },
        uSil: { value: options.silhouette ?? 2 },
        uCrease: { value: options.creases ?? 0.6 },
        uValley: { value: options.valleys ?? 0.85 },
        uProj: { value: 1000 },
        uInk: { value: new Color(options.color ?? '#140f0c') },
      },
    });
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.post);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  /** Size in CSS pixels; the renderer's pixel ratio is applied on top. */
  setSize(width: number, height: number): void {
    const pr = this.renderer.getPixelRatio();
    const w = Math.max(1, Math.round(width * pr));
    const h = Math.max(1, Math.round(height * pr));
    this.size.set(w, h);
    this.color.setSize(w, h);
    this.ink.setSize(w, h);
    this.post.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.post.uniforms.uThick.value = this.thickness * pr;
  }

  /** How many surfaces a mesh is split into by its `INK_ID` attribute (1 without one). */
  private surfaces(o: Mesh): number {
    const name = inkIds(o);
    if (!name) return 1;
    const a = o.geometry.getAttribute(name);
    let n = this.counts.get(a);
    if (!n) {
      n = 1;
      for (let i = 0; i < a.count; i++) n = Math.max(n, (a.getX(i) & 127) + 1);
      this.counts.set(a, n);
    }
    return n;
  }

  private inkMaterial(o: Mesh, id: number): ShaderMaterial {
    let m = this.mats.get(o);
    // the shader reads the attribute under the name the geometry has it
    const split = inkIds(o);
    if (!m || (m.defines.INK_IDS ?? null) !== split) {
      m?.dispose();
      m = new ShaderMaterial({ vertexShader: INK_VERT, fragmentShader: INK_FRAG, uniforms: { uId: { value: 0 } }, blending: NoBlending, defines: split ? { INK_IDS: split } : {} });
      this.mats.set(o, m);
    }
    const src = o.material as Material;
    m.side = src.side ?? DoubleSide;
    m.uniforms.uId.value = id / 255;
    return m;
  }

  render(scene: Scene, camera: Camera): void {
    const r = this.renderer;
    if (!this.enabled) {
      r.setRenderTarget(null);
      r.render(scene, camera);
      return;
    }
    // 1. the picture itself
    r.setRenderTarget(this.color);
    r.render(scene, camera);

    // 2. normals and a surface id per mesh
    const swapped: [Mesh, Material | Material[]][] = [];
    const ids = new Map<string, number>();
    let next = 0;
    scene.traverseVisible((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      let id = 0;
      if (!mesh.userData.noInk) {
        const key = (mesh.userData.ink as string | undefined) ?? mesh.uuid;
        id = ids.get(key) ?? 0;
        if (!id) {
          ids.set(key, (id = (next % 126) + 1));
          // a mesh split into surfaces takes a run of ids
          next += this.surfaces(mesh);
        }
        if (mesh.userData.inkValleys === false) id += 128;
      }
      swapped.push([mesh, mesh.material]);
      mesh.material = this.inkMaterial(mesh, id);
    });
    const bg = scene.background;
    scene.background = null;
    const clearColor = r.getClearColor(new Color());
    const clearAlpha = r.getClearAlpha();
    const shadows = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(this.ink);
    r.render(scene, camera);
    r.setClearColor(clearColor, clearAlpha);
    r.shadowMap.autoUpdate = shadows;
    scene.background = bg;
    for (const [mesh, mat] of swapped) mesh.material = mat;

    // 3. ink the picture
    const cam = camera as PerspectiveCamera;
    this.post.uniforms.uNear.value = cam.near;
    this.post.uniforms.uFar.value = cam.far;
    // pixels per metre at one metre from the camera
    this.post.uniforms.uProj.value = cam.isPerspectiveCamera ? this.size.y / (2 * Math.tan((cam.fov * Math.PI) / 360)) : this.size.y;
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCam);
  }

  dispose(): void {
    this.color.dispose();
    this.ink.dispose();
    this.post.dispose();
    this.quad.geometry.dispose();
  }
}
