import {
  Camera,
  Color,
  DepthTexture,
  DoubleSide,
  Frustum,
  HalfFloatType,
  IUniform,
  InstancedMesh,
  Material,
  Matrix3,
  Matrix4,
  Mesh,
  NearestFilter,
  NoBlending,
  Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SkinnedMesh,
  Sphere,
  Texture,
  UnsignedIntType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { FigureSphere } from './cull';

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
  /** How many samples a pixel of the picture has: 4 smooths its edges, 0 is for a weak card. The lines have a smoothing of their own. */
  samples?: number;
  /**
   * Lines that get lighter with distance: as drawn up to `from` metres from the camera, and `least` of that (0 to 1)
   * from `to` metres on. Left out or null, a line is as black at any distance, and a crowd far off is more line than colour.
   */
  fade?: { from: number; to: number; least: number } | null;
  /**
   * Called in every frame when the picture is drawn and the lines are not laid on it yet: a place to make a glow of
   * it, or to draw over it. `picture` is what the scene was drawn into: linear, half floats, not tone mapped. A
   * texture that is returned takes its place under the lines. The render target need not be put back.
   */
  onPicture?: ((picture: WebGLRenderTarget, renderer: WebGLRenderer) => Texture | void) | null;
  /** A finish of one's own in the last pass. */
  finish?: InkFinish | null;
}
/**
 * GLSL that is run on every pixel between the ink and the tone mapping. `code` changes `vec3 rgb`, the picture with
 * its lines on, linear; it may read `vUv` (0 to 1 over the screen), `edge` (how much of a line is here, 0 to 1) and
 * `col` (the picture without lines). And how far off everything is: `lin(texture2D(tDepth, uv).x)` is metres ahead of a
 * perspective camera, of what is solid there (what the lines are drawn by: nothing see-through is in `tDepth`), and
 * the camera's `far` where nothing is. A line lies half on what is behind it: for how far off a line is, take the
 * nearest of the places round it. `pars` goes before `main`: uniforms and functions. Nothing it uses may be
 * called as something of the pass is (`uTexel`, `tColor`, `way`, …): a prefix of one's own sees to that.
 */
