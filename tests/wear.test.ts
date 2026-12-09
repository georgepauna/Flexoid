import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ACESFilmicToneMapping, AgXToneMapping, AnimationClip, AnimationMixer, Box3, BufferGeometry, DataTexture, DirectionalLight, Group, Line, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, NoToneMapping, Object3D, Points, Quaternion, Raycaster, ReinhardToneMapping, Scene, ShaderChunk, ShaderLib, SkinnedMesh, Sprite, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import '../src/node';
import * as FLEXOID from '../src/index';
import { spread } from '../src/game/bake';
import { CoverMesh, Field, findCovered, settle } from '../src/game/hidden';
import { Lie, thin, ThinMesh } from '../src/game/simplify';
import { AGES, Locomotion, mannerOf, bakeClip, clipMotion, flight, GRAVITY, HELD_UP, late, LEG, LIMITS, massCentre, rise, weightFaults, BODY_PARAMS, BodyParams, BONE_NAMES, BUILDS, BuildWorker, CARRY_NAMES, CarryId, carryPoints, catalogueText, CLASHES, CLIP_GROUPS, CLIP_INFO, ClipName, CONDITIONS, configSchema, DEFAULT_BODY, describeCatalogue, EVERYDAY_PRESETS, exportClips, exportGLB, Expression, FACE_OPTIONS, FACE_SHAPES, FEATURES, findClashes, fingerBones, fitClip, Flexoid, FlexoidConfig, FRAMES, gameBuffers, gameMeshes, gameSettings, gestureBones, Gestures, getPart, GRIP_NAMES, HandGrip, heldShader, HELPER_BONES, HUNG, INK_ID, inkRole, inkRoles, isHanded, ITEM, itemHand, LEADS, listParts, localWorker, lowerBody, marksPassed, mirrorCarry, PaintHold, PartDef, personBody, personFace, PRESET_GROUPS, PRESETS, randomConfig, randomFace, randomFeatures, randomPerson, reachEnd, reachTo, RESPONSES, rng, SKIN_TONES, SlotId, SLOTS, THEMES, unAces, upperBody, validateConfig, WALKS, wornParts } from '../src';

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
    it(`every ${slot} builds worn out`, () => {
      const tears = TEARS.includes(slot);
      for (const [i, part] of listParts(slot).entries()) {
        // what tears is built torn on the usual body and ragged on a big or a small one in turn; of what only fades, every third part
        if (!tears && i % 3) continue;
        for (const [condition, bodyName] of tears ? ([['torn', 'default'], ['ragged', i % 2 ? 'largest' : 'chibi']] as const) : ([['torn', 'default']] as const)) {
          const f = new Flexoid({ body: BODIES[bodyName], parts: { [slot]: part.id }, condition });
          check(f, `${condition} ${slot}/${part.id} on ${bodyName}`);
          f.dispose();
        }
      }
    });
  }
});
