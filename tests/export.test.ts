import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ACESFilmicToneMapping, AgXToneMapping, AnimationClip, AnimationMixer, Box3, BufferGeometry, DataTexture, DirectionalLight, Group, Line, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, NoToneMapping, Object3D, Points, Quaternion, Raycaster, ReinhardToneMapping, Scene, ShaderChunk, ShaderLib, SkinnedMesh, Sprite, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import '../src/node';
import * as FLEXOID from '../src/index';
import { spread } from '../src/game/bake';
import { CoverMesh, Field, findCovered, settle } from '../src/game/hidden';
import { Lie, thin, ThinMesh } from '../src/game/simplify';
import { AGES, Locomotion, mannerOf, bakeClip, clipMotion, flight, GRAVITY, HELD_UP, late, LEG, LIMITS, massCentre, rise, weightFaults, BODY_PARAMS, BodyParams, BONE_NAMES, BUILDS, BuildWorker, CARRY_NAMES, CarryId, carryPoints, catalogueText, CLASHES, CLIP_GROUPS, CLIP_INFO, ClipName, CONDITIONS, configSchema, DEFAULT_BODY, describeCatalogue, EVERYDAY_PRESETS, exportClips, exportGLB, Expression, EXPRESSIONS, EYE_SHAPES, FACE_NAMES, FACE_OPTIONS, FACE_SHAPES, FACES, HEAD_SHAPES, faceAt, FEATURES, findClashes, fingerBones, fitClip, Flexoid, FlexoidConfig, FRAMES, gameBuffers, gameMeshes, gameSettings, gestureBones, Gestures, getPart, GRIP_NAMES, HandGrip, heldShader, HELPER_BONES, HUNG, INK_ID, inkRole, inkRoles, isHanded, ITEM, itemHand, LEADS, listParts, localWorker, lowerBody, marksPassed, mirrorCarry, PaintHold, PartDef, personBody, personFace, PRESET_GROUPS, PRESETS, randomConfig, randomFace, randomFeatures, randomPerson, reachEnd, reachTo, RESPONSES, rng, SKIN_TONES, SlotId, SLOTS, THEMES, unAces, upperBody, validateConfig, WALKS, wornParts } from '../src';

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

/** The mesh of a game build that carries the face. */
const faceMesh = (f: Flexoid) => f.getMeshes('game' as any).find((m) => m.name === 'game_face')!;