export interface InkFinish {
  code: string;
  pars?: string;
  uniforms?: Record<string, IUniform>;
}
/** What a material does to its mesh in its own shader (`onBeforeCompile`), for the ink pass to do as well: see `InkRenderer.bend`. */
export interface InkBend {
  /** GLSL that changes `vec3 transformed`, where `#include <begin_vertex>` has set it: before the bones. */
  code?: string;
  /**
   * GLSL for every pixel of the mesh that may `discard` it: what is not there has no lines and hides none. It may read
   * `inkWorld`, where the pixel is in the world, and `gl_FragCoord`, which is the same pixel as in the picture.
   */
  cut?: string;
  /** What goes before `main`: uniforms, functions, varyings. In both stages, where there is a `cut`. */
  pars?: string;
  /** The same for the stage of the `cut` alone, `pars` being for the vertices then: where the two differ (an `attribute` is for vertices only). */
  cutPars?: string;
  uniforms?: Record<string, IUniform>;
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
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
varying vec3 vN;
// a bone near which hollows are not to be drawn (-1: none), it and the one after it, and how much of a place is theirs
uniform float uQuiet;
varying float vQuiet;
#ifdef USE_CUT
uniform mat3 uMapMatrix;
varying vec2 vCut;
#endif
#ifdef INK_IDS
attribute float INK_IDS;
varying float vId;
#endif
#ifdef INK_WORLD
varying vec3 inkWorld;
#endif
//PARS
void main() {
  #ifdef USE_CUT
  vCut = (uMapMatrix * vec3(uv, 1.0)).xy;
  #endif
  vQuiet = 0.0;
#ifdef USE_SKINNING
  if (uQuiet >= 0.0) vQuiet = dot(skinWeight, vec4(lessThan(abs(skinIndex - uQuiet - 0.5), vec4(0.9))));
#endif
  #include <morphinstance_vertex>
#ifdef INK_IDS
  vId = INK_IDS;
#endif
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  //BEND
  #include <skinning_vertex>
  #include <project_vertex>
  vN = normalize(transformedNormal);
#ifdef INK_WORLD
  vec4 inkAt = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  inkAt = instanceMatrix * inkAt;
  #endif
  inkWorld = (modelMatrix * inkAt).xyz;
#endif
}`;

const INK_FRAG = /* glsl */ `
uniform float uId;
varying float vQuiet;
varying vec3 vN;
#ifdef USE_CUT
uniform sampler2D uMap;
uniform float uCut;
varying vec2 vCut;
#endif
#ifdef INK_IDS
varying float vId;
#endif
#ifdef INK_WORLD
varying vec3 inkWorld;
#endif
//PARS
void main() {
  #ifdef USE_CUT
  if (texture2D(uMap, vCut).a < uCut) discard;
  #endif
  //CUT
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  float id = uId;
#ifdef INK_IDS
  // uId is the first of the mesh's own run of ids
  float own = floor(vId + 0.5);
  float painted = step(127.5, own);
  id = (mod(uId * 255.0 - 1.0 + own - 128.0 * painted, 126.0) + 1.0 + 128.0 * painted) / 255.0;
#endif
  if (id < 0.5) id += step(0.08, vQuiet) * 128.0 / 255.0;
  // (128 alone: what nothing has a line against)
  if (abs(uId * 255.0 - 128.0) < 0.5) id = uId;
  gl_FragColor = uId > 0.0 ? vec4(n * 0.5 + 0.5, id) : vec4(0.0);
}`;

/** What the materials of the pass for lines have of their own. */
const ownUniforms = () => ({ uId: { value: 0 }, uQuiet: { value: -1 }, uMap: { value: null as Texture | null }, uCut: { value: 0 }, uMapMatrix: { value: new Matrix3() } });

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
uniform vec4 uWhere;
uniform vec3 uFade;
varying vec2 vUv;
//PARS

// alpha holds the surface id (1..127), plus 128 where hollows are not to be drawn
float sid(float a) {
  float v = a * 255.0;
  return v - 128.0 * step(127.5, v);
}
// 128 alone is no surface: a thing that has no lines and gives nothing else one
bool bare(float a) {
  return abs(a * 255.0 - 128.0) < 0.5;
}

float lin(float d) {
  float z = d * 2.0 - 1.0;
  return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
}

// the way to the k-th of eight neighbours, and for hollows the way half a step on from it
vec2 way(int k) {
  float a = 0.70710678;
  return k == 0 ? vec2(1.0, 0.0) : k == 1 ? vec2(a, a) : k == 2 ? vec2(0.0, 1.0) : k == 3 ? vec2(-a, a) : k == 4 ? vec2(-1.0, 0.0) : k == 5 ? vec2(-a, -a) : k == 6 ? vec2(0.0, -1.0) : vec2(a, -a);
}
vec2 between(int k) {
  return k == 0 ? vec2(0.92386, 0.38272) : k == 1 ? vec2(0.38265, 0.92389) : k == 2 ? vec2(-0.38272, 0.92386) : vec2(-0.92389, 0.38265);
}

float stroke(vec4 i0) {
  float z0 = lin(texture2D(tDepth, vUv).x);
  vec3 n0 = i0.rgb * 2.0 - 1.0;
  float inner = 0.0;
  float outer = 0.0;
#ifdef FADE
  float near = i0.a > 0.002 ? z0 : 1e9;
#endif
  for (int k = 0; k < 8; k++) {
    vec2 dir = way(k);
    vec2 uv = vUv + dir * uTexel * uThick;
    vec4 s = texture2D(tInk, uv);
    // (between two places with nothing on them there is no line)
    if (max(s.a, i0.a) >= 0.002 && !bare(s.a)) {
      // where two materials meet
      float e = step(0.5, abs(sid(s.a) - sid(i0.a)));
      // and else a step in depth: one thing in front of another; grazing surfaces are given slack
      if (e < 0.5) {
        float z = lin(texture2D(tDepth, uv).x);
        float slack = 1.0 + 6.0 * (1.0 - abs(n0.z));
        e = smoothstep(0.012, 0.03, abs(z - z0) / (min(z, z0) * slack));
        // creases
        vec3 n1 = s.rgb * 2.0 - 1.0;
        e = max(e, step(0.002, min(s.a, i0.a)) * uCrease * smoothstep(0.55, 1.0, 1.0 - dot(n0, n1)));
      }
      inner += e;
    }
    // the outer silhouette is heavier: look further out for the edge of the figure
    vec4 so = texture2D(tInk, vUv + dir * uTexel * uThick * uSil);
    if (!bare(so.a)) outer += step(0.002, abs(step(0.002, so.a) - step(0.002, i0.a)));
#ifdef FADE
    // (the line round a figure lies half on what is behind it: it is as far off as the figure)
    if (s.a > 0.002) near = min(near, lin(texture2D(tDepth, uv).x));
    if (so.a > 0.002) near = min(near, lin(texture2D(tDepth, vUv + dir * uTexel * uThick * uSil).x));
#endif
  }
  // a pixel that only just touches an edge gets a lighter stroke: cheap anti-aliasing
  float edge = smoothstep(0.4, 3.2, max(inner, outer));
  // hollows: where the surface normals lean towards each other over about a centimetre
  if (uValley > 0.0 && i0.a > 0.002 && i0.a < 0.499) {
    // (no wider than a pen is: from close by a hollow is a line still, not a band)
    float rad = clamp(0.0075 * uProj / z0, 1.5, 7.0);
    float div = 0.0;
    float n = 0.0;
    // (both ends of a diameter or neither: half a ring, beside an edge, leans inwards on anything round,
    // and from close by that is a brown stripe along every outline)
    for (int k = 0; k < 4; k++) {
      vec2 dir = between(k);
      vec2 off = dir * uTexel * rad;
      vec4 s = texture2D(tInk, vUv + off);
      vec4 t = texture2D(tInk, vUv - off);
      float zs = lin(texture2D(tDepth, vUv + off).x);
      float zt = lin(texture2D(tDepth, vUv - off).x);
      float same = step(abs(sid(s.a) - sid(i0.a)), 0.5) * (1.0 - smoothstep(0.006, 0.015, abs(zs - z0) / z0))
        * step(abs(sid(t.a) - sid(i0.a)), 0.5) * (1.0 - smoothstep(0.006, 0.015, abs(zt - z0) / z0));
      div += dot(s.rg - t.rg, dir) * 2.0 * same;
      n += 2.0 * same;
    }
    float v = step(5.5, n) * smoothstep(0.12, 0.2, -div / max(n, 1.0));
    edge = max(edge, uValley * v);
  }
#ifdef FADE
  edge *= mix(1.0, uFade.z, smoothstep(uFade.x, max(uFade.y, uFade.x + 1e-3), near));
#endif
  return edge;
}

void main() {
  vec4 col = texture2D(tColor, vUv);
  // (outside the part of the screen that inked things are in there is nothing to look for)
  bool among = all(greaterThanEqual(vUv, uWhere.xy)) && all(lessThanEqual(vUv, uWhere.zw));
  // (asked here, not by a \`return\` in \`stroke\`: after one, Direct3D takes the loops that follow to run a different
  // number of times from pixel to pixel, and warns of the textures looked up in them)
  vec4 ink0 = texture2D(tInk, vUv);
  float edge = among && !bare(ink0.a) ? stroke(ink0) : 0.0;
  vec3 rgb = mix(col.rgb, uInk, edge);
  //FINISH
  gl_FragColor = vec4(rgb, max(col.a, edge));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** What the ink pass makes of an object. 'ink': it gets lines. 'mask': it gets none, and hides the lines of what is behind it. 'clear': a mask that what is behind it has no outline round either. 'skip': it is not there. */
export type InkRole = 'ink' | 'mask' | 'clear' | 'skip';

/** Drawn blended, or without writing depth: a beam, a glow, glass, a blob shadow, a decal. */
const sheer = (m: Material | Material[]): boolean => (Array.isArray(m) ? m.every(sheer) : m.transparent || !m.depthWrite);

/**
 * What the ink pass makes of one object, left to itself. `noInk` is what the object or the nearest thing above it
 * says in `userData.noInk` (`inkRoles` works that out for a whole scene).
 *
 * - Anything that is not a mesh (a sprite, points, a line) is skipped.
 * - A mesh drawn see-through (`transparent`, or `depthWrite` off) is skipped, unless it is skinned (a figure's
 *   lens keeps its rim) or asks for ink itself with `userData.noInk = false` or a `userData.ink` name.
 * - A solid mesh under `noInk` is a mask: no lines on it, none through it. What it stands before is outlined where it
 *   covers it, as against any backdrop; with `noInk: 'clear'` it is not, which is for what is small and solid (sparks,
 *   confetti, a shell): the outline round each would hide it.
 * - Every other mesh is inked.
 */
export function inkRole(o: Object3D, noInk: boolean | 'clear' = o.userData.noInk === 'clear' ? 'clear' : !!o.userData.noInk): InkRole {
  const mesh = o as Mesh;
  if (!mesh.isMesh) return 'skip';
  const asked = o.userData.noInk === false || typeof o.userData.ink === 'string';
  if (sheer(mesh.material) && (noInk || !(asked || (o as SkinnedMesh).isSkinnedMesh))) return 'skip';
  return noInk === 'clear' ? 'clear' : noInk ? 'mask' : 'ink';
}

/** The role of everything in a scene that is drawn and visible. `userData.noInk` on an object covers all that is under it, until one of them says `false`. */
export function inkRoles(root: Object3D, into = new Map<Object3D, InkRole>()): Map<Object3D, InkRole> {
  const walk = (o: Object3D, noInk: boolean | 'clear') => {
    if (!o.visible) return;
    if (o.userData.noInk !== undefined) noInk = o.userData.noInk === 'clear' ? 'clear' : !!o.userData.noInk;
    if ((o as Mesh).material) into.set(o, inkRole(o, noInk));
    for (const child of o.children) walk(child, noInk);
  };
  walk(root, false);
  return into;
}

const _frustum = new Frustum(), _view = new Matrix4(), _sphere = new Sphere(), _on = new Vector4();
/** Let `where` (with `_frustum` set to what the camera sees), a rectangle of the screen (0 to 1 each way), take in what a mesh may cover of it. */
function spread(where: Vector4, mesh: Mesh, camera: Camera): void {
  if (where.x <= 0 && where.y <= 0 && where.z >= 1 && where.w >= 1) return;
  // (one that is never left out may be anywhere, and so may one moved by bones whose sphere does not move with them)
  if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
  const own = (mesh as SkinnedMesh).isSkinnedMesh || (mesh as unknown as InstancedMesh).isInstancedMesh ? (mesh as SkinnedMesh).boundingSphere : mesh.geometry.boundingSphere;
  if (!mesh.frustumCulled || !own || !isFinite(own.radius) || ((mesh as SkinnedMesh).isSkinnedMesh && !(own instanceof FigureSphere))) return void where.set(0, 0, 1, 1);
  _sphere.copy(own).applyMatrix4(mesh.matrixWorld);
  if (!_frustum.intersectsSphere(_sphere)) return;
  const { center, radius } = _sphere.applyMatrix4(camera.matrixWorldInverse);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let k = 0; k < 8; k++) {
    const c = _on.set(center.x + (k & 1 ? radius : -radius), center.y + (k & 2 ? radius : -radius), center.z + (k & 4 ? radius : -radius), 1).applyMatrix4(camera.projectionMatrix);
    // (beside the camera or behind it)
    if (c.w <= 1e-4) return void where.set(0, 0, 1, 1);
    const x = (c.x / c.w) * 0.5 + 0.5, y = (c.y / c.w) * 0.5 + 0.5;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  where.set(Math.min(where.x, x0), Math.min(where.y, y0), Math.max(where.z, x1), Math.max(where.w, y1));
}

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
 * Solid meshes get lines; see-through ones (beams, glass, blob shadows, decals) and sprites, points and lines get
 * none and hide none (`inkRole` has the rule). Give an object `userData.noInk = true` to keep it and all that is
 * under it free of lines (floors, backdrops, a whole level), give meshes the same `userData.ink` string to treat
 * them as one surface with no line between them, and set `userData.inkValleys = false` on a mesh whose lines are
 * already drawn in its texture (a Flexoid's face). A mesh cut out by its texture (`alphaTest` and a `map`) is
 * outlined along the cut.
 *
 * Every option can be changed while it runs (`ink.set({ samples: 0 })`). For a finish of one's own (a glow, a grade,
 * darker corners) there are `onPicture` and `finish`; for meshes that a shader bends or cuts away, `bend`.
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
  private roles = new Map<Object3D, InkRole>();
  private counts = new WeakMap<object, number>();
  private size = new Vector2(1, 1);
  private options: Required<InkOptions>;
  private bends = new WeakMap<Material, InkBend>();
  private benders = new WeakMap<ShaderMaterial, InkBend>();
  private clear = new Color();
  private swapped: [Mesh, Material | Material[]][] = [];
  private hidden = new Map<Material, boolean>();
  private ids = new Map<string, number>();

  constructor(
    private renderer: WebGLRenderer,
    options: InkOptions = {},
  ) {
    const o = (this.options = { color: '#140f0c', thickness: 1.1, silhouette: 2, creases: 0.6, valleys: 0.85, samples: 4, fade: null, onPicture: null, finish: null });
    this.color = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: o.samples });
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
        uSil: { value: o.silhouette },
        uCrease: { value: o.creases },
        uValley: { value: o.valleys },
        uProj: { value: 1000 },
        uInk: { value: new Color(o.color) },
        uFade: { value: new Vector3() },
        uWhere: { value: new Vector4(0, 0, 1, 1) },
      },
    });
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.post);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    this.set(options);
  }

  /** Change options while it runs: those that are named, the others stay as they are. `finish` and turning `fade` on or off compile the last pass anew, at the next frame. */
  set(options: InkOptions): this {
    const o = this.options, was = { ...o }, u = this.post.uniforms;
    for (const k of Object.keys(options) as (keyof InkOptions)[]) if (options[k] !== undefined && k in o) (o as Record<string, unknown>)[k] = options[k];
    u.uInk.value.set(o.color);
    u.uSil.value = o.silhouette;
    u.uCrease.value = o.creases;
    u.uValley.value = o.valleys;
    u.uThick.value = o.thickness * this.renderer.getPixelRatio();
    if (o.fade) u.uFade.value.set(o.fade.from, o.fade.to, o.fade.least);
    if (o.samples !== was.samples) {
      this.color.samples = o.samples;
      // (made again with them when it is next drawn into)
      this.color.dispose();
    }
    if (!!o.fade !== !!was.fade) {
      if (o.fade) this.post.defines.FADE = '';
      else delete this.post.defines.FADE;
      this.post.needsUpdate = true;
    }
    if (o.finish !== was.finish) {
      for (const k of Object.keys(was.finish?.uniforms ?? {})) delete u[k];
      const taken = Object.keys(o.finish?.uniforms ?? {}).find((k) => k in u);
      if (taken) throw (o.finish = null), new Error(`InkRenderer: a uniform of the finish is called \`${taken}\`, as one of the pass's own is`);
      Object.assign(u, o.finish?.uniforms);
      this.post.fragmentShader = POST_FRAG.replace('//PARS', () => o.finish?.pars ?? '').replace('//FINISH', () => (o.finish ? `{\n${o.finish.code}\n}` : ''));
      this.post.needsUpdate = true;
    }
    return this;
  }

  /** Draw with another pen until `null` is given: what `set` had been told is kept, and comes back. */
  dress(options: InkOptions | null): this {
    const own = this.undressed;
    this.undressed = null;
    if (own) this.set(own);
    if (!options) return this;
    this.undressed = Object.fromEntries((Object.keys(options) as (keyof InkOptions)[]).map((k) => [k, this.options[k]]));
    const kept = this.undressed;
    this.set(options);
    this.undressed = kept;
    return this;
  }
  private undressed: InkOptions | null = null;

  /**
   * Tell the ink pass what a material does to its mesh, where a shader of one's own bends it (grass in the wind, a
   * flag) or leaves out some of its pixels (a wall that melts away before the camera): the pass draws every mesh with
   * a material of its own, and unbent and whole the lines would be where the mesh was. The same GLSL and the same
   * uniform objects as in the material's `onBeforeCompile`; null takes it back.
   *
   *   ink.bend(grass, { pars: 'uniform float uTime;', code: 'transformed.x += sin(uTime + position.y) * uv.y;', uniforms });
   *   ink.bend(wall, { pars: 'uniform float uNearest;', cut: 'if (distance(inkWorld, cameraPosition) < uNearest) discard;', uniforms });
   */
  bend(material: Material, how: InkBend | null): this {
    const taken = Object.keys(how?.uniforms ?? {}).find((k) => k in ownUniforms());
    if (taken) throw new Error(`InkRenderer: a uniform of \`bend\` is called \`${taken}\`, as one of the pass's own is`);
    if (how) this.bends.set(material, how);
    else this.bends.delete(material);
    return this;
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
    this.post.uniforms.uThick.value = this.options.thickness * pr;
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
    const src = (Array.isArray(o.material) ? o.material[0] : o.material) as Material & { map?: Texture | null };
    const bend = this.bends.get(src);
    if (!m || (m.defines.INK_IDS ?? null) !== split || this.benders.get(m) !== bend) {
      m?.dispose();
      m = new ShaderMaterial({
        vertexShader: INK_VERT.replace('//PARS', () => bend?.pars ?? '').replace('//BEND', () => (bend?.code ? `{\n${bend.code}\n}` : '')),
        fragmentShader: INK_FRAG.replace('//PARS', () => (bend?.cut ? (bend.cutPars ?? bend.pars ?? '') : '')).replace('//CUT', () => (bend?.cut ? `{\n${bend.cut}\n}` : '')),
        uniforms: { ...ownUniforms(), ...bend?.uniforms },
        blending: NoBlending,
        defines: { ...(split && { INK_IDS: split }), ...(bend?.cut && { INK_WORLD: '' }) },
      });
      this.mats.set(o, m);
      if (bend) this.benders.set(m, bend);
    }
    m.side = Array.isArray(o.material) ? DoubleSide : (src.side ?? DoubleSide);
    m.uniforms.uId.value = id / 255;
    m.uniforms.uQuiet.value = (o.userData.inkQuiet as number | undefined) ?? -1;
    // a card cut out by its texture is cut out here too, or its whole rectangle would be outlined
    const cut = src.alphaTest > 0 ? (src.map ?? null) : null;
    if ('USE_CUT' in m.defines !== !!cut) {
      if (cut) m.defines.USE_CUT = '';
      else delete m.defines.USE_CUT;
      m.needsUpdate = true;
    }
    if (cut) {
      if (cut.matrixAutoUpdate) cut.updateMatrix();
      m.uniforms.uMap.value = cut;
      m.uniforms.uMapMatrix.value = cut.matrix;
      m.uniforms.uCut.value = src.alphaTest;
    }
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

    // 2. normals and a surface id per mesh; what is see-through or no mesh at all is left out of this pass
    const { swapped, hidden, ids } = this, where = this.post.uniforms.uWhere.value as Vector4;
    let next = 0;
    where.set(1, 1, 0, 0);
    _frustum.setFromProjectionMatrix(_view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
    this.roles.clear();
    for (const [o, role] of inkRoles(scene, this.roles)) {
      const mesh = o as Mesh;
      if (role === 'skip') {
        for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          if (!hidden.has(m)) hidden.set(m, m.visible);
          m.visible = false;
        }
        continue;
      }
      let id = role === 'clear' ? 128 : 0;
      if (role === 'ink') {
        const key = (mesh.userData.ink as string | undefined) ?? mesh.uuid;
        id = ids.get(key) ?? 0;
        if (!id) {
          ids.set(key, (id = (next % 126) + 1));
          // a mesh split into surfaces takes a run of ids
          next += this.surfaces(mesh);
        }
        if (mesh.userData.inkValleys === false) id += 128;
        spread(where, mesh, camera);
      }
      swapped.push([mesh, mesh.material]);
      mesh.material = this.inkMaterial(mesh, id);
    }
    const bg = scene.background;
    scene.background = null;
    const clearColor = r.getClearColor(this.clear);
    const clearAlpha = r.getClearAlpha();
    const shadows = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(this.ink);
    // (every bone and mesh is where the first pass put it)
    const moves = scene.matrixWorldAutoUpdate, turns = camera.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = camera.matrixWorldAutoUpdate = false;
    r.render(scene, camera);
    scene.matrixWorldAutoUpdate = moves;
    camera.matrixWorldAutoUpdate = turns;
    r.setClearColor(clearColor, clearAlpha);
    r.shadowMap.autoUpdate = shadows;
    scene.background = bg;
    for (const [mesh, mat] of swapped) mesh.material = mat;
    for (const [m, visible] of hidden) m.visible = visible;
    this.roles.clear();
    swapped.length = 0;
    hidden.clear();
    ids.clear();
    // as far beyond them as the pen looks and a line is wide
    const { uTexel, uThick, uSil } = this.post.uniforms, pen = uThick.value * Math.max(1, uSil.value) + 2;
    where.set(where.x - pen * uTexel.value.x, where.y - pen * uTexel.value.y, where.z + pen * uTexel.value.x, where.w + pen * uTexel.value.y);

    // 3. ink the picture
    this.post.uniforms.tColor.value = this.options.onPicture?.(this.color, r) ?? this.color.texture;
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
