import {
  Camera,
  Color,
  DepthTexture,
  DoubleSide,
  HalfFloatType,
  Material,
  Matrix3,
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
  Texture,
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
  #include <skinning_vertex>
  #include <project_vertex>
  vN = normalize(transformedNormal);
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
void main() {
  #ifdef USE_CUT
  if (texture2D(uMap, vCut).a < uCut) discard;
  #endif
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
    // (no wider than a pen is: from close by a hollow is a line still, not a band)
    float rad = clamp(0.0075 * uProj / z0, 1.5, 7.0);
    float div = 0.0;
    float n = 0.0;
    // (both ends of a diameter or neither: half a ring, beside an edge, leans inwards on anything round,
    // and from close by that is a brown stripe along every outline)
    for (int k = 0; k < 4; k++) {
      float a = float(k) * 0.7853982 + 0.3927;
      vec2 dir = vec2(cos(a), sin(a));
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
  vec3 rgb = mix(col.rgb, uInk, edge);
  gl_FragColor = vec4(rgb, max(col.a, edge));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** What the ink pass makes of an object. 'ink': it gets lines. 'mask': it gets none, and hides the lines of what is behind it. 'skip': it is not there. */
export type InkRole = 'ink' | 'mask' | 'skip';

/** Drawn blended, or without writing depth: a beam, a glow, glass, a blob shadow, a decal. */
const sheer = (m: Material | Material[]): boolean => (Array.isArray(m) ? m.every(sheer) : m.transparent || !m.depthWrite);

/**
 * What the ink pass makes of one object, left to itself. `noInk` is what the object or the nearest thing above it
 * says in `userData.noInk` (`inkRoles` works that out for a whole scene).
 *
 * - Anything that is not a mesh (a sprite, points, a line) is skipped.
 * - A mesh drawn see-through (`transparent`, or `depthWrite` off) is skipped, unless it is skinned (a figure's
 *   lens keeps its rim) or asks for ink itself with `userData.noInk = false` or a `userData.ink` name.
 * - A solid mesh under `noInk` is a mask: no lines on it, none through it.
 * - Every other mesh is inked.
 */
export function inkRole(o: Object3D, noInk = !!o.userData.noInk): InkRole {
  const mesh = o as Mesh;
  if (!mesh.isMesh) return 'skip';
  const asked = o.userData.noInk === false || typeof o.userData.ink === 'string';
  if (sheer(mesh.material) && (noInk || !(asked || (o as SkinnedMesh).isSkinnedMesh))) return 'skip';
  return noInk ? 'mask' : 'ink';
}

/** The role of everything in a scene that is drawn and visible. `userData.noInk` on an object covers all that is under it, until one of them says `false`. */
export function inkRoles(root: Object3D, into = new Map<Object3D, InkRole>()): Map<Object3D, InkRole> {
  const walk = (o: Object3D, noInk: boolean) => {
    if (!o.visible) return;
    if (o.userData.noInk !== undefined) noInk = !!o.userData.noInk;
    if ((o as Mesh).material) into.set(o, inkRole(o, noInk));
    for (const child of o.children) walk(child, noInk);
  };
  walk(root, false);
  return into;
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
      m = new ShaderMaterial({
        vertexShader: INK_VERT,
        fragmentShader: INK_FRAG,
        uniforms: { uId: { value: 0 }, uQuiet: { value: -1 }, uMap: { value: null }, uCut: { value: 0 }, uMapMatrix: { value: new Matrix3() } },
        blending: NoBlending,
        defines: split ? { INK_IDS: split } : {},
      });
      this.mats.set(o, m);
    }
    const src = (Array.isArray(o.material) ? o.material[0] : o.material) as Material & { map?: Texture | null };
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
    const swapped: [Mesh, Material | Material[]][] = [];
    const hidden = new Map<Material, boolean>();
    const ids = new Map<string, number>();
    let next = 0;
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
      let id = 0;
      if (role === 'ink') {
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
    }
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
    for (const [m, visible] of hidden) m.visible = visible;
    this.roles.clear();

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