describe('a face that moves', () => {
  const head = (f: Flexoid) => f.getMeshes('body').find((m) => m.name === 'body_head')!;
  const shape = (m: SkinnedMesh, name: string) => m.geometry.morphAttributes.position![m.morphTargetDictionary![name]].array as Float32Array;
  // life-size millimetres on this head, in the character's own units
  const mm = (f: Flexoid) => (f.rig.dims.hh / 0.235) * f.rig.K * 0.001;
  // The ball an eye is a piece of, and the middle of its opening. (From the head's own numbers: the ball looks a little
  // outward of straight ahead, so the foremost point of its mesh is not its pole, and its middle is nearer the nose than the eye's.)
  const eyeball = (f: Flexoid, side: number) => {
    const g = (f as any).headGrid, K = f.rig.K;
    return { C: (side > 0 ? g.eye.centreL : g.eye.centreR).clone().multiplyScalar(K) as Vector3, x: side * g.eye.xc * g.U * K };
  };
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
  const drop = (m: SkinnedMesh) => (m.morphTargetDictionary && 'mouthOpen' in m.morphTargetDictionary ? -shape(m, 'mouthOpen').reduce((lo, v, i) => (i % 3 === 1 ? Math.min(lo, v) : lo), 0) : 0);

  const SHAPES_OF_HEAD = Object.fromEntries(HEAD_SHAPES.map((n, i) => [n, i]));
  const MOUTH = ['mouthOpen', 'smile', 'frown', 'stretch', 'pucker', 'sneer'];

  it('builds no shapes until they are asked for, then those of the head on the head and of the eyes on the eyes, and keeps them through a rebuild', () => {
    const f = new Flexoid(PRESETS.Farmer, { faceResolution: 64 });
    f.object.traverse((o) => o instanceof SkinnedMesh && expect(o.geometry.morphAttributes.position, o.name).toBeUndefined());
    expect(head(f).morphTargetInfluences).toBeUndefined();
    const before = Array.from(head(f).geometry.getAttribute('position').array);
    const face = f.expression;
    expect(f.expression, 'one face per character').toBe(face);
    expect(head(f).morphTargetDictionary).toEqual(SHAPES_OF_HEAD);
    expect([...HEAD_SHAPES, ...EYE_SHAPES]).toEqual([...FACE_SHAPES]);
    expect(head(f).geometry.morphTargetsRelative).toBe(true);
    expect(Array.from(head(f).geometry.getAttribute('position').array), 'the head itself is as it was').toEqual(before);
    const u = mm(f);
    for (const name of HEAD_SHAPES) {
      const s = shape(head(f), name);
      expect(s.length).toBe(before.length);
      expect(s.every(isFinite), name).toBe(true);
      // each moves the face by millimetres: something to see, and nothing torn away
      let far = 0;
      for (let i = 0; i < s.length; i += 3) far = Math.max(far, Math.hypot(s[i], s[i + 1], s[i + 2]));
      expect(far / u, `${name}: the furthest a point goes, mm`).toBeGreaterThan(1.5);
      expect(far / u, `${name}: the furthest a point goes, mm`).toBeLessThan(22);
    }
    // the eyes turn on their own mesh, and only the iris goes: the white stays where it is
    const eye = f.getMeshes('body').find((m) => m.name === 'body_eye')!;
    expect(Object.keys(eye.morphTargetDictionary!)).toEqual([...EYE_SHAPES]);
    for (const name of EYE_SHAPES) {
      const s = shape(eye, name);
      expect(s.every(isFinite), name).toBe(true);
      let moved = 0;
      for (let i = 0; i < s.length; i += 3) if (s[i] || s[i + 1] || s[i + 2]) moved++;
      expect(moved, `${name}: points of the eye that move`).toBeGreaterThan(20);
      expect(moved / (s.length / 3), `${name}: the share of the eye that moves`).toBeLessThan(0.6);
    }
    face.mouth = 0.5;
    f.setBody({ height: 1.95, headSize: 1.2 });
    f.update(0);
    expect(head(f).morphTargetDictionary).toEqual(SHAPES_OF_HEAD);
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
      // (the line of the mouth, down the middle: lower on a mouth that curves up to its corners)
      const g = (f as any).headGrid, line = g.P[(g.row.lineM * g.cols + g.cols / 2) * 3 + 1];
      expect(drop(head(f)) / u, `${name}: how far the chin drops, mm`).toBeGreaterThan(14);
      expect(drop(head(f)) / u, `${name}: how far the chin drops, mm`).toBeLessThan(21);
      const lips: [number, number][] = [];
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i), z = pos.getZ(i), dy = open[i * 3 + 1], dz = open[i * 3 + 2];
        expect(open[i * 3], `${name}: nothing goes sideways`).toBe(0);
        expect(dy, `${name}: nothing goes up`).toBeLessThanOrEqual(0);
        // the skull, the nose and everything behind the ears keep still
        if (y > (d.chinY + 0.45 * d.hh) * K || z < d.headZ * K || (Math.abs(pos.getX(i)) < 12 * u && y > (d.chinY + 0.27 * d.hh) * K)) expect(Math.hypot(dy, dz), `${name}: vertex ${i} at ${((y / K - d.chinY) / d.hh).toFixed(2)} of the head`).toBe(0);
        if (Math.abs(pos.getX(i)) < 0.3 * u && z > (d.headZ + 0.05 * d.hh) * K && Math.abs(y / K - line) < 0.03 * d.hh) lips.push([y, dy]);
      }
      // down the middle of the face: lips that touched stand apart
      let gap = 0;
      for (const [ya, da] of lips) for (const [yb, db] of lips) if (ya > yb && ya - yb < 1.2 * u) gap = Math.max(gap, ya + da - (yb + db));
      expect(gap / u, `${name}: between the lips, mm`).toBeGreaterThan(12);
      f.dispose();
    }
  });

  it('shuts the eyes: the lids meet in front of the eyeball, clear it on the way, and move nothing else', () => {
    for (const eyes of FACE_OPTIONS.eyes)
      for (const eyeSize of [0.75, 1, 1.3]) {
        const f = new Flexoid({ face: { eyes }, body: { eyeSize } }, { faceResolution: 64 });
        void f.expression;
        const what = `${eyes} eyes × ${eyeSize}`;
        const u = mm(f);
        // (the ball grows with a big eye)
        const R = (f as any).headGrid.eye.radius * f.rig.K;
        const ball = f.getMeshes('body').find((m) => m.name === 'body_eye')!.geometry.getAttribute('position');
        const pos = head(f).geometry.getAttribute('position');
        const lids = shape(head(f), 'blink');
        expect(lids.every(isFinite), `${what}: finite`).toBe(true);
        // the eyeball that is drawn is a piece of the ball the lids go round: the iris on it, the white a little under it
        // (so an iris that turns, along a straight line, stays in front of the white)
        let on = 0;
        for (let i = 0; i < ball.count; i++) {
          const at = new Vector3().fromBufferAttribute(ball, i), off = (at.distanceTo(eyeball(f, at.x).C) - R) / u;
          expect(off, `${what}: nothing of the eye stands off its ball, mm`).toBeLessThan(0.02);
          expect(off, `${what}: the white lies just under the ball, mm`).toBeGreaterThan(-1.3 * Math.max(1, eyeSize));
          if (Math.abs(off) < 0.02) on++;
        }
        expect(on, `${what}: the iris lies on the ball`).toBeGreaterThan(30);
        for (const side of [1, -1]) {
          const { C, x: xm } = eyeball(f, side);
          for (const [dx, dy] of [[0, 0], [5, 0.5], [-5, -0.5], [0, 2], [0, -1.5]]) {
            const x = xm + dx * eyeSize * u, y = C.y + dy * eyeSize * u;
            const surface = C.z + Math.sqrt(R * R - (x - C.x) ** 2 - (y - C.y) ** 2);
            expect(frontZ(head(f), x, y), `${what}: the open eye shows`).toBeLessThan(surface);
            const lid = frontZ(head(f), x, y, { blink: 1 });
            expect(lid, `${what}: the lid covers it`).toBeGreaterThan(surface);
            // in the middle of the eye the lid lies on the ball; towards the nose the face stands off it anyway
            // (a big eye's lid has further to come round, and stands a little prouder for it)
            if (!dx) expect((lid - surface) / u, `${what}: and lies on it, mm`).toBeLessThan(2.6 + 2.2 * eyeSize);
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
          C.copy(eyeball(f, p.x).C);
          expect(Math.hypot(p.x - C.x, p.y - C.y) / u, `${what}: only round the eye`).toBeLessThan(26 * Math.max(1, eyeSize));
          expect(q.x).toBe(0);
          // the skin of a lid never passes through the eyeball; what starts behind it (the dark of the open eye) may
          if (p.distanceTo(C) < R) continue;
          for (const t of [0.25, 0.5, 0.75, 1]) expect(p.clone().addScaledVector(q, t).distanceTo(C) / u, `${what}: clear of the eyeball at ${t}`).toBeGreaterThan(R / u - 0.02);
        }
        expect(moved, what).toBeGreaterThan(40);
        f.dispose();
      }
  });

  it('keeps the eyes of a game build open at every level, with nothing across them, and shuts them', () => {
    const people: FlexoidConfig[] = [{}, { features: 'heavy', frame: 'masculine' }, { features: 'fine', frame: 'feminine', build: 'slight' }, { features: 'hawk', face: { eyes: 'narrow' } }, { body: { eyeSize: 1.3 } }];
    for (const [n, person] of people.entries()) {
      const config = { ...person, parts: { hair: 'short', top: 'tee', bottom: 'jeans' } };
      const full = new Flexoid(config, { faceResolution: 64 });
      const u = mm(full), R = (full as any).headGrid.eye.radius * full.rig.K, size = full.getBody().eyeSize;
      for (const lod of [1, 2, 3] as const) {
        const f = new Flexoid(config, { game: { lod, face: true }, faceResolution: 64 });
        const mesh = faceMesh(f);
        const what = `person ${n}, level ${lod}`;
        // the head is thinned from the full build's own: its face is painted along its rows
        expect((f as any).headGrid.rows, `${what}: rows of the head`).toBe((full as any).headGrid.rows);
        for (const side of [1, -1]) {
          const { C, x: xm } = eyeball(full, side);
          for (const [dx, dy] of [[0, 0], [5, 0.5], [-5, -0.5], [0, 2], [0, -1.5]]) {
            const x = xm + dx * size * u, y = C.y + dy * size * u;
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
    // a beard goes with the jaw and the lips: it has no eyelids and no brows
    expect(Object.keys(beard.morphTargetDictionary!)).toEqual(MOUTH);
    expect(drop(beard) / full).toBeGreaterThan(0.85);
    expect(drop(beard) / full).toBeLessThan(1.2);
    // the moustache sits on the upper lip, which does not move
    const tache = new Flexoid({ parts: { beard: 'moustache' } }, { faceResolution: 64 });
    void tache.expression;
    expect(drop(tache.getMeshes('beard')[0]) / full).toBeLessThan(0.25);
    // but it goes up with a lip that curls
    const curl = shape(tache.getMeshes('beard')[0], 'sneer');
    expect(Math.max(...curl.filter((_, i) => i % 3 === 1)) / mm(tache), 'a moustache on a sneer, mm up').toBeGreaterThan(1.5);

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
    expect(Object.keys(bearded.getMeshes('beard')[0].morphTargetDictionary!)).toEqual(MOUTH);
    // steel does not smile: a helmet's cheek plates stay as they are when the cheeks under them move
    const knight = new Flexoid(PRESETS.Knight, { faceResolution: 64 });
    void knight.expression;
    for (const m of knight.getMeshes('hat')) if ((m.material as MeshStandardMaterial).userData.kind === 'metal') expect(Object.keys(m.morphTargetDictionary ?? {}).filter((n) => n !== 'mouthOpen'), m.name).toEqual([]);
  });

  it('talks and blinks by itself, and does as it is told', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    void f.expression;
    // (the jaw and the lids are the first two shapes of the head)
    const shown = () => head(f).morphTargetInfluences!.slice(0, 2).map((v) => Math.round(v * 1e6) / 1e6);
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
    // (words open the mouth a good half of what a yawn does)
    expect(Math.max(...mouths)).toBeGreaterThan(0.4);
    expect(Math.max(...mouths)).toBeLessThanOrEqual(0.6);
    expect(mouths.filter((m) => m < 0.03).length / mouths.length, 'rests').toBeGreaterThan(0.15);
    expect(mouths.filter((m) => m > 0.14).length / mouths.length, 'open').toBeGreaterThan(0.2);
    const syllables = mouths.filter((m, i) => i > 0 && i < mouths.length - 1 && m > 0.085 && m >= mouths[i - 1] && m > mouths[i + 1]).length;
    expect(syllables / 20, 'syllables a second').toBeGreaterThan(2);
    expect(syllables / 20, 'syllables a second').toBeLessThan(7);
    expect(Math.max(...mouths.map((m, i) => (i ? Math.abs(m - mouths[i - 1]) : 0))), 'no snapping').toBeLessThan(0.2);
    face.talking = false;
    run(face, 0.35);
    expect(face.shown.mouth).toBeLessThan(0.01);

    // by hand: a voice's loudness, a sleeper's eyes
    face.wandering = false;
    run(face, 0.5);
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
    f.expression.blinking = f.expression.wandering = f.expression.acting = false;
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
    expect(mesh('body_head').extras.targetNames).toEqual([...HEAD_SHAPES]);
    expect(mesh('body_head').weights).toEqual(HEAD_SHAPES.map(() => 0));
    expect(mesh('body_head').primitives[0].targets.map((t: object) => Object.keys(t))).toEqual(HEAD_SHAPES.map(() => ['POSITION']));
    expect(mesh('body_eye').extras.targetNames).toEqual([...EYE_SHAPES]);
    expect(mesh('beard_main').extras.targetNames).toEqual(MOUTH);
    expect(mesh('body_skin').primitives[0].targets, 'only the face has shapes').toBeUndefined();
    // a clip does not drive the shapes: it says what face it asks for, and `Expression.act` wears it
    for (const a of json.animations) for (const ch of a.channels) expect(ch.target.path, 'no clip drives the face').not.toBe('weights');
    expect(json.animations[0].extras.face).toEqual(CLIP_INFO.Talk.face);

    // a face in mid-word is written shut, and is still in mid-word afterwards
    f.expression.blinking = f.expression.wandering = f.expression.acting = false;
    f.expression.mouth = 0.8;
    f.update(0);
    expect(read(await exportGLB(f, { animations: 'none' })).meshes.find((m: { extras?: { targetNames?: string[] } }) => m.extras?.targetNames?.length === HEAD_SHAPES.length).weights).toEqual(HEAD_SHAPES.map(() => 0));
    expect(head(f).morphTargetInfluences).toEqual([0.8, ...HEAD_SHAPES.slice(1).map(() => 0)]);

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
    expect(part.morphTargetInfluences.slice(0, 2)).toEqual([0.6, 0.3]);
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

  it('writes a game build as one mesh on a skeleton of 47 bones when it has few', async () => {
    const f = new Flexoid(PRESETS.Woodsman, { game: { bones: 'few' } });
    const json = read(await exportGLB(f, { animations: ['Idle', 'Walk'] }));
    expect(json.meshes.length).toBe(1);
    expect(json.images.length).toBe(1);
    // the body's 22, 12 of the fingers', the cape's 4, the 7 that carry what a hand moves on the body and the 2 a long hem hangs on
    expect(json.skins[0].joints.length).toBe(47);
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
    expect(drawn.skins[0].joints.length).toBe(47);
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
      expect(json.skins[0].joints.length, what).toBe(47);
      const names: string[] = json.nodes.map((n: { name: string }) => n.name);
      for (const grip of Object.values(GRIP_NAMES)) expect(names, what).toContain(grip);
      const clip = (name: string) => json.animations.find((a: { name: string }) => a.name === name);
      expect(clip('Chop').channels.some((c: { target: { node: number } }) => names[c.target.node] === GRIP_NAMES.R), `${what}: the axe turns in the hand`).toBe(true);
      expect(clip('Chop').extras.marks).toEqual(CLIP_INFO.Chop.marks);
      expect(clip('Chop').extras.hands).toEqual(CLIP_INFO.Chop.hands);
      expect(clip('Sit').extras.contacts).toEqual(f.contacts('Sit'));
      // the figure, and the face in a mesh of its own: the shapes are paid for by its vertices alone
      expect(json.meshes).toHaveLength(2);
      const faced = json.meshes[json.nodes.find((n: { name: string }) => n.name === 'game_face').mesh];
      expect(json.meshes[json.nodes.find((n: { name: string }) => n.name === 'game_opaque').mesh].primitives[0].targets, what).toBeUndefined();
      expect(faced.extras.targetNames, what).toEqual([...FACE_SHAPES]);
      expect(faced.primitives[0].targets).toHaveLength(FACE_SHAPES.length);
      expect(json.accessors[faced.primitives[0].attributes.POSITION].count, `${what}: vertices of the face`).toBeLessThan(json.accessors[json.meshes[json.nodes.find((n: { name: string }) => n.name === 'game_opaque').mesh].primitives[0].attributes.POSITION].count / 3);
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
      const own = faceMesh(f).geometry.morphAttributes.position!;
      // written as lists of what moves, they are the same shapes as written out in full, at a fraction of the size
      const whole = await exportGLB(f, { animations: ['Idle', 'Chop', 'Sit'], face: true, quantize, sparse: false });
      const full = read(whole);
      const facedFull = full.meshes[full.nodes.find((n: { name: string }) => n.name === 'game_face').mesh];
      faced.primitives[0].targets.forEach((t: { POSITION: number }, k: number) => {
        expect(reach(floats(t.POSITION)) * unit, `${what}: ${own[k].name}`).toBeCloseTo(reach(own[k].array), 5);
        expect(json.accessors[t.POSITION].sparse.count, `${what}: ${own[k].name}`).toBeLessThan(json.accessors[t.POSITION].count * 0.6);
        expect(full.accessors[facedFull.primitives[0].targets[k].POSITION].sparse).toBeUndefined();
        expect(floats(t.POSITION)).toEqual(floats(facedFull.primitives[0].targets[k].POSITION, whole, full));
      });
      expect(whole.byteLength - glb.byteLength, what).toBeGreaterThan(own[0].count * 60);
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

  it('takes its clips from another character or a loaded set, fitted, and bakes itself what only it has', async () => {
    const ref = new Flexoid({}), small = { ...PRESETS.Footman, body: { ...PRESETS.Footman.body, height: 1.55, legLength: 0.9 } };
    const own = new Flexoid(small), f = new Flexoid(small);
    let asked: string[] = [];
    f.clipsFrom({ stance: ref.stance, getClip: (name, mirror) => (asked.push(name + (mirror ? '~' : '')), ref.getClip(name as ClipName, mirror)) });
    // the other's clip, fitted to this body: its feet land where its own clip puts them, and it says of itself what the clip does
    const chop = f.getClip('Chop');
    expect(asked).toEqual(['Chop']);
    expect(f.getClip('Chop')).toBe(chop);
    expect(asked).toEqual(['Chop']);
    expect(chop.userData.marks).toEqual(CLIP_INFO.Chop.marks);
    const hips = (c: AnimationClip) => c.tracks.find((t) => t.name === 'Hips.position')!.values;
    expect(hips(chop)[1]).toBeCloseTo(hips(own.getClip('Chop'))[1], 3);
    expect(hips(chop)[1]).not.toBeCloseTo(hips(ref.getClip('Chop'))[1], 2);
    // the back and the arms are the other's: the same turns, track for track
    const spine = (c: AnimationClip) => c.tracks.find((t) => t.name === 'Spine.quaternion')!;
    expect(spine(chop)).toBe(spine(ref.getClip('Chop')));
    // what is made of this body or this outfit alone is baked for it: where it sits, where its sword hangs, the gait that swings the scabbard
    asked = [];
    expect(f.getClip('Sit').userData.contacts).toEqual(own.getClip('Sit').userData.contacts);
    expect(f.getClip('DrawSword').userData.carry).toEqual(own.getClip('DrawSword').userData.carry);
    const gear = (c: AnimationClip) => c.tracks.find((t) => t.name === 'LeftHipGear.quaternion')!.values.length;
    expect(gear(f.getClip('Walk'))).toBe(gear(own.getClip('Walk')));
    expect(gear(f.getClip('Walk'))).toBeGreaterThan(8);
    // and what is done at a thing with its own size: the pot is as high for a small cook as for a tall one, so the arms are not the other's
    expect(spine(f.getClip('Stir'))).not.toBe(spine(ref.getClip('Stir')));
    expect(f.getClip('Stir').userData.world).toEqual(CLIP_INFO.Stir.world);
    expect(asked).toEqual([]);
    // the other way round is asked for so; what the other has not got is baked here
    f.clipsFrom({ stance: ref.stance, getClip: (name, mirror) => (asked.push(name + (mirror ? '~' : '')), null) });
    expect(f.getClip('Wave', true).userData.mirrored).toBe(true);
    expect(asked).toEqual(['Wave~']);
    // what plays goes on through the change, from the new place
    const g = new Flexoid({ body: { height: 1.9 } });
    g.play('Run');
    g.update(0.3);
    const baked = g.getClip('Run');
    g.clipsFrom(ref);
    expect(g.getClip('Run')).not.toBe(baked);
    expect(g.mixer.existingAction(g.getClip('Run'))!.time).toBeCloseTo(0.3, 5);
    expect(g.mixer.existingAction(g.getClip('Run'))!.isRunning()).toBe(true);
    // bodies with the same skeleton have the very same clip, and a character does not borrow from itself
    const twin = new Flexoid({ body: { chest: 1.3 } }).clipsFrom(ref);
    expect(twin.getClip('Walk')).toBe(ref.getClip('Walk'));
    expect(ref.clipsFrom(ref).getClip('Walk')).toBe(twin.getClip('Walk'));
    g.clipsFrom(null);
    expect(hips(g.getClip('Run'))).toEqual(hips(baked));
    // and from a file, as a game has them
    const file = await new GLTFLoader().parseAsync(await exportClips(ref, { animations: ['Walk', 'Talk'] }), '');
    const set = new Map(file.animations.map((c) => [c.name, c]));
    const h = new Flexoid({ body: { height: 1.6, legLength: 0.92 } }).clipsFrom({ stance: file.scene.getObjectByName('Root')!.userData.flexoid, getClip: (name, mirror) => (mirror ? null : set.get(name)) });
    expect(h.getClip('Talk').tracks.find((t) => t.name === 'Spine.quaternion')).toBe(set.get('Talk')!.tracks.find((t) => t.name === 'Spine.quaternion'));
    expect(hips(h.getClip('Walk'))[1]).toBeCloseTo(hips(new Flexoid({ body: { height: 1.6, legLength: 0.92 } }).getClip('Walk'))[1], 3);
    expect(h.getClip('Idle').tracks.length, 'a clip the file has not got').toBe(ref.getClip('Idle').tracks.length);
  });
});
