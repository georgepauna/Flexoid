import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ACESFilmicToneMapping, AgXToneMapping, AnimationClip, AnimationMixer, Box3, BufferGeometry, DataTexture, DirectionalLight, Group, Line, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, NoToneMapping, Object3D, Points, Quaternion, Raycaster, ReinhardToneMapping, Scene, ShaderChunk, ShaderLib, SkinnedMesh, Sprite, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import '../src/node';
import * as FLEXOID from '../src/index';
import { spread } from '../src/game/bake';
import { CoverMesh, Field, findCovered, settle } from '../src/game/hidden';
import { Lie, thin, ThinMesh } from '../src/game/simplify';
import { AGES, bakeClip, clipMotion, flight, GRAVITY, HELD_UP, late, LEG, LIMITS, massCentre, rise, weightFaults, BODY_PARAMS, BodyParams, BONE_NAMES, BUILDS, BuildWorker, CARRY_NAMES, CarryId, carryPoints, catalogueText, CLASHES, CLIP_GROUPS, CLIP_INFO, ClipName, CONDITIONS, configSchema, DEFAULT_BODY, describeCatalogue, EVERYDAY_PRESETS, exportClips, exportGLB, Expression, FACE_OPTIONS, FACE_SHAPES, FEATURES, findClashes, fingerBones, fitClip, Flexoid, FlexoidConfig, FRAMES, gameBuffers, gameMeshes, gameSettings, gestureBones, Gestures, getPart, GRIP_NAMES, HandGrip, heldShader, HELPER_BONES, HUNG, INK_ID, inkRole, inkRoles, isHanded, ITEM, itemHand, LEADS, listParts, localWorker, lowerBody, marksPassed, mirrorCarry, PaintHold, PartDef, personBody, personFace, PRESET_GROUPS, PRESETS, randomConfig, randomFace, randomFeatures, randomPerson, reachEnd, reachTo, RESPONSES, rng, SKIN_TONES, SlotId, SLOTS, THEMES, unAces, upperBody, validateConfig, WALKS } from '../src';

const BODIES: Record<string, Partial<BodyParams>> = {
  default: {},
  smallest: Object.fromEntries(BODY_PARAMS.map((p) => [p.key, p.min])),
  largest: Object.fromEntries(BODY_PARAMS.map((p) => [p.key, p.max])),
  chibi: { height: 1.2, headSize: 1.6, legLength: 0.8, belly: 0.6 },
};

function check(f: Flexoid, what: string): void {
  let meshes = 0;
  f.object.traverse((o) => {
    if (!(o instanceof SkinnedMesh)) return;
    meshes++;
    const g = o.geometry;
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const sw = g.getAttribute('skinWeight');
    const si = g.getAttribute('skinIndex');
    expect(pos.count, `${what}: ${o.name} has vertices`).toBeGreaterThan(0);
    for (let i = 0; i < pos.count; i++) {
      const ok = isFinite(pos.getX(i)) && isFinite(pos.getY(i)) && isFinite(pos.getZ(i)) && isFinite(nor.getX(i)) && isFinite(nor.getY(i)) && isFinite(nor.getZ(i));
      if (!ok) throw new Error(`${what}: ${o.name} vertex ${i} is not finite`);
      const n = Math.hypot(nor.getX(i), nor.getY(i), nor.getZ(i));
      if (Math.abs(n - 1) > 1e-3) throw new Error(`${what}: ${o.name} normal ${i} has length ${n}`);
      const w = sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i);
      if (Math.abs(w - 1) > 1e-4) throw new Error(`${what}: ${o.name} weights of vertex ${i} sum to ${w}`);
      if (Math.max(si.getX(i), si.getY(i), si.getZ(i), si.getW(i)) >= f.skeleton.bones.length) throw new Error(`${what}: ${o.name} bone index out of range`);
    }
    const idx = g.index!;
    expect(idx.count % 3, `${what}: ${o.name} index count`).toBe(0);
    for (let i = 0; i < idx.count; i++) if (idx.getX(i) >= pos.count) throw new Error(`${what}: ${o.name} index out of range`);
    expect(Array.isArray(o.material), `${what}: ${o.name} has one material`).toBe(false);
  });
  expect(meshes).toBeGreaterThan(0);
}

/** Side of a material's colour texture, pixels. */
const side = (m: MeshStandardMaterial) => (m.map!.image as { width: number }).width;

describe('look', () => {
  it('bakes painted shading into vertex colours, as bytes', () => {
    const f = new Flexoid(PRESETS.Outlaw);
    const top = f.getMeshes('top').find((m) => m.name === 'top_main')!;
    const col = top.geometry.getAttribute('color');
    expect(col, 'cloth carries vertex colours').toBeTruthy();
    expect(col.normalized && col.array instanceof Uint8Array).toBe(true);
    let lo = 255, hi = 0;
    for (let i = 0; i < col.array.length; i++) {
      lo = Math.min(lo, col.array[i]);
      hi = Math.max(hi, col.array[i]);
    }
    // some of it in shadow, some of it lit, none of it black
    expect(hi).toBeGreaterThan(215);
    expect(lo).toBeLessThan(170);
    expect(lo).toBeGreaterThan(30);
    expect((top.material as any).vertexColors).toBe(true);
    // lenses are not painted
    const lens = f.getMeshes('glasses').find((m) => m.name === 'glasses_lens')!;
    expect(lens.geometry.getAttribute('color')).toBeUndefined();
    f.dispose();
  });

  it('paints the face coarse on request and refines it later', async () => {
    const f = new Flexoid({ colors: { skin: '#c08a64' }, face: { brows: 'thin' } }, { faceResolution: 128 });
    const head = () => f.getMeshes('body').find((m) => m.name === 'body_head')!.material as any;
    expect(head().map.image.width).toBe(128);
    expect(await f.refineFace(256, 50)).toBe(true);
    expect(head().map.image.width).toBe(256);
    // the fine face stays through a change that leaves the head alone
    f.setPart('hat', 'wizard').setPartColor('hat', 'main', '#223344');
    expect(head().map.image.width).toBe(256);
    // a refinement overtaken by a change is dropped, and the new face starts coarse again
    const late = f.refineFace(512, 1);
    f.setColor('skin', '#70442b');
    expect(await late).toBe(false);
    expect(head().map.image.width).toBe(128);
    f.dispose();
  });

  it('straps gear outside whatever is worn under it', () => {
    const r = (f: Flexoid, name: string) => {
      const m = f.getMeshes(name.split('_')[0] as any).find((x) => x.name === name)!;
      const p = m.geometry.getAttribute('position');
      let far = 0;
      for (let i = 0; i < p.count; i++) far = Math.max(far, Math.hypot(p.getX(i), p.getZ(i)));
      return far;
    };
    const bare = new Flexoid({ parts: { bottom: 'jeans', belt: 'heavy' } });
    const coat = new Flexoid({ parts: { bottom: 'jeans', top: 'coat', belt: 'heavy' } });
    expect(r(coat, 'belt_main')).toBeGreaterThan(r(bare, 'belt_main') + 0.008);
    bare.dispose();
    coat.dispose();
  });

  it('mends cloth, mends skin where there is no cloth, and leaves plate alone', () => {
    const names = (cfg: FlexoidConfig) => {
      const f = new Flexoid(cfg);
      const n = f.getMeshes('wear').map((m) => m.name);
      f.dispose();
      return n;
    };
    expect(names({ parts: { top: 'longsleeve', bottom: 'jeans', wear: 'patched' } })).toContain('wear_main');
    expect(names({ parts: { wear: 'stitched' } })).toContain('wear_thread');
    expect(names({ parts: { top: 'plate', bottom: 'plate', wear: 'patched' } })).toEqual([]);
  });

  it('lets clothes share the shoulder with the arm, as the skin does', () => {
    const f = new Flexoid({ parts: { top: 'longsleeve' } });
    const arm = BONE_NAMES.indexOf('LeftUpperArm');
    const chest = BONE_NAMES.indexOf('Chest');
    let shared = 0;
    for (const m of f.getMeshes('top')) {
      const si = m.geometry.getAttribute('skinIndex');
      const sw = m.geometry.getAttribute('skinWeight');
      for (let i = 0; i < si.count; i++) {
        let a = 0, c = 0;
        for (let k = 0; k < 4; k++) {
          const b = si.getComponent(i, k), w = sw.getComponent(i, k);
          if (b === arm) a += w;
          if (b === chest) c += w;
        }
        if (a > 0.2 && c > 0.2) shared++;
      }
    }
    expect(shared).toBeGreaterThan(20);
    f.dispose();
  });
});

describe('ink in a game scene', () => {
  const geo = new BufferGeometry();
  const solid = () => new Mesh(geo, new MeshStandardMaterial());
  const sheer = (opts: ConstructorParameters<typeof MeshBasicMaterial>[0] = { transparent: true, opacity: 0.4 }) => new Mesh(geo, new MeshBasicMaterial(opts));

  it('inks what is solid, and leaves out what is see-through or no mesh at all', () => {
    expect(inkRole(solid())).toBe('ink');
    // blended, or drawn without writing depth: a blob shadow, glass, a beam, a decal
    expect(inkRole(sheer())).toBe('skip');
    expect(inkRole(sheer({ transparent: true }))).toBe('skip');
    expect(inkRole(sheer({ depthWrite: false, polygonOffset: true }))).toBe('skip');
    // a label, sparks, a wire
    for (const o of [new Sprite(), new Points(geo), new Line(geo)]) expect(inkRole(o), o.type).toBe('skip');
    // a mesh of several materials is see-through only if all of them are
    expect(inkRole(new Mesh(geo, [new MeshStandardMaterial(), new MeshBasicMaterial({ transparent: true })]))).toBe('ink');
    expect(inkRole(new Mesh(geo, [new MeshBasicMaterial({ depthWrite: false }), new MeshBasicMaterial({ transparent: true })]))).toBe('skip');
    // cut out by its texture is still solid
    expect(inkRole(new Mesh(geo, new MeshStandardMaterial({ alphaTest: 0.5 })))).toBe('ink');
  });

  it('does as an object says: no ink, ink after all, one surface with another', () => {
    // a solid thing without ink still hides the lines behind it; a see-through one is simply not there
    const floor = solid();
    floor.userData.noInk = true;
    expect(inkRole(floor)).toBe('mask');
    const pane = sheer();
    pane.userData.noInk = true;
    expect(inkRole(pane)).toBe('skip');
    // a see-through thing that asks for its lines gets them
    const bottle = sheer();
    bottle.userData.noInk = false;
    expect(inkRole(bottle)).toBe('ink');
    const visor = sheer();
    visor.userData.ink = 'helmet';
    expect(inkRole(visor)).toBe('ink');
  });

  it('keeps every part of a figure inked, glass and all, live and in a file', async () => {
    let glass = 0;
    for (const name of ['Mechanic', 'Wizard', 'Biker', 'Detective']) {
      const f = new Flexoid(PRESETS[name], { faceResolution: 64 });
      const scene = new Scene().add(f.object);
      const roles = inkRoles(scene);
      let meshes = 0;
      f.object.traverse((o) => void (o instanceof SkinnedMesh && meshes++));
      expect(roles.size, name).toBe(meshes);
      for (const [o, role] of roles) {
        expect(role, `${name} ${o.name}`).toBe('ink');
        if (((o as Mesh).material as MeshStandardMaterial).transparent) glass++;
      }
      if (name === 'Mechanic') {
        // in a file the lens is a blended material on a node with a skin: a loader makes a skinned mesh of it, which is what keeps it inked
        const glb = await exportGLB(f, { animations: 'none' });
        const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
        const blended = new Set<number>(json.materials.flatMap((m: { alphaMode?: string }, i: number) => (m.alphaMode === 'BLEND' ? [i] : [])));
        const lenses = json.nodes.filter((n: { mesh?: number }) => n.mesh !== undefined && json.meshes[n.mesh].primitives.some((p: { material: number }) => blended.has(p.material)));
        expect(lenses.length).toBeGreaterThan(0);
        for (const n of lenses) expect(n.skin, n.name).toBeDefined();
      }
      f.dispose();
    }
    expect(glass, 'a lens among them').toBeGreaterThan(0);
  });

  it('reads a whole scene: no ink on a group covers what is in it, and what is hidden is not there', () => {
    const scene = new Scene();
    const level = new Group();
    level.userData.noInk = true;
    const wall = solid();
    const window = sheer();
    const sign = solid();
    sign.userData.noInk = false;
    const room = new Group().add(wall, window, sign);
    level.add(room);
    const crate = solid();
    const beam = sheer({ transparent: true, depthWrite: false });
    const gone = solid();
    gone.visible = false;
    const inside = solid();
    gone.add(inside);
    const label = new Sprite();
    crate.add(label);
    scene.add(level, crate, beam, gone, new DirectionalLight());
    const roles = inkRoles(scene);
    expect(roles.get(wall)).toBe('mask');
    expect(roles.get(window)).toBe('skip');
    expect(roles.get(sign)).toBe('ink');
    expect(roles.get(crate)).toBe('ink');
    expect(roles.get(beam)).toBe('skip');
    expect(roles.get(label)).toBe('skip');
    // only what is drawn is listed
    expect(roles.size).toBe(6);
    expect(roles.has(gone) || roles.has(inside)).toBe(false);
  });
});

describe("paint under a game's light", () => {
  const fragment = ShaderLib.physical.fragmentShader;
  const NAMES = ['uPaintExposure', 'uPaintHold', 'uPaintLevel', 'uPaintShade', 'uPaintShine', 'uPaintTone'];
  // what a renderer does with a material: hand it its shader as it compiles, and tell it that it is about to be drawn
  const compile = (m: Material) => {
    const shader = { uniforms: {} as Record<string, { value: number }>, vertexShader: '', fragmentShader: fragment };
    m.onBeforeCompile(shader as never, null as never);
    return shader;
  };
  const draw = (m: Material, renderer: { toneMapping: number; toneMappingExposure: number }) => (m.onBeforeRender as (...a: unknown[]) => void)(renderer);
  const materials = (root: Object3D): Material[] => {
    const all = new Set<Material>();
    root.traverse((o) => void [(o as Mesh).material ?? []].flat().forEach((m) => all.add(m)));
    return [...all];
  };

  it('leaves a character alone until it is asked, and lets go of it again', () => {
    const f = new Flexoid(PRESETS.Mechanic);
    const mats = materials(f.object);
    expect(mats.length).toBeGreaterThan(8);
    const plain = new MeshStandardMaterial().customProgramCacheKey();
    for (const m of mats) {
      expect(m.onBeforeCompile, m.name).toBe(Material.prototype.onBeforeCompile);
      expect(m.onBeforeRender, m.name).toBe(Material.prototype.onBeforeRender);
      expect(compile(m).fragmentShader, m.name).toBe(fragment);
    }
    const versions = mats.map((m) => m.version);
    const paint = new PaintHold().add(f.object);
    expect(new Set(paint.materials)).toEqual(new Set(mats));
    mats.forEach((m, i) => {
      // compiled anew, and never with the program of a material that is not held
      expect(m.version, m.name).toBe(versions[i] + 1);
      expect(m.customProgramCacheKey(), m.name).not.toBe(plain);
      expect(m.customProgramCacheKey(), m.name).toBe(mats[0].customProgramCacheKey());
      expect(Object.keys(compile(m).uniforms).sort(), m.name).toEqual(NAMES);
    });
    // asked again, as after a rebuild, it does nothing to what it holds already
    paint.add(f.object);
    expect(mats.map((m) => m.version)).toEqual(versions.map((v) => v + 1));
    expect(paint.materials.length).toBe(mats.length);

    // a change draws again only what it touches: what is kept stays held, what is thrown away is let go of and given back
    // as it was, and the new materials are held when the character is added again
    f.setPart('hat', 'beanie');
    const changed = materials(f.object);
    const kept = mats.filter((m) => changed.includes(m));
    const gone = mats.filter((m) => !changed.includes(m));
    expect(kept.length).toBeGreaterThan(8);
    expect(gone.length).toBeGreaterThan(0);
    expect(changed.length).toBeGreaterThan(kept.length);
    expect(new Set(paint.materials)).toEqual(new Set(kept));
    for (const m of gone) expect(m.onBeforeCompile, m.name).toBe(Material.prototype.onBeforeCompile);
    for (const m of changed) if (!kept.includes(m)) expect(m.customProgramCacheKey(), m.name).toBe(plain);
    const held = kept.map((m) => m.version);
    expect(new Set(paint.add(f.object).materials)).toEqual(new Set(changed));
    expect(kept.map((m) => m.version)).toEqual(held);

    // a new body draws everything again: all of it is let go of
    f.setBody({ height: 0.7 });
    expect(paint.materials).toEqual([]);
    const rebuilt = materials(f.object);
    expect(rebuilt.some((m) => changed.includes(m))).toBe(false);
    expect(new Set(paint.add(f.object).materials)).toEqual(new Set(rebuilt));
    for (const m of changed) expect(m.onBeforeCompile, m.name).toBe(Material.prototype.onBeforeCompile);

    paint.remove(f.object);
    expect(paint.materials).toEqual([]);
    rebuilt.forEach((m) => {
      expect(m.onBeforeCompile, m.name).toBe(Material.prototype.onBeforeCompile);
      expect(m.onBeforeRender, m.name).toBe(Material.prototype.onBeforeRender);
      expect(m.customProgramCacheKey(), m.name).toBe(plain);
    });
    // let go of by hand, a material is compiled anew as well
    const one = new MeshStandardMaterial();
    const v = one.version;
    paint.add(one).remove(one);
    expect(one.version).toBe(v + 2);
  });

  it("holds the paint in three's own standard shader, and leaves one it does not know as it is", () => {
    // what the added lines go by is still where three had it
    expect(fragment).toContain('vec4 diffuseColor');
    expect(fragment).toContain('ReflectedLight reflectedLight');
    expect(ShaderChunk.metalnessmap_fragment).toContain('float metalnessFactor');
    expect(ShaderChunk.roughnessmap_fragment).toContain('float roughnessFactor');
    for (const anchor of ['#include <lights_fragment_end>', '#include <aomap_fragment>', '#include <opaque_fragment>', '#include <tonemapping_fragment>']) expect(fragment.split(anchor).length, anchor).toBe(2);

    const held = heldShader(fragment);
    const at = (text: string) => {
      expect(held.split(text).length, text).toBe(2);
      return held.indexOf(text);
    };
    // the light is pulled in where it has all been added up, before anything is made of it
    expect(at('lit > 1.0 ? uPaintHold : uPaintShade')).toBeGreaterThan(at('#include <lights_fragment_end>'));
    expect(at('lit > 1.0 ? uPaintHold : uPaintShade')).toBeLessThan(at('#include <aomap_fragment>'));
    // and the tone mapping is made up for where the colour is written out, before it is mapped
    expect(at('paintUnAces(paintNeutral(gl_FragColor.rgb')).toBeGreaterThan(at('#include <opaque_fragment>'));
    expect(at('paintUnAces(paintNeutral(gl_FragColor.rgb')).toBeLessThan(at('#include <tonemapping_fragment>'));
    for (const name of NAMES) expect(held, name).toContain(`uniform float ${name};`);
    expect(held.replace(/^[\s\S]*?#define STANDARD/, '#define STANDARD').length).toBeGreaterThan(fragment.length);
    expect(heldShader(held)).toBe(held);
    const other = 'void main() { gl_FragColor = vec4(1.0); }';
    expect(heldShader(other)).toBe(other);

    // a material with a hook of its own keeps it
    const m = new MeshStandardMaterial();
    let own = 0;
    m.onBeforeCompile = (shader) => {
      own++;
      shader.fragmentShader = '// mine\n' + shader.fragmentShader;
    };
    const paint = new PaintHold().add(m);
    const shader = compile(m);
    expect(own).toBe(1);
    expect(shader.fragmentShader).toContain('// mine');
    expect(shader.fragmentShader).toContain('uPaintHold');
    // only three's standard materials are held, and each by one holder at a time
    const basic = new MeshBasicMaterial();
    const standard = new MeshStandardMaterial();
    paint.add(new Group().add(new Mesh(new BufferGeometry(), [basic, standard]), new Sprite()));
    expect(paint.materials).toEqual([m, standard]);
    expect(basic.onBeforeCompile).toBe(Material.prototype.onBeforeCompile);
    const second = new PaintHold({ hold: 0.2 }).add(m);
    expect(paint.materials).toEqual([standard]);
    expect(second.materials).toEqual([m]);
    expect(compile(m).fragmentShader.split('uniform float uPaintHold;').length).toBe(2);
    expect(own).toBe(2);
  });

  it('follows its fields, and the renderer it is drawn by', () => {
    const m = new MeshStandardMaterial();
    const paint = new PaintHold().add(m);
    const u = compile(m).uniforms;
    draw(m, { toneMapping: ACESFilmicToneMapping, toneMappingExposure: 0.7 });
    expect([u.uPaintHold.value, u.uPaintShade.value, u.uPaintLevel.value, u.uPaintShine.value]).toEqual([0.6, 0.5, 2, 0.3]);
    expect([u.uPaintTone.value, u.uPaintExposure.value]).toEqual([1, 0.7]);
    // a tone mapping it cannot undo is left to do its work
    for (const toneMapping of [NoToneMapping, NeutralToneMapping, AgXToneMapping, ReinhardToneMapping]) {
      draw(m, { toneMapping, toneMappingExposure: 1 });
      expect(u.uPaintTone.value, String(toneMapping)).toBe(0);
    }
    // a game that maps its tones in a pass of its own says so
    paint.tone = 'aces';
    paint.exposure = 1.3;
    draw(m, { toneMapping: NoToneMapping, toneMappingExposure: 1 });
    expect([u.uPaintTone.value, u.uPaintExposure.value]).toEqual([1, 1.3]);
    paint.tone = false;
    paint.level = 0.4;
    paint.shine = 1;
    draw(m, { toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1 });
    expect([u.uPaintTone.value, u.uPaintLevel.value, u.uPaintShine.value]).toEqual([0, 0.4, 1]);
    // let go of, it hears no more
    paint.remove();
    paint.level = 3;
    draw(m, { toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1 });
    expect(u.uPaintLevel.value).toBe(0.4);
  });

  it('pulls the light towards its level: less of a hard sun, more of the shade', () => {
    const paint = new PaintHold();
    expect(paint.shown(paint.level)).toBeCloseTo(paint.level);
    const lights = [0.02, 0.1, 0.25, 0.7, 1.3, 2, 3, 5, 9];
    lights.forEach((light, i) => {
      const shown = paint.shown(light);
      // nearer the level than the light was, on the same side of it, and in the same order
      expect(Math.abs(Math.log(shown / paint.level)), String(light)).toBeLessThanOrEqual(Math.abs(Math.log(light / paint.level)) * 0.61);
      expect(Math.sign(shown - paint.level), String(light)).toBe(Math.sign(light - paint.level));
      if (i) expect(shown, String(light)).toBeGreaterThan(paint.shown(lights[i - 1]));
    });
    // a sun side five times as bright as the shade comes out a little over twice as bright
    expect(paint.shown(1.3) / paint.shown(0.25)).toBeLessThan(2.4);
    // holding nothing changes nothing, and holding everything leaves the level whatever the light
    const none = new PaintHold({ hold: 0, shade: 0 });
    const all = new PaintHold({ hold: 1, shade: 1, level: 1.5 });
    for (const light of lights) {
      expect(none.shown(light), String(light)).toBeCloseTo(light);
      expect(all.shown(light), String(light)).toBeCloseTo(1.5);
    }
    // at night the paint stays lit unless the level comes down with the light
    expect(paint.shown(0.1)).toBeGreaterThan(0.4);
    paint.level = 0.2;
    expect(paint.shown(0.1)).toBeLessThan(0.15);
  });

  it("gives three's ACES tone mapping what it takes to show a colour as it is", () => {
    // three's own numbers, read out of its shader: a change there shows here
    const src = ShaderChunk.tonemapping_pars_fragment;
    const numbers = (from: string, to: string): number[] => {
      const start = src.indexOf(from);
      expect(start, from).toBeGreaterThan(-1);
      return src.slice(start, src.indexOf(to, start)).replace(/\/\/.*$/gm, '').match(/-?\d*\.\d+/g)!.map(Number);
    };
    const IN = numbers('ACESInputMat = mat3(', ');');
    const OUT = numbers('ACESOutputMat = mat3(', ');');
    const FIT = numbers('vec3 RRTAndODTFit', 'return a / b');
    expect([IN.length, OUT.length, FIT.length]).toEqual([9, 9, 5]);
    expect(src).toContain('color *= toneMappingExposure / 0.6;');
    // a GLSL mat3 is written in columns
    const mul = (m: number[], v: number[]) => [0, 1, 2].map((i) => m[i] * v[0] + m[3 + i] * v[1] + m[6 + i] * v[2]);
    const fit = (v: number) => (v * (v + FIT[0]) - FIT[1]) / (v * (FIT[2] * v + FIT[3]) + FIT[4]);
    const aces = (c: number[]) => mul(OUT, mul(IN, c.map((x) => x / 0.6)).map(fit));
    // what it does to a colour, left to itself: a skin tone comes out greyer than it went in
    const spread = (c: number[]) => Math.max(...c) - Math.min(...c);
    expect(spread(aces([0.8, 0.45, 0.3]))).toBeLessThan(spread([0.8, 0.45, 0.3]) * 0.75);
    for (const c of [[0, 0, 0], [0.02, 0.02, 0.02], [0.5, 0.5, 0.5], [0.8, 0.45, 0.3], [0.9, 0.2, 0.1], [0.05, 0.3, 0.6], [0.2, 0.6, 0.1], [0, 0.8, 0], [0.95, 0.9, 0.8]] as [number, number, number][]) {
      const back = aces(unAces(c));
      c.forEach((x, i) => expect(back[i], `${c} [${i}]`).toBeCloseTo(x, 3));
    }
    // paint asks for nothing a target cannot hold; only a pure colour takes less than nothing of the others, which a float target keeps
    expect(Math.min(...unAces([0.9, 0.2, 0.1]))).toBeGreaterThan(0);
    expect(Math.min(...unAces([0, 0.8, 0]))).toBeLessThan(0);
  });

  it('is no part of what is exported', async () => {
    const f = new Flexoid(PRESETS.Farmer);
    const file = async () => {
      const glb = await exportGLB(f, { animations: 'none' });
      return JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
    };
    const before = await file();
    new PaintHold().add(f.object);
    expect(await file()).toEqual(before);
  });
});

describe('catalogue', () => {
  it('has parts in every slot', () => {
    for (const slot of SLOTS) expect(listParts(slot).length, slot).toBeGreaterThan(1);
  });

  for (const slot of SLOTS) {
    it(`every ${slot} builds a valid mesh on every body`, () => {
      for (const part of listParts(slot)) {
        for (const [bodyName, body] of Object.entries(BODIES)) {
          const f = new Flexoid({ body, parts: { [slot]: part.id } });
          check(f, `${slot}/${part.id} on ${bodyName}`);
          expect(f.getMeshes(slot).length, `${slot}/${part.id} on ${bodyName} produced geometry`).toBeGreaterThan(0);
          f.dispose();
        }
      }
    });
  }

  it('builds at low and high detail', () => {
    for (const detail of [0.6, 1.6]) {
      const f = new Flexoid({ ...PRESETS.Knight, detail });
      check(f, `detail ${detail}`);
      f.dispose();
    }
  });
});

describe('condition', () => {
  const tris = (f: Flexoid, name: string) => (f.object.getObjectByName(name) as SkinnedMesh).geometry.index!.count / 3;
  const mat = (f: Flexoid, name: string) => (f.object.getObjectByName(name) as SkinnedMesh).material as MeshStandardMaterial;

  it('goes from pristine to torn: colour fades, cloth opens, skin shows', () => {
    const parts = { top: 'longsleeve', bottom: 'jeans', boots: 'ankle', cape: 'classic' };
    const at = Object.fromEntries(CONDITIONS.map((condition) => [condition, new Flexoid({ parts, condition })]));
    for (const c of CONDITIONS) check(at[c], c);
    // each level has its own colour and its own drawing of the cloth
    const seenColours = new Set(CONDITIONS.map((c) => mat(at[c], 'top_main').color.getHexString()));
    const seenMaps = new Set(CONDITIONS.map((c) => mat(at[c], 'top_main').map!.uuid));
    expect(seenColours.size).toBe(4);
    expect(seenMaps.size).toBe(4);
    // worn only looks used; ragged and torn uncover more and more of the body
    expect(tris(at.worn, 'body_skin')).toBe(tris(at.pristine, 'body_skin'));
    expect(tris(at.ragged, 'body_skin')).toBeGreaterThan(tris(at.pristine, 'body_skin'));
    expect(tris(at.torn, 'body_skin')).toBeGreaterThan(tris(at.ragged, 'body_skin'));
    // recolouring a worn piece keeps it worn
    at.torn.setPartColor('top', 'main', '#ff0000');
    expect(mat(at.torn, 'top_main').color.getHexString()).not.toBe('ff0000');
    at.pristine.setPartColor('top', 'main', '#ff0000');
    expect(mat(at.pristine, 'top_main').color.getHexString()).toBe('ff0000');
    for (const c of CONDITIONS) at[c].dispose();
  });

  it('lets one piece differ from the rest, and remembers it', () => {
    const f = new Flexoid({ parts: { top: 'tee', bottom: { id: 'jeans', condition: 'torn' } }, condition: 'worn' });
    expect(f.getCondition()).toBe('worn');
    expect(f.getCondition('top')).toBe('worn');
    expect(f.getCondition('bottom')).toBe('torn');
    const whole = new Flexoid({ parts: { top: 'tee', bottom: 'jeans' }, condition: 'worn' });
    expect(tris(f, 'bottom_main')).not.toBe(tris(whole, 'bottom_main'));
    expect(tris(f, 'top_main')).toBe(tris(whole, 'top_main'));
    f.setCondition('pristine', 'top');
    const json = JSON.parse(JSON.stringify(f.toJSON())) as FlexoidConfig;
    expect(json.condition).toBe('worn');
    expect(json.parts!.top).toEqual({ id: 'tee', condition: 'pristine' });
    const again = new Flexoid(json);
    expect(again.toJSON()).toEqual(f.toJSON());
    expect(again.stats()).toEqual(f.stats());
    f.setCondition(null, 'top');
    expect(f.toJSON().parts!.top).toBe('tee');
  });

  it('armour stays in one piece, and a skirt keeps its waist', () => {
    const plate = (condition: 'pristine' | 'torn') => new Flexoid({ parts: { top: 'plate', bottom: 'plate' }, condition });
    expect(plate('torn').stats().triangles).toBe(plate('pristine').stats().triangles);
    // a dress is torn at the hem of its skirt, not at the seam the skirt hangs from
    const dress = (condition: 'pristine' | 'ragged') => new Flexoid({ parts: { top: 'dress' }, condition });
    const box = (f: Flexoid) => {
      const g = (f.object.getObjectByName('top_main') as SkinnedMesh).geometry;
      g.computeBoundingBox();
      return g.boundingBox!;
    };
    expect(box(dress('ragged')).min.y).toBeGreaterThan(box(dress('pristine')).min.y);
    check(dress('ragged'), 'ragged dress');
  });

  // cloth tears in these slots; everything else only fades, so one torn build of each is enough
  const TEARS = ['top', 'bottom', 'cape'];
  for (const slot of SLOTS) {
    // a slot that tears builds six of each part: in two halves, so that neither runs out of time
    const halves = TEARS.includes(slot) ? 2 : 1;
    for (let half = 0; half < halves; half++) {
      it(`every ${slot} builds worn out${halves > 1 ? ` (${half + 1} of ${halves})` : ''}`, () => {
        for (const part of listParts(slot).filter((_, i) => i % halves === half)) {
          for (const condition of TEARS.includes(slot) ? (['ragged', 'torn'] as const) : (['torn'] as const)) {
            for (const bodyName of TEARS.includes(slot) ? ['default', 'largest', 'chibi'] : ['default']) {
              const f = new Flexoid({ body: BODIES[bodyName], parts: { [slot]: part.id }, condition });
              check(f, `${condition} ${slot}/${part.id} on ${bodyName}`);
              f.dispose();
            }
          }
        }
      });
    }
  }
});

describe('configuration', () => {
  for (const group of PRESET_GROUPS) {
    it(`round-trips the ${group.label} presets through JSON`, () => {
      for (const name of group.names.filter((n) => !group.everyday.includes(n))) {
        const a = new Flexoid(PRESETS[name]);
        const json = JSON.parse(JSON.stringify(a.toJSON())) as FlexoidConfig;
        const b = new Flexoid(json);
        expect(b.toJSON(), name).toEqual(a.toJSON());
        expect(b.stats(), name).toEqual(a.stats());
      }
    });
  }

  it('files every preset under one world', () => {
    const grouped = PRESET_GROUPS.flatMap((g) => g.names);
    expect([...grouped].sort()).toEqual(Object.keys(PRESETS).sort());
  });

  it('dresses a random character from one theme only', () => {
    for (const theme of THEMES) {
      // every theme can dress a whole character
      for (const slot of ['top', 'bottom', 'boots', 'hat', 'gloves', 'back', 'belt'] as const) expect(listParts(slot, theme).length, `${theme} ${slot}`).toBeGreaterThan(1);
      for (let seed = 1; seed <= 12; seed++) {
        const cfg = randomConfig(seed, { theme });
        for (const slot of SLOTS) {
          const sel = cfg.parts?.[slot];
          const id = typeof sel === 'string' ? sel : sel?.id;
          if (!id) continue;
          const def = listParts(slot).find((p) => p.id === id)!;
          expect(!def.themes || def.themes.includes(theme), `${theme} ${slot}/${id}`).toBe(true);
        }
      }
      expect(new Flexoid(randomConfig(5, { theme })).stats().triangles).toBeGreaterThan(10000);
    }
  });

  it('presets only reference parts that exist', () => {
    for (const [name, preset] of Object.entries(PRESETS)) {
      for (const slot of SLOTS) {
        const want = preset.parts?.[slot];
        const id = typeof want === 'string' ? want : (want?.id ?? null);
        if (id) expect(listParts(slot).some((p) => p.id === id), `${name}.${slot}: ${id}`).toBe(true);
      }
    }
  });

  it('random characters are repeatable and valid', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const cfg = randomConfig(seed);
      expect(randomConfig(seed)).toEqual(cfg);
      const f = new Flexoid(cfg);
      check(f, `random ${seed}`);
      f.dispose();
    }
  });

  it('swaps parts and recolours in place', () => {
    const f = new Flexoid();
    f.setPart('hat', 'wizard');
    expect(f.getPart('hat')?.id).toBe('wizard');
    f.setPartColor('hat', 'main', '#ff0000');
    expect(f.toJSON().parts?.hat).toEqual({ id: 'wizard', colors: { main: '#ff0000' } });
    f.setPart('hat', null);
    expect(f.getPart('hat')).toBeNull();
    expect(f.getMeshes('hat')).toEqual([]);
    f.setBody({ height: 99 });
    expect(f.getBody().height).toBe(2.3);
  });
});

describe('people', () => {
  const wornBy = (cfg: FlexoidConfig) => {
    const worn: Partial<Record<SlotId, PartDef>> = {};
    for (const slot of SLOTS) {
      const sel = cfg.parts?.[slot];
      const id = typeof sel === 'string' ? sel : sel?.id;
      if (id) worn[slot] = getPart(slot, id)!;
    }
    return worn;
  };

  it('is the hero it always was when nothing says who it is', () => {
    expect(personBody()).toEqual(DEFAULT_BODY);
    expect(personBody({ age: 'adult', build: 'heroic', frame: 'masculine' })).toEqual(DEFAULT_BODY);
    const f = new Flexoid();
    expect(f.getBody()).toEqual(DEFAULT_BODY);
    expect(f.getPerson()).toEqual({});
    expect(f.toJSON()).not.toHaveProperty('age');
    f.dispose();
  });

  it('takes an age, a build and a frame as where the sliders start', () => {
    const child = personBody({ age: 'child' });
    expect(child.height).toBeLessThan(1.45);
    expect(child.headSize).toBeGreaterThan(1.2);
    expect(child.legLength).toBeLessThan(0.9);
    const elder = personBody({ age: 'elder' });
    expect(elder.stoop).toBeGreaterThan(0.3);
    expect(elder.height).toBeLessThan(DEFAULT_BODY.height);
    expect(personBody({ build: 'heavy' }).waist).toBeGreaterThan(personBody({ build: 'average' }).waist + 0.2);
    expect(personBody({ build: 'slight' }).arms).toBeLessThan(personBody({ build: 'athletic' }).arms);
    const she = personBody({ build: 'average', frame: 'feminine' });
    const he = personBody({ build: 'average' });
    expect(she.shoulders).toBeLessThan(he.shoulders);
    expect(she.hips).toBeGreaterThan(he.hips);
    expect(she.bust).toBeGreaterThan(0.3);
    // whatever a config sets itself wins
    const f = new Flexoid({ age: 'child', body: { height: 1.5 }, colors: { hair: '#b0733a' } });
    expect(f.getBody().height).toBe(1.5);
    expect(f.getBody().headSize).toBe(child.headSize);
    f.dispose();
    // every slider of every person is inside its range
    for (const age of AGES) for (const build of BUILDS) for (const frame of FRAMES) for (const p of BODY_PARAMS) {
      const v = personBody({ age, build, frame })[p.key];
      expect(v >= p.min && v <= p.max, `${age} ${build} ${frame}: ${p.key} = ${v}`).toBe(true);
    }
  });

  it('gives people faces of their own: a kind of face as the fourth word, and sliders for its shape', () => {
    const FACE = BODY_PARAMS.filter((p) => p.group === 'Face').map((p) => p.key);
    for (const k of ['faceWidth', 'cheeks', 'chin', 'noseWidth', 'noseBridge', 'lips', 'mouthWidth', 'eyeTilt'] as const) expect(FACE).toContain(k);
    // a kind of face moves the sliders of the face and nothing else, and stays inside their ranges on anybody
    expect(personBody({ features: 'even' })).toEqual(DEFAULT_BODY);
    for (const features of FEATURES) {
      const b = personBody({ features });
      for (const p of BODY_PARAMS) if (p.group !== 'Face') expect(b[p.key], `${features}: ${p.key}`).toBe(DEFAULT_BODY[p.key]);
      if (features !== 'even') expect(FACE.filter((k) => b[k] !== DEFAULT_BODY[k]).length, features).toBeGreaterThan(5);
      for (const age of AGES) for (const frame of FRAMES) for (const p of BODY_PARAMS) {
        const v = personBody({ age, frame, features })[p.key];
        expect(v >= p.min && v <= p.max, `${age} ${frame} ${features}: ${p.key} = ${v}`).toBe(true);
      }
    }
    // the outline of the head tells them apart from across a room: half the width at the mouth, at the nose, at the ears
    const p = new Vector3(), n = new Vector3();
    const outline = (cfg: FlexoidConfig): number[] => {
      const f = new Flexoid({ parts: {}, detail: 0.6, ...cfg });
      const { head } = f.rig.tubes;
      const w = ['mouth', 'nose', 'ears'].map((m) => (head.surf(head.m(m), 0, p, n), p.x / f.rig.K / f.rig.params.headSize));
      f.dispose();
      return w;
    };
    const even = outline({}), heavy = outline({ features: 'heavy' }), long = outline({ features: 'long' }), heart = outline({ features: 'heart' });
    expect(heavy[0]).toBeGreaterThan(even[0] * 1.12);
    expect(long[0]).toBeLessThan(even[0] * 0.92);
    expect(long[2]).toBeLessThan(even[2] * 0.95);
    // (a heart: wide at the cheekbones, small at the chin)
    expect(heart[2] / heart[0]).toBeGreaterThan((even[2] / even[0]) * 1.03);
    // a child's face is round: full cheeks as wide as the head above them, where an adult's tapers from the ears down
    const kid = personBody({ age: 'child' });
    expect(kid.cheeks).toBeGreaterThan(1.3);
    expect(kid.chin).toBeLessThan(0.8);
    expect(kid.noseBridge).toBeLessThan(-0.5);
    expect(kid.lips).toBeLessThan(0.85);
    const child = outline({ age: 'child' });
    expect(child[1] / child[2]).toBeGreaterThan(even[1] / even[2] + 0.05);
    expect(child[0] / child[2]).toBeGreaterThan(even[0] / even[2] + 0.05);
    // at their defaults the new sliders leave the head as it was, and each of them moves it
    const digest = (cfg: FlexoidConfig): number => {
      const f = new Flexoid({ parts: {}, detail: 0.6, ...cfg });
      let sum = 0;
      for (const m of f.getMeshes('body')) if (/head/.test(m.name)) { const at = m.geometry.getAttribute('position'); for (let i = 0; i < at.count; i++) sum += Math.abs(at.getX(i)) + 2 * at.getY(i) + 3 * at.getZ(i); }
      f.dispose();
      return sum;
    };
    const plain = digest({});
    expect(plain).not.toBe(0);
    expect(digest({ body: { faceWidth: 1, cheeks: 1, chin: 1, noseWidth: 1, noseBridge: 0, lips: 1, mouthWidth: 1, eyeTilt: 0 } })).toBe(plain);
    for (const k of ['faceWidth', 'cheeks', 'chin', 'noseWidth', 'noseBridge', 'lips', 'mouthWidth', 'eyeTilt'] as const) {
      const q = BODY_PARAMS.find((r) => r.key === k)!;
      for (const v of q.min < 0 ? [q.min, q.max] : [q.max]) expect(digest({ body: { [k]: v } }), `${k} ${v}`).not.toBe(plain);
    }
    // the word is kept, read back, set and repaired like the other three
    const f = new Flexoid({ features: 'hawk' });
    expect(f.getPerson()).toEqual({ features: 'hawk' });
    expect(f.toJSON().features).toBe('hawk');
    expect(f.getBody()).toEqual(personBody({ features: 'hawk' }));
    f.setPerson({ features: 'round' });
    expect(f.getBody()).toEqual(personBody({ features: 'round' }));
    // (a new kind of face alone leaves the body as it was set; any other word starts the sliders again)
    f.setBody({ height: 1.9, jaw: 0.8 });
    f.setPerson({ features: 'lean' });
    expect(f.getBody()).toEqual({ ...personBody({ features: 'lean' }), height: 1.9 });
    f.setPerson({ build: 'slight' });
    expect(f.getBody()).toEqual(personBody({ build: 'slight', features: 'lean' }));
    f.dispose();
    expect(describeCatalogue().person.find((w) => w.key === 'features')!.options.map((o) => o.id)).toEqual([...FEATURES]);
    expect(validateConfig({ features: 'Square' }).config.features).toBe('square');
    expect(validateConfig({ features: 'pretty' }).changes[0].path).toBe('features');
  });

  it('draws people at random with faces of their own, and gives the presets theirs', () => {
    const FACE = BODY_PARAMS.filter((p) => p.group === 'Face').map((p) => p.key);
    // every slider of the face at once, at either end, still builds a whole character
    for (const end of ['min', 'max'] as const) {
      const f = new Flexoid({ body: Object.fromEntries(FACE.map((k) => [k, BODY_PARAMS.find((q) => q.key === k)![end]])), parts: { hair: 'short', top: 'tee', bottom: 'jeans', glasses: 'round', hat: 'cap', beard: 'full' } });
      f.object.traverse((o) => {
        if (!(o instanceof SkinnedMesh)) return;
        const at = o.geometry.getAttribute('position');
        for (let i = 0; i < at.count; i += 7) expect(Number.isFinite(at.getX(i) + at.getY(i) + at.getZ(i))).toBe(true);
      });
      f.dispose();
    }
    // a seed's face is its own, whatever else is asked of it, and a crowd is not one family
    expect(randomFace(7)).toEqual(randomFace(7));
    expect(randomFace(7)).not.toEqual(randomFace(8));
    expect(randomFeatures(7, 'feminine')).toBe(randomFeatures(7, 'feminine'));
    const kinds = new Set<string>();
    const faces = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const cfg = randomPerson(seed, { walk: 'townsfolk' });
      expect(FEATURES).toContain(cfg.features);
      kinds.add(cfg.features!);
      faces.add(JSON.stringify(randomFace(seed)));
      // (what it was given for a face is what it has: nothing of it is clamped or dropped)
      const wild = randomConfig(seed);
      expect(FEATURES).toContain(wild.features);
      for (const c of [cfg, wild]) expect(validateConfig(c).changes.filter((ch) => !ch.path.startsWith('parts')), `seed ${seed}`).toEqual([]);
      // asking for a kind of face changes the face and leaves the clothes
      const lean = randomPerson(seed, { walk: 'townsfolk', features: 'lean' });
      expect(lean.features).toBe('lean');
      expect(lean.parts).toEqual(cfg.parts);
      expect(lean.colors).toEqual(cfg.colors);
    }
    expect(kinds.size).toBeGreaterThanOrEqual(8);
    expect(faces.size).toBe(40);
    // and so are the presets
    const used = new Set(Object.values(PRESETS).map((c) => c.features ?? 'even'));
    expect(used.size).toBe(FEATURES.length);
    for (const g of PRESET_GROUPS) expect(new Set(g.names.map((n) => PRESETS[n].features ?? 'even')).size, g.label).toBeGreaterThanOrEqual(6);
  });

  it('gives a body with a bust two rounded forms on the chest, which clothes lie over', () => {
    const she = new Flexoid({ frame: 'feminine', body: { bust: 0.6 } });
    const flat = new Flexoid({ frame: 'feminine', body: { bust: 0 } });
    const dressed = new Flexoid({ frame: 'feminine', body: { bust: 0.6 }, parts: { top: 'tee' } });
    const { bust, tubes, K } = she.rig;
    if (!bust) throw new Error('no bust');
    // a flat chest has none, and its torso is the rings alone
    expect(flat.rig.bust).toBeNull();
    expect(flat.rig.tubes.torso.relief).toBeUndefined();
    // fullest at the two apexes, the same on both sides, whatever lies on it: skin (0), a shirt, a stiff sheet (1)
    for (const side of [1, -1]) for (const span of [0, 0.4, 1]) expect(bust.height(side * bust.apexX, bust.apexY, span)).toBeCloseTo(bust.depth, 3);
    expect(bust.depth).toBeGreaterThan(0.03);
    expect(bust.apexY).toBeLessThan(tubes.torso.sOf(tubes.torso.m('chest')));
    // between them bare skin is back on the breastbone, a sheet is held up most of the way across, and cloth lies
    // between the two, the closer to the skin the closer it fits
    const mid = (span: number) => bust.height(0, bust.apexY, span) / bust.depth;
    expect(mid(0)).toBe(0);
    expect(mid(1)).toBeGreaterThan(0.5);
    expect(mid(1)).toBeLessThan(0.85);
    expect(mid(0.4)).toBeGreaterThan(0.15);
    expect(mid(0.4)).toBeLessThan(0.4);
    for (const [a, b] of [[0, 0.12], [0.12, 0.25], [0.25, 0.4], [0.4, 0.65], [0.65, 1]]) expect(mid(a)).toBeLessThan(mid(b));
    // under them the skin ends in a fold, and a sheet hangs on a little way
    expect(bust.height(bust.apexX, bust.foldY - 0.001, 0)).toBe(0);
    expect(bust.height(bust.apexX, bust.foldY - 0.001, 1)).toBeGreaterThan(0.2 * bust.depth);
    expect(bust.height(bust.apexX, bust.foldY - 0.04, 1)).toBe(0);
    // nothing of it reaches the collarbones, the sides or the back
    const p = new Vector3();
    for (const [x, y, z] of [[bust.apexX, tubes.torso.sOf(tubes.torso.m('collar')), 0.1], [0.19, bust.apexY, 0.02], [bust.apexX, bust.apexY, -0.1]]) {
      bust.lift(p.set(x, y, z));
      expect(p.toArray()).toEqual([x, y, z]);
    }
    // it is on the torso's own surface: the skin, and what is worn over the skin, stand further forward than on a flat chest
    const front = (f: Flexoid, name: RegExp): number => {
      let far = -Infinity;
      f.object.traverse((o) => {
        if (!(o instanceof SkinnedMesh) || !name.test(o.name)) return;
        const at = o.geometry.getAttribute('position');
        for (let i = 0; i < at.count; i++) if (at.getY(i) > bust.foldY * K && at.getY(i) < (bust.apexY + 0.05) * K) far = Math.max(far, at.getZ(i) / K);
      });
      return far;
    };
    expect(front(she, /^body_skin/) - front(flat, /^body_skin/)).toBeGreaterThan(0.3 * bust.depth);
    expect(front(dressed, /^top_main/)).toBeGreaterThan(front(she, /^body_skin/));
    expect(front(dressed, /^top_main/) - front(she, /^body_skin/)).toBeLessThan(0.03);
    // each top lies on it its own way: skin tight, cut close, a shirt, a jacket, plate
    const spans = ['bodysuit', 'tank', 'tee', 'hoodie', 'plate'].map((top) => {
      const f = new Flexoid({ frame: 'feminine', body: { bust: 0.6 }, parts: { top } });
      const span = f.rig.bust!.span;
      f.dispose();
      return span;
    });
    for (let i = 1; i < spans.length; i++) expect(spans[i]).toBeGreaterThan(spans[i - 1]);
    expect(spans[spans.length - 1]).toBe(1);
    expect(dressed.rig.bust!.span).toBe(spans[2]);
    expect(she.rig.bust!.span).toBe(0);
    // so a shirt shows the hollow between the two forms, and a breastplate bridges it: how far the cloth at the
    // breastbone lies behind the cloth at the fullest point
    const plated = new Flexoid({ frame: 'feminine', body: { bust: 0.6 }, parts: { top: 'plate' } });
    const hollow = (f: Flexoid): number => {
      const z = (x: number): number => {
        let far = -Infinity;
        for (const m of f.getMeshes('top')) {
          if (m.name !== 'top_main') continue;
          const at = m.geometry.getAttribute('position');
          for (let i = 0; i < at.count; i++) if (Math.abs(at.getX(i) / K - x) < 0.014 && Math.abs(at.getY(i) / K - bust.apexY) < 0.012) far = Math.max(far, at.getZ(i) / K);
        }
        return far;
      };
      return z(bust.apexX) - z(0);
    };
    expect(hollow(dressed)).toBeGreaterThan(0.45 * bust.depth);
    expect(hollow(dressed)).toBeGreaterThan(hollow(plated) + 0.25 * bust.depth);
    // the pull across the hollow and the turn under each form are drawn on cloth that lies close, and only on a bust
    const ink = (f: Flexoid): number => f.getMeshes('top').find((m) => m.name === 'top_ink')?.geometry.getAttribute('position').count ?? 0;
    const flatTee = new Flexoid({ frame: 'feminine', body: { bust: 0 }, parts: { top: 'tee' } });
    const hooded = (b: number) => new Flexoid({ frame: 'feminine', body: { bust: b }, parts: { top: 'hoodie' } });
    const [h0, h1] = [hooded(0), hooded(0.6)];
    expect(ink(dressed)).toBeGreaterThan(ink(flatTee) + 200);
    expect(ink(h1)).toBe(ink(h0));
    for (const f of [plated, flatTee, h0, h1]) f.dispose();
    // a fuller bust stands further off the chest and sits lower
    const full = new Flexoid({ frame: 'feminine', body: { bust: 1 } });
    expect(full.rig.bust!.depth).toBeGreaterThan(bust.depth * 1.3);
    expect(full.rig.bust!.apexY).toBeLessThan(bust.apexY);
    for (const f of [she, flat, dressed, full]) f.dispose();
  });

  it('draws a face no harder than it is, and a woman\'s lashes full', () => {
    // how much ink and shade is on the face: the mean darkness of its texture, on the same head at the same size
    // (a skin colour of its own, so that no face painted by an earlier test at another size is handed back from the cache)
    const inked = (config: FlexoidConfig): number => {
      const f = new Flexoid({ parts: {}, colors: { skin: '#c7a17e' }, ...config }, { faceResolution: 256 });
      const image = (f.getMeshes('body').find((m) => m.name === 'body_head')!.material as any).map.image;
      const data = image.data as Uint8Array;
      expect(image.width).toBe(256);
      let n = 0;
      for (let i = 0; i < data.length; i += 4) n += 255 - Math.max(data[i], data[i + 1], data[i + 2]);
      f.dispose();
      return n / (data.length / 4);
    };
    // an ordinary face is its features and little else: the lines across the cheeks and up the nose are a hard face's
    const none = inked({ face: { lines: 'none' } });
    const light = inked({ face: { lines: 'light' } });
    const heavy = inked({ face: { lines: 'heavy' } });
    const aged = inked({ face: { lines: 'aged' } });
    expect(light).toBeGreaterThanOrEqual(none);
    expect(light - none).toBeLessThan(0.25 * (heavy - none));
    expect(aged).toBeGreaterThan(heavy);
    // the lashes: plain unless asked for, full on the feminine frame at every age, and following the frame when it changes
    expect(new Set(FACE_OPTIONS.lashes)).toEqual(new Set(['plain', 'full']));
    expect(inked({ face: { lashes: 'full' } }) - inked({ face: { lashes: 'plain' } })).toBeGreaterThan(5 * (light - none));
    expect(inked({})).toBe(inked({ face: { lashes: 'plain' } }));
    for (const age of AGES) {
      const she = new Flexoid({ age, frame: 'feminine' }, { faceResolution: 64 });
      const he = new Flexoid({ age, frame: 'masculine' }, { faceResolution: 64 });
      expect(she.getFace().lashes, age).toBe('full');
      expect(he.getFace().lashes, age).toBe('plain');
      expect(new Flexoid({ age, frame: 'feminine', face: { lashes: 'plain' } }, { faceResolution: 64 }).getFace().lashes).toBe('plain');
      he.setPerson({ frame: 'feminine' });
      expect(he.getFace().lashes).toBe('full');
      expect(he.getFace().lines).toBe(she.getFace().lines);
      he.setPerson({ frame: 'masculine' });
      expect(he.getFace().lashes).toBe('plain');
      she.dispose();
      he.dispose();
    }
    // a random character's lashes go with its body, and take no draw of their own
    for (let seed = 1; seed <= 12; seed++) {
      const c = randomConfig(seed);
      expect(c.face!.lashes, `seed ${seed}`).toBe(c.body!.bust ? 'full' : 'plain');
    }
    // every preset with a bust is drawn with them
    for (const [name, preset] of Object.entries(PRESETS)) {
      const bust = preset.body?.bust ?? (preset.age === 'child' ? 0 : personBody(preset).bust);
      if (bust > 0) expect({ ...personFace(preset), ...preset.face }.lashes, name).toBe('full');
    }
  });

  it('builds every kind of person, dressed', () => {
    const parts = { hair: 'short', top: 'coverall', bottom: 'coverall', boots: 'workboots', harness: 'apron', belt: 'toolbelt', hat: 'flatcap' };
    for (const age of AGES) {
      for (const build of BUILDS) {
        for (const frame of FRAMES) {
          const f = new Flexoid({ age, build, frame, parts });
          check(f, `${age} ${build} ${frame}`);
          f.dispose();
        }
      }
    }
  });

  it('greys and lines an elder, and remembers who it is', () => {
    const f = new Flexoid({ age: 'elder', build: 'slight', frame: 'feminine', parts: { hair: 'bun' } });
    expect(f.getFace().lines).toBe('aged');
    expect(f.toJSON().colors?.hair).toBe('#9a9a9a');
    const json = JSON.parse(JSON.stringify(f.toJSON())) as FlexoidConfig;
    expect(json).toMatchObject({ age: 'elder', build: 'slight', frame: 'feminine' });
    const g = new Flexoid(json);
    expect(g.toJSON()).toEqual(f.toJSON());
    expect(g.getBody()).toEqual(f.getBody());
    // changing who it is moves the sliders, the face and grey hair with it
    g.setPerson({ age: 'adult' });
    expect(g.getPerson()).toEqual({ age: 'adult', build: 'slight', frame: 'feminine' });
    expect(g.getBody()).toEqual(personBody({ age: 'adult', build: 'slight', frame: 'feminine' }));
    expect(g.getFace().lines).toBe('light');
    expect(g.toJSON().colors?.hair).not.toBe('#9a9a9a');
    g.setPerson({ age: 'child' });
    expect(g.getFace().lines).toBe('none');
    expect(g.getBody().height).toBeLessThan(1.45);
    f.dispose();
    g.dispose();
  });

  it('bends an elder in every clip but the T-pose', () => {
    const lean = (cfg: FlexoidConfig, clip: 'Idle' | 'Walk' | 'TPose') => {
      const f = new Flexoid(cfg);
      f.play(clip, { fade: 0 });
      f.update(0.4);
      f.object.updateMatrixWorld(true);
      const at = (bone: 'Head' | 'Hips') => f.bones[bone].getWorldPosition(f.bones.Root.position.clone());
      const out = (at('Head').z - at('Hips').z) / f.getBody().height;
      f.dispose();
      return out;
    };
    for (const clip of ['Idle', 'Walk'] as const) expect(lean({ age: 'elder' }, clip), clip).toBeGreaterThan(lean({}, clip) + 0.03);
    expect(lean({ age: 'elder' }, 'TPose')).toBeCloseTo(lean({ body: { height: personBody({ age: 'elder' }).height } }, 'TPose'), 3);
    // posture is a slider like any other
    expect(lean({ body: { stoop: 1 } }, 'Idle')).toBeGreaterThan(lean({ body: { stoop: 0.5 } }, 'Idle'));
  });

  it('has ordinary people ready-made in every world', () => {
    const cat = describeCatalogue();
    for (const group of PRESET_GROUPS) {
      expect(group.everyday.length, group.label).toBeGreaterThan(1);
      for (const name of group.everyday) {
        const e = EVERYDAY_PRESETS[name];
        expect(PRESETS[name]).toBe(e.config);
        expect(e.theme).toBe(group.theme);
        expect(e.about.length, name).toBeGreaterThan(30);
        expect(cat.presets.find((p) => p.name === name)).toMatchObject({ theme: e.theme, walk: e.walk, about: e.about });
        // dressed from their own world, in colours those parts have
        for (const [slot, def] of Object.entries(wornBy(e.config)) as [SlotId, PartDef][]) {
          expect(!def.themes || def.themes.includes(e.theme), `${name} ${slot}/${def.id}`).toBe(true);
          const sel = e.config.parts![slot];
          if (typeof sel === 'object' && sel?.colors) for (const ch of Object.keys(sel.colors)) expect(def.channels[ch], `${name} ${slot}/${def.id}.${ch}`).toBeTruthy();
        }
        expect(findClashes(wornBy(e.config)), name).toEqual([]);
        expect(validateConfig(e.config, e.theme).changes, name).toEqual([]);
        // an ordinary person says who they are and leaves most sliders alone
        expect(e.config.age ?? e.config.build ?? e.config.frame, name).toBeTruthy();
        expect(e.config.build, name).not.toBe('heroic');
      }
    }
    const everyday = Object.values(EVERYDAY_PRESETS);
    for (const age of AGES) expect(everyday.some((e) => (e.config.age ?? 'adult') === age), age).toBe(true);
    expect(new Set(everyday.map((e) => e.config.colors?.skin)).size).toBeGreaterThan(6);
    expect(everyday.filter((e) => e.config.frame === 'feminine').length).toBeGreaterThan(5);
  });

  it('round-trips the everyday presets through JSON', () => {
    for (const [name, e] of Object.entries(EVERYDAY_PRESETS)) {
      const a = new Flexoid(e.config);
      const json = JSON.parse(JSON.stringify(a.toJSON())) as FlexoidConfig;
      const b = new Flexoid(json);
      expect(b.toJSON(), name).toEqual(a.toJSON());
      expect(b.stats(), name).toEqual(a.stats());
      a.dispose();
      b.dispose();
    }
  });

  it('draws the people of a walk of life, in every world', () => {
    for (const theme of THEMES) {
      for (const walk of WALKS) {
        for (let seed = 1; seed <= 8; seed++) {
          const cfg = randomConfig(seed, { theme, walk });
          const what = `${theme} ${walk} ${seed}`;
          expect(randomConfig(seed, { theme, walk }), what).toEqual(cfg);
          expect(randomPerson(seed, { theme, walk }), what).toEqual(cfg);
          expect(AGES.includes(cfg.age!) && BUILDS.includes(cfg.build!) && FRAMES.includes(cfg.frame!), what).toBe(true);
          const worn = wornBy(cfg);
          expect(worn.top && worn.bottom && worn.boots, `${what} is dressed`).toBeTruthy();
          for (const [slot, def] of Object.entries(worn) as [SlotId, PartDef][]) {
            expect(!def.themes || def.themes.includes(theme), `${what} ${slot}/${def.id} belongs`).toBe(true);
            expect(def.walks?.length, `${what} ${slot}/${def.id} is worn by someone`).not.toBe(0);
            // only the clothes everyone needs are borrowed from another walk of life
            if (!['top', 'bottom', 'boots'].includes(slot)) expect(!def.walks || def.walks.includes(walk), `${what} ${slot}/${def.id} suits`).toBe(true);
            if (!['guard', 'rogue', 'traveller', 'gentry'].includes(walk) || cfg.age === 'child') expect(def.tags ?? [], `${what} ${slot}/${def.id}`).not.toContain('weapon');
          }
          if (worn.top!.tags?.includes('onepiece')) expect(worn.bottom!.id, what).toBe(worn.top!.id);
          else expect(worn.bottom!.tags ?? [], what).not.toContain('onepiece');
          expect(worn.bottom!.id, what).not.toBe('briefs');
          if (cfg.age === 'child' || cfg.frame === 'feminine') expect(worn.beard, what).toBeUndefined();
          expect(findClashes(worn), what).toEqual([]);
          expect(validateConfig(cfg, theme).changes, what).toEqual([]);
          expect(SKIN_TONES.slice(0, 8), what).toContain(cfg.colors!.skin);
        }
      }
    }
  });

  it('builds them, and keeps to what it is told about them', () => {
    let n = 0;
    for (const theme of THEMES) {
      for (const walk of WALKS) {
        if (n++ % 3) continue;
        const f = new Flexoid(randomConfig(n, { theme, walk }));
        check(f, `${theme} ${walk}`);
        f.dispose();
      }
    }
    for (let seed = 1; seed <= 20; seed++) {
      expect(randomConfig(seed, { walk: 'guard', age: 'child' }).age).toBe('child');
      expect(randomConfig(seed, { age: 'elder', build: 'heavy', frame: 'feminine' })).toMatchObject({ age: 'elder', build: 'heavy', frame: 'feminine' });
      // an option changes that one thing about the person, not who else they are
      const a = randomConfig(seed, { walk: 'townsfolk' });
      const b = randomConfig(seed, { walk: 'townsfolk', build: 'slight' });
      expect(b.age).toBe(a.age);
      expect(b.frame).toBe(a.frame);
      expect(b.colors).toEqual(a.colors);
    }
    // without a walk of life or a word about the person it is the generator it always was
    expect(randomConfig(7, { theme: 'modern' })).not.toHaveProperty('age');
  });

  it('makes a crowd of many kinds', () => {
    const crowd = Array.from({ length: 240 }, (_, i) => randomConfig(i + 1, { theme: 'historic', walk: 'townsfolk' }));
    const count = <T>(of: (c: FlexoidConfig) => T) => {
      const m = new Map<T, number>();
      for (const c of crowd) m.set(of(c), (m.get(of(c)) ?? 0) + 1);
      return m;
    };
    const skin = count((c) => c.colors!.skin);
    expect(skin.size).toBe(8);
    for (const n of skin.values()) expect(n).toBeGreaterThan(12);
    const ages = count((c) => c.age);
    expect(ages.get('adult')!).toBeGreaterThan(130);
    expect(ages.get('elder')!).toBeGreaterThan(20);
    expect(ages.get('child')!).toBeGreaterThan(10);
    const builds = count((c) => c.build);
    expect(builds.get('heroic') ?? 0).toBe(0);
    for (const b of ['slight', 'average', 'heavy'] as const) expect(builds.get(b)!, b).toBeGreaterThan(25);
    const frames = count((c) => c.frame);
    expect(Math.abs(frames.get('feminine')! - 120)).toBeLessThan(30);
    expect(count((c) => c.colors!.hair).size).toBeGreaterThan(6);
    // elders are grey or white, nine in ten
    const old = crowd.filter((c) => c.age === 'elder');
    expect(old.filter((c) => ['#9a9a9a', '#f3efe6'].includes(c.colors!.hair!)).length).toBeGreaterThan(old.length * 0.7);
    // a skirt or a dress on a man is the exception
    const men = crowd.filter((c) => c.frame === 'masculine' && c.age !== 'child');
    const skirted = men.filter((c) => ['longskirt', 'skirt'].includes(typeof c.parts!.bottom === 'string' ? c.parts!.bottom : (c.parts!.bottom?.id ?? '')));
    expect(skirted.length).toBeLessThan(men.length * 0.2);
    expect(count((c) => JSON.stringify(c.parts)).size).toBeGreaterThan(220);
  });
});

describe('catalogue as data', () => {
  type Schema = { type?: unknown; enum?: unknown[]; properties?: Record<string, Schema>; required?: string[]; additionalProperties?: unknown; description?: string };
  /** What a strict response format refuses or caps: unions, optional keys, open objects, bounds. */
  function refused(s: Schema, path = '$'): string[] {
    const bad = ['anyOf', 'oneOf', 'allOf', 'not', '$ref', 'minimum', 'maximum', 'pattern', 'minLength', 'maxLength'].filter((k) => k in s).map((k) => `${path}: ${k}`);
    if (typeof s.type !== 'string') bad.push(`${path}: type ${JSON.stringify(s.type)}`);
    if (s.enum && new Set(s.enum.map((e) => String(e).toLowerCase())).size !== s.enum.length) bad.push(`${path}: enum values differ only in case`);
    if (s.type !== 'object') return bad;
    if (s.additionalProperties !== false) bad.push(`${path}: open object`);
    if (JSON.stringify(s.required) !== JSON.stringify(Object.keys(s.properties ?? {}))) bad.push(`${path}: optional keys`);
    for (const [k, v] of Object.entries(s.properties ?? {})) bad.push(...refused(v, `${path}.${k}`));
    return bad;
  }
  /** Some answer the schema allows, sliders out of range included. */
  function answer(s: Schema, r: () => number): unknown {
    if (s.type === 'object') return Object.fromEntries(Object.entries(s.properties!).map(([k, v]) => [k, answer(v, r)]));
    if (s.enum) return s.enum[Math.floor(r() * s.enum.length)];
    if (s.type === 'number') return r() * 3;
    return r() < 0.4 ? '' : '#' + Math.floor(r() * 0xffffff).toString(16).padStart(6, '0');
  }

  it('says of every part what it is and who would wear it', () => {
    for (const slot of SLOTS) {
      for (const part of listParts(slot)) {
        expect(part.about, `${slot}/${part.id}`).toMatch(/^[A-Z].{25,}\.$/);
        for (const walk of part.walks ?? []) expect(WALKS, `${slot}/${part.id}`).toContain(walk);
      }
    }
    for (const p of BODY_PARAMS) expect(p.about, p.key).toMatch(/^[A-Z0-9].{5,}\.$/);
  });

  it('describes one world, or all of them, as plain JSON', () => {
    for (const theme of [null, ...THEMES]) {
      const cat = describeCatalogue(theme);
      expect(JSON.parse(JSON.stringify(cat)), `${theme}`).toEqual(cat);
      expect(cat.slots.map((s) => s.id)).toEqual([...SLOTS]);
      for (const slot of cat.slots) {
        expect(slot.parts.map((p) => p.id), `${theme} ${slot.id}`).toEqual(listParts(slot.id, theme).map((p) => p.id));
        for (const part of slot.parts) {
          if (theme) expect(part.themes, `${slot.id}/${part.id}`).toContain(theme);
          expect(Object.keys(part.channels), `${slot.id}/${part.id}`).toEqual(Object.keys(getPart(slot.id, part.id)!.channels));
        }
      }
      expect(cat.body.map((b) => b.key)).toEqual(BODY_PARAMS.map((p) => p.key));
      expect(cat.face.map((f) => f.key)).toEqual(Object.keys(FACE_OPTIONS));
      expect(cat.presets.map((p) => p.name)).toEqual(PRESET_GROUPS.filter((g) => !theme || g.theme === theme).flatMap((g) => g.names));
      // the text for a prompt names every part, and is a fraction of the JSON
      const text = catalogueText(theme);
      for (const slot of cat.slots) for (const part of slot.parts) expect(text, `${slot.id}/${part.id}`).toContain(`\n- ${part.id}: ${part.about}`);
      expect(text.length).toBeLessThan(JSON.stringify(cat).length / 2);
    }
    expect(describeCatalogue().clashes.length).toBe(CLASHES.length);
    for (const clash of describeCatalogue().clashes) expect(clash.a.ids.length * clash.b.ids.length, clash.why).toBeGreaterThan(0);
  });

  it('gives a schema a strict response format accepts', () => {
    for (const theme of [null, ...THEMES]) {
      for (const colors of ['none', 'main', 'all'] as const) {
        const schema = configSchema(theme, { colors }) as Schema;
        expect(refused(schema), `${theme} ${colors}`).toEqual([]);
        const parts = schema.properties!.parts.properties!;
        for (const slot of SLOTS) {
          const ids = listParts(slot, theme).map((p) => p.id);
          if (!ids.length) expect(parts[slot], `${theme} ${slot}`).toBeUndefined();
          else expect((colors === 'none' ? parts[slot] : parts[slot].properties!.id).enum, `${theme} ${slot}`).toEqual(slot === 'bottom' ? ids : [...ids, 'none']);
        }
      }
    }
    expect(Object.keys((configSchema('scifi', { sliders: ['height', 'waist'] }) as Schema).properties!.body.properties!)).toEqual(['height', 'waist']);
  });

  it('builds whatever fits the schema, once validated', () => {
    for (const theme of THEMES) {
      for (const colors of ['main', 'all'] as const) {
        const r = rng(theme.length * 7 + colors.length);
        const { config, changes } = validateConfig(answer(configSchema(theme, { colors }) as Schema, r), theme);
        // nothing in an answer is an unknown key, slot or part: only sliders are clamped, colours and clashes dropped
        for (const c of changes) expect(c.problem, c.path).toMatch(/^(out of range|no such colour|cannot be worn)/);
        for (const slot of SLOTS) {
          const sel = config.parts?.[slot];
          if (!sel) continue;
          const def = getPart(slot, typeof sel === 'string' ? sel : sel.id)!;
          expect(def.themes?.includes(theme) ?? true, `${theme} ${slot}/${def.id}`).toBe(true);
          if (typeof sel !== 'string') for (const [ch, col] of Object.entries(sel.colors ?? {})) expect(def.channels[ch] && col, `${slot}/${def.id}.${ch}`).toMatch(/^#[0-9a-f]{6}$/);
        }
        expect(validateConfig(config, theme)).toEqual({ config, changes: [] });
        const f = new Flexoid(config);
        check(f, `${theme} answer`);
        f.dispose();
      }
    }
  });

  it('repairs a config and says what it changed', () => {
    const { config, changes } = validateConfig(
      {
        body: { height: 9, waist: 'wide', wingspan: 2, chest: 1, bust: null },
        colors: { skin: 'F80', hair: 'blonde', aura: '#ffffff', eyes: '' },
        face: { mouth: 'grin', eyes: 'narrow' },
        parts: {
          hat: 'Top Hat', // a label
          top: { id: 'TUNIC', colors: { main: '#AABBCC', sparkle: '#ffffff', trim: 'gold' }, mood: 'smug' },
          bottom: 'none',
          boots: 'sneakers', // present day
          mask: 'plague',
          glasses: 'round', // the plague mask has eye pieces
          cape: 'wings',
          tail: 'fox',
          gloves: null,
        },
        condition: 'filthy',
        detail: 9,
        notes: 'a plague doctor',
      },
      'historic',
    );
    expect(config).toEqual({
      body: { height: BODY_PARAMS.find((p) => p.key === 'height')!.max, chest: 1 },
      colors: { skin: '#ff8800' },
      face: { eyes: 'narrow' },
      parts: { hat: 'tophat', top: { id: 'tunic', colors: { main: '#aabbcc' } }, bottom: 'briefs', boots: null, mask: 'plague', glasses: null, cape: null, gloves: null },
      detail: 2,
    });
    const said = Object.fromEntries(changes.map((c) => [c.path, c.problem]));
    expect(Object.keys(said).sort()).toEqual(
      ['body.height', 'body.waist', 'body.wingspan', 'colors.aura', 'colors.hair', 'colors.skin', 'condition', 'detail', 'face.mouth', 'notes', 'parts.boots', 'parts.bottom', 'parts.cape', 'parts.glasses', 'parts.hat', 'parts.tail', 'parts.top', 'parts.top.colors.main', 'parts.top.colors.sparkle', 'parts.top.colors.trim', 'parts.top.mood'].sort(),
    );
    expect(said['parts.hat']).toBe('id repaired');
    expect(said['parts.boots']).toMatch(/^not a historic/);
    expect(said['parts.glasses']).toMatch(/^cannot be worn with mask plague/);
    expect(said['parts.cape']).toBe('no such part');
    expect(said['body.height']).toMatch(/^out of range/);
    // a second pass finds nothing left to do
    expect(validateConfig(config, 'historic')).toEqual({ config, changes: [] });
    expect(validateConfig('a knight').config).toEqual({ parts: { bottom: 'briefs' } });
  });

  it('knows what cannot be worn together, by tag', () => {
    const worn = (parts: Partial<Record<(typeof SLOTS)[number], string>>) => validateConfig({ parts: { bottom: 'jeans', ...parts } }).config.parts!;
    expect(worn({ hat: 'spacehelmet', mask: 'rebreather', beard: 'long' })).toMatchObject({ hat: 'spacehelmet', mask: null, beard: null });
    expect(worn({ hat: 'knight', beard: 'long' })).toMatchObject({ hat: 'knight', beard: 'long' });
    expect(worn({ mask: 'bandit', beard: 'goatee' })).toMatchObject({ mask: 'bandit', beard: null });
    expect(worn({ mask: 'veil', beard: 'goatee' })).toMatchObject({ mask: 'veil', beard: 'goatee' });
    expect(worn({ mask: 'veil', beard: 'chops' })).toMatchObject({ mask: 'veil', beard: null });
    expect(worn({ shoulders: 'pauldrons', harness: 'guard' })).toMatchObject({ shoulders: 'pauldrons', harness: null });
    expect(findClashes({ hat: getPart('hat', 'cap'), mask: getPart('mask', 'gasmask'), glasses: getPart('glasses', 'round') }).map((c) => c.drop)).toEqual(['glasses']);
  });

  it('leaves presets and good configs as they are', () => {
    for (const [name, preset] of Object.entries(PRESETS)) expect(validateConfig(preset).changes, name).toEqual([]);
    for (const name of ['Knight', 'Caravaneer']) {
      const a = new Flexoid(PRESETS[name]);
      const b = new Flexoid(validateConfig(a.toJSON()).config);
      expect(b.toJSON(), name).toEqual(a.toJSON());
      a.dispose();
      b.dispose();
    }
  });
});

describe('animation', () => {
  it('bakes every clip with finite, loopable keys', () => {
    for (const body of Object.values(BODIES)) {
      const f = new Flexoid({ body });
      for (const name of Flexoid.animations) {
        const clip = f.getClip(name);
        expect(clip.duration).toBeCloseTo(CLIP_INFO[name].duration, 5);
        for (const track of clip.tracks) {
          for (const v of track.values) if (!isFinite(v)) throw new Error(`${name}: ${track.name} has a non-finite key`);
          if (CLIP_INFO[name].loop) {
            const n = track.getValueSize();
            const first = Array.from(track.values.slice(0, n));
            const last = Array.from(track.values.slice(-n));
            first.forEach((v, i) => expect(Math.abs(Math.abs(v) - Math.abs(last[i])), `${name}: ${track.name} loops`).toBeLessThan(1e-4));
          }
        }
      }
    }
  });

  it('files every clip in a group and has the staples games ask for', () => {
    for (const name of Flexoid.animations) expect(CLIP_GROUPS, name).toContain(CLIP_INFO[name].group);
    for (const group of CLIP_GROUPS) expect(Flexoid.animations.some((n) => CLIP_INFO[n].group === group), group).toBe(true);
    for (const name of ['Idle', 'Walk', 'Run', 'Jump', 'Sneak', 'Climb', 'Talk', 'Nod', 'Point', 'PickUp', 'Interact', 'Give', 'Punch', 'Hit', 'Die'] as const) {
      expect(Flexoid.animations, name).toContain(name);
    }
    for (const name of ['WalkBack', 'StrafeLeft', 'StrafeRight', 'Sprint', 'TurnLeft', 'TurnRight', 'Land', 'Roll', 'Crawl', 'Swim', 'Hang', 'Mantle'] as const) {
      expect(Flexoid.animations, name).toContain(name);
    }
    for (const name of ['Slash', 'Stab', 'Parry', 'Knockdown', 'GetUp', 'AimPistol', 'AimRifle', 'Reload', 'Chop', 'Mine', 'Fish', 'Eat', 'Drive', 'Ride'] as const) {
      expect(Flexoid.animations, name).toContain(name);
    }
    expect(Flexoid.animations.length).toBeGreaterThan(110);
  });

  it('says how the character moves while a clip plays', () => {
    for (const name of Flexoid.animations) {
      const info = CLIP_INFO[name];
      if (info.heading !== undefined) expect(info.speed, `${name}: a heading goes with a speed`).toBeGreaterThan(0);
      if (info.holds || info.ends || info.turn) expect(info.loop, `${name}: ends somewhere else, so it cannot loop`).toBe(false);
    }
    expect(CLIP_INFO.Walk.heading ?? 0).toBe(0);
    expect(CLIP_INFO.WalkBack.heading).toBe(180);
    expect(CLIP_INFO.StrafeLeft.heading).toBe(90);
    expect(CLIP_INFO.StrafeRight.heading).toBe(-90);
    expect(CLIP_INFO.TurnLeft.turn).toBe(90);
    expect(CLIP_INFO.TurnRight.turn).toBe(-90);
    expect(CLIP_INFO.Mantle.ends?.[1]).toBeGreaterThan(1.5);
    expect(CLIP_INFO.Sprint.speed!).toBeGreaterThan(CLIP_INFO.Run.speed!);
  });

  it('gets up from where a knockdown leaves the body', () => {
    const f = new Flexoid(PRESETS.Adventurer);
    const pose = (name: 'Knockdown' | 'Die' | 'GetUp', at: 'start' | 'end') => {
      const clip = f.getClip(name);
      return clip.tracks.map((tr) => {
        const n = tr.getValueSize();
        return Array.from(at === 'start' ? tr.values.slice(0, n) : tr.values.slice(-n));
      });
    };
    const up = pose('GetUp', 'start');
    const names = f.getClip('GetUp').tracks.map((tr) => tr.name);
    for (const from of ['Knockdown', 'Die'] as const) {
      const down = pose(from, 'end');
      names.forEach((track, i) => {
        // the cape and the arms settle their own way; the body, legs and where it lies must agree
        if (!/^(Hips|Spine|Chest|.*UpperLeg|.*LowerLeg)\./.test(track)) return;
        const same = track.endsWith('.position') ? Math.hypot(...up[i].map((v, k) => v - down[i][k])) : 1 - Math.abs(up[i].reduce((s, v, k) => s + v * down[i][k], 0));
        expect(same, `${from} → GetUp: ${track}`).toBeLessThan(track.endsWith('.position') ? 0.03 : 0.01);
      });
    }
  });

  it('leaves out keys a player can put back, without moving anything', () => {
    const f = new Flexoid(PRESETS.Adventurer);
    for (const name of ['Idle', 'Run', 'Slash', 'Swim'] as const) {
      const full = bakeClip(name, f.rig, 0);
      const lean = bakeClip(name, f.rig);
      const keys = (c: typeof full) => c.tracks.reduce((s, tr) => s + tr.times.length, 0);
      expect(keys(lean), name).toBeLessThan(keys(full) * (name === 'Idle' ? 0.7 : 1));
      lean.tracks.forEach((tr, i) => {
        const ref = full.tracks[i];
        expect(tr.name).toBe(ref.name);
        expect(tr.times[tr.times.length - 1]).toBeCloseTo(ref.times[ref.times.length - 1], 5);
        const n = tr.getValueSize();
        const a = (tr as any).createInterpolant();
        for (let k = 0; k < ref.times.length; k++) {
          const got = a.evaluate(ref.times[k]);
          if (n === 4) {
            let dot = 0;
            for (let s = 0; s < 4; s++) dot += got[s] * ref.values[k * 4 + s];
            // within a fifth of a degree of the frame it replaces
            expect(1 - Math.abs(dot), `${name}: ${tr.name} at ${ref.times[k]}`).toBeLessThan(2e-6);
          } else {
            for (let s = 0; s < n; s++) expect(Math.abs(got[s] - ref.values[k * n + s])).toBeLessThan(0.002);
          }
        }
      });
    }
  });

  it('sends hands where a clip reaches for them', () => {
    for (const body of [BODIES.default, BODIES.chibi]) {
      const f = new Flexoid({ body });
      const at = (bone: 'LeftHand' | 'RightHand' | 'LeftLowerLeg' | 'Head') => f.bones[bone].getWorldPosition(f.bones.Root.position.clone());
      const h = f.getBody().height;
      // clapping: the wrists meet and part
      f.play('Clap', { fade: 0 });
      let near = Infinity;
      let far = 0;
      for (let i = 0; i < 24; i++) {
        f.update(1 / 30);
        f.object.updateMatrixWorld(true);
        const d = at('LeftHand').distanceTo(at('RightHand')) / h;
        near = Math.min(near, d);
        far = Math.max(far, d);
      }
      expect(near).toBeLessThan(0.06);
      expect(far).toBeGreaterThan(0.14);
      // kneeling: a hand rests on the raised knee
      f.play('Kneel', { fade: 0 });
      f.update(0.5);
      f.object.updateMatrixWorld(true);
      expect(at('LeftHand').distanceTo(at('LeftLowerLeg')) / h).toBeLessThan(0.12);
      // saluting: the hand comes up beside the head
      f.play('Salute', { fade: 0 });
      f.update(0.9);
      f.object.updateMatrixWorld(true);
      expect(at('RightHand').distanceTo(at('Head')) / h).toBeLessThan(0.2);
      expect(at('RightHand').y).toBeGreaterThan(at('Head').y - 0.05 * h);
    }
  });

  const TOWNSFOLK: FlexoidConfig[] = [{}, { body: BODIES.chibi }, { age: 'elder', build: 'heavy' }, { frame: 'feminine', build: 'slight' }];

  it('stands a crowd about quietly: arms by the sides or hands together, and less going on than in Idle', () => {
    const CALM = ['Stand', 'StandEasy', 'HandsClasped'] as const;
    for (const name of CALM) expect(CLIP_INFO[name], name).toMatchObject({ group: 'Basics', loop: true });
    for (const config of TOWNSFOLK) {
      const f = new Flexoid(config, { faceResolution: 64 });
      const h = f.getBody().height;
      const at = (bone: (typeof BONE_NAMES)[number]) => f.bones[bone].getWorldPosition(new Vector3());
      // over one loop: how far apart the hands get, how far each wanders, whether the feet stay, and where the hips are over them
      const watch = (name: ClipName) => {
        const N = 48;
        const box = [0, 1].map(() => ({ lo: new Vector3().setScalar(Infinity), hi: new Vector3().setScalar(-Infinity) }));
        const stood: Vector3[] = [];
        const seen = { apart: 0, wander: 0, feet: 0, lean: 0, ahead: Infinity, low: Infinity, high: -Infinity };
        f.play(name, { fade: 0 });
        for (let i = 0; i < N; i++) {
          f.update(i ? CLIP_INFO[name].duration / N : 0);
          f.object.updateMatrixWorld(true);
          const hands = [at('LeftHand'), at('RightHand')];
          const feet = [at('LeftFoot'), at('RightFoot')];
          if (!i) stood.push(...feet);
          hands.forEach((p, k) => (box[k].lo.min(p), box[k].hi.max(p)));
          seen.apart = Math.max(seen.apart, hands[0].distanceTo(hands[1]) / h);
          feet.forEach((p, k) => (seen.feet = Math.max(seen.feet, p.distanceTo(stood[k]) / h)));
          seen.lean += (at('Hips').x - (feet[0].x + feet[1].x) / 2) / h / N;
          for (const p of hands) {
            seen.ahead = Math.min(seen.ahead, (p.z - at('Hips').z) / h);
            seen.low = Math.min(seen.low, (p.y - at('Hips').y) / h);
            seen.high = Math.max(seen.high, (p.y - at('Chest').y) / h);
          }
        }
        seen.wander = Math.max(...box.map((b) => b.hi.distanceTo(b.lo))) / h;
        return seen;
      };
      const idle = watch('Idle');
      const calm = Object.fromEntries(CALM.map((name) => [name, watch(name)]));
      for (const name of CALM) {
        expect(calm[name].apart, `${name}: the hands nearer the body than Idle's`).toBeLessThan(idle.apart - 0.02);
        expect(calm[name].wander, `${name}: the hands hardly move`).toBeLessThan(idle.wander * 0.8);
        expect(calm[name].feet, `${name}: the feet stay where they are`).toBeLessThan(0.002);
      }
      // Idle has its weight on the right leg, StandEasy on the left, Stand on both: a crowd need not all lean one way
      expect(idle.lean).toBeLessThan(-0.02);
      expect(calm.StandEasy.lean).toBeGreaterThan(0.02);
      expect(Math.abs(calm.Stand.lean)).toBeLessThan(0.012);
      // clasped: the wrists together all the way round, in front of the hips and below the chest
      expect(calm.HandsClasped.apart).toBeLessThan(0.08);
      expect(calm.HandsClasped.ahead).toBeGreaterThan(0.03);
      expect(calm.HandsClasped.low).toBeGreaterThan(-0.1);
      expect(calm.HandsClasped.high).toBeLessThan(-0.05);
      f.dispose();
    }
  });

  it('mends a machine with one hand braced on it, and argues with a finger, open hands and a chop', () => {
    expect(CLIP_INFO.Repair).toMatchObject({ group: 'Work', loop: true, hands: { R: { grip: 'handle' }, L: { grip: 'fixed' } } });
    expect(CLIP_INFO.Argue).toMatchObject({ group: 'Talk', loop: true, gesture: 'both' });
    expect(CLIP_INFO.Argue.hands).toBeUndefined();
    for (const config of TOWNSFOLK) {
      const f = new Flexoid(config, { faceResolution: 64 });
      const h = f.getBody().height;
      const at = (bone: (typeof BONE_NAMES)[number]) => f.bones[bone].getWorldPosition(new Vector3());
      const put = (name: ClipName, u: number) => {
        f.play(name, { fade: 0 });
        f.update(u * CLIP_INFO[name].duration);
        f.object.updateMatrixWorld(true);
      };
      const span = (pts: Vector3[]) => pts.reduce((hi, p) => hi.max(p), new Vector3().setScalar(-Infinity)).distanceTo(pts.reduce((lo, p) => lo.min(p), new Vector3().setScalar(Infinity))) / h;
      // the wrench goes round a bolt: the hand travels, the far end of the wrench stays on the bolt, and the other hand stays on the machine
      const hand: Vector3[] = [];
      const jaw: Vector3[] = [];
      const braced: Vector3[] = [];
      for (let i = 0; i <= 20; i++) {
        put('Repair', (i / 20) * 0.55);
        const grip = f.grips.R.getWorldPosition(new Vector3());
        hand.push(grip);
        jaw.push(new Vector3(0, 0.16 * f.rig.K, 0).applyQuaternion(f.grips.R.getWorldQuaternion(new Quaternion())).add(grip));
      }
      for (let i = 0; i < 20; i++) {
        put('Repair', i / 20);
        braced.push(f.grips.L.getWorldPosition(new Vector3()));
        expect(braced[i].y, 'the work is at chest height').toBeGreaterThan(at('Chest').y - 0.06 * h);
        expect(braced[i].z - at('Chest').z, 'and at arm\'s length').toBeGreaterThan(0.15 * h);
      }
      expect(span(hand)).toBeGreaterThan(0.05);
      expect(span(jaw)).toBeLessThan(0.02);
      expect(span(braced)).toBeLessThan(0.02);
      // the jab: the right hand far out in front with one finger, the left fist on the hip
      put('Argue', 0.07);
      expect((at('RightHand').z - at('Chest').z) / h).toBeGreaterThan(0.22);
      expect(at('LeftHand').distanceTo(at('Hips')) / h).toBeLessThan(0.17);
      const bend = (finger: 'Index' | 'Middle') => 2 * Math.acos(Math.min(1, Math.abs(f.bones[`Right${finger}Proximal`].quaternion.w)));
      expect(bend('Index')).toBeLessThan(0.2);
      expect(bend('Middle')).toBeGreaterThan(1);
      // both hands thrown wide
      put('Argue', 0.55);
      expect(at('LeftHand').distanceTo(at('RightHand')) / h).toBeGreaterThan(0.4);
      // the edge of a hand on the other palm, twice, lifted between
      const over = [0.79, 0.84, 0.9].map((u) => (put('Argue', u), { apart: at('LeftHand').distanceTo(at('RightHand')) / h, up: (at('RightHand').y - at('LeftHand').y) / h }));
      for (const blow of [over[0], over[2]]) {
        expect(blow.apart).toBeLessThan(0.1);
        expect(over[1].up - blow.up).toBeGreaterThan(0.05);
      }
      f.dispose();
    }
  });

  it('plays and keeps feet on the floor', () => {
    const f = new Flexoid(PRESETS.Adventurer);
    f.play('Walk', { fade: 0 });
    for (let i = 0; i < 40; i++) {
      f.update(1 / 30);
      f.object.updateMatrixWorld(true);
      for (const side of ['Left', 'Right'] as const) {
        const y = f.bones[`${side}Foot`].getWorldPosition(f.bones.Root.position.clone()).y;
        expect(y).toBeGreaterThan(0.03);
        expect(y).toBeLessThan(0.45);
      }
    }
  });
});

describe('things in hands', () => {
  /** A grip point's place and axes in the character's space, at a moment of a clip. */
  const gripAt = (f: Flexoid, hand: 'L' | 'R', clip?: ClipName, t = 0) => {
    if (clip) {
      f.play(clip, { fade: 0 });
      f.mixer.setTime(t);
    } else f.stop();
    f.object.updateMatrixWorld(true);
    const m = f.grips[hand].matrixWorld;
    const axis = (i: number) => new Vector3().setFromMatrixColumn(m, i).normalize();
    return { at: new Vector3().setFromMatrixPosition(m), x: axis(0), y: axis(1), z: axis(2) };
  };

  it('has a grip point in each fist, a thing facing the same way in either', () => {
    for (const [name, body] of Object.entries(BODIES)) {
      const f = new Flexoid({ body });
      const L = gripAt(f, 'L');
      const R = gripAt(f, 'R');
      for (const hand of ['L', 'R'] as const) {
        const grip = f.grips[hand];
        expect(grip.name).toBe(GRIP_NAMES[hand]);
        expect(grip.parent, name).toBe(f.bones[hand === 'L' ? 'LeftHand' : 'RightHand']);
        // inside the hand: nearer the wrist than the fingertips are
        expect(grip.position.length(), name).toBeLessThan(f.rig.dims.handLen * f.rig.K);
        expect(grip.position.y, `${name}: on the palm side`).toBeLessThan(0);
        expect(Object.keys(grip.userData.closed), name).toEqual(fingerBones(hand));
      }
      // in the T-pose the handle runs out past the thumb, which is forward, and the thing faces along the fingers
      for (const g of [L, R]) expect(g.y.z, name).toBeGreaterThan(0.9);
      expect(L.z.x, name).toBeGreaterThan(0.9);
      expect(R.z.x, name).toBeLessThan(-0.9);
      // one is the mirror image of the other
      expect(R.at.x, name).toBeCloseTo(-L.at.x, 5);
      expect(R.at.y, name).toBeCloseTo(L.at.y, 5);
      expect(R.y.x, name).toBeCloseTo(-L.y.x, 5);
      expect(R.y.z, name).toBeCloseTo(L.y.z, 5);
      f.dispose();
    }
    // forearms level and thumbs on top, both hands hold a thing the way the character itself stands: up, ahead, left
    const f = new Flexoid();
    for (const hand of ['L', 'R'] as const) {
      const g = gripAt(f, hand, 'AimPistol', 0.5);
      if (hand === 'R') {
        expect(g.y.y).toBeGreaterThan(0.99);
        expect(g.z.z).toBeGreaterThan(0.99);
        expect(g.x.x).toBeGreaterThan(0.99);
      }
    }
  });

  it('holds a thing with the fingers closed round it whatever plays, and lets it go', () => {
    const f = new Flexoid(PRESETS.Smith);
    const plain = new Flexoid(PRESETS.Smith);
    const hammer = new Group();
    const fingers = (g: Flexoid, hand: 'L' | 'R') => fingerBones(hand).map((b) => g.bones[b].quaternion.toArray().map((v) => +v.toFixed(4)));
    f.play('Walk', { fade: 0 });
    plain.play('Walk', { fade: 0 });
    f.update(0.2);
    plain.update(0.2);
    expect(fingers(f, 'R')).toEqual(fingers(plain, 'R'));
    expect(f.hold(hammer, 'R')).toBe(f);
    expect(hammer.parent).toBe(f.grips.R);
    expect(f.holding('R')).toBe(hammer);
    expect(f.holding('L')).toBe(null);
    const closed = fingerBones('R').map((b) => (f.grips.R.userData.closed[b] as number[]).map((v) => +v.toFixed(4)));
    for (let i = 0; i < 12; i++) {
      f.update(1 / 30);
      plain.update(1 / 30);
      expect(fingers(f, 'R'), 'the hand that holds stays closed').toEqual(closed);
      expect(fingers(f, 'L'), 'the other hand is left to the clip').toEqual(fingers(plain, 'L'));
    }
    expect(fingers(f, 'R')).not.toEqual(fingers(plain, 'R'));
    // other proportions: it is still held, in a hand of another size
    const reach = f.grips.R.position.length();
    f.setBody({ hands: 1.3 });
    plain.setBody({ hands: 1.3 });
    expect(hammer.parent).toBe(f.grips.R);
    expect(f.grips.R.position.length()).toBeGreaterThan(reach * 1.2);
    // moved to the other hand, then put down: the fingers go back to what the clip does
    f.hold(hammer, 'L');
    expect(f.holding('R')).toBe(null);
    expect(hammer.parent).toBe(f.grips.L);
    expect(f.release('L')).toBe(hammer);
    expect(hammer.parent).toBe(null);
    expect(f.release('L')).toBe(null);
    f.update(1 / 30);
    plain.update(1 / 30);
    for (const hand of ['L', 'R'] as const) expect(fingers(f, hand), hand).toEqual(fingers(plain, hand));
    // an open hand on request: a thing lying on the palm
    f.hold(hammer, 'R', { fingers: false });
    f.update(1 / 30);
    plain.update(1 / 30);
    expect(fingers(f, 'R')).toEqual(fingers(plain, 'R'));
  });

  it('says what the hands have hold of, clip by clip', () => {
    const GRIPS = ['handle', 'item', 'support', 'fixed'];
    let n = 0;
    for (const name of Flexoid.animations) {
      const hands = CLIP_INFO[name].hands;
      if (!hands) continue;
      n++;
      for (const use of Object.values(hands)) {
        expect(GRIPS, name).toContain(use.grip);
        expect(use.thing.length, name).toBeGreaterThan(2);
        expect(use.from ?? 0, name).toBeLessThan(use.to ?? CLIP_INFO[name].duration);
        expect(use.to ?? 0, name).toBeLessThanOrEqual(CLIP_INFO[name].duration);
      }
    }
    expect(n).toBeGreaterThan(25);
    for (const name of ['Chop', 'Mine', 'Dig', 'Hammer', 'Attack', 'Slash', 'AimPistol', 'AimRifle', 'Drink'] as const) expect(CLIP_INFO[name].hands?.R?.grip, name).toBe('handle');
    expect(CLIP_INFO.Shoot.hands?.L?.grip).toBe('handle');
    expect(CLIP_INFO.Idle.hands).toBeUndefined();
    // the same travels with the baked clip
    const f = new Flexoid();
    expect(f.getClip('Chop').userData.hands).toEqual(CLIP_INFO.Chop.hands);
    expect(f.getClip('Walk').userData).toMatchObject({ loop: true, speed: CLIP_INFO.Walk.speed, group: 'Move' });
  });

  it('points a held tool where the work is, without moving a bone for it', () => {
    for (const [bodyName, body] of [['default', BODIES.default], ['chibi', BODIES.chibi]] as const) {
      const f = new Flexoid({ body });
      // only clips drawn for a tool turn the grip; the rest leave it as the hand holds a thing by itself
      const turned = Flexoid.animations.filter((n) => f.getClip(n).tracks.some((t) => t.name.includes('Grip')));
      for (const name of ['Attack', 'Slash', 'Stab', 'Smash', 'Chop', 'Mine', 'Dig', 'AimPistol', 'AimRifle', 'Reload', 'Drink', 'Water', 'Fish'] as const) expect(turned, name).toContain(name);
      for (const name of ['Idle', 'Walk', 'Run', 'Hammer', 'Punch', 'Wave'] as const) expect(turned, name).not.toContain(name);
      for (const name of turned) {
        const clip = f.getClip(name);
        expect(clip.tracks.filter((t) => !t.name.includes('Grip')).length, `${name}: one track a bone and the hips' place, as before`).toBe(BONE_NAMES.length);
        for (const t of clip.tracks.filter((t) => t.name.includes('Grip'))) expect(t.name).toMatch(/^(Left|Right)Grip\.quaternion$/);
      }
      const what = (clip: string) => `${bodyName}: ${clip}`;
      // a thrust: the point at the target; a pistol: level and straight ahead
      expect(gripAt(f, 'R', 'Stab', 0.4).y.z, what('Stab')).toBeGreaterThan(0.97);
      const pistol = gripAt(f, 'R', 'AimPistol', 1);
      expect(pistol.z.z, what('AimPistol')).toBeGreaterThan(0.99);
      expect(pistol.y.y, what('AimPistol')).toBeGreaterThan(0.99);
      expect(gripAt(f, 'R', 'FirePistol', 0.05).z.y, what('FirePistol kicks up')).toBeGreaterThan(0.2);
      // a long gun lies in both hands
      for (const [clip, t] of [['AimRifle', 1], ['FireRifle', 0.05]] as const) {
        const R = gripAt(f, 'R', clip, t);
        const L = gripAt(f, 'L', clip, t);
        const to = L.at.clone().sub(R.at);
        expect(to.clone().normalize().dot(R.z), what(clip)).toBeGreaterThan(0.999);
        expect(R.y.y, what(clip)).toBeGreaterThan(0.9);
      }
      // a pick: behind the head at the top of the swing, in the face ahead at the bottom
      const up = gripAt(f, 'R', 'Mine', 0.55);
      expect(up.y.z, what('Mine, wound up')).toBeLessThan(-0.5);
      expect(up.at.clone().addScaledVector(up.y, 0.7 * f.rig.K).z, what('Mine, wound up')).toBeLessThan(up.at.z);
      const down = gripAt(f, 'R', 'Mine', 0.8);
      expect(down.y.z, what('Mine, struck')).toBeGreaterThan(0.8);
      expect(down.y.y, what('Mine, struck')).toBeLessThan(0);
      // a maul ends in the ground ahead, a spade starts with its blade there, a cup stays upright until it is tipped
      const smash = gripAt(f, 'R', 'Smash', 1.0);
      expect(smash.at.y + smash.y.y * 0.8 * f.rig.K, what('Smash')).toBeLessThan(0.25 * f.rig.K);
      expect(gripAt(f, 'R', 'Dig', 0).y.y, what('Dig')).toBeGreaterThan(0.9);
      expect(gripAt(f, 'R', 'Drink', 0).y.y, what('Drink')).toBeGreaterThan(0.99);
      expect(gripAt(f, 'R', 'Drink', 1.3).y.z, what('Drink')).toBeLessThan(-0.5);
      // and back to rest when a clip that does not turn it takes over
      const rest = new Quaternion().copy(f.grips.R.quaternion);
      f.stop();
      f.play('Idle', { fade: 0 });
      f.update(0.1);
      expect(f.grips.R.quaternion.angleTo(new Flexoid({ body }).grips.R.quaternion), what('rest')).toBeLessThan(1e-4);
      expect(rest.angleTo(f.grips.R.quaternion), what('was turned')).toBeGreaterThan(0.1);
      f.dispose();
    }
  });

  it('writes the grip points, the closed hand and the tool tracks into the exported file', async () => {
    const f = new Flexoid(PRESETS.Farmer);
    const glb = await exportGLB(f, { animations: ['Idle', 'Chop'] });
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
    const index = (name: string) => json.nodes.findIndex((n: { name: string }) => n.name === name);
    for (const hand of ['L', 'R'] as const) {
      const grip = json.nodes[index(GRIP_NAMES[hand])];
      expect(grip, GRIP_NAMES[hand]).toBeDefined();
      expect(json.nodes[index(hand === 'L' ? 'LeftHand' : 'RightHand')].children).toContain(index(GRIP_NAMES[hand]));
      expect(grip.rotation.length).toBe(4);
      expect(Object.keys(grip.extras.closed)).toEqual(fingerBones(hand));
      for (const skin of json.skins) expect(skin.joints, 'a grip point is no bone').not.toContain(index(GRIP_NAMES[hand]));
    }
    const [idle, chop] = json.animations;
    const targets = (a: { channels: { target: { node: number } }[] }) => a.channels.map((c) => c.target.node);
    expect(targets(chop)).toContain(index('RightGrip'));
    expect(targets(idle)).not.toContain(index('RightGrip'));
    expect(chop.extras.hands).toEqual(CLIP_INFO.Chop.hands);
    expect(idle.extras.loop).toBe(true);
    // a loaded character is a plain tree of named nodes: the same helper closes its hand
    const root = new Object3D();
    const hand = new Object3D();
    const grip = new Object3D();
    grip.name = 'RightGrip';
    grip.userData.closed = json.nodes[index('RightGrip')].extras.closed;
    const bones = fingerBones('R').map((name) => Object.assign(new Object3D(), { name }));
    hand.add(grip, ...bones);
    root.add(hand);
    const held = new HandGrip(root, 'R');
    held.apply();
    bones.forEach((b) => expect(b.quaternion.toArray().map((v) => +v.toFixed(4)), b.name).toEqual((grip.userData.closed[b.name] as number[]).map((v) => +v.toFixed(4))));
    held.release();
    bones.forEach((b) => expect(b.quaternion.w, b.name).toBe(1));
  });
});

describe('things kept on the body', () => {
  const PEOPLE: Record<string, FlexoidConfig> = {
    child: { age: 'child' },
    elder: { age: 'elder' },
    slight: { build: 'slight' },
    heavy: { build: 'heavy' },
    bust: { frame: 'feminine', build: 'heavy' },
    hero: { build: 'heroic', parts: { cape: 'classic' } },
  };
  const ARMED = { hip: 'scabbard', back: 'sword', belt: 'gunbelt' };
  const world = (o: Object3D) => o.getWorldPosition(new Vector3());
  /** A clip at a time, by the mixer alone: nothing is handed over. */
  const at = (f: Flexoid, clip: ClipName, t: number, opts: { mirror?: boolean } = {}) => {
    f.stop();
    f.play(clip, { fade: 0, ...opts });
    f.mixer.setTime(t);
    f.object.updateMatrixWorld(true);
  };
  /** How far a hand's grip point is from a carry point, in metres at 1.75 m. */
  const miss = (f: Flexoid, hand: 'L' | 'R', id: CarryId) => world(f.grips[hand]).distanceTo(world(f.carry[id]!.node)) / f.rig.K;
  const markAt = (name: ClipName, kind: string) => CLIP_INFO[name].marks!.find((m) => m.kind === kind)!.t;
  const angle = (a: Quaternion, b: Quaternion) => {
    const d = a.clone().normalize().invert().multiply(b.clone().normalize());
    return (2 * Math.atan2(Math.hypot(d.x, d.y, d.z), Math.abs(d.w)) * 180) / Math.PI;
  };
  const read = (glb: ArrayBuffer) => JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
  /** The same file with its pictures left out of the JSON: Node decodes none, and three's loader would stop at the first. */
  const noPictures = (glb: ArrayBuffer): ArrayBuffer => {
    const n = new DataView(glb).getUint32(12, true);
    const json = read(glb);
    for (const key of ['images', 'textures', 'samplers']) delete json[key];
    for (const m of json.materials ?? []) {
      for (const key of ['normalTexture', 'occlusionTexture', 'emissiveTexture']) delete m[key];
      for (const key of ['baseColorTexture', 'metallicRoughnessTexture']) delete m.pbrMetallicRoughness?.[key];
    }
    let text = JSON.stringify(json);
    while (text.length % 4) text += ' ';
    const head = new TextEncoder().encode(text), rest = new Uint8Array(glb, 20 + n);
    const out = new Uint8Array(20 + head.length + rest.length), view = new DataView(out.buffer);
    out.set(new Uint8Array(glb, 0, 20));
    view.setUint32(8, out.length, true);
    view.setUint32(12, head.length, true);
    out.set(head, 20);
    out.set(rest, 20 + head.length);
    return out.buffer;
  };
  const DRAWS = [
    ['DrawSword', 'SheatheSword', 'Guard', 'hipL'],
    ['DrawPistol', 'HolsterPistol', 'AimPistol', 'thighR'],
    ['DrawBack', 'SheatheBack', 'Guard', 'backR'],
  ] as const;

  it('gives a carry point where the outfit keeps a thing, and nowhere else', () => {
    const bare = new Flexoid({});
    expect(bare.carry).toEqual({});
    expect(carryPoints(bare.object)).toEqual({});
    const cat = describeCatalogue();
    let carriers = 0;
    for (const slot of SLOTS)
      for (const def of listParts(slot)) {
        // the catalogue says what a part keeps, and says nothing of one that keeps nothing
        const told = cat.slots.find((s) => s.id === slot)!.parts.find((p) => p.id === def.id)!;
        expect(told.keeps, `${slot} ${def.id}`).toEqual(def.keeps);
        if (!def.keeps) continue;
        carriers++;
        // a part with pockets alone at the two ends of the sliders, where a place would come off the body: there are many of them
        const pockets = Object.values(def.keeps).every((holds) => holds === ITEM);
        for (const [bodyName, body] of Object.entries(BODIES)) {
          if (pockets && bodyName !== 'smallest' && bodyName !== 'largest') continue;
          const what = `${def.id} on ${bodyName}`;
          const f = new Flexoid({ body, parts: { [slot]: def.id } }, { faceResolution: 64 });
          f.object.updateMatrixWorld(true);
          expect(Object.keys(f.carry).sort(), what).toEqual(Object.keys(def.keeps).sort());
          for (const [id, holds] of Object.entries(def.keeps) as [CarryId, string][]) {
            const c = f.carry[id]!;
            // a pocket, a pouch or a bag is a place with nothing of its own in it, gone into and not drawn from
            const own = holds !== ITEM;
            expect(c, what).toMatchObject({ id, slot, holds, thing: own, filled: own });
            expect(c.node.name, what).toBe(CARRY_NAMES[id]);
            expect(c.node.parent, what).toBe(f.bones[c.bone]);
            expect(c.node.userData.carry, what).toEqual({ id, slot, holds, pull: c.pull, thing: own, filled: own, ...(own ? {} : { inside: true }) });
            // on the body, and on the side its name says (left is +X)
            const p = world(c.node);
            expect(p.distanceTo(world(f.bones[c.bone])) / f.rig.K, `${what}: by its bone`).toBeLessThan(0.6);
            if (/[LR]$/.test(id)) expect(Math.sign(p.x), `${what}: ${id} on its side`).toBe(id.endsWith('L') ? 1 : -1);
            // the way out is as long as the thing sits deep; what hangs on the belt is only lifted off
            expect(Math.hypot(...c.pull) / f.rig.K, `${what}: a way out`).toBeGreaterThan(HUNG.includes(holds) ? 0.03 : 0.05);
          }
          // found again from the nodes alone, as on a character loaded from a file
          const found = carryPoints(f.object);
          expect(Object.keys(found).sort(), what).toEqual(Object.keys(def.keeps).sort());
          for (const id of Object.keys(found) as CarryId[]) expect(found[id]!.node, what).toBe(f.carry[id]!.node);
          f.dispose();
        }
      }
    expect(carriers).toBeGreaterThanOrEqual(30);
    // the points follow the outfit
    const f = new Flexoid({ parts: { hip: 'scabbard' } });
    const node = f.carry.hipL!.node;
    f.setPart('hip', 'holster');
    expect(Object.keys(f.carry)).toEqual(['hipR']);
    expect(node.parent, 'gone with the scabbard').toBeNull();
    f.setPart('hip', null);
    expect(f.carry).toEqual({});
    expect(f.object.getObjectByName(CARRY_NAMES.hipR)).toBeUndefined();
  });

  it('wears a scabbard empty, and hands the sword over as a thing of its own', () => {
    const f = new Flexoid({ parts: { hip: 'scabbard' } });
    const full = f.stats().triangles;
    const empty = new Flexoid({ parts: { hip: { id: 'scabbard', filled: false } } });
    check(empty, 'an empty scabbard');
    expect(empty.stats().triangles, 'no sword drawn in it').toBeLessThan(full);
    expect(empty.carry.hipL).toMatchObject({ holds: 'sword', thing: true, filled: false });
    expect(empty.toJSON().parts!.hip).toEqual({ id: 'scabbard', filled: false });
    // the sword as an object: on its carry point, the scabbard drawn empty behind it
    const sword = f.thing('hipL')!;
    expect(sword.name).toBe('sword');
    expect(sword.children.map((m) => m.name).sort()).toEqual(['sword_grip', 'sword_metal']);
    expect(sword.parent).toBe(f.carry.hipL!.node);
    expect(f.carry.hipL!.filled).toBe(false);
    expect(f.carry.hipL!.node.userData.carry.filled).toBe(false);
    expect(f.stats().triangles).toBe(empty.stats().triangles);
    expect(f.thing('hipL'), 'asked twice, the same thing').toBe(sword);
    expect(f.toJSON().parts!.hip, 'the outfit is what it was').toBe('scabbard');
    // made in the frame a held thing has: the hand at the origin, the blade out past the thumb along +Y
    const box = new Box3();
    for (const m of sword.children as Mesh[]) {
      m.geometry.computeBoundingBox();
      box.union(m.geometry.boundingBox!);
    }
    expect(box.max.y / f.rig.K, 'a blade').toBeGreaterThan(0.5);
    expect(box.min.y / f.rig.K, 'a pommel').toBeGreaterThan(-0.12);
    expect(Math.max(-box.min.x, box.max.x) / f.rig.K, 'flat').toBeLessThan(0.03);
    // so on the carry point it hangs hilt up, and its way out is back up the blade
    f.object.updateMatrixWorld(true);
    expect(new Vector3(0, 1, 0).applyQuaternion(f.carry.hipL!.node.getWorldQuaternion(new Quaternion())).y).toBeLessThan(-0.7);
    expect(f.carry.hipL!.pull[1] / f.rig.K).toBeLessThan(-0.4);
    // into a hand and back
    f.hold(sword, 'R');
    expect(f.holding('R')).toBe(sword);
    expect(sword.parent).toBe(f.grips.R);
    f.stow('R', 'hipL');
    expect(f.holding('R')).toBeNull();
    expect(sword.parent).toBe(f.carry.hipL!.node);
    expect(sword.position.length() + sword.quaternion.angleTo(new Quaternion())).toBe(0);
    // it is of the outfit still: coloured with its part, and given back to it
    const metal = sword.children.find((m) => m.name === 'sword_metal') as Mesh;
    const was = (metal.material as MeshStandardMaterial).color.getHex();
    f.setPartColor('hip', 'metal', '#c03020');
    expect((f.thing('hipL')!.children.find((m) => m.name === 'sword_metal') as Mesh).material).toHaveProperty('color');
    expect(((f.thing('hipL')!.children.find((m) => m.name === 'sword_metal') as Mesh).material as MeshStandardMaterial).color.getHex()).not.toBe(was);
    f.thing('hipL', false);
    expect(f.carry.hipL!.filled).toBe(true);
    expect(f.carry.hipL!.node.children).toHaveLength(0);
    expect(f.stats().triangles).toBe(full);
    // a torn scabbard has lost its sword: the place is there, the thing is not
    const torn = new Flexoid({ condition: 'torn', parts: { hip: 'scabbard' } });
    expect(torn.carry.hipL).toMatchObject({ thing: false, filled: false });
    expect(torn.thing('hipL')).toBeNull();
    for (const x of [f, empty, torn]) x.dispose();
  });

  it('puts the hand on the handle as it takes the thing and as it puts it back, on every body', () => {
    for (const [who, person] of Object.entries(PEOPLE)) {
      const f = new Flexoid({ ...person, parts: { ...person.parts, ...ARMED } });
      f.handling = false;
      for (const [draw, away, , id] of DRAWS) {
        const what = `${who}: ${draw}`;
        expect(f.getClip(draw).userData.carry, what).toEqual({ hand: 'R', point: id, holds: f.carry[id]!.holds, given: true });
        expect(f.getClip(away).userData.carry, what).toEqual(f.getClip(draw).userData.carry);
        at(f, draw, markAt(draw, 'reach'));
        expect(miss(f, 'R', id), `${what}: the hand closes on it`).toBeLessThan(0.03);
        at(f, draw, markAt(draw, 'take'));
        expect(miss(f, 'R', id), `${what}: taken where it is`).toBeLessThan(0.008);
        at(f, away, markAt(away, 'stow'));
        expect(miss(f, 'R', id), `${what}: put back where it belongs`).toBeLessThan(0.008);
        // out along the way the thing leaves by, as far as the arm goes with it, and well clear by the end
        at(f, draw, markAt(draw, 'take') + 0.12);
        const out = world(f.grips.R).sub(world(f.carry[id]!.node));
        const way = new Vector3(...f.carry[id]!.pull).normalize().applyQuaternion(f.carry[id]!.node.getWorldQuaternion(new Quaternion()));
        expect(out.length() / f.rig.K, `${what}: on its way`).toBeGreaterThan(0.04);
        expect(out.normalize().dot(way), `${what}: out the way it sits`).toBeGreaterThan(0.9);
        at(f, draw, CLIP_INFO[draw].duration - 1e-3);
        expect(miss(f, 'R', id), `${what}: drawn`).toBeGreaterThan(0.3);
      }
      f.dispose();
      // a pistol at the hip is found there too: the clip takes the first of its places the outfit has
      for (const part of ['holster', 'blaster']) {
        const g = new Flexoid({ ...person, parts: { ...person.parts, hip: part } });
        g.handling = false;
        expect(g.getClip('DrawPistol').userData.carry, `${who}: ${part}`).toMatchObject({ point: 'hipR', given: true });
        at(g, 'DrawPistol', markAt('DrawPistol', 'take'));
        expect(miss(g, 'R', 'hipR'), `${who}: ${part}`).toBeLessThan(0.008);
        at(g, 'HolsterPistol', markAt('HolsterPistol', 'stow'));
        expect(miss(g, 'R', 'hipR'), `${who}: ${part}`).toBeLessThan(0.008);
        g.dispose();
      }
    }
  });

  it('draws from a quiet stand into the pose the thing is used from, and puts it away from there', () => {
    const f = new Flexoid({ parts: ARMED });
    f.handling = false;
    const BODY = BONE_NAMES.filter((b) => !b.startsWith('Cape'));
    const snap = (clip: ClipName, t: number) => {
      at(f, clip, t);
      return { q: BODY.map((b) => f.bones[b].quaternion.clone()), hips: f.bones.Hips.position.clone(), grip: f.grips.R.quaternion.clone() };
    };
    const apart = (a: ReturnType<typeof snap>, b: ReturnType<typeof snap>) => Math.max(...a.q.map((q, i) => angle(q, b.q[i])), a.hips.distanceTo(b.hips) * 1000, angle(a.grip, b.grip));
    for (const [draw, away, ready] of DRAWS) {
      expect(CLIP_INFO[draw], draw).toMatchObject({ loop: false, into: ready, carry: { hand: 'R' } });
      expect(CLIP_INFO[away], away).toMatchObject({ loop: false, from: ready, carry: CLIP_INFO[draw].carry });
      expect(CLIP_INFO[draw].from, 'from standing easy').toBeUndefined();
      expect(CLIP_INFO[away].into, 'to standing easy').toBeUndefined();
      const start = snap(ready, 0);
      // degrees of any joint, millimetres of the hips, degrees of the thing in the hand
      expect(apart(snap(draw, CLIP_INFO[draw].duration - 1e-4), start), `${draw} ends in ${ready}`).toBeLessThan(0.5);
      expect(apart(snap(away, 0), start), `${away} starts in ${ready}`).toBeLessThan(0.5);
      expect(apart(snap(draw, 0), snap(away, CLIP_INFO[away].duration - 1e-4)), `${away} ends as ${draw} starts`).toBeLessThan(0.5);
      // standing easy: both feet under the body, the hands down by the thighs
      at(f, draw, 0);
      for (const hand of ['LeftHand', 'RightHand'] as const) expect(world(f.bones[hand]).y / f.rig.K, `${draw}: ${hand}`).toBeLessThan(1);
      // the marks: the hand on it, then out; home, then let go
      expect(CLIP_INFO[draw].marks!.filter((m) => m.bone === 'RightHand').map((m) => m.kind).slice(0, 2), draw).toEqual(['reach', 'take']);
      expect(CLIP_INFO[away].marks!.filter((m) => m.bone === 'RightHand').map((m) => m.kind), away).toEqual(['stow', 'release']);
      expect(CLIP_INFO[draw].hands!.R, draw).toMatchObject({ grip: 'handle', from: markAt(draw, 'take') });
      expect(CLIP_INFO[away].hands!.R, away).toMatchObject({ grip: 'handle', to: markAt(away, 'stow') });
    }
    // putting away is the slower, more careful of the two
    for (const [draw, away] of DRAWS) expect(CLIP_INFO[away].duration, away).toBeGreaterThan(CLIP_INFO[draw].duration * 1.3);
    // the other hand comes to the pistol as it comes level, and leaves it first
    at(f, 'DrawPistol', CLIP_INFO.DrawPistol.hands!.L!.from!);
    expect(world(f.bones.LeftHand).distanceTo(world(f.bones.RightHand)) / f.rig.K).toBeLessThan(0.1);
    at(f, 'DrawPistol', CLIP_INFO.DrawPistol.hands!.L!.from! - 0.2);
    expect(world(f.bones.LeftHand).distanceTo(world(f.bones.RightHand)) / f.rig.K).toBeGreaterThan(0.3);
    f.dispose();
  });

  it('hands the thing from the body to the hand at the take, and back at the stow', () => {
    const f = new Flexoid({ parts: { hip: 'scabbard' } }, { faceResolution: 64 });
    const heard: string[] = [];
    f.onMark = (m, clip) => heard.push(`${clip} ${m.kind} ${m.bone}`);
    /** Play on to a moment of the clip, a frame at a time. */
    const upTo = (action: { time: number }, until: number) => {
      while (action.time < until - 1e-6) f.update(1 / 30);
    };
    // made beforehand, so the scabbard is not drawn again in the middle of the move
    const draw = f.play('DrawSword', { fade: 0 });
    const sword = f.carry.hipL!.node.children[0];
    expect(sword?.name).toBe('sword');
    expect(f.holding('R')).toBeNull();
    upTo(draw, markAt('DrawSword', 'take') - 0.05);
    expect(f.holding('R'), 'not before the take').toBeNull();
    upTo(draw, CLIP_INFO.DrawSword.duration - 0.05);
    expect(f.holding('R')).toBe(sword);
    expect(sword.parent).toBe(f.grips.R);
    f.play('Guard', { fade: 0 });
    for (let i = 0; i < 30; i++) f.update(1 / 30);
    expect(f.holding('R'), 'it stays in the hand').toBe(sword);
    const away = f.play('SheatheSword', { fade: 0 });
    upTo(away, markAt('SheatheSword', 'stow') - 0.05);
    expect(f.holding('R'), 'not before the stow').toBe(sword);
    upTo(away, CLIP_INFO.SheatheSword.duration - 0.05);
    expect(f.holding('R')).toBeNull();
    expect(sword.parent).toBe(f.carry.hipL!.node);
    // the hand's moments, and a footfall for each step into the guard and out of it
    expect(heard).toEqual(['DrawSword step LeftFoot', 'DrawSword reach RightHand', 'DrawSword take RightHand', 'DrawSword step RightFoot', 'SheatheSword step RightFoot', 'SheatheSword stow RightHand', 'SheatheSword release RightHand', 'SheatheSword step LeftFoot']);
    f.stop();
    // told to leave things alone, it only says when
    f.thing('hipL', false);
    f.handling = false;
    heard.length = 0;
    upTo(f.play('DrawSword', { fade: 0 }), CLIP_INFO.DrawSword.duration - 0.05);
    expect(heard).toEqual(['DrawSword step LeftFoot', 'DrawSword reach RightHand', 'DrawSword take RightHand', 'DrawSword step RightFoot']);
    expect(f.holding('R')).toBeNull();
    expect(f.carry.hipL!.filled).toBe(true);
    f.stop();
    f.handling = true;
    f.dispose();
    // nothing comes out of a scabbard worn empty, unless something was put there
    const empty = new Flexoid({ parts: { hip: { id: 'scabbard', filled: false } } }, { faceResolution: 64 });
    const drawn = (x: Flexoid) => {
      x.play('DrawSword', { fade: 0 });
      for (let t = 0; t < 1; t += 1 / 30) x.update(1 / 30);
      const got = x.holding('R');
      x.stop();
      return got;
    };
    expect(drawn(empty)).toBeNull();
    expect(empty.carry.hipL!.node.children).toHaveLength(0);
    const own = new Group();
    empty.stow(own, 'hipL');
    expect(own.parent).toBe(empty.carry.hipL!.node);
    expect(drawn(empty), 'a sword of your own').toBe(own);
    empty.dispose();
    // no scabbard at all: the hand goes where a sword usually hangs, and takes nothing
    const bare = new Flexoid({}, { faceResolution: 64 });
    expect(bare.getClip('DrawSword').userData.carry).toEqual({ hand: 'R', point: 'hipL', holds: 'sword', given: false });
    expect(drawn(bare)).toBeNull();
    at(bare, 'DrawSword', markAt('DrawSword', 'take'));
    const grip = world(bare.grips.R).divideScalar(bare.rig.K), hips = world(bare.bones.Hips).divideScalar(bare.rig.K);
    expect(grip.x, 'at the left hip').toBeGreaterThan(0.08);
    expect(Math.abs(grip.y - hips.y)).toBeLessThan(0.12);
    bare.dispose();
  });

  it('plays the other way round for a left hand, with what is kept worn on the other side', () => {
    for (const name of ['DrawSword', 'SheatheBack', 'Guard', 'Punch', 'Slash', 'AimPistol', 'Chop'] as const) expect(isHanded(name), name).toBe(true);
    for (const name of ['Idle', 'Walk', 'Run', 'Sit', 'Jump', 'Clap'] as const) expect(isHanded(name), name).toBe(false);
    const right = new Flexoid({ parts: ARMED });
    const left = new Flexoid({ leftHanded: true, parts: ARMED });
    right.handling = left.handling = false;
    expect(left.isLeftHanded).toBe(true);
    expect(left.toJSON().leftHanded).toBe(true);
    expect('leftHanded' in right.toJSON()).toBe(false);
    expect(Object.keys(left.carry).sort()).toEqual(['backL', 'hipR', 'thighL']);
    check(left, 'left-handed');
    // the same outfit in a mirror: as many triangles, each mesh on the other side
    expect(left.stats()).toEqual(right.stats());
    const middle = (f: Flexoid, slot: string) => {
      const box = new Box3();
      for (const m of f.getMeshes(slot as SlotId)) {
        m.geometry.computeBoundingBox();
        box.union(m.geometry.boundingBox!);
      }
      return box.getCenter(new Vector3());
    };
    for (const slot of ['hip', 'back', 'belt']) {
      const a = middle(right, slot), b = middle(left, slot);
      expect(b.x, slot).toBeCloseTo(-a.x, 4);
      expect(b.y, slot).toBeCloseTo(a.y, 4);
      expect(b.z, slot).toBeCloseTo(a.z, 4);
    }
    for (const [draw, away, ready, id] of DRAWS) {
      const other = mirrorCarry(id);
      const clip = left.getClip(draw);
      expect(clip.name, 'under its own name').toBe(draw);
      expect(clip.userData.mirrored).toBe(true);
      expect(clip.userData.carry).toEqual({ hand: 'L', point: other, holds: left.carry[other]!.holds, given: true });
      const says = clip.userData as { marks: { kind: string; bone: string }[]; hands: { L?: unknown; R?: unknown } };
      expect(says.marks.filter((m) => m.kind === 'take').map((m) => m.bone)).toEqual(['LeftHand']);
      expect(says.hands.L, draw).toEqual(CLIP_INFO[draw].hands!.R);
      expect(says.hands.R, draw).toEqual(CLIP_INFO[draw].hands!.L);
      expect(right.getClip(draw).userData.mirrored).toBeUndefined();
      // every moment of it is the right-hander's in a mirror
      for (const name of [draw, away, ready])
        for (let t = 0; t < CLIP_INFO[name].duration; t += 0.17) {
          at(right, name, t);
          at(left, name, t);
          for (const [a, b] of [['RightHand', 'LeftHand'], ['LeftHand', 'RightHand'], ['Head', 'Head'], ['LeftFoot', 'RightFoot']] as const) {
            const p = world(right.bones[a]);
            expect(world(left.bones[b]).distanceTo(p.setX(-p.x)), `${name} at ${t.toFixed(2)}: ${b}`).toBeLessThan(1e-4);
          }
        }
      at(left, draw, markAt(draw, 'take'));
      expect(miss(left, 'L', other), `${draw}: the left hand on it`).toBeLessThan(0.008);
    }
    // what has no hand in it is played as it is
    expect(left.getClip('Walk').userData.mirrored).toBeUndefined();
    expect(left.getClip('Walk').tracks[5].values).toEqual(right.getClip('Walk').tracks[5].values);
    // one clip the other way round on request, either way
    expect(left.getClip('DrawSword', false).userData).toMatchObject({ carry: { hand: 'R', point: 'hipL', given: false } });
    expect(right.getClip('Slash', true).userData.mirrored).toBe(true);
    expect(right.play('Slash', { mirror: true, fade: 0 }).getClip()).toBe(right.getClip('Slash', true));
    right.stop();
    // back to the right hand
    left.setLeftHanded(false);
    expect(Object.keys(left.carry).sort()).toEqual(['backR', 'hipL', 'thighR']);
    expect(middle(left, 'hip').x).toBeCloseTo(middle(right, 'hip').x, 4);
    expect(left.getClip('DrawSword').userData.mirrored).toBeUndefined();
    // and one part alone worn the other way round, whatever the hand
    const cross = new Flexoid({ parts: { hip: { id: 'scabbard', mirror: true } } });
    expect(Object.keys(cross.carry)).toEqual(['hipR']);
    expect(cross.toJSON().parts!.hip).toEqual({ id: 'scabbard', mirror: true });
    expect(cross.getClip('DrawSword').userData.carry).toMatchObject({ hand: 'R', point: 'hipL', given: false });
    for (const x of [right, left, cross]) x.dispose();
  });

  it('lays the scabbard level for the blade, which leaves and comes home at the hip and never dangles', () => {
    for (const who of [{}, { age: 'child' }, { age: 'elder' }, { build: 'heavy' }] as FlexoidConfig[]) {
      const f = new Flexoid({ ...who, parts: { hip: 'scabbard' } });
      const what = JSON.stringify(who);
      const K = f.rig.K;
      const blade = () => new Vector3(0, 1, 0).applyQuaternion(f.grips.R.getWorldQuaternion(new Quaternion()));
      const low = (why: string) => expect((world(f.grips.R).y - world(f.bones.Chest).y) / K, `${what}: ${why}`).toBeLessThan(0.05);
      for (const name of ['DrawSword', 'SheatheSword'] as const) {
        let last: Quaternion[] | null = null, most = 0, tilt = 0;
        // putting away, from when the point is at the mouth: on the way there it is lowered in front, point down
        const [from, to] = name === 'DrawSword' ? [markAt(name, 'reach'), CLIP_INFO[name].duration] : [markAt(name, 'stow') - 0.5, markAt(name, 'stow')];
        for (let t = 0; t < CLIP_INFO[name].duration; t += 1 / 30) {
          at(f, name, t);
          // a hand that flips over from one frame to the next, on a forearm that does not, is what shows as a blade that dangles
          const q = [f.bones.RightHand, f.bones.RightLowerArm].map((b) => b.getWorldQuaternion(new Quaternion()));
          if (last) most = Math.max(most, angle(last[0], q[0]) - angle(last[1], q[1]));
          last = q;
          tilt = Math.max(tilt, angle(new Quaternion(), f.bones.LeftHipGear.quaternion));
          // steep in a scabbard that hangs is -0.84; level, and swung round to the guard, it never points down
          if (t >= from && t <= to) expect(blade().y, `${what} ${name} at ${t.toFixed(2)}: the blade does not hang`).toBeGreaterThan(-0.6);
          if (name === 'SheatheSword' && t <= to) {
            // home from the guard the hilt stays low and the elbow under its shoulder, and once the point is down it is not brought across the chest
            expect((world(f.grips.R).y - world(f.bones.Chest).y) / K, `${what} at ${t.toFixed(2)}: the hilt on the way home`).toBeLessThan(0.05);
            expect((world(f.bones.RightLowerArm).y - world(f.bones.RightUpperArm).y) / K, `${what} at ${t.toFixed(2)}: the elbow on the way home`).toBeLessThan(-0.08);
            if (t >= 0.45) expect(blade().y, `${what} at ${t.toFixed(2)}: the point is down`).toBeLessThan(-0.25);
          }
        }
        expect(most, `${what} ${name}: the hand turns with its arm`).toBeLessThan(20);
        expect(tilt, `${what} ${name}: the scabbard is laid level`).toBeGreaterThan(25);
        for (const t of [0, CLIP_INFO[name].duration - 1e-4]) {
          at(f, name, t);
          expect(angle(new Quaternion(), f.bones.LeftHipGear.quaternion), `${what} ${name}: it hangs as it did at ${t.toFixed(1)}`).toBeLessThan(0.5);
        }
      }
      // the hilt at the height of the hip, not of the chin: as the blade starts out, as its point clears, and as it finds the mouth again
      at(f, 'DrawSword', markAt('DrawSword', 'take'));
      low('taken');
      at(f, 'DrawSword', markAt('DrawSword', 'take') + 0.3);
      low('clear');
      at(f, 'SheatheSword', markAt('SheatheSword', 'stow') - 0.4);
      low('at the mouth');
      // and in the guard it is before the breastbone, clear of the face of someone who stoops
      at(f, 'DrawSword', CLIP_INFO.DrawSword.duration - 1e-4);
      low('in the guard');
      expect((world(f.bones.Head).y - world(f.grips.R).y) / K, `${what}: the hilt under the chin`).toBeGreaterThan(0.14);
      // the other hand is on the scabbard while it is level
      at(f, 'SheatheSword', markAt('SheatheSword', 'stow') - 0.2);
      expect(world(f.bones.LeftHand).distanceTo(world(f.carry.hipL!.node)) / K, `${what}: the left hand holds it`).toBeLessThan(0.3);
      f.dispose();
    }
  });

  it('draws the back blade up its tray and lifts it out beside the head, and lays it back the same way', () => {
    const near = (p: Vector3, a: Vector3, b: Vector3) => {
      const ab = b.clone().sub(a);
      return a.clone().addScaledVector(ab, Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq()))).distanceTo(p);
    };
    for (const who of [{}, { age: 'child' }, { age: 'elder' }, { build: 'heavy' }] as FlexoidConfig[]) {
      const f = new Flexoid({ ...who, parts: { back: 'sword', hair: 'long' } }, { faceResolution: 64 });
      const what = JSON.stringify(who);
      const K = f.rig.K, d = f.rig.dims;
      const carry = f.carry.backR!;
      expect(carry.bone, what).toBe('BackGear');
      // free once the point is over the rim of the cup: no arm is long enough to pull the whole blade out behind a shoulder
      const pull = -carry.pull[1] / K;
      expect(pull, what).toBeGreaterThan(0.25);
      expect(pull, what).toBeLessThan(0.36);
      const head = () => f.bones.Head.localToWorld(new Vector3(0, (d.crownY + d.chinY) / 2 - d.headY, d.headZ * 0.5).multiplyScalar(K));
      for (const name of ['DrawBack', 'SheatheBack'] as const) {
        const inHand = (t: number) => (name === 'DrawBack' ? t >= markAt(name, 'take') : t < markAt(name, 'stow'));
        const times: number[] = [];
        for (let t = 0; t < CLIP_INFO[name].duration; t += 1 / 60) times.push(t);
        let free = false, tilt = 0;
        // put away, the same is asked from the stow backwards
        for (const t of name === 'DrawBack' ? times : times.reverse()) {
          at(f, name, t);
          const when = `${what} ${name} at ${t.toFixed(2)}`;
          const h = head();
          const node = inHand(t) ? f.grips.R : carry.node;
          const o = world(node), up = new Vector3(0, 1, 0).applyQuaternion(node.getWorldQuaternion(new Quaternion()));
          // beside the head and never through it: the hand, the forearm, and the blade from the guard to the point
          expect(world(f.bones.RightHand).distanceTo(h) / K, `${when}: the hand and the head`).toBeGreaterThan(0.24);
          expect(near(h, world(f.bones.RightLowerArm), world(f.bones.RightHand)) / K, `${when}: the forearm and the head`).toBeGreaterThan(0.24);
          expect(near(h, o.clone().addScaledVector(up, 0.07 * K), o.clone().addScaledVector(up, 0.78 * K)) / K, `${when}: the blade and the head`).toBeGreaterThan(0.2);
          tilt = Math.max(tilt, angle(new Quaternion(), f.bones.BackGear.quaternion));
          if (!inHand(t) || free) continue;
          // in the hand with its point still in the cup: the hilt is on the scabbard's line and the blade lies along it
          const c = world(carry.node), cy = new Vector3(0, 1, 0).applyQuaternion(carry.node.getWorldQuaternion(new Quaternion()));
          const along = -o.clone().sub(c).dot(cy) / K;
          expect(o.clone().sub(c).addScaledVector(cy, along * K).length() / K, `${when}: the hilt is on the scabbard's line`).toBeLessThan(0.012);
          expect((Math.acos(Math.min(1, up.dot(cy))) * 180) / Math.PI, `${when}: the blade lies along it`).toBeLessThan(6);
          if (along > pull - 0.012) free = true;
        }
        expect(free, `${what} ${name}: the point comes over the rim of the cup on that line`).toBe(true);
        // the scabbard is tugged over the shoulder for the hand, and hangs as it did before and after
        expect(tilt, `${what} ${name}`).toBeGreaterThan(12);
        for (const t of [0, CLIP_INFO[name].duration - 1e-4]) {
          at(f, name, t);
          expect(angle(new Quaternion(), f.bones.BackGear.quaternion), `${what} ${name}: it hangs as it did at ${t.toFixed(1)}`).toBeLessThan(0.5);
        }
      }
      f.dispose();
    }
  });

  it('takes what hangs on the belt with the hand of its side, lifts it off and hangs it back, and lets it swing in a gait', () => {
    expect(CLIP_INFO.BeltTake).toMatchObject({ loop: false, gesture: 'upper', carry: { hand: 'R', points: ['hipR'], holds: HUNG } });
    expect(CLIP_INFO.BeltPut).toMatchObject({ loop: false, gesture: 'upper', carry: { hand: 'R', points: ['hipR'], holds: HUNG } });
    const HANG = [['canteen', 'hipR', 'R', 'RightHipGear'], ['radio', 'hipL', 'L', 'LeftHipGear'], ['flashlight', 'hipL', 'L', 'LeftHipGear']] as const;
    for (const [part, id, hand, bone] of HANG) {
      expect(getPart('hip', part)!.keeps, part).toEqual({ [id]: part });
      for (const [who, person] of Object.entries({ plain: {}, ...PEOPLE } as Record<string, FlexoidConfig>)) {
        const f = new Flexoid({ ...person, parts: { ...person.parts, top: 'tee', bottom: 'jeans', hip: part } }, { faceResolution: 64 });
        const what = `${part} on ${who}`;
        const K = f.rig.K;
        f.handling = false;
        expect(f.carry[id], what).toMatchObject({ holds: part, thing: true, filled: true, bone });
        // the clip is the one for the hand on whose side it hangs
        expect(f.getClip('BeltTake').userData.carry, what).toEqual({ hand, point: id, holds: part, given: true });
        expect(f.getClip('BeltPut').userData.carry, what).toEqual({ hand, point: id, holds: part, given: true });
        expect(!!f.getClip('BeltTake').userData.mirrored, what).toBe(hand === 'L');
        const lower = (hand === 'L' ? 'Left' : 'Right') + 'LowerArm' as 'LeftLowerArm';
        at(f, 'BeltTake', 0);
        const rest = f.bones[lower].getWorldQuaternion(new Quaternion());
        at(f, 'BeltTake', markAt('BeltTake', 'reach'));
        expect(miss(f, hand, id), `${what}: the hand closes on it`).toBeLessThan(0.02);
        at(f, 'BeltTake', markAt('BeltTake', 'take'));
        expect(miss(f, hand, id), `${what}: taken where it hangs`).toBeLessThan(0.008);
        at(f, 'BeltPut', markAt('BeltPut', 'stow'));
        expect(miss(f, hand, id), `${what}: hung back where it belongs`).toBeLessThan(0.008);
        // off along its way out, and at the end in the fist of an arm that hangs as it did
        at(f, 'BeltTake', markAt('BeltTake', 'take') + 0.2);
        const out = world(f.grips[hand]).sub(world(f.carry[id]!.node));
        const way = new Vector3(...f.carry[id]!.pull).normalize().applyQuaternion(f.carry[id]!.node.getWorldQuaternion(new Quaternion()));
        expect(out.length() / K, `${what}: on its way`).toBeGreaterThan(0.025);
        expect(out.normalize().dot(way), `${what}: off the way it hangs`).toBeGreaterThan(0.85);
        at(f, 'BeltTake', CLIP_INFO.BeltTake.duration - 1e-3);
        expect(miss(f, hand, id), `${what}: clear of the belt`).toBeGreaterThan(0.1);
        expect(angle(rest, f.bones[lower].getWorldQuaternion(new Quaternion())), `${what}: the arm hangs again`).toBeLessThan(4);
        expect(angle(new Quaternion(), f.bones[(hand === 'L' ? 'LeftIndexProximal' : 'RightIndexProximal') as 'LeftIndexProximal'].quaternion), `${what}: closed on it`).toBeGreaterThan(30);
        // the thing lies as it hangs while the hand lifts it, and has its top to the front once the arm hangs
        const top = () => new Vector3(0, 1, 0).applyQuaternion(f.grips[hand].getWorldQuaternion(new Quaternion()));
        at(f, 'BeltTake', markAt('BeltTake', 'take'));
        expect(top().dot(new Vector3(0, 1, 0).applyQuaternion(f.carry[id]!.node.getWorldQuaternion(new Quaternion()))), `${what}: as it hangs while it is taken`).toBeGreaterThan(0.98);
        expect(top().y, `${what}: upright`).toBeGreaterThan(0.8);
        at(f, 'BeltTake', CLIP_INFO.BeltTake.duration - 1e-3);
        expect(top().z, `${what}: its top to the front in the hand`).toBeGreaterThan(0.6);
        // nothing is drawn over it, so nothing is held aside, and what hangs is at rest in the clip
        at(f, 'BeltTake', markAt('BeltTake', 'take'));
        for (const b of HELPER_BONES) expect(angle(new Quaternion(), f.bones[b].quaternion), `${what}: ${b}`).toBeLessThan(0.01);
        f.dispose();
      }
    }
    // the thing goes into the hand at `take` and back on the belt at `stow`, with what held it left behind
    const f = new Flexoid({ parts: { top: 'tee', bottom: 'jeans', hip: 'canteen' } }, { faceResolution: 64 });
    const full = f.stats().triangles;
    const play = (name: ClipName, to: number) => {
      f.play(name, { fade: 0 });
      for (let t = 0; t < to; t += 1 / 30) f.update(1 / 30);
    };
    play('BeltTake', markAt('BeltTake', 'take') - 0.06);
    expect(f.holding('R')).toBeNull();
    play('BeltTake', CLIP_INFO.BeltTake.duration);
    const canteen = f.holding('R')!;
    expect(canteen.name).toBe('canteen');
    expect(canteen.children.map((m) => m.name).sort()).toEqual(['canteen_cap', 'canteen_flask', 'canteen_main']);
    expect(f.carry.hipR!.filled).toBe(false);
    expect(f.stats().triangles, 'the strap stays on the belt').toBeLessThan(full);
    expect(f.getMeshes('hip').map((m) => m.name)).toContain('hip_strap');
    play('BeltPut', CLIP_INFO.BeltPut.duration);
    expect(f.holding('R')).toBeNull();
    expect(canteen.parent).toBe(f.carry.hipR!.node);
    f.thing('hipR', false);
    expect(f.stats().triangles).toBe(full);
    f.stop();
    // in a gait it swings on its bone: out from the hip and back with each step, and not in a stand
    f.handling = false;
    let most = 0, least = 9;
    for (let u = 0; u < 1; u += 1 / 24) {
      at(f, 'Walk', u * CLIP_INFO.Walk.duration);
      const by = angle(new Quaternion(), f.bones.RightHipGear.quaternion);
      most = Math.max(most, by);
      least = Math.min(least, by);
      expect(angle(new Quaternion(), f.bones.LeftHipGear.quaternion), 'nothing hangs on the other').toBeLessThan(0.01);
      // out from the hip, never into it: the bottom of the canteen no nearer the middle than at rest
      const low = new Vector3(0, -0.1 * f.rig.K, 0).applyQuaternion(f.bones.RightHipGear.quaternion);
      expect(low.x, 'away from the hip').toBeLessThan(1e-4);
    }
    expect(most, 'it swings').toBeGreaterThan(2.5);
    expect(most, 'a little').toBeLessThan(6);
    expect(least, 'and comes back').toBeLessThan(0.3);
    at(f, 'Run', 0.2);
    expect(angle(new Quaternion(), f.bones.RightHipGear.quaternion), 'more at a run').toBeGreaterThan(0);
    for (const name of ['Idle', 'Sit', 'Wave'] as const) {
      at(f, name, 0.4);
      expect(angle(new Quaternion(), f.bones.RightHipGear.quaternion), name).toBeLessThan(0.01);
    }
    // the gaits are baked again for what hangs there now
    f.setPart('hip', 'scabbard');
    let swung = 0;
    for (let u = 0; u < 1; u += 1 / 24) {
      at(f, 'Walk', u * CLIP_INFO.Walk.duration);
      swung = Math.max(swung, angle(new Quaternion(), f.bones.LeftHipGear.quaternion));
      expect(angle(new Quaternion(), f.bones.RightHipGear.quaternion)).toBeLessThan(0.01);
    }
    expect(swung, 'a scabbard swings with the leg').toBeGreaterThan(3);
    f.setPart('hip', null);
    at(f, 'Walk', 0.3);
    for (const b of ['LeftHipGear', 'RightHipGear'] as const) expect(angle(new Quaternion(), f.bones[b].quaternion)).toBeLessThan(0.01);
    f.dispose();
    // a left-hander wears these where everybody does, and takes them with the hand on that side
    const left = new Flexoid({ leftHanded: true, parts: { hip: 'canteen' } }, { faceResolution: 64 });
    expect(Object.keys(left.carry)).toEqual(['hipR']);
    expect(left.getClip('BeltTake').userData.carry).toEqual({ hand: 'R', point: 'hipR', holds: 'canteen', given: true });
    // and uses them with the hand that took them: with nothing in a hand the left one drinks, with the canteen in the right one that one does
    expect(left.play('Drink', { fade: 0 }).getClip().userData.mirrored, 'a cup of the game\'s').toBe(true);
    left.play('BeltTake', { fade: 0 });
    left.update(0.5);
    expect(left.holding('R')?.name).toBe('canteen');
    expect(left.play('Drink', { fade: 0 }).getClip().userData.mirrored, 'the canteen').toBeUndefined();
    expect(left.play('BeltPut', { fade: 0 }).getClip().userData.mirrored).toBeUndefined();
    left.dispose();
    // with nothing on the belt the hand goes where a canteen hangs
    const bare = new Flexoid({}, { faceResolution: 64 });
    expect(bare.getClip('BeltTake').userData.carry).toEqual({ hand: 'R', point: 'hipR', holds: 'canteen', given: false });
    bare.dispose();
  });

  it('makes room with the body: the weight goes onto the other foot, the feet stay, and the other arm does its part', () => {
    for (const who of [{}, { age: 'child' }, { build: 'heavy' }] as FlexoidConfig[]) {
      const f = new Flexoid({ ...who, parts: { top: 'tee', bottom: 'jeans', belt: 'gunbelt' } }, { faceResolution: 64 });
      const what = JSON.stringify(who);
      const K = f.rig.K;
      const pose = () => ({ hips: world(f.bones.Hips), left: world(f.bones.LeftHand), feet: [world(f.bones.LeftFoot), world(f.bones.RightFoot)] });
      for (const name of ['PocketTake', 'BackPocketTake', 'DrawPistol'] as const) {
        at(f, name, 0);
        const rest = pose();
        at(f, name, markAt(name, 'reach'));
        const there = pose();
        // onto the left foot, which frees the hip the right hand goes to
        expect((there.hips.x - rest.hips.x) / K, `${what} ${name}: the hips go across`).toBeGreaterThan(0.012);
        expect(there.left.distanceTo(rest.left) / K, `${what} ${name}: the other arm moves`).toBeGreaterThan(0.03);
        if (name !== 'DrawPistol') for (const i of [0, 1]) expect(there.feet[i].distanceTo(rest.feet[i]) / K, `${what} ${name}: the feet stay`).toBeLessThan(0.004);
      }
      // a take ends as the thing is held, squarely on both feet again
      at(f, 'PocketTake', CLIP_INFO.PocketTake.duration - 1e-4);
      const end = world(f.bones.Hips);
      at(f, 'HoldItem', 0);
      expect(end.distanceTo(world(f.bones.Hips)) / K, `${what}: the take ends where HoldItem begins`).toBeLessThan(0.003);
      // the hand that takes the pistol's other side is up before the chest while the first is still at the holster
      at(f, 'DrawPistol', markAt('DrawPistol', 'take'));
      const chest = world(f.bones.Chest), left = world(f.bones.LeftHand);
      expect((left.z - chest.z) / K, `${what}: the other hand waits before the body`).toBeGreaterThan(0.1);
      expect(Math.abs(left.y - chest.y) / K, `${what}: at the height of the chest`).toBeLessThan(0.2);
      f.dispose();
    }
  });

  it('holds the front of an open coat back off the pocket or the holster under it, and lets it fall again', () => {
    const skirts = ['LeftSkirt', 'RightSkirt'] as const;
    /** How much of a slot's cloth each of the two bones under a coat's fronts carries, and on which side of the body. */
    const onSkirts = (f: Flexoid) => {
      const out = { LeftSkirt: 0, RightSkirt: 0, wrong: 0 };
      for (const m of f.getMeshes('top')) {
        const si = m.geometry.getAttribute('skinIndex'), sw = m.geometry.getAttribute('skinWeight'), pos = m.geometry.getAttribute('position');
        for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) for (const b of skirts) {
          if (si.getComponent(i, k) !== BONE_NAMES.indexOf(b) || sw.getComponent(i, k) < 1e-4) continue;
          out[b] += sw.getComponent(i, k);
          if (pos.getX(i) * (b === 'LeftSkirt' ? 1 : -1) < 0) out.wrong++;
        }
      }
      return out;
    };
    const turn = (f: Flexoid, b: (typeof skirts)[number]) => angle(new Quaternion(), f.bones[b].quaternion);
    // the two bones hang on the thighs: cloth on them goes with the leg until a hand moves it
    for (const side of ['Left', 'Right'] as const) expect(new Flexoid().bones[`${side}Skirt`].parent!.name).toBe(`${side}UpperLeg`);
    for (const top of ['tee', 'tunic', 'robe', 'parka']) {
      const f = new Flexoid({ parts: { top, bottom: 'jeans' } }, { faceResolution: 64 });
      const on = onSkirts(f);
      expect(on.LeftSkirt + on.RightSkirt, `${top}: nothing of it is on those bones`).toBe(0);
      at(f, 'PocketTake', markAt('PocketTake', 'take'));
      for (const b of skirts) expect(turn(f, b), `${top}: ${b} stays`).toBeLessThan(0.01);
      f.dispose();
    }
    for (const top of ['labcoat', 'coat']) for (const who of [{}, { age: 'child' }, { build: 'heavy' }] as FlexoidConfig[]) {
      const f = new Flexoid({ ...who, parts: { top, bottom: 'jeans', belt: 'gunbelt' } }, { faceResolution: 64 });
      const what = `${top} ${JSON.stringify(who)}`;
      const on = onSkirts(f);
      for (const b of skirts) expect(on[b], `${what}: its front is on ${b}`).toBeGreaterThan(20);
      expect(on.wrong, `${what}: each front on the bone of its own side`).toBe(0);
      // past the side for the holster on the thigh, to the side for the trouser pocket, part of the way for the seat
      for (const [name, least, most] of [['PocketTake', 100, 120], ['PocketPut', 100, 120], ['BackPocketTake', 50, 70], ['DrawPistol', 140, 160], ['HolsterPistol', 140, 160]] as const) {
        let far = 0;
        for (let t = 0; t < CLIP_INFO[name].duration; t += 1 / 30) {
          at(f, name, t);
          far = Math.max(far, turn(f, 'RightSkirt'));
          expect(turn(f, 'LeftSkirt'), `${what} ${name}: the other front hangs`).toBeLessThan(0.01);
        }
        expect(far, `${what} ${name}: the front goes back`).toBeGreaterThan(least);
        expect(far, `${what} ${name}: and no further`).toBeLessThan(most);
        for (const t of [0, CLIP_INFO[name].duration - 1e-4]) {
          at(f, name, t);
          expect(turn(f, 'RightSkirt'), `${what} ${name}: it hangs at ${t.toFixed(1)}`).toBeLessThan(0.5);
        }
      }
      // it is back before the hand is at the pocket, and stays back until the hand is out
      at(f, 'PocketTake', markAt('PocketTake', 'reach'));
      expect(turn(f, 'RightSkirt'), `${what}: clear as the hand comes`).toBeGreaterThan(95);
      at(f, 'PocketTake', markAt('PocketTake', 'take'));
      expect(turn(f, 'RightSkirt'), `${what}: clear as it takes`).toBeGreaterThan(95);
      // nothing else moves them: a walk, a wave, a take from a place that is not under the front
      for (const name of ['Walk', 'Sit', 'Wave', 'BreastPocketTake'] as const) for (const t of [0.2, 0.6]) {
        at(f, name, t);
        for (const b of skirts) expect(turn(f, b), `${what} ${name}: ${b} at rest`).toBeLessThan(0.01);
      }
      f.dispose();
    }
    // what hangs at the hip is under the front as a pocket is: the scabbard's side for the sword, the holster's for the pistol
    for (const [hip, b, o, names] of [['scabbard', 'LeftSkirt', 'RightSkirt', ['DrawSword', 'SheatheSword']], ['holster', 'RightSkirt', 'LeftSkirt', ['DrawPistol', 'HolsterPistol']]] as const) {
      const f = new Flexoid({ parts: { top: 'labcoat', bottom: 'jeans', hip } }, { faceResolution: 64 });
      for (const name of names) {
        let far = 0;
        for (let t = 0; t < CLIP_INFO[name].duration; t += 1 / 30) {
          at(f, name, t);
          far = Math.max(far, turn(f, b));
          expect(turn(f, o), `${hip} ${name}: the other front hangs`).toBeLessThan(0.01);
        }
        expect(far, `${hip} ${name}: the front goes back`).toBeGreaterThan(100);
        expect(far, `${hip} ${name}: and no further`).toBeLessThan(120);
        for (const t of [0, CLIP_INFO[name].duration - 1e-4]) {
          at(f, name, t);
          expect(turn(f, b), `${hip} ${name}: it hangs at ${t.toFixed(1)}`).toBeLessThan(0.5);
        }
      }
      // back before the blade's point comes to the mouth
      if (hip === 'scabbard') {
        at(f, 'SheatheSword', markAt('SheatheSword', 'stow') - 0.5);
        expect(turn(f, b), 'clear as the point comes').toBeGreaterThan(95);
      }
      f.dispose();
    }
    // the other hand's coat front for a left-hander, and a body with no pocket there still clears the place the hand goes to
    const left = new Flexoid({ leftHanded: true, parts: { top: 'labcoat', bottom: 'jeans' } }, { faceResolution: 64 });
    at(left, 'PocketTake', markAt('PocketTake', 'take'));
    expect(turn(left, 'LeftSkirt')).toBeGreaterThan(95);
    expect(turn(left, 'RightSkirt')).toBeLessThan(0.01);
    left.setPart('bottom', 'kilt');
    expect(left.carry.pocketL).toBeUndefined();
    at(left, 'PocketTake', markAt('PocketTake', 'take'));
    expect(turn(left, 'LeftSkirt')).toBeGreaterThan(95);
    // the coat off, the same clip leaves the bones alone
    left.setPart('top', 'tee');
    at(left, 'PocketTake', markAt('PocketTake', 'take'));
    expect(turn(left, 'LeftSkirt')).toBeLessThan(0.01);
    left.dispose();
  });

  it('draws over a walk and a run with the trunk going with the arm, so the hand still finds the hilt', () => {
    for (const [draw, away] of DRAWS) for (const name of [draw, away]) expect(CLIP_INFO[name].gesture, name).toBe('upper');
    expect(gestureBones('upper').sort()).toEqual([...gestureBones('both'), 'Spine', 'Chest', ...HELPER_BONES].sort());
    const f = new Flexoid({ parts: { hip: 'scabbard', back: 'sword' } }, { faceResolution: 64 });
    f.handling = false;
    const legs = BONE_NAMES.filter((b) => /Leg|Foot|Toes|Hips/.test(b));
    for (const gait of ['Walk', 'Run'] as const)
      for (const phase of [0, 0.3, 0.6]) {
        const lay = (over: ClipName | null, t = 0) => {
          f.stop();
          f.play(gait, { fade: 0 }).time = phase * CLIP_INFO[gait].duration;
          if (over) f.gesture(over, { fade: 0 })!.time = t;
          f.update(0);
          f.object.updateMatrixWorld(true);
          return legs.map((b) => f.bones[b].quaternion.clone());
        };
        const alone = lay(null);
        for (const [draw, id] of [['DrawSword', 'hipL'], ['DrawBack', 'backR']] as const) {
          const under = lay(draw, markAt(draw, 'take'));
          expect(miss(f, 'R', id), `${draw} over ${gait} at ${phase}`).toBeLessThan(0.008);
          under.forEach((q, i) => expect(angle(q, alone[i]), `${draw} over ${gait}: ${legs[i]} is the gait's`).toBeLessThan(0.01));
        }
      }
    f.dispose();
  });

  it('writes the carry points, a thing that is out and what the clips are for into the file', async () => {
    const f = new Flexoid({ parts: ARMED });
    const sword = f.thing('hipL')!;
    const names = ['Idle', 'DrawSword', 'SheatheSword', 'DrawPistol', 'Guard'] as const;
    const glb = await exportGLB(f, { animations: [...names] });
    const json = read(glb);
    const index = (name: string) => json.nodes.findIndex((n: { name: string }) => n.name === name);
    for (const id of Object.keys(f.carry) as CarryId[]) {
      const node = json.nodes[index(CARRY_NAMES[id])];
      expect(node, id).toBeDefined();
      expect(json.nodes[index(f.carry[id]!.bone)].children, `${id} on its bone`).toContain(index(CARRY_NAMES[id]));
      expect(node.extras.carry, id).toEqual(JSON.parse(JSON.stringify(f.carry[id]!.node.userData.carry)));
      expect(node.rotation, id).toHaveLength(4);
      for (const skin of json.skins) expect(skin.joints, 'a carry point is no bone').not.toContain(index(CARRY_NAMES[id]));
    }
    // the sword is a node of its own on its carry point, one mesh a colour; the pistol is still part of the costume
    const kept = json.nodes[index(CARRY_NAMES.hipL)];
    expect(kept.extras.carry.filled).toBe(false);
    expect(kept.children.map((c: number) => json.nodes[c].name)).toEqual(['sword']);
    expect(json.nodes[index('sword')].children.map((c: number) => json.nodes[c].name).sort()).toEqual(['sword_grip', 'sword_metal']);
    for (const m of ['sword_grip', 'sword_metal']) expect(json.nodes[index(m)].mesh, m).toBeGreaterThanOrEqual(0);
    expect(json.nodes[index(CARRY_NAMES.thighR)].children).toBeUndefined();
    const clip = (name: string) => json.animations.find((a: { name: string }) => a.name === name);
    for (const name of ['DrawSword', 'SheatheSword', 'DrawPistol'] as const) {
      expect(clip(name).extras.carry, name).toEqual(f.getClip(name).userData.carry);
      expect(clip(name).extras.marks, name).toEqual(CLIP_INFO[name].marks);
      expect(clip(name).extras.hands, name).toEqual(CLIP_INFO[name].hands);
      expect(clip(name).extras.gesture, name).toBe('upper');
    }
    expect(clip('DrawSword').extras).toMatchObject({ into: 'Guard', carry: { hand: 'R', point: 'hipL', holds: 'sword', given: true } });
    expect(clip('SheatheSword').extras.from).toBe('Guard');
    expect(clip('DrawPistol').extras.carry.point).toBe('thighR');
    expect(clip('Idle').extras.carry).toBeUndefined();
    // the sword turns in the hand through the draw: its track is in the file
    expect(clip('DrawSword').channels.some((c: { target: { node: number } }) => c.target.node === index('RightGrip'))).toBe(true);
    // loaded by three, the same helper finds them (Node decodes no pictures, so the file is read without them)
    const loaded = await new GLTFLoader().parseAsync(noPictures(glb), '');
    const found = carryPoints(loaded.scene);
    expect(Object.keys(found).sort()).toEqual(Object.keys(f.carry).sort());
    for (const id of Object.keys(found) as CarryId[]) {
      const { node, bone, ...said } = found[id]!;
      expect(bone, id).toBe(f.carry[id]!.bone);
      expect(said, id).toEqual(JSON.parse(JSON.stringify(f.carry[id]!.node.userData.carry)));
      expect(node.position.distanceTo(f.carry[id]!.node.position), id).toBeLessThan(1e-5);
    }
    expect(found.hipL!.node.children[0].name).toBe('sword');
    const drawn = loaded.animations.find((a) => a.name === 'DrawSword')!;
    expect(drawn.userData.carry).toEqual(f.getClip('DrawSword').userData.carry);
    expect(marksPassed(drawn, 0.38, 0.42).map((m) => m.kind)).toEqual(['take']);
    // a left-hander's file has the clips for the left hand, under the usual names
    const left = new Flexoid({ leftHanded: true, parts: { hip: 'scabbard' } });
    const other = read(await exportGLB(left, { animations: ['DrawSword', 'Walk'] }));
    expect(other.animations[0].extras).toMatchObject({ mirrored: true, carry: { hand: 'L', point: 'hipR' } });
    expect(other.animations[1].extras.mirrored).toBeUndefined();
    expect(other.nodes.some((n: { name: string }) => n.name === CARRY_NAMES.hipR)).toBe(true);
    // a file of clips to share is of no outfit: no carry points in it, nothing in a hand
    f.hold(sword, 'R');
    const shared = await new GLTFLoader().parseAsync(await exportClips(f, { animations: ['DrawSword'] }), '');
    expect(carryPoints(shared.scene)).toEqual({});
    expect(shared.scene.getObjectByName('sword')).toBeUndefined();
    expect(shared.scene.getObjectByName('RightGrip')).toBeDefined();
    expect(sword.visible && f.carry.hipL!.node.visible, 'as it was').toBe(true);
    for (const x of [f, left]) x.dispose();
  });

  it('takes left-handed, an empty carrier and one worn the other way round in a config, and repairs them', () => {
    const good = { leftHanded: true, parts: { bottom: 'jeans', hip: { id: 'scabbard', filled: false, mirror: false } } };
    expect(validateConfig(good)).toEqual({ config: good, changes: [] });
    const { config, changes } = validateConfig({ leftHanded: 'yes', parts: { bottom: 'jeans', top: { id: 'tee', filled: false }, hip: { id: 'scabbard', filled: 'no', mirror: true }, back: { id: 'sword', filled: true } } });
    expect(config).toEqual({ parts: { bottom: 'jeans', top: 'tee', hip: { id: 'scabbard', mirror: true }, back: 'sword' } });
    expect(changes.map((c) => c.path).sort()).toEqual(['leftHanded', 'parts.hip.filled', 'parts.top.filled']);
    expect(catalogueText()).toMatch(/- scabbard: .*\(keeps sword at hipL\)/);
    const f = new Flexoid(good);
    expect(f.toJSON()).toMatchObject({ leftHanded: true, parts: { hip: { id: 'scabbard', filled: false, mirror: false } } });
    // the scabbard stays where the config has it; the jeans have their pockets
    expect(Object.keys(f.carry).sort()).toEqual(['hipL', 'pocketL', 'pocketR', 'seatL', 'seatR']);
    f.dispose();
  });

  /** The clips into a pocket, a pouch or a bag: an outfit that has the place, the place, and the hand that goes into it. */
  const POCKETS = [
    ['Pocket', { bottom: 'jeans' }, 'pocketR', 'R'],
    ['BackPocket', { bottom: 'jeans' }, 'seatR', 'R'],
    ['BreastPocket', { top: 'shirt' }, 'breastL', 'R'],
    ['CoatPocket', { top: 'suit' }, 'insideL', 'R'],
    ['Pouch', { belt: 'utility' }, 'pouchR', 'R'],
    ['Bag', { back: 'messenger' }, 'sideL', 'L'],
    ['Pack', { back: 'backpack' }, 'packR', 'R'],
  ] as const;
  const pair = (name: string) => [`${name}Take`, `${name}Put`] as [ClipName, ClipName];
  /** Play on to a moment of the clip, a frame at a time, so that its marks are heard. */
  const upTo = (f: Flexoid, action: { time: number }, until: number) => {
    while (action.time < until - 1e-6) f.update(1 / 30);
  };

  it('has a place for a small thing in a pocket, a pouch or a bag, with nothing of its own in it', () => {
    const f = new Flexoid({ parts: { top: 'shirt', bottom: 'jeans', back: 'messenger' } });
    expect(Object.keys(f.carry).sort()).toEqual(['breastL', 'pocketL', 'pocketR', 'seatL', 'seatR', 'sideL']);
    for (const c of Object.values(f.carry)) {
      expect(c, c!.id).toMatchObject({ holds: ITEM, inside: true, thing: false, filled: false });
      expect(c!.node.children, c!.id).toHaveLength(0);
      expect(f.thing(c!.id), 'the outfit has nothing to hand over').toBeNull();
    }
    expect(f.thingsOut()).toEqual([]);
    expect([f.carry.pocketR!.bone, f.carry.seatL!.bone, f.carry.sideL!.bone, f.carry.breastL!.bone]).toEqual(['Hips', 'Hips', 'Hips', 'Chest']);
    // what is put in one is out of sight, and seen again in a hand
    const phone = new Group();
    f.stow(phone, 'pocketR');
    expect(phone.parent).toBe(f.carry.pocketR!.node);
    expect(phone.visible).toBe(false);
    f.hold(phone, 'R');
    expect(phone.visible).toBe(true);
    f.stow('R', 'seatL');
    expect(phone.parent).toBe(f.carry.seatL!.node);
    expect(phone.visible).toBe(false);
    // what the game had hidden itself stays hidden
    const secret = new Group();
    secret.visible = false;
    f.stow(secret, 'breastL');
    f.hold(secret, 'L');
    expect(secret.visible).toBe(false);
    // a left-hander's pockets are where everyone's are; what keeps a weapon goes to the other side as before
    const left = new Flexoid({ leftHanded: true, parts: { top: 'shirt', back: 'messenger', hip: 'scabbard' } });
    expect(Object.keys(left.carry).sort()).toEqual(['breastL', 'hipR', 'sideL']);
    // and a part is worn the other way round where the config says so
    const cross = new Flexoid({ parts: { top: { id: 'shirt', mirror: true } } });
    expect(Object.keys(cross.carry)).toEqual(['breastR']);
    // the catalogue tells them from what a part keeps of its own; only that can be worn empty
    expect(catalogueText()).toMatch(/- jeans: .*\(a place for a small thing at pocketL, pocketR, seatL, seatR\)/);
    expect(catalogueText()).toMatch(/- scabbard: .*\(keeps sword at hipL\) /);
    const { config, changes } = validateConfig({ parts: { bottom: { id: 'jeans', filled: false, mirror: true } } });
    expect(config).toEqual({ parts: { bottom: { id: 'jeans', mirror: true } } });
    expect(changes.map((c) => c.path)).toEqual(['parts.bottom.filled']);
    for (const x of [f, left, cross]) x.dispose();
  });

  it('puts the hand into the pocket as the pocket lies, and brings it out by the mouth, on every body', () => {
    for (const [who, person] of Object.entries(PEOPLE))
      for (const [name, parts, id, hand] of POCKETS) {
        const [take, put] = pair(name);
        const what = `${who}: ${name}`;
        const f = new Flexoid({ ...person, parts: { ...person.parts, ...parts } });
        f.handling = false;
        expect(f.getClip(take).userData.carry, what).toEqual({ hand, point: id, holds: ITEM, given: true });
        expect(f.getClip(put).userData.carry, what).toEqual(f.getClip(take).userData.carry);
        const place = () => f.carry[id]!.node.getWorldQuaternion(new Quaternion());
        at(f, take, markAt(take, 'take'));
        expect(miss(f, hand, id), `${what}: the hand on the thing`).toBeLessThan(0.004);
        // palm to the body and fingers down the way in, as far as the wrist goes
        expect(angle(f.grips[hand].getWorldQuaternion(new Quaternion()), place()), `${what}: lying as the pocket lies`).toBeLessThan(22);
        at(f, put, markAt(put, 'stow'));
        expect(miss(f, hand, id), `${what}: back in its place`).toBeLessThan(0.004);
        // out along the hand's own length, so the fingers leave by the mouth and not through the cloth
        at(f, take, markAt(take, 'take') + 0.25);
        const out = world(f.grips[hand]).sub(world(f.carry[id]!.node));
        const way = new Vector3(...f.carry[id]!.pull).normalize().applyQuaternion(place());
        // a breast pocket takes the fingers only, so its way out is shorter than 5 cm
        expect(out.length() / f.rig.K, `${what}: on its way out`).toBeGreaterThan(Math.min(0.05, 0.9 * new Vector3(...f.carry[id]!.pull).length()));
        expect(out.normalize().dot(way), `${what}: by the mouth`).toBeGreaterThan(0.97);
        at(f, take, CLIP_INFO[take].duration - 1e-3);
        expect(miss(f, hand, id), `${what}: out`).toBeGreaterThan(0.25);
        f.dispose();
      }
    // where the outfit has no such place the hand goes where one usually is, and the clip says so
    const bare = new Flexoid({});
    expect(bare.getClip('PocketTake').userData.carry).toEqual({ hand: 'R', point: 'pocketR', holds: ITEM, given: false });
    at(bare, 'PocketTake', markAt('PocketTake', 'take'));
    const grip = world(bare.grips.R).divideScalar(bare.rig.K), hips = world(bare.bones.Hips).divideScalar(bare.rig.K);
    // by the hip wherever the hips are: the weight is on the other foot while the hand is in
    expect(grip.x - hips.x, 'by the right hip').toBeLessThan(-0.08);
    expect(Math.abs(grip.y - hips.y)).toBeLessThan(0.2);
    bare.dispose();
  });

  it('takes a thing out to where it is held before the belly, and puts it away from there', () => {
    const f = new Flexoid({ parts: { top: 'suit', bottom: 'jeans', belt: 'utility', back: 'backpack' } });
    f.handling = false;
    const BODY = BONE_NAMES.filter((b) => !b.startsWith('Cape'));
    const snap = (clip: ClipName, t: number) => {
      at(f, clip, t, { mirror: false });
      return { q: BODY.map((b) => f.bones[b].quaternion.clone()), hips: f.bones.Hips.position.clone() };
    };
    const apart = (a: ReturnType<typeof snap>, b: ReturnType<typeof snap>) => Math.max(...a.q.map((q, i) => angle(q, b.q[i])), a.hips.distanceTo(b.hips) * 1000);
    expect(CLIP_INFO.HoldItem).toMatchObject({ loop: true, gesture: 'R', hands: { R: { grip: 'item' } } });
    expect(CLIP_INFO.HoldItem.carry).toBeUndefined();
    const held = snap('HoldItem', 0);
    for (const [name, , id] of POCKETS) {
      const [take, put] = pair(name);
      // drawn for the right hand: the bag on the right hip, which the messenger's is not
      const point = id === 'sideL' ? 'sideR' : id;
      expect(CLIP_INFO[take], take).toMatchObject({ loop: false, into: 'HoldItem', gesture: 'upper', carry: { hand: 'R', points: [point], holds: [ITEM] } });
      expect(CLIP_INFO[put], put).toMatchObject({ loop: false, from: 'HoldItem', gesture: 'upper', carry: CLIP_INFO[take].carry });
      expect(apart(snap(take, CLIP_INFO[take].duration - 1e-4), held), `${take} ends in HoldItem`).toBeLessThan(0.5);
      expect(apart(snap(put, 0), held), `${put} starts in HoldItem`).toBeLessThan(0.5);
      expect(apart(snap(take, 0), snap(put, CLIP_INFO[put].duration - 1e-4)), `${put} ends as ${take} starts`).toBeLessThan(0.5);
      // the marks: the hand on it, then out with it; home, then let go. The thing is in the fingers between them
      expect(CLIP_INFO[take].marks!.map((m) => `${m.kind} ${m.bone}`), take).toEqual(['reach RightHand', 'take RightHand']);
      expect(CLIP_INFO[put].marks!.map((m) => `${m.kind} ${m.bone}`), put).toEqual(['stow RightHand', 'release RightHand']);
      expect(CLIP_INFO[take].hands, take).toEqual({ R: { thing: expect.any(String), grip: 'item', from: markAt(take, 'take') } });
      expect(CLIP_INFO[put].hands, put).toEqual({ R: { thing: expect.any(String), grip: 'item', from: 0, to: markAt(put, 'stow') } });
      expect(CLIP_INFO[put].duration, 'putting away takes longer').toBeGreaterThan(CLIP_INFO[take].duration);
      expect(isHanded(take) && isHanded(put), name).toBe(true);
    }
    // held up where it can be seen: the hand before the belly, open under the thing, and the eyes on it
    at(f, 'HoldItem', 1);
    const hand = world(f.bones.RightHand).divideScalar(f.rig.K), chest = world(f.bones.Chest).divideScalar(f.rig.K);
    expect(hand.z - chest.z, 'out in front').toBeGreaterThan(0.2);
    expect(Math.abs(hand.x - chest.x), 'before the body').toBeLessThan(0.2);
    expect(new Vector3(0, 0, 1).applyQuaternion(f.bones.Head.getWorldQuaternion(new Quaternion())).y, 'looking down at it').toBeLessThan(-0.2);
    f.dispose();
  });

  it('hands a thing of the game\'s own from the pocket to the hand and back, a small one between two fingers', () => {
    const f = new Flexoid({ parts: { top: 'tee', bottom: 'jeans' } }, { faceResolution: 64 });
    const heard: string[] = [];
    f.onMark = (m, clip) => heard.push(`${clip} ${m.kind}`);
    const phone = new Group();
    f.stow(phone, 'pocketR');
    const take = f.play('PocketTake', { fade: 0 });
    upTo(f, take, markAt('PocketTake', 'take') - 0.05);
    expect(f.holding('R'), 'not before the take').toBeNull();
    expect(phone.visible).toBe(false);
    upTo(f, take, CLIP_INFO.PocketTake.duration - 0.05);
    expect(f.holding('R')).toBe(phone);
    expect(phone.parent).toBe(f.grips.R);
    expect(phone.visible, 'seen as it comes out').toBe(true);
    expect(phone.position.length(), 'in the palm').toBe(0);
    // the fingers are the clip's own: open under a thing that fills the hand
    const curl = () => angle(new Quaternion(), f.bones.RightMiddleProximal.quaternion);
    const open = curl();
    expect(open).toBeLessThan(45);
    f.play('HoldItem', { fade: 0 });
    for (let i = 0; i < 20; i++) f.update(1 / 30);
    expect(f.holding('R')).toBe(phone);
    const put = f.play('PocketPut', { fade: 0 });
    upTo(f, put, markAt('PocketPut', 'stow') - 0.05);
    expect(f.holding('R'), 'not before the stow').toBe(phone);
    upTo(f, put, CLIP_INFO.PocketPut.duration - 0.05);
    expect(f.holding('R')).toBeNull();
    expect(phone.parent).toBe(f.carry.pocketR!.node);
    expect(phone.visible, 'out of sight again').toBe(false);
    expect(heard).toEqual(['PocketTake reach', 'PocketTake take', 'PocketPut stow', 'PocketPut release']);
    // an empty pocket gives nothing
    f.carry.pocketR!.node.remove(phone);
    f.stop();
    upTo(f, f.play('PocketTake', { fade: 0 }), CLIP_INFO.PocketTake.duration - 0.05);
    expect(f.holding('R')).toBeNull();
    f.stop();
    // a coin, a key, a note says it is small: it comes out between thumb and forefinger, at the fingertips
    const coin = new Group();
    coin.userData.pinch = true;
    f.stow(coin, 'pocketR');
    upTo(f, f.play('PocketTake', { fade: 0 }), CLIP_INFO.PocketTake.duration - 0.05);
    expect(f.holding('R')).toBe(coin);
    const pinch = f.grips.R.userData.pinch as { fingers: Record<string, number[]>; at: number[] };
    expect(Object.keys(pinch.fingers)).toEqual(fingerBones('R'));
    expect(coin.position.toArray()).toEqual(pinch.at);
    expect(coin.position.length() / f.rig.K, 'out at the fingertips').toBeGreaterThan(0.04);
    f.object.updateMatrixWorld(true);
    const tips = (['Thumb', 'Index'] as const).map((n) => world(f.bones[`Right${n}Distal`]));
    for (const tip of tips) expect(tip.distanceTo(world(coin)) / f.rig.K, 'between the two fingertips').toBeLessThan(0.045);
    expect(tips[0].distanceTo(tips[1]) / f.rig.K, 'which are together').toBeLessThan(0.06);
    expect(curl(), 'the rest of the hand curled out of the way').toBeGreaterThan(open + 15);
    // by hand too, and on a character loaded from a file
    f.release('R');
    f.hold(coin, 'L', { fingers: 'pinch' });
    expect(coin.position.toArray()).toEqual((f.grips.L.userData.pinch as typeof pinch).at);
    expect(new HandGrip(f.object, 'L', 'pinch').pinchAt.toArray()).toEqual(coin.position.toArray());
    f.dispose();
  });

  it('lies over a mouth no hand goes into flat, hooks its fingers in, and looks at a place low at the hip', () => {
    // how far a hand's fingers are bent at the knuckle, and how far its head looks down
    const bent = (f: Flexoid, hand: 'L' | 'R') => angle(f.bones[`${hand === 'L' ? 'Left' : 'Right'}MiddleProximal`].quaternion, new Quaternion());
    const down = (f: Flexoid) => -new Vector3(0, 0, 1).applyQuaternion(f.bones.Head.getWorldQuaternion(new Quaternion())).y;
    // the way a hand's fingers point in its grip frame, which leans 18 degrees across the palm
    const along = new Vector3(0, Math.sin(Math.PI / 10), Math.cos(Math.PI / 10));
    for (const [who, person] of Object.entries(PEOPLE)) {
      const f = new Flexoid({ ...person, parts: { ...person.parts, top: 'shirt', bottom: 'jeans', belt: 'utility', back: 'messenger' } }, { faceResolution: 64 });
      f.handling = false;
      // a pocket on the breast, a small pouch on the front of the belt and the corner of the bag; a trouser pocket takes the hand flat
      for (const [name, id, hand, over] of [['BreastPocket', 'breastL', 'R', true], ['Pouch', 'pouchR', 'R', true], ['Bag', 'sideL', 'L', true], ['Pocket', 'pocketR', 'R', false]] as const) {
        const [take] = pair(name);
        const what = `${who}: ${name}`;
        const place = f.carry[id]!;
        const way = new Vector3(...place.pull).normalize();
        at(f, take, markAt(take, 'reach') - 0.06);
        const q = place.node.getWorldQuaternion(new Quaternion());
        // the way out against the hand's own length: across it over a mouth, back along it out of a pocket
        expect(way.dot(along), `${what}: the way out`)[over ? 'toBeGreaterThan' : 'toBeLessThan'](over ? -0.75 : -0.99);
        expect(bent(f, hand), `${what}: the fingers`)[over ? 'toBeGreaterThan' : 'toBeLessThan'](over ? 30 : 15);
        if (over) {
          // the knuckles stay over the mouth, and what is taken comes up
          expect(way.clone().applyQuaternion(q).y, `${what}: up out of it`).toBeGreaterThan(0.7);
          expect(world(f.bones[`${hand === 'L' ? 'Left' : 'Right'}MiddleProximal`]).y, `${what}: the knuckles over it`).toBeGreaterThan(world(place.node).y);
        }
        // the eyes are on a place at the hip before the hand has the thing
        if (name !== 'BreastPocket') expect(down(f), `${what}: looking down at it`).toBeGreaterThan(0.2);
      }
      f.dispose();
    }
    // a pouch at the side of the hip is gone down into as a pocket is, and so is one big enough for the hand
    for (const parts of [{ hip: 'pouches' }, { belt: 'toolbelt' }] as const) {
      const f = new Flexoid({ parts }, { faceResolution: 64 });
      const k = f.carry.pouchR ?? f.carry.pouchL!;
      expect(new Vector3(...k.pull).normalize().dot(along), Object.values(parts)[0]).toBeLessThan(-0.99);
      f.dispose();
    }
  });

  it('goes into a place on one side with the hand of that side, and keeps the thing in the hand that took it', () => {
    // a bag on the left hip is gone into with the left hand, whoever wears it; a breast pocket with the hand across from it
    const f = new Flexoid({ parts: { top: 'shirt', bottom: 'jeans', back: 'messenger' } }, { faceResolution: 64 });
    const left = new Flexoid({ leftHanded: true, parts: { top: 'shirt', bottom: 'jeans', back: 'messenger' } }, { faceResolution: 64 });
    const carried = (clip: AnimationClip) => clip.userData.carry as { hand: string; point: string };
    const says = (x: Flexoid, name: ClipName) => [carried(x.getClip(name)).hand, carried(x.getClip(name)).point, !!x.getClip(name).userData.mirrored];
    expect(says(f, 'PocketTake')).toEqual(['R', 'pocketR', false]);
    expect(says(left, 'PocketTake')).toEqual(['L', 'pocketL', true]);
    expect(says(f, 'BackPocketPut')).toEqual(['R', 'seatR', false]);
    expect(says(left, 'BackPocketPut')).toEqual(['L', 'seatL', true]);
    for (const x of [f, left]) {
      expect(says(x, 'BagTake'), 'the bag is on the left').toEqual(['L', 'sideL', true]);
      expect(says(x, 'BagPut')).toEqual(['L', 'sideL', true]);
      expect(says(x, 'BreastPocketTake'), 'the pocket is on the left breast').toEqual(['R', 'breastL', false]);
      const marks = x.getClip('BagTake').userData.marks as { kind: string; bone: string }[];
      expect(marks.map((m) => m.bone)).toEqual(['LeftHand', 'LeftHand']);
      expect((x.getClip('BagTake').userData.hands as { L?: unknown }).L).toEqual(CLIP_INFO.BagTake.hands!.R);
    }
    // a weapon is still drawn by the hand that fights with it
    expect(isHanded('HoldItem')).toBe(true);
    expect(f.getClip('HoldItem').userData.mirrored).toBeUndefined();
    expect(left.getClip('HoldItem').userData.mirrored).toBe(true);
    // which clips go with the hand that has the thing: one hand's alone, with a loose thing in it from the start
    expect(Flexoid.animations.filter((n) => itemHand(n)).sort()).toEqual(['HoldItem', 'Phone', 'Give', 'Throw', ...POCKETS.map(([name]) => `${name}Put`)].sort());
    for (const n of Flexoid.animations) if (itemHand(n)) expect(itemHand(n), n).toBe('R');
    // out of the bag with the left hand: held in the left, and put in the left trouser pocket
    const phone = new Group();
    f.stow(phone, 'sideL');
    upTo(f, f.play('BagTake', { fade: 0 }), CLIP_INFO.BagTake.duration - 0.05);
    expect(f.holding('L')).toBe(phone);
    expect(f.holding('R')).toBeNull();
    expect(f.play('HoldItem', { fade: 0 }).getClip(), 'held where it is').toBe(f.getClip('HoldItem', true));
    const put = f.play('PocketPut', { fade: 0 });
    expect(put.getClip().userData.carry).toMatchObject({ hand: 'L', point: 'pocketL' });
    upTo(f, put, CLIP_INFO.PocketPut.duration - 0.05);
    expect(phone.parent).toBe(f.carry.pocketL!.node);
    expect(f.holding('L')).toBeNull();
    // with the hands empty again, the usual hand
    expect(f.play('HoldItem', { fade: 0 }).getClip()).toBe(f.getClip('HoldItem'));
    expect(carried(f.play('PocketPut', { fade: 0 }).getClip()).hand).toBe('R');
    // in the left hand, to a place only the right can go into: the clip stays as it is, and a game passes it over first
    f.stop();
    f.hold(phone, 'L');
    expect(f.play('BreastPocketPut', { fade: 0 }).getClip().userData.carry).toMatchObject({ hand: 'R', point: 'breastL' });
    expect(f.play('Give', { fade: 0 }).getClip().userData.mirrored, 'handed over by the hand that has it').toBe(true);
    // a thing in each hand, or a say of the game's own: no guessing
    f.hold(new Group(), 'R');
    expect(f.play('HoldItem', { fade: 0 }).getClip()).toBe(f.getClip('HoldItem'));
    expect(f.play('HoldItem', { fade: 0, mirror: true }).getClip()).toBe(f.getClip('HoldItem', true));
    // a left-hander's right hand took from the breast pocket: held in the right
    f.stop();
    left.stow(phone, 'breastL');
    upTo(left, left.play('BreastPocketTake', { fade: 0 }), CLIP_INFO.BreastPocketTake.duration - 0.05);
    expect(left.holding('R')).toBe(phone);
    expect(left.play('HoldItem', { fade: 0 }).getClip().userData.mirrored).toBeUndefined();
    for (const x of [f, left]) x.dispose();
  });

  it('turns the head down to the bag at the hip and to a breast pocket while the hand is there', () => {
    const f = new Flexoid({ parts: { top: 'shirt', bottom: 'jeans', back: 'messenger' } }, { faceResolution: 64 });
    const face = () => new Vector3(0, 0, 1).applyQuaternion(f.bones.Head.getWorldQuaternion(new Quaternion()));
    for (const [name, mark, least] of [['BagTake', 'reach', 30], ['BagPut', 'stow', 34], ['BreastPocketTake', 'reach', 28], ['BreastPocketPut', 'stow', 32]] as const) {
      at(f, name, markAt(name, mark) - 0.06);
      const d = face();
      expect((Math.asin(-d.y) * 180) / Math.PI, `${name}: the face is turned down`).toBeGreaterThan(least);
      // the bag hangs at the left hip, round to the back: the face is turned to that side as well
      if (name.startsWith('Bag')) expect(d.x, `${name}: and to the bag`).toBeGreaterThan(0.45);
      at(f, name, CLIP_INFO[name].duration - 0.02);
      expect(Math.abs(face().x), `${name}: ahead again at the end`).toBeLessThan(0.2);
    }
    f.dispose();
  });

  it('goes into a pocket over a walk and a run, and writes the places and the clips into the file', async () => {
    const f = new Flexoid({ parts: { top: 'shirt', bottom: 'jeans', belt: 'utility', back: 'backpack' } }, { faceResolution: 64 });
    f.handling = false;
    for (const gait of ['Walk', 'Run'] as const)
      for (const phase of [0, 0.3, 0.6])
        for (const [take, id] of [['PocketTake', 'pocketR'], ['BackPocketTake', 'seatR'], ['BreastPocketTake', 'breastL'], ['PouchTake', 'pouchR'], ['PackTake', 'packR']] as const) {
          f.stop();
          f.play(gait, { fade: 0 }).time = phase * CLIP_INFO[gait].duration;
          f.gesture(take, { fade: 0 })!.time = markAt(take, 'take');
          f.update(0);
          f.object.updateMatrixWorld(true);
          expect(miss(f, 'R', id), `${take} over ${gait} at ${phase}`).toBeLessThan(0.008);
        }
    f.stop();
    f.handling = true;
    // the game's own thing in a pocket goes into the file where it is, and its place says it is inside
    const names = ['PocketTake', 'PocketPut', 'HoldItem', 'PackTake'] as const;
    const glb = await exportGLB(f, { animations: [...names] });
    const json = read(glb);
    const index = (name: string) => json.nodes.findIndex((n: { name: string }) => n.name === name);
    for (const id of Object.keys(f.carry) as CarryId[]) {
      const node = json.nodes[index(CARRY_NAMES[id])];
      expect(node.extras.carry, id).toEqual(JSON.parse(JSON.stringify(f.carry[id]!.node.userData.carry)));
      expect(node.extras.carry, id).toMatchObject({ holds: ITEM, inside: true, thing: false, filled: false });
      expect(json.nodes[index(f.carry[id]!.bone)].children, `${id} on its bone`).toContain(index(CARRY_NAMES[id]));
    }
    const clip = (name: string) => json.animations.find((a: { name: string }) => a.name === name);
    for (const name of names) {
      expect(clip(name).extras.hands, name).toEqual(CLIP_INFO[name].hands);
      expect(clip(name).extras.marks, name).toEqual(CLIP_INFO[name].marks);
      expect(clip(name).extras.carry, name).toEqual(f.getClip(name).userData.carry);
    }
    expect(clip('PocketTake').extras).toMatchObject({ into: 'HoldItem', gesture: 'upper', carry: { hand: 'R', point: 'pocketR', holds: ITEM, given: true } });
    expect(clip('PocketPut').extras.from).toBe('HoldItem');
    // both ways of holding a thing loosely are on the grip point: closed round a handle, and a small thing in two fingers
    expect(Object.keys(json.nodes[index('RightGrip')].extras.pinch.fingers)).toEqual(fingerBones('R'));
    expect(json.nodes[index('RightGrip')].extras.pinch.at).toHaveLength(3);
    // loaded by three and played by a plain mixer, the hand is on the place at the take
    const loaded = await new GLTFLoader().parseAsync(noPictures(glb), '');
    const found = carryPoints(loaded.scene);
    expect(Object.keys(found).sort()).toEqual(Object.keys(f.carry).sort());
    expect(found.pocketR).toMatchObject({ holds: ITEM, inside: true, bone: 'Hips' });
    const mixer = new AnimationMixer(loaded.scene);
    for (const [name, id] of [['PocketTake', 'pocketR'], ['PackTake', 'packR']] as const) {
      mixer.stopAllAction();
      const taken = loaded.animations.find((a) => a.name === name)!;
      mixer.clipAction(taken).play();
      mixer.setTime(markAt(name, 'take'));
      loaded.scene.updateMatrixWorld(true);
      expect(world(loaded.scene.getObjectByName('RightGrip')!).distanceTo(world(found[id]!.node)) / f.rig.K, `${name} from the file`).toBeLessThan(0.008);
      expect(marksPassed(taken, markAt(name, 'take') - 0.02, markAt(name, 'take') + 0.02).map((m) => m.kind)).toEqual(['take']);
    }
    // the pinch on a loaded character: the same helper, the same fingers
    const grip = new HandGrip(loaded.scene, 'R', 'pinch');
    grip.apply();
    expect(grip.pinchAt.length()).toBeGreaterThan(0);
    // the game build has the places too
    const game = new Flexoid({ parts: { top: 'shirt', bottom: 'jeans' } }, { game: true, faceResolution: 64 });
    await game.ready;
    expect(Object.keys(game.carry).sort()).toEqual(['breastL', 'pocketL', 'pocketR', 'seatL', 'seatR']);
    const packed = read(await exportGLB(game, { animations: ['PocketTake'] }));
    expect(packed.nodes.find((n: { name: string }) => n.name === CARRY_NAMES.pocketR).extras.carry).toMatchObject({ holds: ITEM, inside: true });
    expect(packed.animations[0].extras.carry).toEqual({ hand: 'R', point: 'pocketR', holds: ITEM, given: true });
    for (const x of [f, game]) x.dispose();
  });
});

describe('the moments of a clip', () => {
  const HZ = 120;
  const TRACKED = ['LeftFoot', 'RightFoot', 'LeftToes', 'RightToes', 'LeftHand', 'RightHand', 'Hips'] as const;
  type Tracked = (typeof TRACKED)[number];
  const body = new Flexoid({}, { faceResolution: 64 });
  const seen = new Map<ClipName, Record<Tracked, Vector3>[]>();
  /** Where the feet, the hands and the hips are through a clip, 120 times a second, in metres at 1.75 m. */
  const watch = (name: ClipName) => {
    if (!seen.has(name)) {
      const action = body.play(name, { fade: 0 });
      const n = Math.round(CLIP_INFO[name].duration * HZ);
      const frames: Record<Tracked, Vector3>[] = [];
      for (let i = 0; i <= n; i++) {
        action.time = Math.min(i / HZ, CLIP_INFO[name].duration - 1e-4);
        body.mixer.update(0);
        body.object.updateMatrixWorld(true);
        frames.push(Object.fromEntries(TRACKED.map((b) => [b, body.bones[b].getWorldPosition(new Vector3()).divideScalar(body.rig.K)])) as Record<Tracked, Vector3>);
      }
      seen.set(name, frames);
    }
    return seen.get(name)!;
  };
  const frame = (name: ClipName, t: number) => watch(name)[clampIndex(name, Math.round(t * HZ))];
  const clampIndex = (name: ClipName, i: number) => Math.max(0, Math.min(watch(name).length - 1, i));
  /** A foot's height off the floor: its lower end, the ankle, or the ball when the heel is up. */
  const sole = (fr: Record<Tracked, Vector3>, side: 'Left' | 'Right') => Math.min(fr[`${side}Foot`].y - 0.085, fr[`${side}Toes`].y - 0.03);
  const fastest = (name: ClipName, bone: Tracked) => {
    const frames = watch(name);
    let best = 1;
    const v = (i: number) => frames[i][bone].distanceTo(frames[i - 1][bone]);
    for (let i = 2; i < frames.length; i++) if (v(i) > v(best)) best = i;
    return best / HZ;
  };
  const marks = (name: ClipName, kind?: string) => (CLIP_INFO[name].marks ?? []).filter((m) => !kind || m.kind === kind);
  /** How far apart two times of a clip are, round the loop if it is one. */
  const apart = (name: ClipName, a: number, b: number) => {
    const d = Math.abs(a - b);
    return CLIP_INFO[name].loop ? Math.min(d, CLIP_INFO[name].duration - d) : d;
  };

  it('are in order, on bones that exist, and travel with the baked clip', () => {
    const KINDS = ['step', 'leap', 'land', 'strike', 'launch', 'struck', 'reach', 'release', 'take', 'stow'];
    let marked = 0;
    for (const name of Flexoid.animations) {
      const info = CLIP_INFO[name];
      if (!info.marks) continue;
      marked++;
      expect(info.marks.length, name).toBeGreaterThan(0);
      info.marks.forEach((m, i) => {
        expect(KINDS, `${name}: ${m.kind}`).toContain(m.kind);
        expect(BONE_NAMES, `${name}: ${m.bone}`).toContain(m.bone);
        expect(m.t, `${name}: ${m.kind} inside the clip`).toBeGreaterThanOrEqual(0);
        expect(m.t, `${name}: ${m.kind} inside the clip`).toBeLessThan(info.duration);
        if (i) expect(m.t, `${name}: in order`).toBeGreaterThanOrEqual(info.marks![i - 1].t);
      });
    }
    expect(marked).toBeGreaterThan(50);
    // every gait says when its feet come down, every attack when it counts
    for (const name of Flexoid.animations) {
      const info = CLIP_INFO[name];
      if (info.group === 'Move') expect(marks(name, 'step').length, `${name}: footfalls`).toBeGreaterThan(0);
    }
    for (const name of ['Attack', 'Punch', 'Kick', 'Slash', 'Stab', 'Smash', 'Uppercut', 'Roundhouse', 'Chop', 'Mine', 'Hammer'] as const) expect(marks(name, 'strike').length, `${name}: one blow`).toBe(1);
    for (const name of ['Throw', 'Cast', 'Shoot', 'FirePistol', 'FireRifle', 'Summon'] as const) expect(marks(name, 'launch').length, `${name}: one shot`).toBe(1);
    for (const name of ['Hit', 'HitHead', 'HitGut', 'Knockdown', 'Die', 'Parry'] as const) expect(marks(name, 'struck').length, `${name}: the blow it answers`).toBe(1);
    // what a game measured off the motion by hand before the marks were there
    expect(marks('Punch', 'strike')[0].t).toBeCloseTo(0.24, 1);
    expect(marks('Smash', 'strike')[0].t).toBeCloseTo(0.92, 1);
    expect(marks('Hit', 'struck')[0].t).toBe(0);
    expect(marks('Knockdown', 'struck')[0].t).toBe(0);
    expect(body.getClip('Walk').userData.marks).toEqual(CLIP_INFO.Walk.marks);
    expect(body.getClip('Idle').userData.marks).toBeUndefined();
  });

  it('put a footfall where a foot comes down, and nowhere else', () => {
    // lying, sitting, in the water, in the air or on a ladder there is no floor to come down on
    const NO_FLOOR: ClipName[] = ['Sleep', 'Sit', 'SitGround', 'Meditate', 'Crouch', 'Kneel', 'Drive', 'Ride', 'Crawl', 'Swim', 'Tread', 'Hang', 'Fly', 'Fall', 'Climb', 'Mantle', 'Die', 'Knockdown', 'GetUp', 'Gather'];
    for (const name of Flexoid.animations) {
      if (name === 'TPose' || NO_FLOOR.includes(name)) continue;
      const info = CLIP_INFO[name];
      const frames = watch(name);
      const n = frames.length - 1;
      for (const side of ['Left', 'Right'] as const) {
        const floor = Math.min(...frames.map((fr) => sole(fr, side)));
        const y = (i: number) => sole(frames[i], side) - floor;
        // seen: down through 15 mm after having been above 40 mm; a loop is gone round twice so that a foot in the air at the start is seen to land
        let up = y(0) > 0.04;
        const falls: number[] = [];
        for (let k = 0; k <= (info.loop ? 2 * n : n); k++) {
          const i = info.loop ? k % n : k;
          if (!up && y(i) > 0.04) up = true;
          else if (up && y(i) < 0.015) {
            up = false;
            if (!info.loop || k >= n) falls.push(i / HZ);
          }
        }
        const told = marks(name).filter((m) => (m.kind === 'step' && m.bone === `${side}Foot`) || m.kind === 'land');
        for (const t of falls) expect(Math.min(1, ...told.map((m) => apart(name, m.t, t))), `${name}: the ${side.toLowerCase()} foot comes down at ${t.toFixed(2)}`).toBeLessThan(0.1);
        // told: at the mark the foot is down, and it was in the air on the way there
        for (const m of marks(name, 'step').filter((m) => m.bone === `${side}Foot`)) {
          const at = Math.round(m.t * HZ);
          const before = Array.from({ length: 36 }, (_, k) => y(info.loop ? (((at - k) % n) + n) % n : Math.max(0, at - k)));
          expect(Math.min(y(clampIndex(name, at)), y(clampIndex(name, at + 6))), `${name}: the ${side.toLowerCase()} foot is down at ${m.t}`).toBeLessThan(0.025);
          expect(Math.max(...before), `${name}: the ${side.toLowerCase()} foot was lifted before ${m.t}`).toBeGreaterThan(0.012);
        }
      }
    }
  });

  it('land a blow just as the fist, the foot or the tool is fastest, and let fly as the hand is', () => {
    for (const name of Flexoid.animations) {
      for (const m of marks(name)) {
        // a spade is pushed in, not swung; a shot, a spell held overhead and a loosed string are no swing of the hand either
        if (name === 'Dig' || !(m.kind === 'strike' || (m.kind === 'launch' && (name === 'Throw' || name === 'Cast')))) continue;
        const peak = fastest(name, m.bone as Tracked);
        expect(m.t - peak, `${name}: ${m.kind} at ${m.t}, ${m.bone} fastest at ${peak.toFixed(2)}`).toBeGreaterThanOrEqual(0);
        expect(m.t - peak, `${name}: ${m.kind} at ${m.t}, ${m.bone} fastest at ${peak.toFixed(2)}`).toBeLessThan(0.1);
      }
    }
    // a thrust lands with the arm or the leg all but straight
    for (const name of ['Punch', 'Stab', 'Kick'] as const) {
      const m = marks(name, 'strike')[0];
      const out = watch(name).map((fr) => fr[m.bone as Tracked].distanceTo(fr.Hips));
      expect(out[Math.round(m.t * HZ)], `${name}: reach at the blow`).toBeGreaterThan(0.9 * Math.max(...out));
    }
  });

  it('leave the ground at a leap and are back on it at a landing', () => {
    const feet = (name: ClipName, t: number) => {
      const fr = frame(name, t);
      const floor = (side: 'Left' | 'Right') => Math.min(...watch(name).map((x) => sole(x, side)));
      return [sole(fr, 'Left') - floor('Left'), sole(fr, 'Right') - floor('Right')];
    };
    for (const name of ['Jump', 'Flip', 'Vault', 'Cheer'] as const) {
      const [off] = marks(name, 'leap');
      const [on] = marks(name, 'land');
      expect(on.t, name).toBeGreaterThan(off.t);
      expect(Math.min(...feet(name, off.t - 0.08)), `${name}: a foot on the ground before the leap`).toBeLessThan(0.04);
      expect(Math.min(...feet(name, (off.t + on.t) / 2)), `${name}: both feet in the air`).toBeGreaterThan(0.1);
      expect(Math.max(...feet(name, on.t + 0.04)), `${name}: both feet down after the landing`).toBeLessThan(0.04);
    }
    expect(Math.min(...feet('Land', 0)), 'Land starts in the air').toBeGreaterThan(0.1);
    expect(Math.max(...feet('Land', marks('Land', 'land')[0].t + 0.04))).toBeLessThan(0.04);
    // a fall ends with the body on the ground: the hips are down, and were well up a third of a second before
    for (const name of ['Knockdown', 'Die'] as const) {
      const [on] = marks(name, 'land');
      expect(frame(name, on.t).Hips.y, `${name}: down`).toBeLessThan(0.25);
      expect(frame(name, on.t - 0.33).Hips.y, `${name}: still falling`).toBeGreaterThan(0.45);
      expect(frame(name, on.t + 0.3).Hips.y - frame(name, on.t).Hips.y, `${name}: and stays down`).toBeLessThan(0.05);
    }
  });

  it('say when a hand takes a thing and lets it go, as the hands entry does', () => {
    for (const name of Flexoid.animations) {
      for (const side of ['L', 'R'] as const) {
        const use = CLIP_INFO[name].hands?.[side];
        const bone = side === 'L' ? 'LeftHand' : 'RightHand';
        // a thing kept on the body is in the hand from the moment it leaves its place to the moment it is back there
        if (use?.from) expect(marks(name).some((m) => (m.kind === 'reach' || m.kind === 'take') && m.bone === bone && m.t === use.from), `${name}: taken at ${use.from}`).toBe(true);
        if (use?.to) expect(marks(name).some((m) => (m.kind === 'release' || m.kind === 'launch' || m.kind === 'stow') && m.bone === bone && m.t === use.to), `${name}: let go at ${use.to}`).toBe(true);
      }
    }
    // the hand is where the thing is: at the floor for what is picked up, as far out as it goes on a switch
    expect(frame('PickUp', marks('PickUp', 'reach')[0].t).RightHand.y, 'the wrist, a hand above the floor').toBeLessThan(0.25);
    const out = watch('Interact').map((fr) => fr.RightHand.z);
    expect(out[Math.round(marks('Interact', 'reach')[0].t * HZ)]).toBeGreaterThan(Math.max(...out) - 0.05);
    // and the palms are together at a clap
    for (const m of marks('Clap', 'reach')) {
      const gap = (t: number) => frame('Clap', t).LeftHand.distanceTo(frame('Clap', t).RightHand);
      expect(gap(m.t), `Clap at ${m.t}`).toBeLessThan(gap(m.t + 0.1) - 0.1);
    }
  });

  it('tell a game what it went through, live and from a file', async () => {
    const walk = CLIP_INFO.Walk;
    const kinds = (list: { kind: string; bone: string }[]) => list.map((m) => `${m.kind} ${m.bone}`);
    expect(kinds(marksPassed(walk, 0, 0.1))).toEqual(['step LeftFoot']);
    expect(marksPassed(walk, 0.1, 0.5)).toEqual([]);
    expect(kinds(marksPassed(walk, 0.5, 0.6))).toEqual(['step RightFoot']);
    expect(kinds(marksPassed(walk, 0.3, 0.52)), 'up to, not including').toEqual([]);
    expect(kinds(marksPassed(walk, 0.52, 0.55))).toEqual(['step RightFoot']);
    expect(kinds(marksPassed(walk, 1.0, 0.02)), 'round the loop').toEqual(['step LeftFoot']);
    expect(kinds(marksPassed(walk, 0.4, 0.1)), 'round the loop').toEqual(['step RightFoot', 'step LeftFoot']);
    expect(marksPassed(walk, 0.3, 0.3)).toEqual([]);
    expect(marksPassed(CLIP_INFO.Idle, 0, 6)).toEqual([]);
    // live: the callback hears each footfall of a walk once, and the one blow of a punch
    const f = new Flexoid({}, { faceResolution: 64 });
    const heard: string[] = [];
    f.onMark = (m, clip) => heard.push(`${clip} ${m.kind} ${m.bone}`);
    f.play('Walk', { fade: 0 });
    for (let i = 0; i < 60; i++) f.update(1 / 30);
    expect(heard).toEqual(['Walk step LeftFoot', 'Walk step RightFoot', 'Walk step LeftFoot', 'Walk step RightFoot']);
    heard.length = 0;
    f.play('Punch', { fade: 0 });
    for (let i = 0; i < 45; i++) f.update(1 / 30);
    expect(heard).toEqual(['Punch strike RightHand']);
    // from a file: the marks are in each animation's extras, and the same helper reads them off a loaded clip
    const glb = await exportGLB(f, { animations: ['Walk', 'Punch', 'Idle'] });
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
    const [w, p, idle] = json.animations;
    expect(w.extras.marks).toEqual(CLIP_INFO.Walk.marks);
    expect(p.extras.marks).toEqual(CLIP_INFO.Punch.marks);
    expect(idle.extras.marks).toBeUndefined();
    expect(kinds(marksPassed({ duration: w.extras.duration, userData: w.extras }, 0.5, 0.6))).toEqual(['step RightFoot']);
    f.dispose();
  });
});

describe('somewhere to sit', () => {
  const SITS: ClipName[] = ['Sit', 'SitGround', 'Drive', 'Ride'];
  const SIDES = ['L', 'R'] as const;
  // the body with every slider at its largest is left out: Drive folds its arms up before its face (docs/STATUS.md)
  const PEOPLE: Record<string, FlexoidConfig> = {
    default: {},
    smallest: { body: BODIES.smallest },
    chibi: { body: BODIES.chibi },
    child: { age: 'child' },
    'heavy elder': { age: 'elder', build: 'heavy' },
    'slight woman': { frame: 'feminine', build: 'slight' },
  };
  const everyone = (fn: (f: Flexoid, who: string) => void) => {
    for (const [who, config] of Object.entries(PEOPLE)) {
      const f = new Flexoid(config, { faceResolution: 64 });
      fn(f, who);
      f.dispose();
    }
  };
  const put = (f: Flexoid, name: ClipName, time = 0) => {
    f.play(name, { fade: 0 }).time = time;
    f.mixer.update(0);
    f.object.updateMatrixWorld(true);
  };
  /** Where a clip puts the bare skin at a time, in the character's space. */
  const skinIn = (f: Flexoid, name: ClipName, time = 0): Vector3[] => {
    put(f, name, time);
    const m = f.getMeshes('body').find((x) => x.name === 'body_skin')!;
    return Array.from({ length: m.geometry.getAttribute('position').count }, (_, i) => m.localToWorld(m.getVertexPosition(i, new Vector3())));
  };
  const lowest = (pts: Vector3[]) => pts.reduce((y, p) => Math.min(y, p.y), Infinity);
  const grip = (f: Flexoid, side: 'L' | 'R') => f.object.getObjectByName(GRIP_NAMES[side])!.getWorldPosition(new Vector3());
  const bone = (f: Flexoid, name: (typeof BONE_NAMES)[number]) => f.bones[name].getWorldPosition(new Vector3());

  it('says which clips sit and on what, and nothing of a clip that stands', () => {
    expect(Flexoid.animations.filter((n) => CLIP_INFO[n].seat).sort()).toEqual([...SITS].sort());
    expect(SITS.map((n) => CLIP_INFO[n].seat!.on)).toEqual(['chair', 'ground', 'chair', 'saddle']);
    for (const n of SITS) expect(CLIP_INFO[n].seat!.thing.length, n).toBeGreaterThan(10);
    expect(SITS.filter((n) => CLIP_INFO[n].seat!.wheel)).toEqual(['Drive']);
    const f = new Flexoid({}, { faceResolution: 64 });
    expect(f.contacts('Walk')).toBeNull();
    expect(f.contacts('Idle')).toBeNull();
    const keys = (n: ClipName) => Object.keys(f.contacts(n)!).sort();
    expect(keys('Sit')).toEqual(['back', 'depth', 'feet', 'hands', 'seat']);
    expect(keys('Drive')).toEqual(['back', 'depth', 'feet', 'hands', 'seat', 'wheel']);
    expect(keys('SitGround')).toEqual(['feet', 'hands', 'seat']);
    expect(keys('Ride')).toEqual(['bounce', 'feet', 'girth', 'hands', 'seat']);
    // a clip baked by hand carries them too
    expect(bakeClip('Sit', f.rig).userData.contacts).toEqual(f.contacts('Sit'));
    expect(bakeClip('Walk', f.rig).userData.contacts).toBeUndefined();
    f.dispose();
  });

  it('puts a chair under the thighs and its back behind the body, whatever the body', () => {
    everyone((f, who) => {
      const K = f.rig.K;
      for (const name of ['Sit', 'Drive'] as const) {
        const what = `${who} ${name}`;
        const c = f.contacts(name)!;
        const skin = skinIn(f, name);
        const hips = bone(f, 'Hips');
        expect(Math.hypot(c.seat[0] - hips.x, c.seat[2] - hips.z), `${what}: under the hips`).toBeLessThan(0.002);
        expect(c.seat[1], what).toBeLessThan(hips.y);
        expect(c.seat[1], what).toBeGreaterThan(0.2 * K);
        // what lies over the seat rests on it: its lowest point is the seat's top
        const over = skin.filter((p) => Math.abs(p.x) < 0.3 * K && p.z > c.back![2] - 0.02 && p.z < c.seat[2] + 0.7 * c.depth!);
        expect(Math.abs(lowest(over) - c.seat[1]), `${what}: the seat against the skin`).toBeLessThan(0.012);
        // the back is the hindmost of the trunk, well above the seat
        const trunk = skin.filter((p) => Math.abs(p.x) < 0.1 * K && p.y > c.seat[1] + 0.1 * K && p.y < c.seat[1] + 0.6 * K);
        expect(Math.abs(trunk.reduce((z, p) => Math.min(z, p.z), Infinity) - c.back![2]), `${what}: the back against the skin`).toBeLessThan(0.012);
        expect(c.back![1], what).toBeGreaterThan(c.seat[1] + 0.2 * K);
        expect(c.back![2], what).toBeLessThan(c.seat[2]);
        // a seat this deep stops at the back of the calves
        const shins = skin.filter((p) => p.y < c.seat[1] - 0.03 * K && p.y > 0.12 * K);
        expect(shins.reduce((z, p) => Math.min(z, p.z), Infinity), `${what}: the calves before the seat's edge`).toBeGreaterThan(c.seat[2] + c.depth! - 0.012);
        expect(c.depth!, what).toBeGreaterThan(0.2 * K);
      }
    });
  });

  it('finds the soles of both feet and the grip of both hands', () => {
    everyone((f, who) => {
      const K = f.rig.K;
      for (const name of SITS) {
        const what = `${who} ${name}`;
        const on = CLIP_INFO[name].seat!.on;
        const c = f.contacts(name)!;
        const skin = skinIn(f, name);
        const off = (pt: number[]) => skin.reduce((d, p) => Math.min(d, Math.hypot(p.x - pt[0], p.y - pt[1], p.z - pt[2])), Infinity);
        for (const side of SIDES) {
          const { heel, ball } = c.feet[side];
          expect(off(heel), `${what} ${side}: under the ankle, on the sole`).toBeLessThan(0.005);
          expect(off(ball), `${what} ${side}: under the ball, on the sole`).toBeLessThan(0.005);
          expect(ball[2], `${what} ${side}: toes ahead`).toBeGreaterThan(heel[2]);
          const g = grip(f, side);
          if (on === 'ground') g.y = 0;
          expect(g.distanceTo(new Vector3(...c.hands[side])), `${what} ${side}: the grip`).toBeLessThan(0.002);
        }
        expect(c.feet.L.heel[0], `${what}: the left foot is on the left`).toBeGreaterThan(c.feet.R.heel[0]);
        if (on === 'saddle') {
          // in the stirrups, off the ground, one each side of the mount
          for (const side of SIDES) {
            expect(c.feet[side].ball[1], what).toBeGreaterThan(0.1 * K);
            expect(c.feet[side].ball[1], what).toBeLessThan(c.seat[1] - 0.15 * K);
            expect(Math.abs(c.feet[side].ball[0]), what).toBeGreaterThan(c.girth! / 2);
          }
          expect(c.feet.L.ball[1], what).toBeCloseTo(c.feet.R.ball[1], 3);
        } else {
          // the left foot flat on the floor, the right one out on its heel or on the pedal
          expect(c.feet.L.heel[1], what).toBeCloseTo(0, 3);
          expect(c.feet.L.ball[1], what).toBeCloseTo(0, 3);
          expect(c.feet.R.heel[1], what).toBeGreaterThanOrEqual(0);
          expect(c.feet.R.heel[1], what).toBeLessThan(0.05 * K);
          expect(c.feet.R.ball[2], what).toBeGreaterThan(c.feet.L.ball[2]);
        }
        if (on === 'ground') {
          expect(c.seat[1], what).toBe(0);
          for (const side of SIDES) {
            expect(c.hands[side][1], `${what} ${side}: the floor under the palm`).toBe(0);
            expect(Math.abs(grip(f, side).y), `${what} ${side}: and the palm near it`).toBeLessThan(0.11 * K);
            expect(c.hands[side][2], `${what} ${side}: behind the hips`).toBeLessThan(c.seat[2]);
          }
        }
      }
    });
  });

  it('fits a wheel to both hands all the way round the loop', () => {
    everyone((f, who) => {
      const K = f.rig.K;
      const c = f.contacts('Drive')!;
      const w = c.wheel!;
      expect(Math.abs(w.at[0]), `${who}: on the middle line`).toBeLessThan(0.005);
      expect(w.at[1], `${who}: above the lap`).toBeGreaterThan(c.seat[1] + 0.25 * K);
      expect(w.at[2], `${who}: before the driver`).toBeGreaterThan(c.seat[2] + 0.3 * K);
      expect(w.radius, who).toBeGreaterThan(0.05);
      expect(w.radius, who).toBeLessThan(0.15);
      const turn = [Infinity, -Infinity];
      for (let i = 0; i < 24; i++) {
        put(f, 'Drive', (i / 24) * CLIP_INFO.Drive.duration);
        for (const side of SIDES) {
          const g = grip(f, side);
          expect(Math.abs(Math.hypot(g.x - w.at[0], g.y - w.at[1]) - w.radius), `${who} ${side} at ${i}/24: on the rim`).toBeLessThan(0.015);
          expect(Math.abs(g.z - w.at[2]), `${who} ${side} at ${i}/24: in the wheel's plane`).toBeLessThan(0.01);
          expect(Math.sign(g.x - w.at[0]), `${who} ${side}: on its own side`).toBe(side === 'L' ? 1 : -1);
        }
        const a = Math.atan2(grip(f, 'L').y - w.at[1], grip(f, 'L').x - w.at[0]);
        turn[0] = Math.min(turn[0], a);
        turn[1] = Math.max(turn[1], a);
      }
      expect(turn[1] - turn[0], `${who}: the wheel is turned`).toBeGreaterThan(0.6);
    });
  });

  it('puts a saddle under the trunk and between the knees, and says how far it goes up and down', () => {
    everyone((f, who) => {
      const K = f.rig.K;
      const c = f.contacts('Ride')!;
      const crotch = (time: number) => lowest(skinIn(f, 'Ride', time).filter((p) => Math.abs(p.x) < 0.05 * K && Math.abs(p.z - c.seat[2]) < 0.2 * K));
      const lows = Array.from({ length: 14 }, (_, i) => crotch((i / 14) * CLIP_INFO.Ride.duration));
      expect(Math.abs(lows[0] - c.seat[1]), `${who}: the saddle against the skin`).toBeLessThan(0.025);
      expect(Math.abs((Math.max(...lows) - Math.min(...lows)) / 2 - c.bounce!), `${who}: up and down`).toBeLessThan(0.004);
      expect(c.bounce!, who).toBeGreaterThan(0.01);
      // the legs round the knees stand clear of a back this wide, and leave little more room than that
      const skin = skinIn(f, 'Ride');
      const inner = SIDES.map((side) => {
        const name = side === 'L' ? 'Left' : 'Right';
        const knee = bone(f, `${name}LowerLeg`);
        const reach = 0.2 * knee.distanceTo(bone(f, `${name}UpperLeg`));
        return skin.filter((p) => p.distanceTo(knee) < reach).reduce((x, p) => Math.min(x, Math.abs(p.x)), Infinity);
      });
      const room = inner[0] + inner[1];
      expect(room - c.girth!, `${who}: the knees clear of the mount`).toBeGreaterThan(-0.01);
      expect(room - c.girth!, `${who}: and close to it`).toBeLessThan(0.05);
      expect(c.girth!, who).toBeLessThan(bone(f, 'LeftLowerLeg').x - bone(f, 'RightLowerLeg').x);
    });
  });

  it('comes from the bare body alone, the same every time, and grows with it', () => {
    const of = (config: FlexoidConfig) => {
      const f = new Flexoid(config, { faceResolution: 64 });
      const all = Object.fromEntries(SITS.map((n) => [n, f.contacts(n)!]));
      f.dispose();
      return all;
    };
    const bare = of({});
    expect(of({}), 'twice the same').toEqual(bare);
    expect(of({ parts: PRESETS.Knight.parts, colors: { skin: '#70442b' } }), 'clothes and colours change nothing').toEqual(bare);
    const child = of({ age: 'child' });
    expect(child.Sit.seat[1]).toBeLessThan(bare.Sit.seat[1] - 0.08);
    expect(child.Sit.depth!).toBeLessThan(bare.Sit.depth!);
    expect(child.Ride.seat[1]).toBeLessThan(bare.Ride.seat[1] - 0.1);
    expect(child.Ride.girth!).toBeLessThan(bare.Ride.girth!);
    expect(child.Drive.wheel!.at[1]).toBeLessThan(bare.Drive.wheel!.at[1] - 0.1);
    // every number is one, on bodies of every sort
    const numbers = (v: unknown): number[] => (typeof v === 'number' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(numbers) : []);
    for (const config of [{ body: BODIES.largest }, { body: BODIES.smallest }, ...[11, 12, 13, 14].map((seed) => randomPerson(seed))]) {
      const all = numbers(of(config));
      expect(all.length).toBeGreaterThan(80);
      expect(all.every(Number.isFinite), JSON.stringify(config.body ?? config)).toBe(true);
    }
  });

  it('travels with the exported file', async () => {
    const f = new Flexoid(PRESETS.Farmer, { faceResolution: 64 });
    const names: ClipName[] = [...SITS, 'Walk'];
    const glb = await exportGLB(f, { animations: names });
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
    for (const [i, name] of names.entries()) {
      const extras = json.animations[i].extras;
      expect(json.animations[i].name).toBe(name);
      expect(extras.seat, name).toEqual(CLIP_INFO[name].seat);
      expect(extras.contacts, name).toEqual(f.contacts(name) ?? undefined);
    }
    f.dispose();
  });
});

describe('gestures over a gait', () => {
  const snap = (f: Flexoid) => ({ hips: f.bones.Hips.position.clone(), q: Object.fromEntries(BONE_NAMES.map((b) => [b, f.bones[b].quaternion.clone()])) });
  /** Degrees between two turns. Not `angleTo`: an arc cosine near 1 makes 0.05 degrees out of rounding. */
  const angle = (a: Quaternion, b: Quaternion) => {
    const d = a.clone().normalize().invert().multiply(b.clone().normalize());
    return (2 * Math.atan2(Math.hypot(d.x, d.y, d.z), Math.abs(d.w)) * 180) / Math.PI;
  };
  /** The pose with a clip at a time, and perhaps a gesture over it at a time of its own. */
  const pose = (f: Flexoid, base: ClipName, baseTime: number, over?: ClipName, overTime = 0) => {
    f.stop();
    f.play(base, { fade: 0 }).time = baseTime;
    if (over) f.gesture(over, { fade: 0 })!.time = overTime;
    f.update(0);
    return snap(f);
  };
  const PARTS = ['L', 'R', 'both', 'head', 'upper'] as const;

  it('names the clips whose arms and head read over a gait, and which of them', () => {
    const named = Flexoid.animations.filter((n) => CLIP_INFO[n].gesture);
    expect(named.length).toBe(58);
    for (const n of named) {
      expect(PARTS, n).toContain(CLIP_INFO[n].gesture);
      expect(CLIP_INFO[n].speed, `${n}: a gait is what is under a gesture, not one`).toBeUndefined();
      expect(CLIP_INFO[n].seat, n).toBeUndefined();
    }
    expect(CLIP_INFO.Wave.gesture).toBe('R');
    expect(CLIP_INFO.Phone.gesture).toBe('both');
    expect(CLIP_INFO.Nod.gesture).toBe('head');
    for (const n of ['Walk', 'Bow', 'Kick', 'Sit', 'Die', 'AimRifle', 'Punch'] as const) expect(CLIP_INFO[n].gesture, n).toBeUndefined();
    // a one-armed gesture leaves the other hand to the gait: nothing is held in it
    for (const n of named) if (CLIP_INFO[n].gesture === 'R') expect(CLIP_INFO[n].hands?.L, n).toBeUndefined();
    const f = new Flexoid({}, { faceResolution: 64 });
    expect(f.getClip('Wave').userData.gesture).toBe('R');
    expect(f.getClip('Walk').userData.gesture).toBeUndefined();
    f.dispose();
  });

  it('splits a clip into the arms and head, and the rest', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    const bone = (track: { name: string }) => track.name.slice(0, track.name.lastIndexOf('.'));
    for (const name of ['Wave', 'Chop', 'Walk'] as const) {
      const clip = f.getClip(name);
      for (const part of PARTS) {
        const up = upperBody(clip, part);
        const low = lowerBody(clip, part);
        const mine = new Set(gestureBones(part));
        expect(up.tracks.length + low.tracks.length, `${name} ${part}`).toBe(clip.tracks.length);
        expect(up.tracks.every((t) => mine.has(bone(t)) && clip.tracks.includes(t)), `${name} ${part}: its own bones, the clip's own tracks`).toBe(true);
        expect(low.tracks.every((t) => !mine.has(bone(t)) && clip.tracks.includes(t)), `${name} ${part}: the rest`).toBe(true);
        expect(up.tracks.map(bone).sort(), `${name} ${part}: all of them`).toEqual([...mine].filter((b) => clip.tracks.some((t) => bone(t) === b)).sort());
        expect(up.duration).toBe(clip.duration);
        expect(upperBody(clip, part), 'the same clip when asked again').toBe(up);
        expect(up.userData).toMatchObject({ of: name, part, duration: CLIP_INFO[name].duration });
      }
    }
    // the trunk, the hips, the legs and the cape are never a gesture's
    const all = gestureBones('both');
    for (const b of ['Root', 'Hips', 'Spine', 'Chest', 'LeftUpperLeg', 'RightFoot', 'Cape1']) expect(all, b).not.toContain(b);
    for (const b of ['Neck', 'Head', 'LeftShoulder', 'RightHand', 'LeftIndexDistal', 'RightGrip']) expect(all, b).toContain(b);
    expect(gestureBones('R').filter((b) => b.startsWith('Left'))).toEqual([]);
    expect(gestureBones('head')).toEqual(['Neck', 'Head']);
    expect(gestureBones('L').length).toBe(gestureBones('R').length);
    // by default a clip is split as it says itself, and a tool's grip track goes with its hand
    expect(upperBody(f.getClip('Wave'))).toBe(upperBody(f.getClip('Wave'), 'R'));
    expect(upperBody(f.getClip('Walk'))).toBe(upperBody(f.getClip('Walk'), 'both'));
    expect(upperBody(f.getClip('Chop'), 'both').tracks.some((t) => bone(t) === 'RightGrip')).toBe(true);
    expect(lowerBody(f.getClip('Walk')).tracks.some((t) => t.name === 'Hips.position')).toBe(true);
    f.dispose();
  });

  it('lays a wave over a walk: the legs and the trunk are the walk\'s, the arm and the head the wave\'s', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    const cases: [ClipName, number, ClipName, number][] = [['Walk', 0.3, 'Wave', 1.0], ['Run', 0.2, 'Phone', 1.3], ['Sneak', 0.5, 'Nod', 0.6], ['Walk', 0.8, 'Read', 2], ['StrafeLeft', 0.3, 'AimPistol', 1]];
    for (const [base, baseTime, over, overTime] of cases) {
      const what = `${over} over ${base}`;
      const under = pose(f, base, baseTime);
      const alone = pose(f, over, overTime);
      const both = pose(f, base, baseTime, over, overTime);
      expect(f.gesturing, what).toBe(over);
      const mine = new Set(gestureBones(CLIP_INFO[over].gesture));
      expect(both.hips.distanceTo(under.hips), `${what}: the hips`).toBeLessThan(1e-6);
      for (const b of BONE_NAMES) expect(angle(both.q[b], (mine.has(b) ? alone : under).q[b]), `${what}: ${b}`).toBeLessThan(0.05);
      // and it is not the same thing either way
      expect(angle(alone.q.RightUpperLeg, under.q.RightUpperLeg) + angle(alone.q.Spine, under.q.Spine), `${what}: the two differ below`).toBeGreaterThan(3);
    }
    // a part of one's own choosing: the whole of both arms for a wave, or only the head
    const under = pose(f, 'Walk', 0.3);
    const alone = pose(f, 'Wave', 1.0);
    f.stop();
    f.play('Walk', { fade: 0 }).time = 0.3;
    f.gesture('Wave', { fade: 0, part: 'both' })!.time = 1.0;
    f.update(0);
    expect(angle(f.bones.LeftUpperArm.quaternion, alone.q.LeftUpperArm)).toBeLessThan(0.05);
    expect(angle(alone.q.LeftUpperArm, under.q.LeftUpperArm)).toBeGreaterThan(10);
    f.dispose();
  });

  it('comes in and goes out without a jerk, and the legs never notice', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    const twin = new Flexoid({}, { faceResolution: 64 });
    const DT = 1 / 60;
    const hand = (x: Flexoid) => x.bones.RightHand.getWorldPosition(new Vector3());
    const step = () => {
      f.update(DT);
      twin.update(DT);
      f.object.updateMatrixWorld(true);
      twin.object.updateMatrixWorld(true);
    };
    f.play('Walk', { fade: 0 });
    twin.play('Walk', { fade: 0 });
    for (let i = 0; i < 20; i++) step();
    f.gesture('Wave', { loop: false });
    expect(f.gesturing).toBe('Wave');
    let last = hand(f);
    let furthest = 0;
    let jerk = 0;
    const frames = Math.round((CLIP_INFO.Wave.duration + 0.5) / DT);
    for (let i = 0; i < frames; i++) {
      step();
      const now = hand(f);
      jerk = Math.max(jerk, now.distanceTo(last));
      furthest = Math.max(furthest, now.distanceTo(hand(twin)));
      last = now;
      for (const b of ['Hips', 'Spine', 'Chest', 'LeftUpperLeg', 'RightLowerLeg', 'LeftFoot', 'LeftUpperArm', 'LeftHand'] as const) {
        expect(angle(f.bones[b].quaternion, twin.bones[b].quaternion), `${b} at frame ${i}`).toBeLessThan(0.05);
      }
      // a sixtieth of a second in, the arm has barely left the walk; a quarter of a second in, it is the wave's
      if (i === 0) expect(now.distanceTo(hand(twin)), 'starts from the walk').toBeLessThan(0.02);
      if (i === 30) expect(now.distanceTo(hand(twin)), 'the arm is up').toBeGreaterThan(0.3);
    }
    expect(furthest, 'the hand went up to wave').toBeGreaterThan(0.6);
    // the hand goes 11 cm a frame in the wave by itself and 4 in the walk; dropped in without a fade it jumps 30
    expect(jerk, 'no jump from one frame to the next').toBeLessThan(0.16);
    // it did not loop, so it has let go by itself and the arm is the walk's again
    expect(f.gesturing).toBeNull();
    expect(hand(f).distanceTo(hand(twin))).toBeLessThan(1e-4);
    for (const b of BONE_NAMES) expect(angle(f.bones[b].quaternion, twin.bones[b].quaternion), b).toBeLessThan(0.01);
    // a pose held to its last frame starts to let go a fade before its end, so as to be gone as it ends
    f.gesture('Guard', { loop: false });
    const end = Math.round(CLIP_INFO.Guard.duration / DT);
    for (let i = 0; i <= end; i++) {
      step();
      if (i === end >> 1) expect(hand(f).distanceTo(hand(twin)), 'fists up half way through').toBeGreaterThan(0.3);
    }
    expect(f.gesturing).toBeNull();
    expect(hand(f).distanceTo(hand(twin)), 'and down again as the clip ends').toBeLessThan(0.01);
    f.dispose();
    twin.dispose();
  });

  it('stays through a change of gait and a change of body, and ends when told', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    const run = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds * 60); i++) f.update(1 / 60);
    };
    f.play('Walk', { fade: 0 });
    const talk = f.gesture('Talk')!;
    run(CLIP_INFO.Talk.duration * 2 + 0.5);
    expect(f.gesturing, 'a loop goes on').toBe('Talk');
    f.play('Run');
    run(0.5);
    expect(f.gesturing, 'a new gait leaves it').toBe('Talk');
    const alone = pose(new Flexoid({}, { faceResolution: 64 }), 'Talk', talk.time);
    expect(angle(f.bones.RightLowerArm.quaternion, alone.q.RightLowerArm)).toBeLessThan(0.05);
    // another gesture takes its place
    f.gesture('Guard');
    expect(f.gesturing).toBe('Guard');
    run(0.5);
    expect(talk.isRunning(), 'the first has let go').toBe(false);
    // a body of other proportions: the gesture is still there, where it was
    const guard = f.gesture('Guard', { fade: 0 })!;
    run(0.4);
    const t = guard.time;
    f.setBody({ height: 1.5, armLength: 1.1 });
    expect(f.gesturing).toBe('Guard');
    f.update(0);
    const again = pose(new Flexoid({ body: { height: 1.5, armLength: 1.1 } }, { faceResolution: 64 }), 'Guard', t);
    expect(angle(f.bones.LeftLowerArm.quaternion, again.q.LeftLowerArm)).toBeLessThan(0.05);
    // told to end, it gives the arms back to the gait
    f.gesture(null);
    expect(f.gesturing).toBeNull();
    run(0.3);
    const under = snap(f);
    const base = pose(new Flexoid({ body: { height: 1.5, armLength: 1.1 } }, { faceResolution: 64 }), 'Run', f.mixer.existingAction(f.getClip('Run'))!.time);
    for (const b of BONE_NAMES) expect(angle(under.q[b], base.q[b]), `${b}: the run's again`).toBeLessThan(0.05);
    // and stop() ends everything: the T-pose
    f.gesture('Wave', { fade: 0 });
    f.update(0.1);
    f.stop();
    expect(f.gesturing).toBeNull();
    f.update(0.1);
    for (const b of BONE_NAMES) expect(angle(f.bones[b].quaternion, new Quaternion()), b).toBeLessThan(1e-3);
    // with nothing under it, a gesture plays over the pose the body is in
    f.gesture('Salute', { fade: 0 })!.time = 1;
    f.update(0);
    expect(angle(f.bones.RightUpperArm.quaternion, new Quaternion())).toBeGreaterThan(20);
    expect(angle(f.bones.LeftUpperLeg.quaternion, new Quaternion())).toBeLessThan(1e-3);
    f.dispose();
  });

  it('tells a game the moments of the arms it plays, and leaves the footfalls to the gait', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    const heard: string[] = [];
    f.onMark = (m, clip) => heard.push(`${clip} ${m.kind} ${m.bone}`);
    f.play('Walk', { fade: 0 });
    f.gesture('Throw', { fade: 0 });
    for (let i = 0; i < Math.round(CLIP_INFO.Throw.duration * 60) + 6; i++) f.update(1 / 60);
    expect(heard.filter((h) => h.startsWith('Throw'))).toEqual(['Throw launch RightHand']);
    expect(heard.filter((h) => h.startsWith('Walk')).slice(0, 3)).toEqual(['Walk step LeftFoot', 'Walk step RightFoot', 'Walk step LeftFoot']);
    f.dispose();
  });

  it('works on any mixer, and a file says which clips are gestures', async () => {
    const f = new Flexoid(PRESETS.Farmer, { faceResolution: 64 });
    // a game's own mixer on the same bones, playing clips as a loaded file has them: by bone name
    const mixer = new AnimationMixer(f.object);
    const walk = bakeClip('Walk', f.rig);
    const wave = bakeClip('Wave', f.rig);
    const base = mixer.clipAction(walk);
    base.play();
    base.time = 0.3;
    const gestures = new Gestures(mixer);
    expect(gestures.current).toBeNull();
    const action = gestures.play(wave, { fade: 0 });
    action.time = 1.0;
    expect(gestures.current).toMatchObject({ clip: wave, part: 'R' });
    expect(action.getClip()).toBe(upperBody(wave, 'R'));
    gestures.update(0);
    mixer.update(0);
    const both = snap(f);
    mixer.stopAllAction();
    const under = pose(f, 'Walk', 0.3);
    const alone = pose(f, 'Wave', 1.0);
    f.stop();
    const mine = new Set(gestureBones('R'));
    for (const b of BONE_NAMES) expect(angle(both.q[b], (mine.has(b) ? alone : under).q[b]), b).toBeLessThan(0.05);
    // let go at once
    base.play();
    gestures.play(wave, { fade: 0 });
    gestures.stop(0);
    expect(gestures.current).toBeNull();
    expect(mixer.clipAction(upperBody(wave)).isRunning()).toBe(false);
    mixer.stopAllAction();
    const glb = await exportGLB(f, { animations: ['Walk', 'Wave', 'Nod'] });
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
    expect(json.animations.map((a: { extras: { gesture?: string } }) => a.extras.gesture)).toEqual([undefined, 'R', 'head']);
    // in the file a track is a channel on a node: every bone a gesture takes over is a node of that name
    const nodes = new Set(json.nodes.map((n: { name: string }) => n.name));
    for (const b of gestureBones('both')) expect(nodes.has(b), b).toBe(true);
    f.dispose();
  });
});

describe('a face that moves', () => {
  const head = (f: Flexoid) => f.getMeshes('body').find((m) => m.name === 'body_head')!;
  const shape = (m: SkinnedMesh, name: string) => m.geometry.morphAttributes.position![m.morphTargetDictionary![name]].array as Float32Array;
  // life-size millimetres on this head, in the character's own units
  const mm = (f: Flexoid) => (f.rig.dims.hh / 0.235) * f.rig.K * 0.001;
  /** The frontmost point of a mesh on the line through (x, y) along Z, with its shapes at the given strengths. */
  function frontZ(m: SkinnedMesh, x: number, y: number, shown: Record<string, number> = {}): number {
    const P = Float32Array.from(m.geometry.getAttribute('position').array as Float32Array);
    for (const [name, k] of Object.entries(shown)) shape(m, name).forEach((d, i) => (P[i] += d * k));
    const idx = m.geometry.index!.array;
    let best = -Infinity;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const d = (P[b + 1] - P[c + 1]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 1] - P[c + 1]);
      if (Math.abs(d) < 1e-14) continue;
      const u = ((P[b + 1] - P[c + 1]) * (x - P[c]) + (P[c] - P[b]) * (y - P[c + 1])) / d;
      const v = ((P[c + 1] - P[a + 1]) * (x - P[c]) + (P[a] - P[c]) * (y - P[c + 1])) / d;
      if (u < 0 || v < 0 || u + v > 1) continue;
      best = Math.max(best, u * P[a + 2] + v * P[b + 2] + (1 - u - v) * P[c + 2]);
    }
    return best;
  }
  const drop = (m: SkinnedMesh) => (m.morphTargetDictionary ? -shape(m, 'mouthOpen').reduce((lo, v, i) => (i % 3 === 1 ? Math.min(lo, v) : lo), 0) : 0);

  it('builds no shapes until they are asked for, then two on the head, and keeps them through a rebuild', () => {
    const f = new Flexoid(PRESETS.Farmer, { faceResolution: 64 });
    f.object.traverse((o) => o instanceof SkinnedMesh && expect(o.geometry.morphAttributes.position, o.name).toBeUndefined());
    expect(head(f).morphTargetInfluences).toBeUndefined();
    const before = Array.from(head(f).geometry.getAttribute('position').array);
    const face = f.expression;
    expect(f.expression, 'one face per character').toBe(face);
    expect(head(f).morphTargetDictionary).toEqual({ mouthOpen: 0, blink: 1 });
    expect(Object.keys(head(f).morphTargetDictionary!)).toEqual([...FACE_SHAPES]);
    expect(head(f).geometry.morphTargetsRelative).toBe(true);
    expect(Array.from(head(f).geometry.getAttribute('position').array), 'the head itself is as it was').toEqual(before);
    for (const name of FACE_SHAPES) {
      expect(shape(head(f), name).length).toBe(before.length);
      expect(shape(head(f), name).every(isFinite), name).toBe(true);
    }
    face.mouth = 0.5;
    f.setBody({ height: 1.95, headSize: 1.2 });
    f.update(0);
    expect(head(f).morphTargetDictionary).toEqual({ mouthOpen: 0, blink: 1 });
    expect(head(f).morphTargetInfluences![0], 'the new head wears the same face').toBe(0.5);
    check(f, 'with a face');
  });

  it('opens the mouth: the chin drops, the lips part, and the rest of the head stays where it is', () => {
    for (const [name, config] of Object.entries({ default: {}, smile: { face: { mouth: 'smile' } }, big: { body: BODIES.largest }, small: { body: BODIES.smallest }, chibi: { body: BODIES.chibi } }) as [string, FlexoidConfig][]) {
      const f = new Flexoid(config, { faceResolution: 64 });
      void f.expression;
      const u = mm(f), K = f.rig.K, d = f.rig.dims;
      const pos = head(f).geometry.getAttribute('position');
      const open = shape(head(f), 'mouthOpen');
      expect(drop(head(f)) / u, `${name}: how far the chin drops, mm`).toBeGreaterThan(7.5);
      expect(drop(head(f)) / u, `${name}: how far the chin drops, mm`).toBeLessThan(11.5);
      const lips: [number, number][] = [];
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i), z = pos.getZ(i), dy = open[i * 3 + 1], dz = open[i * 3 + 2];
        expect(open[i * 3], `${name}: nothing goes sideways`).toBe(0);
        expect(dy, `${name}: nothing goes up`).toBeLessThanOrEqual(0);
        // the skull, the nose and everything behind the ears keep still
        if (y > (d.chinY + 0.45 * d.hh) * K || z < d.headZ * K || (Math.abs(pos.getX(i)) < 12 * u && y > (d.chinY + 0.27 * d.hh) * K)) expect(Math.hypot(dy, dz), `${name}: vertex ${i} at ${((y / K - d.chinY) / d.hh).toFixed(2)} of the head`).toBe(0);
        if (Math.abs(pos.getX(i)) < 0.3 * u && z > (d.headZ + 0.05 * d.hh) * K && Math.abs(y / K - d.chinY - 0.208 * d.hh) < 0.03 * d.hh) lips.push([y, dy]);
      }
      // down the middle of the face: lips that touched stand apart
      let gap = 0;
      for (const [ya, da] of lips) for (const [yb, db] of lips) if (ya > yb && ya - yb < 1.2 * u) gap = Math.max(gap, ya + da - (yb + db));
      expect(gap / u, `${name}: between the lips, mm`).toBeGreaterThan(7);
      f.dispose();
    }
  });

  it('shuts the eyes: the lids meet in front of the eyeball, clear it on the way, and move nothing else', () => {
    for (const eyes of FACE_OPTIONS.eyes)
      for (const eyeSize of [0.6, 1, 1.6]) {
        const f = new Flexoid({ face: { eyes }, body: { eyeSize } }, { faceResolution: 64 });
        void f.expression;
        const what = `${eyes} eyes × ${eyeSize}`;
        const u = mm(f);
        const R = 16.6 * u;
        const ball = f.getMeshes('body').find((m) => m.name === 'body_eye')!.geometry.getAttribute('position');
        const pos = head(f).geometry.getAttribute('position');
        const lids = shape(head(f), 'blink');
        expect(lids.every(isFinite), `${what}: finite`).toBe(true);
        for (const side of [1, -1]) {
          // the front pole of the eyeball
          const C = new Vector3(0, 0, -Infinity);
          for (let i = 0; i < ball.count; i++) if (ball.getX(i) * side > 0 && ball.getZ(i) > C.z) C.fromBufferAttribute(ball, i);
          C.z -= R;
          for (const [dx, dy] of [[0, 0], [5, 0.5], [-5, -0.5], [0, 2], [0, -1.5]]) {
            const x = C.x + dx * eyeSize * u, y = C.y + dy * eyeSize * u;
            const surface = C.z + Math.sqrt(R * R - (x - C.x) ** 2 - (y - C.y) ** 2);
            expect(frontZ(head(f), x, y), `${what}: the open eye shows`).toBeLessThan(surface);
            const lid = frontZ(head(f), x, y, { blink: 1 });
            expect(lid, `${what}: the lid covers it`).toBeGreaterThan(surface);
            // in the middle of the eye the lid lies on the ball; towards the nose the face stands off it anyway
            // (a big eye's lid has further to come round, and stands a little prouder for it)
            if (!dx) expect((lid - surface) / u, `${what}: and lies on it, mm`).toBeLessThan(3 + 1.5 * eyeSize);
          }
        }
        const p = new Vector3(), q = new Vector3(), C = new Vector3();
        let moved = 0;
        for (let i = 0; i < pos.count; i++) {
          q.fromArray(lids, i * 3);
          if (q.lengthSq() === 0) continue;
          moved++;
          p.fromBufferAttribute(pos, i);
          // which eye, and where its ball is
          C.set(0, 0, -Infinity);
          for (let k = 0; k < ball.count; k++) if (ball.getX(k) * p.x > 0 && ball.getZ(k) > C.z) C.fromBufferAttribute(ball, k);
          C.z -= R;
          expect(Math.hypot(p.x - C.x, p.y - C.y) / u, `${what}: only round the eye`).toBeLessThan(26 * Math.max(1, eyeSize));
          expect(q.x).toBe(0);
          // the skin of a lid never passes through the eyeball; what starts behind it (the dark of the open eye) may
          if (p.distanceTo(C) < R) continue;
          for (const t of [0.25, 0.5, 0.75, 1]) expect(p.clone().addScaledVector(q, t).distanceTo(C) / u, `${what}: clear of the eyeball at ${t}`).toBeGreaterThan(16.6 - 0.02);
        }
        expect(moved, what).toBeGreaterThan(40);
        f.dispose();
      }
  });

  it('keeps the eyes of a game build open at every level, with nothing across them, and shuts them', () => {
    const people: FlexoidConfig[] = [{}, { features: 'heavy', frame: 'masculine' }, { features: 'fine', frame: 'feminine', build: 'slight' }, { features: 'hawk', face: { eyes: 'narrow' } }, { body: { eyeSize: 1.5 } }];
    for (const [n, person] of people.entries()) {
      const config = { ...person, parts: { hair: 'short', top: 'tee', bottom: 'jeans' } };
      const full = new Flexoid(config, { faceResolution: 64 });
      const u = mm(full), R = 16.6 * u, size = full.getBody().eyeSize;
      const ball = full.getMeshes('body').find((m) => m.name === 'body_eye')!.geometry.getAttribute('position');
      for (const lod of [1, 2, 3] as const) {
        const f = new Flexoid(config, { game: { lod, face: true }, faceResolution: 64 });
        const mesh = f.getMeshes('game' as any)[0];
        const what = `person ${n}, level ${lod}`;
        // the head is thinned from the full build's own: its face is painted along its rows
        expect((f as any).headGrid.rows, `${what}: rows of the head`).toBe((full as any).headGrid.rows);
        for (const side of [1, -1]) {
          const C = new Vector3(0, 0, -Infinity);
          for (let i = 0; i < ball.count; i++) if (ball.getX(i) * side > 0 && ball.getZ(i) > C.z) C.fromBufferAttribute(ball, i);
          C.z -= R;
          for (const [dx, dy] of [[0, 0], [5, 0.5], [-5, -0.5], [0, 2], [0, -1.5]]) {
            const x = C.x + dx * size * u, y = C.y + dy * size * u;
            const surface = C.z + Math.sqrt(R * R - (x - C.x) ** 2 - (y - C.y) ** 2);
            // the eyeball shows where the full build's does: no lid or wall of its hollow lies across it, and it has not come forward
            const open = frontZ(mesh, x, y);
            expect((open - surface) / u, `${what}: nothing across the eye at ${dx}, ${dy}, mm`).toBeLessThan(0.3);
            expect((open - surface) / u, `${what}: the eyeball is there at ${dx}, ${dy}, mm`).toBeGreaterThan(-3);
            // shut, a lid of a few triangles sags towards the ball, which draws back 2.2 mm as it does: the lid is what shows
            expect((frontZ(mesh, x, y, { blink: 1 }) - surface) / u + (2.2 * f.rig.K * 0.001) / u, `${what}: the lid covers it at ${dx}, ${dy}, mm`).toBeGreaterThan(0.5);
          }
        }
        f.dispose();
      }
      full.dispose();
    }
  });

  it('takes along what is worn on the jaw, and leaves a helmet as it is', () => {
    const shaped = (f: Flexoid, slot: SlotId) => f.getMeshes(slot).filter((m) => m.geometry.morphAttributes.position).map((m) => m.name);
    const bare = new Flexoid({}, { faceResolution: 64 });
    void bare.expression;
    const full = drop(head(bare));

    const bearded = new Flexoid({ parts: { beard: 'full' } }, { faceResolution: 64 });
    void bearded.expression;
    const beard = bearded.getMeshes('beard')[0];
    expect(beard.morphTargetDictionary, 'a beard has no eyelids').toEqual({ mouthOpen: 0 });
    expect(drop(beard) / full).toBeGreaterThan(0.85);
    expect(drop(beard) / full).toBeLessThan(1.2);
    // the moustache sits on the upper lip, which does not move
    const tache = new Flexoid({ parts: { beard: 'moustache' } }, { faceResolution: 64 });
    void tache.expression;
    expect(drop(tache.getMeshes('beard')[0]) / full).toBeLessThan(0.25);

    // a chin strap rides on the chin; the steel above it does not bend
    const strapped = new Flexoid({ parts: { hat: 'kettle' } }, { faceResolution: 64 });
    void strapped.expression;
    expect(shaped(strapped, 'hat')).toEqual(['hat_strap']);
    expect(drop(strapped.getMeshes('hat').find((m) => m.name === 'hat_strap')!) / full).toBeGreaterThan(0.8);
    // what stands clear of the jaw has no shape to carry
    for (const hat of ['cap', 'cowboy', 'viking', 'hardhat', 'headphones']) {
      const f = new Flexoid({ parts: { hat } }, { faceResolution: 64 });
      void f.expression;
      expect(shaped(f, 'hat'), hat).toEqual([]);
      expect(drop(head(f)), `${hat}: the mouth opens as ever`).toBeCloseTo(full, 6);
    }

    // behind a mask or a chin bar the mouth only stirs, and what lies on it goes with it;
    // a mask over the eyes, a pane of glass or a microphone hides nothing
    for (const [slot, id, share] of [['mask', 'bandit', 0.4], ['mask', 'surgical', 0.4], ['mask', 'gasmask', 0.4], ['mask', 'respirator', 0.4], ['hat', 'motorcycle', 0.4], ['mask', 'domino', 1], ['mask', 'facevisor', 1], ['hat', 'spacehelmet', 1], ['hat', 'pilot', 1]] as const) {
      const f = new Flexoid({ parts: { [slot]: id } }, { faceResolution: 64 });
      void f.expression;
      expect(drop(head(f)) / full, id).toBeCloseTo(share, 5);
      if (id === 'bandit' || id === 'surgical') expect(shaped(f, 'mask').length, id).toBeGreaterThan(0);
      for (const m of f.getMeshes(slot)) expect(drop(m) / full, `${m.name} goes no further than the chin`).toBeLessThan(share * 1.05);
    }
    // taking the mask off gives the mouth back, and the beard its shape
    bearded.setPart('mask', 'bandit');
    expect(drop(head(bearded)) / full).toBeCloseTo(0.4, 5);
    bearded.setPart('mask', null);
    expect(drop(head(bearded)) / full).toBeCloseTo(1, 5);
    expect(bearded.getMeshes('beard')[0].morphTargetDictionary).toEqual({ mouthOpen: 0 });
  });

  it('talks and blinks by itself, and does as it is told', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    void f.expression;
    const shown = () => head(f).morphTargetInfluences!;
    const run = (face: Expression, seconds: number) => {
      const out: { mouth: number; eyes: number }[] = [];
      for (let i = 0; i < seconds * 60; i++) {
        face.update(1 / 60);
        out.push({ ...face.shown });
      }
      return out;
    };
    const face = new Expression(f.object, 7);
    // left alone it blinks now and then, quickly, and keeps its mouth shut
    const idle = run(face, 30);
    const blinks = idle.filter((s, i) => s.eyes > 0.5 && idle[i - 1].eyes <= 0.5).length;
    expect(blinks).toBeGreaterThanOrEqual(4);
    expect(blinks).toBeLessThanOrEqual(20);
    expect(Math.max(...idle.map((s) => s.eyes))).toBe(1);
    expect(idle.filter((s) => s.eyes > 0.05).length / idle.length, 'eyes open nearly all the time').toBeLessThan(0.12);
    expect(Math.max(...idle.map((s) => s.mouth))).toBe(0);
    // another person does not blink in step
    const other = run(new Expression(f.object, 8), 30);
    expect(other.findIndex((s) => s.eyes > 0.5)).not.toBe(idle.findIndex((s) => s.eyes > 0.5));
    // told to, at once
    face.blinking = false;
    run(face, 1);
    expect(run(face, 10).every((s) => s.eyes === 0)).toBe(true);
    face.blink();
    expect(Math.max(...run(face, 0.3).map((s) => s.eyes))).toBe(1);
    expect(face.shown.eyes).toBe(0);

    // speaking: the mouth opens and shuts in syllables, rests between words, and stops when told
    face.talking = true;
    const speech = run(face, 20);
    const mouths = speech.map((s) => s.mouth);
    expect(Math.max(...mouths)).toBeGreaterThan(0.7);
    expect(Math.max(...mouths)).toBeLessThanOrEqual(1);
    expect(mouths.filter((m) => m < 0.05).length / mouths.length, 'rests').toBeGreaterThan(0.15);
    expect(mouths.filter((m) => m > 0.25).length / mouths.length, 'open').toBeGreaterThan(0.2);
    const syllables = mouths.filter((m, i) => i > 0 && i < mouths.length - 1 && m > 0.15 && m >= mouths[i - 1] && m > mouths[i + 1]).length;
    expect(syllables / 20, 'syllables a second').toBeGreaterThan(2);
    expect(syllables / 20, 'syllables a second').toBeLessThan(7);
    expect(Math.max(...mouths.map((m, i) => (i ? Math.abs(m - mouths[i - 1]) : 0))), 'no snapping').toBeLessThan(0.35);
    face.talking = false;
    run(face, 0.35);
    expect(face.shown.mouth).toBeLessThan(0.01);

    // by hand: a voice's loudness, a sleeper's eyes
    face.mouth = 0.7;
    face.eyes = 1;
    face.update(0);
    expect(shown()).toEqual([0.7, 1]);
    face.mouth = 3;
    face.eyes = -1;
    face.update(0);
    expect(shown()).toEqual([1, 0]);
    face.mouth = 0;
    face.update(0);

    // the character's own face is advanced with the character
    f.expression.blinking = false;
    f.expression.mouth = 0.25;
    f.play('Walk', { fade: 0 });
    f.update(1 / 30);
    expect(shown()).toEqual([0.25, 0]);
    expect(Expression.has(f.object)).toBe(true);
    expect(Expression.has(new Flexoid({}, { faceResolution: 64 }).object)).toBe(false);
  });

  it('writes the face into the exported file when asked, at rest, under the same names', async () => {
    const read = (glb: ArrayBuffer) => JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
    const f = new Flexoid({ parts: { beard: 'full', top: 'tunic' } }, { faceResolution: 64 });
    const plain = await exportGLB(f, { animations: 'none' });
    for (const m of read(plain).meshes) for (const p of m.primitives) expect(p.targets, m.name).toBeUndefined();
    expect(head(f).morphTargetInfluences, 'an export without a face leaves the character without one').toBeUndefined();

    const glb = await exportGLB(f, { animations: ['Talk'], face: true });
    expect(glb.byteLength).toBeGreaterThan(plain.byteLength);
    const json = read(glb);
    const mesh = (name: string) => json.meshes[json.nodes.find((n: { name: string }) => n.name === name).mesh];
    expect(mesh('body_head').extras.targetNames).toEqual(['mouthOpen', 'blink']);
    expect(mesh('body_head').weights).toEqual([0, 0]);
    expect(mesh('body_head').primitives[0].targets.map((t: object) => Object.keys(t))).toEqual([['POSITION'], ['POSITION']]);
    expect(mesh('beard_main').extras.targetNames).toEqual(['mouthOpen']);
    expect(mesh('body_skin').primitives[0].targets, 'only the face has shapes').toBeUndefined();
    for (const a of json.animations) for (const ch of a.channels) expect(ch.target.path, 'no clip drives the face').not.toBe('weights');

    // a face in mid-word is written shut, and is still in mid-word afterwards
    f.expression.blinking = false;
    f.expression.mouth = 0.8;
    f.update(0);
    expect(read(await exportGLB(f, { animations: 'none' })).meshes.find((m: { extras?: { targetNames?: string[] } }) => m.extras?.targetNames?.length === 2).weights).toEqual([0, 0]);
    expect(head(f).morphTargetInfluences).toEqual([0.8, 0]);

    // loaded back, a mesh carries its shapes by name: the same driver works them
    const loaded = new Group();
    const names = mesh('body_head').extras.targetNames as string[];
    const part = new Mesh(new BufferGeometry());
    part.morphTargetDictionary = Object.fromEntries(names.map((n, i) => [n, i]));
    part.morphTargetInfluences = names.map(() => 0);
    loaded.add(part);
    const face = new Expression(loaded, 3);
    face.blinking = false;
    face.mouth = 0.6;
    face.eyes = 0.3;
    face.update(1 / 60);
    expect(part.morphTargetInfluences).toEqual([0.6, 0.3]);
  });
});

describe('game build', () => {
  const sum = (f: Flexoid) => {
    const col = f.getMeshes('game' as any)[0].geometry.getAttribute('color');
    let v = 0;
    for (let i = 0; i < col.count; i++) v += col.getX(i) + col.getY(i) + col.getZ(i);
    return v / col.count / 3;
  };

  it('makes one mesh with one texture at the triangle budget', () => {
    const full = new Flexoid(PRESETS.Farmhand);
    const f = new Flexoid(PRESETS.Farmhand, { game: true });
    check(f, 'Farmhand, game');
    const s = f.stats();
    expect(s.meshes).toBe(1);
    expect(full.stats().meshes).toBeGreaterThan(20);
    expect(s.triangles).toBeLessThanOrEqual(8000);
    expect(s.triangles).toBeGreaterThan(7600);
    expect(s.game!.from, 'made from many more').toBeGreaterThan(s.triangles * 2);
    expect(s.game!.hidden, 'what clothes cover is left out').toBeGreaterThan(500);
    const [mesh] = f.getMeshes('game' as any);
    expect(mesh.name).toBe('game_opaque');
    const mat = mesh.material as MeshStandardMaterial;
    expect(side(mat)).toBe(1024);
    expect(mat.vertexColors && !mat.transparent).toBe(true);
    // the colours and the painted shading are in the vertices: both ends of the range are there
    const col = mesh.geometry.getAttribute('color');
    let lo = 1, hi = 0;
    for (let i = 0; i < col.count; i++) {
      const v = Math.max(col.getX(i), col.getY(i), col.getZ(i));
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    expect(hi).toBeGreaterThan(0.5);
    expect(lo).toBeLessThan(0.1);
    // the same bones under it, and the same clips play
    expect(f.skeleton.bones.map((b) => b.name)).toEqual(full.skeleton.bones.map((b) => b.name));
    f.play('Run', { fade: 0 });
    f.update(0.3);
    expect(f.bones.LeftUpperLeg.quaternion.w).toBeLessThan(0.999);
    // a default build knows nothing of it
    expect(full.gameOptions).toBeNull();
    expect(full.stats().game).toBeUndefined();
  });

  it('gives glass a mesh of its own, and nothing else', () => {
    const f = new Flexoid(PRESETS.Astronaut, { game: true });
    check(f, 'Astronaut, game');
    expect(f.getMeshes('game' as any).map((m) => m.name).sort()).toEqual(['game_glass', 'game_opaque']);
    const glass = f.getMeshes('game' as any).find((m) => m.name === 'game_glass')!.material as MeshStandardMaterial;
    expect(glass.transparent).toBe(true);
    expect(f.stats().triangles).toBeLessThanOrEqual(8000);
  });

  it('keeps to a smaller budget, atlas and skeleton when asked', () => {
    for (const name of ['Knight', 'Woodsman']) {
      const f = new Flexoid(PRESETS[name], { game: { triangles: 5000, atlas: 512, bones: 'few' } });
      check(f, `${name}, small game build`);
      expect(f.stats().triangles).toBeLessThanOrEqual(5000);
      expect(f.stats().triangles).toBeGreaterThan(4600);
      for (const m of f.getMeshes('game' as any)) {
        expect(side(m.material as MeshStandardMaterial)).toBe(512);
        // ring and little fingers follow the middle one, fingertips the joint before
        const si = m.geometry.getAttribute('skinIndex'), sw = m.geometry.getAttribute('skinWeight');
        for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > 0 && /Ring|Little|Distal/.test(BONE_NAMES[si.getComponent(i, k)])) throw new Error(`${name}: vertex ${i} hangs on ${BONE_NAMES[si.getComponent(i, k)]}`);
      }
      f.dispose();
    }
  });

  it('is the same build whatever was built before it', () => {
    // a face painted finer for a full build or for level 0 is still there: taken for the level 3 build as well, it is a
    // quarter of that atlas where the build's own is a tenth, and the triangles are shared out by what is in the atlas
    const config = { colors: { skin: '#b98a6b' }, parts: { top: 'tee', bottom: 'jeans' } };
    const all = (f: Flexoid) => {
      const m = f.getMeshes('game' as any)[0], g = m.geometry;
      return [Array.from(g.index!.array), Array.from(g.getAttribute('position').array), Array.from(g.getAttribute('uv').array), Array.from(((m.material as MeshStandardMaterial).map!.image as { data: Uint8Array }).data)];
    };
    const first = new Flexoid(config, { game: { lod: 3 } });
    // painted for its square, which is half of this atlas: 80 px blown up to 128 is what a finer face before it hid
    expect((first as any).faceSize).toBe(128);
    const fresh = all(first);
    const kept = [new Flexoid(config), new Flexoid(config, { game: { lod: 0 } })];
    const after = all(new Flexoid(config, { game: { lod: 3 } }));
    for (let k = 0; k < fresh.length; k++) expect(after[k]).toEqual(fresh[k]);
    for (const f of kept) f.dispose();
  });

  it('keeps a cloak and its lining each on its own side when both are thinned', () => {
    // The two faces are thinned each for itself and are 7 mm apart: where the lining lost a fold the cloth kept, a third
    // of the Knight's cloak was lining from behind. And the cloth turns in to the lining at its edge: with the hem's
    // last row gone, a triangle of each lay on the other at a corner.
    for (const [name, lod] of [['Knight', 3], ['Knight', 2], ['Wizard', 3], ['Royal', 3]] as const) {
      const f = new Flexoid(PRESETS[name], { game: { lod } });
      const g = f.getMeshes('game' as any)[0].geometry, ix = g.index!, p = g.getAttribute('position'), n = g.getAttribute('normal'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
      const hangs = (v: number) => [0, 1, 2, 3].reduce((w, k) => w + (/^Cape/.test(BONE_NAMES[si.getComponent(v, k)]) ? sw.getComponent(v, k) : 0), 0) > 0.4;
      // the cloth faces back and the lining forward; what has a corner that faces neither is the turn of an edge, where the two meet
      const faces: number[][][] = [[], []];
      for (let t = 0; t < ix.count; t += 3) {
        const v = [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)], z = v.map((q) => n.getZ(q));
        if (v.every(hangs) && (z.every((x) => x < -0.5) || z.every((x) => x > 0.5))) faces[z[0] < 0 ? 0 : 1].push(v);
      }
      expect(Math.min(faces[0].length, faces[1].length), `${name}, level ${lod}: a cloak of two faces`).toBeGreaterThan(5);
      // every corner of the one, looked at from behind: clear of the other where it is over or under one of its triangles
      let nearest = Infinity, looked = 0;
      for (const side of [0, 1])
        for (const v of new Set(faces[side].flat())) {
          const x = p.getX(v), y = p.getY(v);
          for (const [a, b, c] of faces[1 - side]) {
            const ax = p.getX(a), ay = p.getY(a), bx = p.getX(b) - ax, by = p.getY(b) - ay, cx = p.getX(c) - ax, cy = p.getY(c) - ay, det = bx * cy - by * cx;
            if (Math.abs(det) < 1e-9) continue;
            const u = ((x - ax) * cy - (y - ay) * cx) / det, w = (bx * (y - ay) - by * (x - ax)) / det;
            if (u < -1e-4 || w < -1e-4 || u + w > 1.0001) continue;
            const off = p.getZ(a) + u * (p.getZ(b) - p.getZ(a)) + w * (p.getZ(c) - p.getZ(a)) - p.getZ(v);
            nearest = Math.min(nearest, side ? -off : off);
            looked++;
          }
        }
      expect(looked, `${name}, level ${lod}`).toBeGreaterThan(8);
      expect(nearest, `${name}, level ${lod}: the lining is in front of the cloth everywhere`).toBeGreaterThan(0.0005);
      f.dispose();
    }
  });

  it('builds the same character every time, on every body, at every wear level', () => {
    const a = new Flexoid(PRESETS.Salvager, { game: true });
    const b = new Flexoid(PRESETS.Salvager, { game: true });
    expect(Array.from(b.getMeshes('game' as any)[0].geometry.getAttribute('position').array)).toEqual(Array.from(a.getMeshes('game' as any)[0].geometry.getAttribute('position').array));
    const shade: number[] = [];
    for (const condition of CONDITIONS) {
      const f = new Flexoid({ ...PRESETS.Outlaw, condition }, { game: true });
      check(f, `Outlaw, game, ${condition}`);
      expect(f.stats().triangles).toBeLessThanOrEqual(8000);
      shade.push(sum(f));
      f.dispose();
    }
    expect(shade[3], 'torn clothes are fouled and faded').not.toBeCloseTo(shade[0], 2);
    for (const [name, body] of Object.entries(BODIES)) {
      const f = new Flexoid({ ...PRESETS.Royal, body }, { game: true });
      check(f, `Royal, game, ${name} body`);
      expect(f.stats().triangles).toBeLessThanOrEqual(8000);
      f.dispose();
    }
  });

  it('changes outfit and colour like any other build', () => {
    const f = new Flexoid(PRESETS.Farmhand, { game: true });
    const before = sum(f);
    f.setPart('hat', 'wizard');
    f.setPartColor('top', 'main', '#101010');
    expect(f.stats().meshes).toBe(1);
    expect(f.stats().triangles).toBeLessThanOrEqual(8000);
    expect(sum(f)).toBeLessThan(before);
    check(f, 'Farmhand, game, changed');
  });

  it('carries the face that moves through the thinning into the one mesh', () => {
    for (const [lod, budget] of [[1, 8000], [3, 2500]] as const) {
      const f = new Flexoid(PRESETS.Adventurer, { game: { lod } });
      const mesh = () => f.getMeshes('game' as any)[0];
      const what = (s: string) => `level ${lod}: ${s}`;
      expect(mesh().geometry.morphAttributes.position, what('not asked for')).toBeUndefined();
      expect(f.gameOptions!.face).toBe(false);
      // asking for the expression makes the build again, with the shapes
      const face = f.expression;
      expect(f.gameOptions!.face).toBe(true);
      const shapes = mesh().geometry.morphAttributes.position!;
      expect(shapes.map((a) => a.name), what('shapes')).toEqual([...FACE_SHAPES]);
      expect(mesh().geometry.morphTargetsRelative).toBe(true);
      expect(mesh().morphTargetDictionary).toEqual({ mouthOpen: 0, blink: 1 });
      expect(f.stats().triangles, what('budget')).toBeLessThanOrEqual(budget);
      // each moves a little of the head and nothing below the neck
      const pos = mesh().geometry.getAttribute('position'), K = f.rig.K;
      const chin = f.rig.dims.chinY * K;
      for (const a of shapes) {
        let moved = 0, far = 0;
        for (let v = 0; v < a.count; v++) {
          const d = Math.hypot(a.getX(v), a.getY(v), a.getZ(v));
          if (d < 1e-7) continue;
          moved++;
          far = Math.max(far, d);
          expect(pos.getY(v), what(`${a.name} moves the head only`)).toBeGreaterThan(chin - 0.03 * K);
        }
        expect(moved, what(`${a.name} moves something`)).toBeGreaterThan(lod === 1 ? 20 : 6);
        expect(moved, what(`${a.name} moves little`)).toBeLessThan(a.count / 10);
        expect(far, what(`${a.name} goes somewhere`)).toBeGreaterThan(0.006 * K);
        expect(far).toBeLessThan(0.03 * K);
      }
      face.blinking = false;
      face.mouth = 0.6;
      face.eyes = 0.3;
      face.update(1 / 60);
      expect(mesh().morphTargetInfluences).toEqual([0.6, 0.3]);
      // a change of clothes makes a new mesh: the face stays as it was set
      const was = mesh().geometry;
      f.setPart('hat', 'wizard');
      expect(mesh().geometry).not.toBe(was);
      expect(mesh().geometry.morphAttributes.position!.map((a) => a.name)).toEqual([...FACE_SHAPES]);
      expect(mesh().morphTargetInfluences).toEqual([0.6, 0.3]);
      check(f, what('with a face'));
      f.dispose();
    }
    // asked for from the start; a beard rides on the jaw, and the lips the thinning leaves still part
    const g = new Flexoid(PRESETS.Farmhand, { game: { face: true } });
    const mouth = g.getMeshes('game' as any)[0].geometry.morphAttributes.position!.find((a) => a.name === 'mouthOpen')!;
    let down = 0;
    for (let v = 0; v < mouth.count; v++) down = Math.max(down, -mouth.getY(v));
    expect(down).toBeGreaterThan(0.006 * g.rig.K);
    g.dispose();
    // level 0 is the full build, baked: its shapes are the full build's own
    const full = new Flexoid({ ...PRESETS.Nurse, detail: 0.6 });
    void full.expression;
    const baked = new Flexoid({ ...PRESETS.Nurse, detail: 0.6 }, { game: { lod: 0, face: true } });
    const reach = (a: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number }) => {
      let far = 0;
      for (let v = 0; v < a.count; v++) far = Math.max(far, Math.hypot(a.getX(v), a.getY(v), a.getZ(v)));
      return far;
    };
    const head = full.getMeshes('body').find((m) => m.name === 'body_head')!.geometry.morphAttributes.position!;
    const one = baked.getMeshes('game' as any)[0].geometry.morphAttributes.position!;
    for (const name of FACE_SHAPES) expect(reach(one.find((a) => a.name === name)!), name).toBeCloseTo(reach(head.find((a) => a.name === name)!), 6);
    full.dispose();
    baked.dispose();
  });

  it('has four levels, each a ready set of options that can still be given one by one', () => {
    expect(gameSettings({})).toEqual({ lod: 1, triangles: 8000, tolerance: Infinity, atlas: 1024, bones: 'all', detail: 0.5, lines: false, sharp: false, face: false, thing: 400 });
    expect(gameSettings({ lod: 0 }, 0.8)).toEqual({ lod: 0, triangles: 0, tolerance: 0.0002, atlas: 2048, bones: 'all', detail: 0.8, lines: 'ink', sharp: true, face: false, thing: 0 });
    expect([2, 3].map((lod) => gameSettings({ lod: lod as 2 }).thing)).toEqual([250, 120]);
    expect(gameSettings({ lod: 2, thing: 90 }).thing).toBe(90);
    expect(gameSettings({ lod: 3, atlas: 512, bones: 'all' })).toMatchObject({ triangles: 2500, atlas: 512, bones: 'all', detail: 0.5 });
    for (const [lod, triangles, atlas] of [[2, 5000, 512], [3, 2500, 256]] as const) {
      const f = new Flexoid(PRESETS.Knight, { game: { lod } });
      check(f, `Knight, level ${lod}`);
      expect(f.gameOptions).toMatchObject({ lod, triangles, atlas, bones: 'few' });
      expect(f.stats().triangles).toBeLessThanOrEqual(triangles);
      expect(f.stats().triangles).toBeGreaterThan(triangles * 0.95);
      const [mesh] = f.getMeshes('game' as any);
      expect(side(mesh.material as MeshStandardMaterial)).toBe(atlas);
      // every level says which surface a vertex is of, for the ink lines between them
      expect(mesh.geometry.getAttribute(INK_ID).count).toBe(mesh.geometry.getAttribute('position').count);
      f.dispose();
    }
  });

  it('gives a kept thing triangles of its own: in the one mesh at home, one stiff mesh on the same picture when it is out', async () => {
    const config = { parts: { hair: 'short', top: 'tee', bottom: 'jeans', boots: 'combat', back: 'sword' } };
    const ray = new Raycaster(), v = new Vector3(), d = new Vector3(), across = new Vector3(), up = new Vector3();
    // how much of the blade's end is out of sight from all round, as it sits in the cup of the scabbard (above the cup the blade lies in an open tray)
    const sheathed = (f: Flexoid, thing: Mesh): number => {
      f.object.updateMatrixWorld(true);
      const [figure] = f.getMeshes('game' as any);
      figure.skeleton.update();
      const pos = thing.geometry.getAttribute('position');
      const box = new Box3().setFromBufferAttribute(pos as any);
      up.set(0, 1, 0).transformDirection(thing.matrixWorld);
      across.set(1, 0, 0).transformDirection(thing.matrixWorld);
      let seen = 0, all = 0;
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) < box.min.y + 0.7 * (box.max.y - box.min.y)) continue;
        v.fromBufferAttribute(pos, i).applyMatrix4(thing.matrixWorld);
        for (let k = 0; k < 8; k++) {
          d.copy(across).applyAxisAngle(up, (k * Math.PI) / 4);
          ray.set(v.clone().addScaledVector(d, 0.5), d.clone().negate());
          ray.far = 0.49999;
          all++;
          if (!ray.intersectObject(figure, false).length) seen++;
        }
      }
      expect(all, 'the blade has corners in the cup').toBeGreaterThan(40);
      return 1 - seen / all;
    };
    for (const lod of [1, 2, 3] as const) {
      const f = new Flexoid(config, { game: { lod } });
      const what = `level ${lod}`, set = f.gameOptions!;
      check(f, what);
      // at home it is in the figure's mesh, and of the figure's budget
      expect(f.stats().meshes, what).toBe(1);
      expect(f.stats().game!.things, what).toBeUndefined();
      expect(f.stats().triangles, what).toBeLessThanOrEqual(set.triangles);
      expect(f.stats().triangles, what).toBeGreaterThan(set.triangles * 0.95);
      const sword = f.thing('backR')!;
      const [figure] = f.getMeshes('game' as any);
      expect(sword.parent, what).toBe(f.carry.backR!.node);
      expect(sword.children.map((c) => c.name), what).toEqual(['thing_sword']);
      const thing = sword.children[0] as Mesh;
      expect(thing, what).not.toBeInstanceOf(SkinnedMesh);
      expect(thing.material, `${what}: drawn with the figure's picture`).toBe(figure.material);
      const n = thing.geometry.index!.count / 3;
      expect(n, what).toBeLessThanOrEqual(set.thing);
      expect(n, what).toBeGreaterThan(set.thing * 0.9);
      expect(f.stats().game!.things, what).toBe(n);
      expect(f.stats().triangles, `${what}: the figure keeps its own`).toBeLessThanOrEqual(set.triangles);
      expect(thing.geometry.getAttribute('skinIndex'), what).toBeUndefined();
      expect(thing.geometry.getAttribute(INK_ID).count, what).toBe(thing.geometry.getAttribute('position').count);
      const uv = thing.geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) if (!(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1)) throw new Error(`${what}: corner ${i} of the sword is off the picture`);
      // whole from pommel to point, and the cup still goes round the end of the blade
      const size = new Box3().setFromBufferAttribute(thing.geometry.getAttribute('position') as any).getSize(new Vector3());
      expect(size.y, what).toBeGreaterThan(0.9 * f.rig.K);
      expect(size.z, `${what}: the guard`).toBeGreaterThan(0.2 * f.rig.K);
      expect(sheathed(f, thing), `${what}: the point stays in its cup`).toBeGreaterThan(0.97);
      if (lod === 2) {
        // in a file: one mesh more, stiff, under the carry point, on the figure's material
        const glb = await exportGLB(f, { animations: ['DrawBack'] });
        const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
        const node = (name: string) => json.nodes.find((x: { name: string }) => x.name === name);
        const held = json.nodes[node(CARRY_NAMES.backR).children[0]];
        expect(held.name).toBe('sword');
        expect(held.children.map((c: number) => json.nodes[c].name)).toEqual(['thing_sword']);
        const prim = json.meshes[node('thing_sword').mesh].primitives[0], body = json.meshes[node('game_opaque').mesh].primitives[0];
        expect(prim.material).toBe(body.material);
        expect(Object.keys(prim.attributes).sort()).toEqual(['COLOR_0', 'NORMAL', 'POSITION', 'TEXCOORD_0', '_INKID']);
        expect(node('thing_sword').skin).toBeUndefined();
        expect(json.meshes.length).toBe(2);
        expect(json.skins[0].joints.length).toBe(45);
      }
      // given back, it is the figure's again
      f.thing('backR', false);
      expect(f.stats().game!.things, what).toBeUndefined();
      expect(f.carry.backR!.node.children.length, what).toBe(0);
      f.dispose();
    }
    // level 0 thins by what is lost, things and all
    const whole = new Flexoid(config, { game: { lod: 0 } });
    const full = new Flexoid(config);
    const count = (o: Object3D) => o.children.reduce((sum, c) => sum + (c as Mesh).geometry.index!.count / 3, 0);
    expect(count(whole.thing('backR')!)).toBeGreaterThan(0.9 * count(full.thing('backR')!));
    // made elsewhere: asked for with the thing out, it comes with it
    const far = new Flexoid(config, { game: { lod: 2 }, worker: localWorker(), out: ['backR'] });
    await far.ready;
    const thing = far.thing('backR')!.children[0] as Mesh;
    expect(thing.name).toBe('thing_sword');
    expect(thing.geometry.index!.count / 3).toBe(far.stats().game!.things);
    expect(thing.material).toBe(far.getMeshes('game' as any)[0].material);
    for (const f of [whole, full, far]) f.dispose();
  });

  it('bakes the full build whole at level 0: its mesh, its lines, its tiles and its shine', () => {
    const full = new Flexoid(PRESETS.Salvager);
    const f = new Flexoid(PRESETS.Salvager, { game: { lod: 0 } });
    check(f, 'Salvager, level 0');
    const s = f.stats(), g = s.game!;
    expect(f.getMeshes('game' as any).map((m) => m.name).sort()).toEqual(['game_glass', 'game_opaque']);
    expect(full.stats().meshes).toBeGreaterThan(40);
    // made from the full build as it stands, ink lines and all; no count is aimed at
    expect(g.from).toBe(full.stats().triangles);
    expect(g.hidden, 'what clothes cover is left out').toBeGreaterThan(5000);
    expect(s.triangles, 'and little else').toBeGreaterThan((g.from - g.hidden) * 0.95);
    expect(s.triangles).toBeLessThan(g.from - g.hidden * 0.9);
    expect(g.worst, 'no surface moved by more than a fifth of a millimetre').toBeLessThan(0.00022);
    // the rows that go are those that change nothing: with no tolerance, none do
    const all = new Flexoid(PRESETS.Salvager, { game: { lod: 0, tolerance: 0 } });
    expect(all.stats().game!.worst).toBe(0);
    expect(all.stats().triangles).toBeGreaterThan(s.triangles);
    all.dispose();
    expect(g.tile, 'a tile repeat has the pixels the full build shows').toBe(256);
    const mesh = f.getMeshes('game' as any).find((m) => m.name === 'game_opaque')!;
    const mat = mesh.material as MeshStandardMaterial;
    expect(side(mat)).toBe(2048);
    // what each spot is made of, and what glows, in two small textures beside the picture
    const made = mat.roughnessMap!.image as { width: number; data: Uint8Array };
    expect(made.width).toBe(256);
    expect(mat.metalnessMap).toBe(mat.roughnessMap);
    expect(mat.roughness * mat.metalness).toBe(1);
    const kinds = new Set<number>();
    let metal = 0;
    for (let i = 0; i < made.data.length; i += 4) {
      kinds.add(made.data[i + 1] * 256 + made.data[i + 2]);
      metal = Math.max(metal, made.data[i + 2]);
    }
    expect(kinds.size).toBeGreaterThan(4);
    expect(metal, 'steel is metal again').toBeGreaterThan(150);
    expect((mat.emissiveMap!.image as { width: number }).width).toBe(256);
    expect(mat.emissiveIntensity).toBeGreaterThan(1);
    // every triangle sits inside the atlas: no tile repeats across it
    const uv = mesh.geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) if (uv.getX(i) < 0 || uv.getX(i) > 1 || uv.getY(i) < 0 || uv.getY(i) > 1) throw new Error(`uv ${i} is outside the atlas`);
    // surfaces are told apart, and the face has its lines painted on
    const ink = mesh.geometry.getAttribute(INK_ID);
    expect(ink.array instanceof Uint8Array && ink.count === uv.count).toBe(true);
    const ids = new Set(Array.from(ink.array as Uint8Array));
    expect(ids.size).toBeGreaterThan(30);
    expect([...ids].some((id) => id >= 128)).toBe(true);
    // the bones and clips of any other build
    expect(f.skeleton.bones.length).toBe(BONE_NAMES.length);
    f.setPart('hat', 'wizard');
    expect(f.stats().triangles).not.toBe(s.triangles);
    check(f, 'Salvager, level 0, changed');
    // a character with nothing that glows has no glow texture
    const plain = new Flexoid(PRESETS.Woodsman, { game: { lod: 0 } });
    check(plain, 'Woodsman, level 0');
    expect(plain.stats().meshes).toBe(1);
    expect((plain.getMeshes('game' as any)[0].material as MeshStandardMaterial).emissiveMap).toBeNull();
  });

  it('holds at level 0 on every body and at every wear level', () => {
    for (const condition of CONDITIONS) {
      const f = new Flexoid({ ...PRESETS.Outlaw, condition }, { game: { lod: 0 } });
      check(f, `Outlaw, level 0, ${condition}`);
      // the figure, and the lenses of his glasses
      expect(f.stats().meshes).toBe(2);
      expect(f.stats().game!.tile).toBe(256);
      f.dispose();
    }
    for (const [name, body] of Object.entries(BODIES)) {
      const f = new Flexoid({ ...PRESETS.Royal, body }, { game: { lod: 0 } });
      check(f, `Royal, level 0, ${name} body`);
      // the tolerance is a length on the reference figure: it grows and shrinks with the body
      expect(f.stats().game!.worst).toBeLessThan(0.0004);
      f.dispose();
    }
  });

  it('does not take a surface drawn twice in one place for a cover of itself', () => {
    // both faces of an arrow's vane lie exactly on each other; neither hides the other
    const quad = (id: number, z: number): CoverMesh => ({
      pos: new Float32Array([0, 0, z, 0.1, 0, z, 0.1, 0.1, z, 0, 0.1, z]),
      nor: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
      idx: [0, 1, 2, 0, 2, 3],
      piece: new Int32Array(4).fill(id),
      solid: true,
    });
    const twice = [quad(1, 0), quad(2, 0)];
    const same = findCovered(new Field(twice, 0.0225), twice, 0.03, [0.01, 0.035]);
    expect([...same.hidden[0], ...same.hidden[1]]).toEqual([0, 0, 0, 0]);
    // a millimetre above it is a cover
    const layered = [quad(1, 0), quad(2, 0.001)];
    const under = findCovered(new Field(layered, 0.0225), layered, 0.03, [0.01, 0.035]);
    expect([...under.hidden[0], ...under.hidden[1]]).toEqual([1, 1, 0, 0]);
  });

  it('knows which surfaces lie on each other as layers', () => {
    const quad = (id: number, z: number, o: { down?: boolean; loose?: boolean } = {}): CoverMesh => ({
      pos: new Float32Array([0, 0, z, 0.1, 0, z, 0.1, 0.1, z, 0, 0.1, z]),
      nor: new Float32Array(Array.from({ length: 4 }, () => [0, 0, o.down ? -1 : 1]).flat()),
      idx: o.down ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3],
      piece: new Int32Array(4).fill(id),
      solid: true,
      loose: o.loose ? new Uint8Array(4).fill(1) : null,
    });
    const links = (meshes: CoverMesh[]) => {
      const c = findCovered(new Field(meshes, 0.0225), meshes, 0.03, [0.01, 0.035]);
      return { under: c.under.map((t) => Math.max(...t.tri) >= 0), above: c.above.map((t) => Math.max(...t.tri) >= 0), c };
    };
    // a layer a millimetre over another: each knows the other, and how far off it is
    const two = links([quad(1, 0), quad(2, 0.001)]);
    expect([two.above, two.under]).toEqual([[true, false], [false, true]]);
    const o = two.c.under[1].tri.findIndex((t) => t >= 0);
    expect(two.c.under[1].at[o * 3 + 2]).toBeCloseTo(0.001, 6);
    // the same surface twice in one place is not two layers
    const twice = links([quad(1, 0), quad(2, 0)]);
    expect([twice.above, twice.under]).toEqual([[false, false], [false, false]]);
    // cloth that hangs free keeps its place over what is under it by thinning as that does, not by a link
    const skirt = links([quad(1, 0), quad(2, 0.001, { loose: true })]);
    expect([skirt.above, skirt.under]).toEqual([[false, false], [false, false]]);
    // but the two faces of one hanging sheet are under each other: a cloak 7 mm in front of its lining
    const cloak = links([quad(1, 0.007, { loose: true }), quad(2, 0, { down: true, loose: true })]);
    expect([cloak.above, cloak.under]).toEqual([[false, false], [true, true]]);
    // not a cloak hanging in front of a skirt (two sheets, facing the same way), nor one against a wall that does not hang
    expect(links([quad(1, 0.007, { loose: true }), quad(2, 0, { loose: true })]).under).toEqual([false, false]);
    expect(links([quad(1, 0.007, { loose: true }), quad(2, 0, { down: true })]).under[0]).toBe(false);
    // a lining inside a shell faces the other way: it is under the shell all the same
    const lined = links([quad(1, -0.002, { down: true }), quad(2, 0)]);
    expect(lined.under[1], 'the shell has its lining under it').toBe(true);
    expect([...lined.c.hidden[0], ...lined.c.hidden[1]], 'and neither hides the other').toEqual([0, 0, 0, 0]);
    // the underside of a strap 3 mm off a shirt and the shirt under it face each other: nothing covers them, and nobody sees them
    const strap = links([quad(1, 0), quad(2, 0.003, { down: true })]);
    expect([...strap.c.down[0], ...strap.c.down[1]]).toEqual(new Array(8).fill(1));
    expect([...strap.c.hidden[0], ...strap.c.hidden[1]]).toEqual([0, 0, 0, 0]);
    // two centimetres off they are two things; and a layer over another faces away from it
    const off = links([quad(1, 0), quad(2, 0.02, { down: true })]);
    expect([...off.c.down[0], ...off.c.down[1], ...two.c.down[0], ...two.c.down[1]]).toEqual(new Array(16).fill(0));
  });

  it('lights a flat strap thinned to its two edges from above', () => {
    // a strap as `ribbon` makes it: six points round, the first on an edge, the last two under it
    const w = 0.015, t = 0.004, C = 7, R = 3;
    const pos: number[] = [], nor: number[] = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const a = (c / (C - 1)) * Math.PI * 2, l = Math.hypot(Math.cos(a), Math.sin(a) * 2.5);
      pos.push(Math.cos(a) * w, r * 0.05, (Math.sin(a) * 0.5 + 0.5) * t);
      nor.push(Math.cos(a) / l, 0, (Math.sin(a) * 2.5) / l);
    }
    const marks = (cols: number[]) => Uint8Array.from({ length: R * C }, (_, v) => +cols.includes(v % C));
    const all = [0, 1, 2, 3, 4, 5, 6], seen = marks(all);
    const up = (n: Float32Array, c: number) => [n[(C + c) * 3], n[(C + c) * 3 + 2]];
    // thinned to the two edges and a point under it: the edges face sideways, and stand for the top beside them
    const thinned = spread(undefined, nor, pos, [0, R, C], marks([0, 3, 5, 6]), seen, marks([4, 5])).nor;
    expect(up(thinned, 0)[1], 'one edge').toBeGreaterThan(0.9);
    expect(up(thinned, 3)[1], 'the other').toBeGreaterThan(0.9);
    expect(up(thinned, 6), 'the seam is one line').toEqual(up(thinned, 0));
    expect(up(thinned, 0)[0]).toBeCloseTo(-up(thinned, 3)[0], 5);
    // not knowing what lies face down, an edge stands for top and underside alike, and faces neither
    expect(up(spread(undefined, nor, pos, [0, R, C], marks([0, 3, 5, 6]), seen, marks([])).nor, 3)[1]).toBeLessThan(0.3);
    // with every point there, each keeps its own
    expect([...spread(undefined, nor, pos, [0, R, C], marks(all), seen, marks([4, 5])).nor]).toEqual([...new Float32Array(nor)]);
  });

  it('holds the fold of a layer that would go under the one it lies on, and never thins skin to nothing', () => {
    // two strips 0.3 mm apart with a ridge and a furrow: the ridge is the cheaper to flatten by shape alone
    const xs = [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3], zs = [0, 0.002, 0, 0, -0.003, 0, 0], C = xs.length;
    const strip = (id: number, up: number, held: number[], lie: 'under' | 'over'): ThinMesh => {
      const pos: number[] = [], idx: number[] = [];
      for (const y of [0, 0.1]) xs.forEach((x, c) => pos.push(x, y, zs[c] + up));
      for (let c = 0; c + 1 < C; c++) idx.push(c, c + 1, c + 1 + C, c, c + 1 + C, c + C);
      const n = 2 * C, sw = new Float32Array(n * 4);
      for (let v = 0; v < n; v++) sw[v * 4] = 1;
      // each vertex has the other strip's vertex of the same row and column across from it
      const other: Lie = { per: 1, mesh: new Int32Array(n).fill(1 - id), grid: new Int32Array(n), row: Float32Array.from({ length: n }, (_, v) => Math.floor(v / C)), col: Float32Array.from({ length: n }, (_, v) => v % C), gap: new Float32Array(n).fill(0.0003) };
      return { pos, si: new Uint16Array(n * 4), sw, idx, grids: [0, 2, C], frame: held.flatMap((c) => [0, 1, c]), id, nor: Array.from({ length: n }, () => [0, 0, 1]).flat(), [lie]: other };
    };
    const kept = (room: number) => {
      const meshes = [strip(0, 0, [1, 2, 3, 4, 5], 'over'), strip(1, 0.0003, [2, 3, 5], 'under')];
      const t = thin(meshes, 22, 0.1, Infinity, 0, room);
      expect(t.triangles).toBe(22);
      return [...new Set([...t.idx[1]].filter((v) => v < C))].sort((a, b) => a - b);
    };
    expect(kept(0), 'by shape the ridge goes').toEqual([0, 2, 3, 4, 5, 6]);
    expect(kept(0.0005), 'over a layer that shows it stays, and the furrow goes').toEqual([0, 1, 2, 3, 5, 6]);

    // a closed shape between two points (a hand): its last ring is what there is to draw
    const pod = (whole: boolean): ThinMesh => {
      const pos: number[] = [], idx: number[] = [], R = 3, N = 5;
      for (let r = 0; r < R; r++) for (let c = 0; c < N; c++) {
        const a = (c / (N - 1)) * Math.PI * 2, w = r === 1 ? 0.02 : 0;
        pos.push(Math.cos(a) * w, r * 0.05, Math.sin(a) * w);
      }
      for (let r = 0; r + 1 < R; r++) for (let c = 0; c + 1 < N; c++) idx.push(r * N + c, r * N + c + 1, (r + 1) * N + c + 1, r * N + c, (r + 1) * N + c + 1, (r + 1) * N + c);
      const n = R * N, sw = new Float32Array(n * 4);
      for (let v = 0; v < n; v++) sw[v * 4] = 1;
      return { pos, si: new Uint16Array(n * 4), sw, idx, grids: [0, R, N], whole };
    };
    const area = (m: ThinMesh, idx: ArrayLike<number>) => {
      let sum = 0;
      const A = new Vector3(), B = new Vector3(), D = new Vector3();
      for (let t = 0; t < idx.length; t += 3) sum += B.fromArray(m.pos as number[], idx[t + 1] * 3).sub(A.fromArray(m.pos as number[], idx[t] * 3)).cross(D.fromArray(m.pos as number[], idx[t + 2] * 3).sub(A)).length() / 2;
      return sum;
    };
    const gone = pod(false), stays = pod(true);
    expect(area(gone, thin([gone], 1, 0.1).idx[0]), 'a button is thinned away').toBeLessThan(1e-9);
    expect(area(stays, thin([stays], 1, 0.1).idx[0]), 'a hand is not').toBeGreaterThan(1e-4);

    // a ring a strap hangs by: a tube whose last row lies on its first. Three sides of it are a ring still; two are a bar, there and back
    const hoop = (budget: number) => {
      const pos: number[] = [], idx: number[] = [], R = 9, N = 5;
      for (let r = 0; r < R; r++) for (let c = 0; c < N; c++) {
        const a = ((r % (R - 1)) / (R - 1)) * Math.PI * 2, b = ((c % (N - 1)) / (N - 1)) * Math.PI * 2, d = 0.008 + 0.0022 * Math.cos(b);
        pos.push(Math.cos(a) * d, Math.sin(a) * d, 0.0022 * Math.sin(b));
      }
      for (let r = 0; r + 1 < R; r++) for (let c = 0; c + 1 < N; c++) idx.push(r * N + c, r * N + c + 1, (r + 1) * N + c + 1, r * N + c, (r + 1) * N + c + 1, (r + 1) * N + c);
      const n = R * N, sw = new Float32Array(n * 4);
      for (let v = 0; v < n; v++) sw[v * 4] = 1;
      const t = thin([{ pos, si: new Uint16Array(n * 4), sw, idx, grids: [0, R, N] }], budget, 0.1);
      return [t.triangles, new Set([...t.idx[0]].map((v) => Math.floor(v / N) % (R - 1))).size];
    };
    expect(hoop(20), 'a ring of three sides').toEqual([18, 3]);
    expect(hoop(12), 'or none of it').toEqual([0, 0]);
  });

  it('keeps a thinned layer clear of the one under it, and takes it down with a layer that goes down', () => {
    // two strips over a bump, 2 mm apart; the upper one thinned to its two ends is a chord through the bump
    const xs = [0, 0.05, 0.1, 0.15, 0.2], bump = [0, 0.006, 0.008, 0.006, 0];
    const strip = (id: number, up: number, cols: number[]): CoverMesh => {
      const pos: number[] = [], nor: number[] = [], idx: number[] = [];
      for (const y of [0, 0.1]) xs.forEach((x, c) => (pos.push(x, y, bump[c] + up), nor.push(0, 0, 1)));
      for (let k = 0; k + 1 < cols.length; k++) idx.push(cols[k], cols[k + 1], cols[k + 1] + 5, cols[k], cols[k + 1] + 5, cols[k] + 5);
      return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx, piece: new Int32Array(10).fill(id), solid: true };
    };
    const all = [0, 1, 2, 3, 4];
    const whole = [strip(1, 0, all), strip(2, 0.002, all)];
    const full = new Field(whole, 0.0225);
    const { over } = findCovered(full, whole, 0.03, [0.01, 0.035]);
    const thinned = [whole[0], strip(2, 0.002, [0, 4])];
    const gap = 0.002;
    const lift = settle(thinned, full, over, 0.0225, gap, 0.012);
    expect([...lift[0]], 'the lower layer stays').toEqual(new Array(10).fill(0));
    // the chord's middle is over the top of the bump, with room to spare
    const middle = (l: Float32Array) => 0.002 + (l[0] + l[4]) / 2;
    expect(middle(lift[1])).toBeGreaterThan(0.008 + gap - 1e-4);
    expect(middle(lift[1])).toBeLessThan(0.008 + gap + 0.004);
    // the lower layer goes down 4 mm and the upper wants to go down a centimetre: it follows, and no further than there is room
    const sunk = [new Float32Array(10).fill(0.004), new Float32Array(10).fill(0.01)];
    const down = settle(thinned, full, over, 0.0225, gap, 0.012, sunk);
    expect(down[0][2]).toBeCloseTo(-0.004, 6);
    expect(middle(down[1])).toBeGreaterThan(0.004 + gap - 1e-4);
    expect(middle(down[1])).toBeLessThan(middle(lift[1]) - 0.003);
  });
});

/** Everything a character shows, as one number: every mesh with its vertices, colours, weights, material and, baked, its textures. */
function print(f: Flexoid): string {
  const h = createHash('sha1');
  const meshes: SkinnedMesh[] = [];
  f.object.traverse((o) => void (o instanceof SkinnedMesh && meshes.push(o)));
  const bytes = (a: ArrayLike<number>) => new Uint8Array((a as Uint8Array).buffer, (a as Uint8Array).byteOffset, (a as Uint8Array).byteLength);
  for (const m of meshes.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    h.update(m.name);
    for (const [name, attr] of Object.entries(m.geometry.attributes).sort()) h.update(name).update(bytes(attr.array));
    h.update(bytes(m.geometry.index!.array));
    const mat = m.material as MeshStandardMaterial;
    h.update([mat.color.getHexString(), mat.roughness, mat.metalness, mat.opacity, mat.emissive.getHexString(), mat.emissiveIntensity].join());
    for (const t of [mat.map, mat.roughnessMap, mat.emissiveMap]) h.update(t ? (m.name.startsWith('game_') ? bytes((t as DataTexture).image.data!) : t.name) : '-');
  }
  return h.digest('hex');
}

describe('live changes', () => {
  it('changes step by step into the character a fresh build of the same configuration gives', () => {
    const f = new Flexoid({ ...PRESETS.Salvager, detail: 0.5 });
    f.play('Walk');
    const r = rng(11);
    const pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
    // what pieces ask each other about: a hat over hair, a hood, a mask over the whole head, thick sleeves, skirts, bare limbs
    const steps: [string, () => unknown][] = [
      ['a hat', () => f.setPart('hat', 'wizard')],
      ['a mask over the head', () => f.setPart('mask', 'balaclava')],
      ['no hat', () => f.setPart('hat', null)],
      ['a hooded cloak', () => f.setPart('cape', 'hooded')],
      ['a thick coat', () => f.setPart('top', 'parka')],
      ['no mask', () => f.setPart('mask', null)],
      ['a skirt', () => f.setPart('bottom', 'skirt')],
      ['torn', () => f.setCondition('torn')],
      ['boots kept whole', () => f.setCondition('pristine', 'boots')],
      ['bare arms', () => f.setPart('top', 'tank')],
      ['a colour of a part', () => f.setPartColor('top', 'main', '#204060')],
      ['skin', () => f.setColor('skin', '#8a5a3c')],
      ['a face', () => f.setFace({ mouth: 'open', brows: 'angry' })],
      ['a body', () => f.setBody({ height: 1.62, shoulders: 1.12, belly: 1.2 })],
      ['less detail', () => f.setDetail(0.4)],
      ['another character', () => f.setConfig({ ...PRESETS.Knight, detail: 0.5 })],
      ['worn', () => f.setCondition('worn')],
    ];
    for (let i = 0; i < 14; i++) {
      const slot = pick(SLOTS), other = randomConfig(Math.floor(r() * 1e6)).parts?.[slot] ?? null;
      steps.push(r() < 0.75 ? [`${slot} of a random character`, () => f.setPart(slot, r() < 0.2 ? null : other)] : [`${slot} ragged`, () => f.setCondition(pick(CONDITIONS), slot)]);
    }
    for (const [what, change] of steps) {
      change();
      const fresh = new Flexoid(f.toJSON());
      expect(print(f), what).toBe(print(fresh));
      fresh.dispose();
    }
    check(f, 'changed step by step');
  });

  it('keeps what hangs over a skirt and what lies on a bust true to the parts it follows', () => {
    const f = new Flexoid({ frame: 'feminine', build: 'average', detail: 0.5, parts: { top: 'shirt', bottom: 'jeans', harness: 'apron', boots: 'sneakers', hair: 'bob', neck: 'scarf' } });
    const owners = [...SLOTS, 'body'] as (SlotId | 'body')[];
    const steps: [string, () => unknown, string[]][] = [
      // an apron is cut to the skirt it hangs over
      ['a long skirt under the apron', () => f.setPart('bottom', 'longskirt'), ['harness']],
      ['a dress', () => f.setPart('top', 'dress'), ['harness', 'neck']],
      ['trousers again', () => f.setPart('bottom', 'jeans'), ['harness']],
      // how cloth lies over the bust is the top's doing: what is drawn on the chest follows, what is not stays
      ['a plate cuirass', () => f.setPart('top', 'plate'), ['harness', 'neck']],
      ['a fitted top', () => f.setPart('top', 'tank'), ['harness', 'neck']],
      ['no top', () => f.setPart('top', null), ['harness', 'neck']],
      ['a jacket', () => f.setPart('top', 'jacket'), ['harness', 'neck']],
    ];
    for (const [what, change, follows] of steps) {
      const before = new Map(owners.map((o) => [o, f.getMeshes(o).map((m) => m.geometry)]));
      change();
      const fresh = new Flexoid(f.toJSON());
      expect(print(f), what).toBe(print(fresh));
      fresh.dispose();
      const redrawn = owners.filter((o) => {
        const was = before.get(o)!, now = f.getMeshes(o).map((m) => m.geometry);
        return now.length !== was.length || now.some((g, i) => g !== was[i]);
      });
      for (const o of follows) expect(redrawn, `${what}: ${o} follows`).toContain(o);
      for (const o of ['hair', 'boots']) expect(redrawn, `${what}: ${o} stays`).not.toContain(o);
    }
    check(f, 'changed step by step, with a bust');
    f.dispose();
  });

  it('draws again only what a change touches', () => {
    const f = new Flexoid({ ...PRESETS.Salvager, detail: 0.6 });
    const owners = [...SLOTS, 'body'] as (SlotId | 'body')[];
    const redrawn = (change: () => unknown): string[] => {
      const before = new Map(owners.map((o) => [o, f.getMeshes(o).map((m) => m.geometry)]));
      change();
      return owners.filter((o) => {
        const was = before.get(o)!, now = f.getMeshes(o).map((m) => m.geometry);
        return now.length !== was.length || now.some((g, i) => g !== was[i]);
      });
    };
    // the visor and the hair sit under a hat and asked about it; nothing else did
    expect(redrawn(() => f.setPart('hat', 'wizard'))).toEqual(['hair', 'hat', 'mask']);
    expect(redrawn(() => f.setPart('hat', 'wizard'))).toEqual([]);
    expect(redrawn(() => f.setPartColor('top', 'main', '#112233'))).toEqual([]);
    expect(redrawn(() => f.setColor('skin', '#aa7755'))).toEqual([]);
    expect(redrawn(() => f.setCondition('torn', 'boots'))).toEqual(['boots']);
    // gloves cover other skin, and what is strapped to the arm sits over them
    expect(redrawn(() => f.setPart('gloves', 'long'))).toEqual(['gloves', 'arms', 'body']);
    // a thick coat moves everything strapped over it, and nothing under or beside it
    const coat = redrawn(() => f.setPart('top', 'parka'));
    expect(coat).toEqual(expect.arrayContaining(['top', 'back', 'belt', 'harness', 'body']));
    for (const o of ['hair', 'hat', 'bottom', 'boots']) expect(coat, o).not.toContain(o);
    // the skeleton changed: everything
    expect(redrawn(() => f.setBody({ height: 1.9 }))).toEqual(owners.filter((o) => f.getMeshes(o).length));
    // shadows between the pieces are laid again over the ones that stayed: with the hat gone, the hair under it is lit
    const hair = f.getMeshes('hair')[0].geometry.getAttribute('color'), sum = (a: ArrayLike<number>) => Array.from(a).reduce((n, v) => n + v, 0);
    f.setPart('mask', null);
    const shaded = sum(hair.array);
    f.setPart('hat', null);
    expect(sum(f.getMeshes('hair')[0].geometry.getAttribute('color').array)).toBeGreaterThan(shaded);
  });

  it('leaves the skeleton and the clip playing alone when clothes change', () => {
    const f = new Flexoid({ ...PRESETS.Outlaw, detail: 0.5 });
    const action = f.play('Walk');
    f.update(0.4);
    const rig = f.rig;
    f.setPart('top', 'doublet').setCondition('torn').setPart('hat', 'wizard');
    expect(f.rig).toBe(rig);
    expect(f.mixer.existingAction(f.getClip('Walk'))).toBe(action);
    expect(action.isRunning()).toBe(true);
    expect(action.time).toBeCloseTo(0.4, 5);
    // a body of other proportions has another skeleton: the clip is baked again and goes on from where it was
    f.setBody({ height: 1.9 });
    const now = f.mixer.existingAction(f.getClip('Walk'))!;
    expect(f.rig).not.toBe(rig);
    expect(now).not.toBe(action);
    expect(now.isRunning()).toBe(true);
    expect(now.time).toBeCloseTo(0.4, 5);
  });

  it('lets go of the textures of a game build when it changes', () => {
    const f = new Flexoid(PRESETS.Astronaut, { game: { lod: 0 } });
    const mat = (f.object.getObjectByName('game_opaque') as SkinnedMesh).material as MeshStandardMaterial;
    const gone: string[] = [];
    for (const t of [mat.map!, mat.roughnessMap!, mat.emissiveMap!]) t.addEventListener('dispose', () => gone.push(t.name));
    f.setPart('hat', 'wizard');
    expect(gone.sort()).toEqual(['flexoid_atlas', 'flexoid_glow', 'flexoid_made']);
    expect((f.object.getObjectByName('game_opaque') as SkinnedMesh).material).not.toBe(mat);
  });
});

describe('worker', () => {
  it('has a game build made elsewhere and shows the same character', async () => {
    const worker = localWorker();
    for (const lod of [0, 1] as const) {
      const f = new Flexoid(PRESETS.Outlaw, { game: { lod }, worker });
      // the skeleton and the clips are there at once, the meshes are on their way
      expect(f.stats().meshes).toBe(0);
      f.play('Walk');
      expect(f.rig.params.height).toBe(f.getBody().height);
      expect(await f.ready).toBe(f);
      const direct = new Flexoid(PRESETS.Outlaw, { game: { lod } });
      expect(f.stats()).toEqual(direct.stats());
      expect(print(f), `level ${lod}`).toBe(print(direct));
      check(f, `Outlaw, level ${lod}, from a worker`);
      f.dispose();
    }
    expect(() => new Flexoid({}, { worker })).toThrow(/game/);
  });

  it('hands a build over as plain arrays, none of them kept', () => {
    const data = Flexoid.gameData(PRESETS.Astronaut, { lod: 0 });
    const buffers = gameBuffers(data);
    expect(new Set(buffers).size).toBe(buffers.length);
    const moved = structuredClone(data, { transfer: buffers });
    expect(data.atlas.length + data.opaque.position.length + data.made!.length).toBe(0);
    const built = gameMeshes(moved);
    expect(built.opaque.geometry.index!.count / 3 + (built.glass?.geometry.index!.count ?? 0) / 3).toBe(moved.stats.triangles);
    expect((built.opaque.material.map as DataTexture).image.data).toBe(moved.atlas);
    // and the next build is whole again
    expect(Flexoid.gameData(PRESETS.Astronaut, { lod: 0 }).atlas.length).toBe(2048 * 2048 * 4);
  });

  it('keeps the character whole while a build is on its way, and builds once for changes made together', async () => {
    const inner = localWorker();
    let posts = 0;
    const worker: BuildWorker = { ...inner, postMessage: (m) => (posts++, inner.postMessage(m)) };
    const f = new Flexoid(PRESETS.Farmhand, { game: true, worker });
    await f.ready;
    expect(posts).toBe(1);
    const mesh = f.object.getObjectByName('game_opaque') as SkinnedMesh, geometry = mesh.geometry, rig = f.rig;
    f.play('Run');
    f.update(0.25);
    f.setPart('hat', 'wizard').setBody({ height: 1.95 }).setPartColor('top', 'main', '#203040');
    // the configuration is the new one at once; what is shown is still the old one, with its skeleton
    expect(f.getPart('hat')?.id).toBe('wizard');
    expect(f.getBody().height).toBe(1.95);
    expect(mesh.geometry).toBe(geometry);
    expect(f.rig).toBe(rig);
    const settled = f.ready;
    await Promise.resolve();
    expect(posts).toBe(2);
    // a change while that build is being made: one more build after it, however many changes
    f.setPart('boots', 'tall').setPart('gloves', null);
    expect(posts).toBe(2);
    await settled;
    expect(posts).toBe(3);
    expect(mesh.geometry).not.toBe(geometry);
    expect(f.rig.params.height).toBe(1.95);
    const run = f.mixer.existingAction(f.getClip('Run'))!;
    expect(run.isRunning()).toBe(true);
    expect(run.time).toBeCloseTo(0.25, 5);
    const direct = new Flexoid(f.toJSON(), { game: true });
    expect(print(f)).toBe(print(direct));
    await f.ready;
    expect(posts).toBe(3);
  });

  it('has the moving face made elsewhere too, once the expression is asked for', async () => {
    const f = new Flexoid(PRESETS.Adventurer, { game: true, worker: localWorker() });
    await f.ready;
    const mesh = () => f.getMeshes('game' as any)[0];
    expect(mesh().morphTargetDictionary).toBeUndefined();
    const face = f.expression;
    face.blinking = false;
    face.mouth = 1;
    face.update(0);
    // nothing to move yet: the build with the shapes is on its way
    expect(mesh().morphTargetDictionary).toBeUndefined();
    await f.ready;
    expect(mesh().morphTargetDictionary).toEqual({ mouthOpen: 0, blink: 1 });
    expect(mesh().morphTargetInfluences, 'what was set shows when the build arrives').toEqual([1, 0]);
    // and it holds through the next change
    await f.setPart('hat', 'wizard').ready;
    expect(mesh().morphTargetInfluences).toEqual([1, 0]);
    f.dispose();
  });

  it('says so when a build fails, takes the next one, and drops one that comes back to nobody', async () => {
    const small = new Flexoid(PRESETS.Reaver, { game: { lod: 0, atlas: 256 }, worker: localWorker() });
    await expect(small.ready).rejects.toThrow(/too small/);
    expect(small.stats().meshes).toBe(0);

    const inner = localWorker(), listeners = new Set<(e: { data: any }) => void>();
    let fail = true;
    const flaky: BuildWorker = {
      addEventListener: (t, l) => (listeners.add(l), inner.addEventListener(t, l)),
      removeEventListener: (t, l) => (listeners.delete(l), inner.removeEventListener(t, l)),
      postMessage(m: any) {
        if (!fail) return inner.postMessage(m);
        fail = false;
        setTimeout(() => listeners.forEach((l) => l({ data: { flexoid: 'built', id: m.id, error: 'out of luck' } })), 0);
      },
    };
    const f = new Flexoid(PRESETS.Knight, { game: { lod: 2 }, worker: flaky });
    await expect(f.ready).rejects.toThrow(/out of luck/);
    await f.setPart('hat', null).ready;
    expect(f.stats().meshes).toBe(1);

    // disposed while its build is being made: the answer is for nobody
    const gone = new Flexoid(PRESETS.Knight, { game: { lod: 2 }, worker: flaky });
    await Promise.resolve();
    gone.dispose();
    await gone.ready;
    await f.setPart('hat', 'wizard').ready;
    expect(gone.stats().meshes).toBe(0);
    expect(listeners.size).toBe(1);
  });
});

describe('export', () => {
  const read = (glb: ArrayBuffer) => JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));

  it('writes a GLB with one skeleton, skinned meshes and all animations', async () => {
    const f = new Flexoid(PRESETS.Knight);
    f.play('Run', { fade: 0 });
    f.update(0.2);
    const before = f.bones.LeftUpperLeg.quaternion.clone();
    const glb = await exportGLB(f);
    expect(f.bones.LeftUpperLeg.quaternion.equals(before), 'pose restored after export').toBe(true);
    const view = new DataView(glb);
    expect(view.getUint32(0, true)).toBe(0x46546c67); // "glTF"
    const jsonLen = view.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jsonLen)));
    expect(json.animations.length).toBe(Flexoid.animations.length - 1);
    expect(json.skins.length).toBeGreaterThan(0);
    for (const skin of json.skins) expect(skin.joints.length).toBe(BONE_NAMES.length);
    const joints = new Set<number>(json.skins.flatMap((s: { joints: number[] }) => s.joints));
    expect(joints.size, 'all meshes share one set of joints').toBe(BONE_NAMES.length);
    const names = json.nodes.map((n: { name: string }) => n.name);
    for (const bone of ['Hips', 'Head', 'LeftHand', 'RightFoot']) expect(names).toContain(bone);
    expect(json.meshes.length).toBeGreaterThan(5);
  });

  it('writes only the animations asked for', async () => {
    const f = new Flexoid(PRESETS.Adventurer);
    const some = await exportGLB(f, { animations: ['Idle', 'Walk', 'AimRifle'] });
    expect(read(some).animations.map((a: { name: string }) => a.name)).toEqual(['Idle', 'Walk', 'AimRifle']);
    const none = await exportGLB(f, { animations: 'none' });
    expect(read(none).animations ?? []).toEqual([]);
    expect(none.byteLength).toBeLessThan(some.byteLength);
  });

  it('writes a game build as one mesh on a skeleton of 45 bones when it has few', async () => {
    const f = new Flexoid(PRESETS.Woodsman, { game: { bones: 'few' } });
    const json = read(await exportGLB(f, { animations: ['Idle', 'Walk'] }));
    expect(json.meshes.length).toBe(1);
    expect(json.images.length).toBe(1);
    // the body's 22, 12 of the fingers', the cape's 4 and the 7 that carry what a hand moves on the body
    expect(json.skins[0].joints.length).toBe(45);
    expect(json.extensionsRequired ?? []).toEqual([]);
    const names = json.nodes.map((n: { name: string }) => n.name);
    for (const bone of ['Hips', 'LeftMiddleProximal', 'RightThumbIntermediate', 'Cape4', ...HELPER_BONES]) expect(names).toContain(bone);
    for (const bone of ['LeftRingProximal', 'RightLittleDistal', 'LeftIndexDistal']) expect(names).not.toContain(bone);
    // no cape is worn and nothing hangs at the hip: those bones stay for clips to find, their tracks are left out
    const moved = new Set(json.animations.flatMap((a: any) => a.channels.map((c: any) => json.nodes[c.target.node].name)));
    expect(moved.has('LeftUpperLeg') && !moved.has('Cape1') && !moved.has('LeftRingProximal')).toBe(true);
    for (const bone of HELPER_BONES) expect(moved.has(bone), bone).toBe(false);
    // a scabbard hangs on one of them, and the draw lays it level: that track is in the file, the other helpers' are not
    const armed = new Flexoid({ parts: { hip: 'scabbard' } }, { game: { bones: 'few' } });
    const drawn = read(await exportGLB(armed, { animations: ['DrawSword'] }));
    expect(drawn.skins[0].joints.length).toBe(45);
    const turned = new Set(drawn.animations[0].channels.map((c: any) => drawn.nodes[c.target.node].name));
    expect(HELPER_BONES.filter((b) => turned.has(b))).toEqual(['LeftHipGear']);
    armed.dispose();
    // the character still has every bone
    expect(f.skeleton.bones.length).toBe(BONE_NAMES.length);
    expect(f.bones.LeftRingProximal.parent).toBe(f.bones.LeftHand);
    const all = read(await exportGLB(f, { animations: 'none', bones: 'all' }));
    expect(all.skins[0].joints.length).toBe(BONE_NAMES.length);
  });

  it('writes level 0 with its three textures and the surface ids, packed or not', async () => {
    const f = new Flexoid(PRESETS.Salvager, { game: { lod: 0 } });
    for (const how of [{}, { quantize: true }]) {
      const json = read(await exportGLB(f, { animations: 'none', ...how }));
      expect(json.meshes.length).toBe(2);
      expect(json.images.length).toBe(3);
      const node = json.nodes.find((n: any) => n.name === 'game_opaque');
      const prim = json.meshes[node.mesh].primitives[0];
      // a loader hands a custom attribute back in lower case: `InkRenderer` reads it under that name too
      expect(json.accessors[prim.attributes._INKID]).toMatchObject({ componentType: 5121, type: 'SCALAR' });
      const mat = json.materials[prim.material];
      expect(mat.pbrMetallicRoughness.metallicRoughnessTexture).toBeDefined();
      expect(mat.pbrMetallicRoughness.baseColorTexture).toBeDefined();
      expect(mat.emissiveTexture).toBeDefined();
      expect(mat.extensions.KHR_materials_emissive_strength.emissiveStrength).toBeGreaterThan(1);
    }
    // the lower levels carry the ids as well
    const person = new Flexoid(PRESETS.Woodsman, { game: true });
    const with_ = await exportGLB(person, { animations: 'none' });
    const low = read(with_);
    expect(low.meshes[0].primitives[0].attributes._INKID).toBeDefined();
    expect(low.images.length).toBe(1);
    // unless the file is for a renderer that draws its own lines
    const without = await exportGLB(person, { animations: 'none', inkIds: false });
    expect(read(without).meshes[0].primitives[0].attributes._INKID).toBeUndefined();
    expect(without.byteLength).toBeLessThan(with_.byteLength - 10000);
    expect(person.getMeshes('game' as any)[0].geometry.getAttribute(INK_ID), 'the character keeps them').toBeDefined();
  });

  it('merges by material and packs the numbers on request, and leaves the character as it was', async () => {
    const f = new Flexoid({ ...PRESETS.Salvager, detail: 0.5 });
    const plain = await exportGLB(f, { animations: 'none' });
    const merged = read(await exportGLB(f, { animations: 'none', merge: true }));
    expect(read(plain).meshes.length).toBe(f.stats().meshes);
    expect(merged.meshes.length).toBeLessThan(f.stats().meshes / 2);
    // what was the colour of a material is now in the vertices
    // merged meshes are named for their material; one on its own keeps its name, `<slot>_<channel>`
    const multi = merged.nodes.filter((n: any) => n.mesh !== undefined && !n.name.includes('_'));
    expect(multi.length).toBeGreaterThan(3);
    for (const n of multi) {
      const prim = merged.meshes[n.mesh].primitives[0];
      expect(prim.attributes.COLOR_0, `${n.name} carries colours`).toBeDefined();
      expect(merged.materials[prim.material].pbrMetallicRoughness.baseColorFactor, `${n.name} is white under them`).toBeUndefined();
    }
    const count = (j: any) => j.meshes.reduce((n: number, m: any) => n + j.accessors[m.primitives[0].indices].count, 0);
    expect(count(merged), 'every triangle is still there').toBe(count(read(plain)));

    const packed = await exportGLB(f, { animations: 'none', quantize: true });
    const pj = read(packed);
    expect(pj.extensionsRequired).toEqual(['KHR_mesh_quantization']);
    const prim = pj.meshes[0].primitives[0].attributes;
    expect(pj.accessors[prim.POSITION]).toMatchObject({ componentType: 5122, normalized: true });
    expect(pj.accessors[prim.NORMAL]).toMatchObject({ componentType: 5122, normalized: true });
    expect(pj.accessors[prim.WEIGHTS_0]).toMatchObject({ componentType: 5123, normalized: true });
    expect(pj.accessors[prim.JOINTS_0].componentType).toBe(5121);
    // positions are fractions of one box round the figure; the bind matrices hold its size
    for (const k of [0, 1, 2]) expect(Math.abs(pj.accessors[prim.POSITION].max[k])).toBeLessThanOrEqual(32767);
    expect(packed.byteLength).toBeLessThan(plain.byteLength * 0.85);
    // what the ink pass is told about a piece stays with it: head and body one surface, no lines in the face's hollows
    const marks = (j: any) => Object.fromEntries(j.nodes.filter((n: any) => n.mesh !== undefined).map((n: any) => [n.name, [n.extras?.ink, n.extras?.inkValleys]]));
    expect(marks(pj)).toEqual(marks(read(plain)));
    expect(marks(pj).body_head).toEqual(['skin', false]);
    expect(marks(read(await exportGLB(f, { animations: 'none', bones: 'used' }))).body_head, 'on fewer bones too').toEqual(['skin', false]);

    const face = await exportGLB(f, { animations: 'none', faceResolution: 256, faceNormalMap: false });
    expect(read(face).images.length).toBe(read(plain).images.length - 1);
    expect(read(face).materials.some((m: any) => m.normalTexture)).toBe(false);
    expect(face.byteLength).toBeLessThan(plain.byteLength - 500000);
    const small = await exportGLB(f, { animations: 'none', merge: true, quantize: true, faceResolution: 256, faceNormalMap: false });
    expect(small.byteLength).toBeLessThan(plain.byteLength * 0.6);

    // nothing of this stays behind
    const head = f.getMeshes('body').find((m) => m.name === 'body_head')!.material as MeshStandardMaterial;
    expect(head.normalMap && side(head)).toBe(1024);
    expect(f.stats().meshes).toBe(read(plain).meshes.length);
    expect(new Uint8Array(await exportGLB(f, { animations: 'none' }))).toEqual(new Uint8Array(plain));
  });

  it('keeps the moving face, the grip points and what clips say of themselves in a game file', async () => {
    const f = new Flexoid(PRESETS.Farmer, { game: { lod: 2 } });
    for (const quantize of [false, true]) {
      const glb = await exportGLB(f, { animations: ['Idle', 'Chop', 'Sit'], face: true, quantize });
      const json = read(glb);
      const what = quantize ? 'packed' : 'plain';
      // few bones: fingers that carry nothing are gone, the grip points and their tracks are not
      expect(json.skins[0].joints.length, what).toBe(45);
      const names: string[] = json.nodes.map((n: { name: string }) => n.name);
      for (const grip of Object.values(GRIP_NAMES)) expect(names, what).toContain(grip);
      const clip = (name: string) => json.animations.find((a: { name: string }) => a.name === name);
      expect(clip('Chop').channels.some((c: { target: { node: number } }) => names[c.target.node] === GRIP_NAMES.R), `${what}: the axe turns in the hand`).toBe(true);
      expect(clip('Chop').extras.marks).toEqual(CLIP_INFO.Chop.marks);
      expect(clip('Chop').extras.hands).toEqual(CLIP_INFO.Chop.hands);
      expect(clip('Sit').extras.contacts).toEqual(f.contacts('Sit'));
      expect(json.meshes).toHaveLength(1);
      expect(json.meshes[0].extras.targetNames, what).toEqual([...FACE_SHAPES]);
      expect(json.meshes[0].primitives[0].targets).toHaveLength(2);
      // the mouth opens as far in the file as on the character: packed positions are fractions of a box
      // that the bind matrices undo, and the shapes are in the same units
      const floats = (index: number, file = glb, doc = json): Float32Array => {
        const bin = 20 + new DataView(file).getUint32(12, true) + 8;
        const a = doc.accessors[index], size = a.type === 'MAT4' ? 16 : 3;
        expect(a.componentType).toBe(5126);
        const part = (view: number, bytes: number) => file.slice(bin + (doc.bufferViews[view].byteOffset ?? 0) + (a.byteOffset ?? 0), bin + (doc.bufferViews[view].byteOffset ?? 0) + (a.byteOffset ?? 0) + bytes);
        if (!a.sparse) return new Float32Array(part(a.bufferView, a.count * size * 4));
        // a list of what moves: the rest of the mesh is not in the file
        expect(a.bufferView).toBeUndefined();
        const all = new Float32Array(a.count * size);
        const at = new Uint16Array(part(a.sparse.indices.bufferView, a.sparse.count * 2)), by = new Float32Array(part(a.sparse.values.bufferView, a.sparse.count * size * 4));
        expect(a.sparse.indices.componentType).toBe(5123);
        at.forEach((v, k) => {
          if (k) expect(v).toBeGreaterThan(at[k - 1]);
          all.set(by.subarray(k * size, k * size + size), v * size);
        });
        return all;
      };
      expect(json.nodes[json.skins[0].joints[0]].name).toBe('Root');
      const unit = floats(json.skins[0].inverseBindMatrices)[0];
      if (!quantize) expect(unit).toBe(1);
      else expect(unit).toBeGreaterThan(0.5);
      const reach = (a: ArrayLike<number>) => {
        let d = 0;
        for (let v = 0; v < a.length; v += 3) d = Math.max(d, Math.hypot(a[v], a[v + 1], a[v + 2]));
        return d;
      };
      const own = f.getMeshes('game' as any)[0].geometry.morphAttributes.position!;
      // written as lists of what moves, they are the same shapes as written out in full, at a fraction of the size
      const whole = await exportGLB(f, { animations: ['Idle', 'Chop', 'Sit'], face: true, quantize, sparse: false });
      const full = read(whole);
      json.meshes[0].primitives[0].targets.forEach((t: { POSITION: number }, k: number) => {
        expect(reach(floats(t.POSITION)) * unit, `${what}: ${own[k].name}`).toBeCloseTo(reach(own[k].array), 5);
        expect(json.accessors[t.POSITION].sparse.count, `${what}: ${own[k].name}`).toBeLessThan(json.accessors[t.POSITION].count / 8);
        expect(full.accessors[full.meshes[0].primitives[0].targets[k].POSITION].sparse).toBeUndefined();
        expect(floats(t.POSITION)).toEqual(floats(full.meshes[0].primitives[0].targets[k].POSITION, whole, full));
      });
      expect(whole.byteLength - glb.byteLength, what).toBeGreaterThan(own[0].count * 20);
      expect(json.buffers[0].byteLength).toBe(new DataView(glb).getUint32(20 + new DataView(glb).getUint32(12, true), true));
      expect(new DataView(glb).getUint32(8, true)).toBe(glb.byteLength);
      // nothing else in the file has moved: the positions and a texture read the same
      const at = (file: ArrayBuffer, doc: any, view: number) => new Uint8Array(file, 28 + new DataView(file).getUint32(12, true) + (doc.bufferViews[view].byteOffset ?? 0), doc.bufferViews[view].byteLength);
      const same = (a: number, b: number) => expect(Buffer.from(at(glb, json, a)).equals(Buffer.from(at(whole, full, b))), what).toBe(true);
      same(json.accessors[json.meshes[0].primitives[0].attributes.POSITION].bufferView, full.accessors[full.meshes[0].primitives[0].attributes.POSITION].bufferView);
      same(json.images[0].bufferView, full.images[0].bufferView);
      same(json.accessors[json.animations[0].samplers[0].output].bufferView, full.accessors[full.animations[0].samplers[0].output].bufferView);
    }
    f.dispose();
    // the full build, merged by material: the head's shapes go into whatever mesh it becomes part of
    const full = new Flexoid(PRESETS.Farmer);
    const merged = read(await exportGLB(full, { animations: 'none', face: true, merge: true, quantize: true }));
    const shaped = merged.meshes.filter((m: { extras?: { targetNames?: string[] } }) => m.extras?.targetNames);
    expect(shaped.length).toBeGreaterThan(0);
    expect(shaped.some((m: { extras: { targetNames: string[] } }) => m.extras.targetNames.includes('blink'))).toBe(true);
    full.dispose();
  });

  it('carries what a clip says of itself over to another body, but for where it sits', () => {
    const a = new Flexoid(PRESETS.Farmer), b = new Flexoid({ ...PRESETS.Farmer, body: { height: 1.6, legLength: 0.9 } });
    const chop = fitClip(a.getClip('Chop'), a.stance, b.stance);
    expect(chop).not.toBe(a.getClip('Chop'));
    expect(chop.userData.marks).toEqual(CLIP_INFO.Chop.marks);
    expect(chop.userData.hands).toEqual(CLIP_INFO.Chop.hands);
    expect(chop.tracks.some((t) => t.name.startsWith(GRIP_NAMES.R + '.'))).toBe(true);
    const sit = fitClip(a.getClip('Sit'), a.stance, b.stance);
    expect(sit.userData.seat).toEqual(CLIP_INFO.Sit.seat);
    expect(sit.userData.contacts, 'measured on the other body').toBeUndefined();
    expect(a.getClip('Sit').userData.contacts, 'the clip it was made from keeps its own').toEqual(a.contacts('Sit'));
    expect(b.contacts('Sit')!.seat[1]).toBeLessThan(a.contacts('Sit')!.seat[1]);
    a.dispose();
    b.dispose();
  });

  it('shares clips between bodies and plants their feet again', async () => {
    const ref = new Flexoid({});
    const clips = read(await exportClips(ref, { animations: ['Idle', 'Walk', 'Sit'] }));
    expect(clips.meshes).toBeUndefined();
    expect(clips.animations.map((a: { name: string }) => a.name)).toEqual(['Idle', 'Walk', 'Sit']);
    // the bones, and the two grip points that tools turn on
    expect(clips.nodes.length).toBe(BONE_NAMES.length + 2);
    const root = clips.nodes.find((n: { name: string }) => n.name === 'Root');
    expect(root.extras.flexoid).toEqual(ref.stance);
    // the skeleton is a matter of the body alone
    expect(new Flexoid(PRESETS.Knight).stance.skeleton).toBe(new Flexoid({ body: PRESETS.Knight.body }).stance.skeleton);
    expect(new Flexoid({ body: { chest: 1.3, belly: 0.8 } }).stance).toEqual(ref.stance);
    expect(new Flexoid({ body: { legLength: 1.1 } }).stance.skeleton).not.toBe(ref.stance.skeleton);
    expect(fitClip(ref.getClip('Walk'), ref.stance, new Flexoid({ body: { chest: 1.3 } }).stance)).toBe(ref.getClip('Walk'));

    // how far the feet of a body are from where its own clip puts them, playing another clip
    const off = (f: Flexoid, clip: AnimationClip, own: AnimationClip) => {
      const bones = ['LeftFoot', 'RightFoot', 'LeftToes', 'RightToes'] as const;
      const at = (c: AnimationClip, t: number) => {
        const mixer = new AnimationMixer(f.object);
        mixer.clipAction(c).play();
        mixer.setTime(t);
        f.object.updateMatrixWorld(true);
        const p = bones.map((b) => f.bones[b].getWorldPosition(new Vector3()));
        mixer.stopAllAction();
        mixer.uncacheRoot(f.object);
        return p;
      };
      let worst = 0;
      for (let k = 0; k < 10; k++) {
        const t = (own.duration * (k + 0.5)) / 10;
        const a = at(own, t), b = at(clip, t);
        a.forEach((p, i) => (worst = Math.max(worst, p.distanceTo(b[i]))));
      }
      return worst;
    };
    const tall = new Flexoid({ body: { height: 2.1, headSize: 0.9 } });
    const odd = new Flexoid({ body: { height: 1.5, legLength: 0.8, feet: 1.4, hips: 1.3, shoulders: 1.3 } });
    for (const name of ['Walk', 'Run', 'Crouch', 'Sit'] as const) {
      const shared = ref.getClip(name);
      expect(off(tall, shared, tall.getClip(name)), `${name} as it is, on a taller body`).toBeGreaterThan(0.05);
      expect(off(tall, fitClip(shared, ref.stance, tall.stance), tall.getClip(name)), `${name} fitted to a taller body`).toBeLessThan(0.002);
      expect(off(odd, fitClip(shared, ref.stance, odd.stance), odd.getClip(name)), `${name} fitted to other proportions`).toBeLessThan(0.005);
    }
    expect(off(odd, ref.getClip('Run'), odd.getClip('Run')), 'Run as it is, on other proportions').toBeGreaterThan(0.05);

    // and through a file, as a game gets them
    const file = await new GLTFLoader().parseAsync(await exportClips(ref, { animations: ['Walk'] }), '');
    const from = file.scene.getObjectByName('Root')!.userData.flexoid;
    expect(from).toEqual(ref.stance);
    expect(off(odd, fitClip(file.animations[0], from, odd.stance), odd.getClip('Walk')), 'Walk from a file, fitted').toBeLessThan(0.005);
  });
});

describe('a hand taken to a point', () => {
  it('puts the grip point there over a clip, keeps the turn of the hand and the side of the elbow, and gives the arm back', () => {
    const f = new Flexoid(PRESETS.Outlaw);
    f.play('Handshake');
    f.update(1);
    f.object.updateMatrixWorld(true);
    const grip = () => f.grips.R.getWorldPosition(new Vector3());
    const local = () => (['RightUpperArm', 'RightLowerArm', 'RightHand'] as const).map((n) => f.getBone(n).quaternion.clone());
    const clip = local(), was = grip(), turn = f.getBone('RightHand').getWorldQuaternion(new Quaternion());
    const elbow = f.getBone('RightLowerArm').getWorldPosition(new Vector3());
    const to = was.clone().add(new Vector3(0.06, 0.1, -0.08));
    expect(reachTo(f, 'R', to)).toBeLessThan(1e-4);
    expect(grip().distanceTo(to)).toBeLessThan(1e-4);
    expect(f.getBone('RightHand').getWorldQuaternion(new Quaternion()).angleTo(turn)).toBeLessThan(1e-4);
    expect(f.getBone('RightLowerArm').getWorldPosition(new Vector3()).distanceTo(elbow), 'the elbow goes along, not round').toBeLessThan(0.12);
    // drawn in close, the elbow folds as an elbow does: about its hinge, and down and back, not up in front of the hand
    const near = was.clone().add(new Vector3(0, 0, -0.3).applyQuaternion(f.object.quaternion));
    expect(reachTo(f, 'R', near)).toBeLessThan(1e-4);
    const fold = f.getBone('RightLowerArm').quaternion;
    expect(Math.hypot(fold.x, fold.z), 'a hinge').toBeLessThan(1e-6);
    expect(Math.abs(fold.y)).toBeGreaterThan(0.3);
    const at = f.getBone('RightLowerArm').getWorldPosition(new Vector3());
    expect(at.z, 'behind the hand').toBeLessThan(f.getBone('RightHand').getWorldPosition(new Vector3()).z);
    expect(at.y, 'under the shoulder').toBeLessThan(f.getBone('RightUpperArm').getWorldPosition(new Vector3()).y - 0.1 * f.rig.K);
    // on a clip that stands still the mixer writes nothing: part of the way stays part of the way, frame after frame
    for (let i = 0; i < 4; i++) {
      f.update(0);
      reachTo(f, 'R', to, 0.5);
      expect(grip().distanceTo(was.clone().lerp(to, 0.5))).toBeLessThan(1e-4);
    }
    // out of reach: a straight arm toward it, and the distance left told
    const far = was.clone().add(new Vector3(0, 0, 3).applyQuaternion(f.object.quaternion));
    expect(reachTo(f, 'R', far)).toBeGreaterThan(2);
    reachEnd(f, 'R');
    // (the same numbers, not the same turn: `angleTo` of a quaternion a hair off unit length with itself is not 0)
    const off = (q: Quaternion, r: Quaternion) => Math.hypot(q.x - r.x, q.y - r.y, q.z - r.z, q.w - r.w);
    local().forEach((q, i) => expect(off(q, clip[i])).toBeLessThan(1e-6));
    // once the clip moves on, the arm is the clip's again: as on a figure that never reached
    reachTo(f, 'R', to);
    f.update(0.2);
    reachEnd(f, 'R');
    const g = new Flexoid(PRESETS.Outlaw);
    g.play('Handshake');
    g.update(1);
    g.update(0.2);
    const plain = (['RightUpperArm', 'RightLowerArm', 'RightHand'] as const).map((n) => g.getBone(n).quaternion);
    local().forEach((q, i) => expect(off(q, plain[i])).toBeLessThan(1e-6));
  });
});

describe('what a clip brings about in someone else', () => {
  it('says for every clip what a second flexoid can do to it, timed to the moments of both', () => {
    const when = (name: ClipName, ...kinds: string[]) => CLIP_INFO[name].marks?.find((m) => kinds.includes(m.kind))?.t;
    for (const name of Flexoid.animations) expect(RESPONSES[name], `${name}: looked at, even if it takes nobody else`).toBeInstanceOf(Array);
    expect(LEADS.length).toBeGreaterThan(30);
    for (const lead of LEADS)
      for (const r of RESPONSES[lead]) {
        const what = `${lead} → ${r.clip}`;
        expect(Flexoid.animations, what).toContain(r.clip);
        expect(r.clip, what).not.toBe('TPose');
        expect(r.apart, what).toBeGreaterThan(0.4);
        expect(Number.isFinite(r.after), what).toBe(true);
        if (r.as !== 'struck') continue;
        // the blow and the blow taken are the same moment
        expect(when(lead, 'strike', 'launch'), `${what}: a blow`).toBeDefined();
        expect(when(r.clip, 'struck'), `${what}: a blow taken`).toBeDefined();
        expect(r.after + when(r.clip, 'struck')!, what).toBeCloseTo(when(lead, 'strike', 'launch')!, 6);
      }
    // every blow of a fight can land, and can come to nothing
    for (const name of Flexoid.animations) {
      if (CLIP_INFO[name].group !== 'Fight' || when(name, 'strike') === undefined) continue;
      expect(RESPONSES[name].some((r) => r.as === 'struck'), `${name}: lands`).toBe(true);
      expect(RESPONSES[name].some((r) => r.as === 'guard' || r.as === 'evade'), `${name}: kept off or got away from`).toBe(true);
    }
    expect(RESPONSES.Punch.filter((r) => r.as === 'struck').map((r) => r.at).sort()).toEqual(['Chest', 'Chest', 'Head', 'Head', 'Hips']);
    // the hand that takes is there when the hand that gives lets go
    expect(RESPONSES.Give.find((r) => r.clip === 'Take')!.after).toBeCloseTo(0.6, 6);
    expect(RESPONSES.Handshake[0]).toMatchObject({ clip: 'Handshake', as: 'join', after: 0 });
    expect(RESPONSES.Idle).toEqual([]);
  });
});

describe('a body with weight', () => {
  it('knows where the weight is, how a thrown body flies and how a stopped limb settles', () => {
    const f = new Flexoid();
    f.object.updateMatrixWorld(true);
    const at = new Vector3();
    const c = massCentre((b) => f.bones[b].getWorldPosition(at).clone());
    // standing in the T-pose: on the midline, over the feet, a little above the hip joints
    expect(Math.abs(c.x)).toBeLessThan(0.005);
    expect(Math.abs(c.z)).toBeLessThan(0.06);
    expect(c.y / f.rig.K).toBeGreaterThan(0.95);
    expect(c.y / f.rig.K).toBeLessThan(1.15);
    // half a second in the air is 31 cm up, whatever the clip would like
    expect(rise(0.5) * LEG).toBeCloseTo((GRAVITY * 0.25) / 8, 6);
    expect(flight(0.25, 0, 0.5, 0, 0)).toBeCloseTo(rise(0.5), 6);
    expect(flight(0, 0, 0.5, 0.1, 0.3)).toBeCloseTo(0.1, 6);
    expect(flight(0.5, 0, 0.5, 0.1, 0.3)).toBeCloseTo(0.3, 6);
    // falling all the way, at 1 g
    const h = 1e-3;
    expect(((flight(0.3 + h, 0, 0.5, 0, 0) + flight(0.3 - h, 0, 0.5, 0, 0) - 2 * flight(0.3, 0, 0.5, 0, 0)) / (h * h)) * LEG).toBeCloseTo(-GRAVITY, 3);
    const stops = (t: number) => FLEXOID.settle(t);
    expect(stops(0)).toBe(0);
    expect(Math.abs(stops(0.1))).toBeGreaterThan(0.3);
    expect(Math.abs(stops(1.5))).toBeLessThan(0.01);
    expect(late((t) => t * 2, 0.1)(0.5)).toBeCloseTo(0.8, 6);
    f.dispose();
  });

  // every clip is held to what a body can do: the list of faults says in words what it could not
  for (const group of CLIP_GROUPS)
    it(`moves as a body with weight can: ${group}`, () => {
      const f = new Flexoid();
      for (const name of Flexoid.animations) if (name !== 'TPose' && CLIP_INFO[name].group === group) expect(weightFaults(f, name), name).toEqual([]);
      f.dispose();
    });

  it('excuses only clips that something else holds up, and says what', () => {
    for (const [name, why] of Object.entries(HELD_UP)) {
      expect(Flexoid.animations, name).toContain(name);
      expect(why.length, name).toBeGreaterThan(3);
    }
    expect(HELD_UP.Idle).toBeUndefined();
    expect(HELD_UP.Run).toBeUndefined();
    // a run is a row of leaps: both feet are off the ground in every step, and it comes down no faster than it may
    const f = new Flexoid();
    const run = clipMotion(f, 'Run');
    expect(run.worst.air).toBeGreaterThan(0.05);
    expect(run.worst.fall).toBeLessThan(LIMITS.fall * GRAVITY);
    expect(clipMotion(f, 'Walk').worst.air).toBe(0);
    f.dispose();
  });
});
