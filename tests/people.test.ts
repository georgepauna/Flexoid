import { describe, expect, it } from 'vitest';
import { Box3, BufferAttribute, DoubleSide, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, Raycaster, SkinnedMesh, Vector3 } from 'three';
import '../src/node';
import * as FLEXOID from '../src/index';
import { AGES, BODY_PARAMS, BONE_NAMES, buildRig, BUILDS, DEFAULT_BODY, describeCatalogue, EVERYDAY_PRESETS, FACE_OPTIONS, FEATURES, findClashes, Flexoid, FlexoidConfig, FRAMES, getPart, PartDef, personBody, personFace, PRESET_GROUPS, PRESETS, randomConfig, randomFace, randomFeatures, randomPerson, resolveBody, SKIN_TONES, sliderRange, SlotId, SLOTS, THEMES, validateConfig, WALKS } from '../src';
import { check } from './kit';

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
      const f = new Flexoid({ parts: {}, detail: 0.6, ...cfg }, { faceResolution: 64 });
      const { head } = f.rig.tubes;
      const w = ['mouth', 'nose', 'ears', 'brow'].map((m) => (head.surf(head.m(m), 0, p, n), p.x / f.rig.K / f.rig.params.headSize));
      f.dispose();
      return w;
    };
    const even = outline({}), heavy = outline({ features: 'heavy' }), long = outline({ features: 'long' }), heart = outline({ features: 'heart' });
    expect(heavy[0]).toBeGreaterThan(even[0] * 1.12);
    expect(long[0]).toBeLessThan(even[0] * 0.92);
    expect(long[2]).toBeLessThan(even[2] * 0.95);
    // (a heart: wide at the cheekbones, small at the chin)
    expect(heart[2] / heart[0]).toBeGreaterThan((even[2] / even[0]) * 1.03);
    // a child's face is round: full cheeks nearly as wide as the skull over them, where an adult's tapers from the brow
    // down, and then a small chin under them
    const kid = personBody({ age: 'child' });
    expect(kid.cheeks).toBeGreaterThan(1.3);
    expect(kid.chin).toBeLessThan(0.8);
    expect(kid.noseBridge).toBeLessThan(-0.5);
    expect(kid.lips).toBeLessThan(0.85);
    const child = outline({ age: 'child' });
    expect(child[1] / child[3]).toBeGreaterThan(even[1] / even[3] + 0.03);
    expect(child[0] / child[1]).toBeLessThan(even[0] / even[1]);
    // at their defaults the new sliders leave the head as it was, and each of them moves it
    const digest = (cfg: FlexoidConfig): number => {
      const f = new Flexoid({ parts: {}, detail: 0.6, ...cfg }, { faceResolution: 64 });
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
    for (const theme of THEMES) expect(new Set(PRESET_GROUPS.filter((g) => g.theme === theme).flatMap((g) => g.names).map((n) => PRESETS[n].features ?? 'even')).size, theme).toBeGreaterThanOrEqual(6);
  });

  it('gives a body with a bust two rounded forms on the chest, which clothes lie over', () => {
    const she = new Flexoid({ frame: 'feminine', body: { bust: 0.6 } });
    const flat = new Flexoid({ frame: 'feminine', body: { bust: 0 } });
    const dressed = new Flexoid({ frame: 'feminine', body: { bust: 0.6 }, parts: { top: 'tee' } });
    const { bust, tubes, K } = she.rig;
    if (!bust) throw new Error('no bust');
    // a flat chest has none, and there its torso is the rings alone
    expect(flat.rig.bust).toBeNull();
    const chest = new Vector3(0.06, tubes.torso.sOf(tubes.torso.m('chest')), 0.1), was = chest.clone();
    flat.rig.tubes.torso.relief!(chest);
    expect(chest.distanceTo(was)).toBe(0);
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
    // (on the hoodie the same lines take a few more points, to lie on the finer faces of its front)
    expect(ink(h1) - ink(h0)).toBeLessThan(0.3 * (ink(dressed) - ink(flatTee)));
    for (const f of [plated, flatTee, h0, h1]) f.dispose();
    // a fuller bust stands further off the chest and sits lower; the fullest is still two forms, apart on bare skin
    const full = new Flexoid({ frame: 'feminine', body: { bust: 1.5 } });
    expect(full.rig.bust!.depth).toBeGreaterThan(bust.depth * 1.3);
    expect(full.rig.bust!.apexY).toBeLessThan(bust.apexY);
    expect(full.rig.bust!.height(0, full.rig.bust!.apexY, 0)).toBe(0);
    expect(full.getBody().bust).toBe(1.5);
    for (const f of [she, flat, dressed, full]) f.dispose();
  });

  it('gives a full seat two round cheeks that stand out further and higher up, on the skin and under what is worn', () => {
    // what is worn on the hips lies on this: where it is hindmost, and how far that stands out behind the middle of the body at its height
    const seat = (v: number) => {
      const { tubes: { torso }, dims, cheeks } = buildRig({ seat: v }), p = new Vector3();
      let peak = new Vector3(0, 0, 1);
      for (let y = dims.hipY - 0.1; y <= dims.hipY + 0.07; y += 0.004) for (let th = -Math.PI / 2; th <= 0; th += 0.02) if (torso.pos(torso.tOf(y), th, p).z < peak.z) peak = p.clone();
      return { cheeks, up: peak.y - dims.hipY, out: -peak.z, x: Math.abs(peak.x), valley: torso.pos(torso.tOf(peak.y), -Math.PI / 2, p).z - peak.z };
    };
    const flat = seat(0.5), firm = seat(1), half = seat(1.3), full = seat(1.6);
    // up to the middle of the slider it is the trunk's own form: one right across, hindmost in the middle
    expect(flat.cheeks).toBeNull();
    expect(firm.cheeks).toBeNull();
    expect(firm.out).toBeGreaterThan(flat.out + 0.008);
    expect(firm.valley).toBeLessThan(0.002);
    // at the top each cheek is a round of its own, out from the middle with a valley between the two, and fullest higher up
    expect(full.cheeks!.full).toBe(1);
    expect(full.out).toBeGreaterThan(firm.out + 0.025);
    expect(full.up).toBeGreaterThan(firm.up + 0.012);
    expect(full.x).toBeGreaterThan(0.04);
    expect(full.valley).toBeGreaterThan(0.01);
    // and on the way there it is on the way
    expect(half.out).toBeGreaterThan(firm.out + 0.004);
    expect(half.out).toBeLessThan(full.out - 0.01);
    // the skin has the form that what is worn lies on
    const bare = new Flexoid({ body: { seat: 1.6 } }, { faceResolution: 64 });
    const { K, dims } = bare.rig, pos = bare.getMeshes('body').find((m) => m.name === 'body_skin')!.geometry.getAttribute('position');
    let out = 0;
    for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getY(i) / K - dims.hipY - full.up) < 0.03) out = Math.max(out, -pos.getZ(i) / K);
    expect(Math.abs(out - full.out)).toBeLessThan(0.004);
    bare.dispose();
  });

  it('gives every body hips of its own, however many bodies come between', () => {
    // (the last few are kept, `seatRelief`: forty are more than that, so the second time each is worked out again)
    const hips = (i: number) => {
      const { tubes: { torso }, dims } = buildRig({ seat: 0.5 + i * 0.025, legs: 1 + (i % 3) * 0.1 });
      return [-1.2, -0.6, 0, 0.6].flatMap((th) => [-0.06, 0, 0.05].flatMap((y) => torso.pos(torso.tOf(dims.hipY + y), th, new Vector3()).toArray()));
    };
    const all = Array.from({ length: 40 }, (_, i) => hips(i));
    all.forEach((h, i) => expect(hips(i), `body ${i}`).toEqual(h));
    // and straight after itself, from what is kept
    expect(hips(39)).toEqual(all[39]);
    expect(new Set(all.map((h) => h.join())).size).toBe(40);
  });

  it('keeps a body in one piece where its sliders pull apart', () => {
    const at = (body: Partial<typeof DEFAULT_BODY>) => {
      const { tubes: { legL, torso, armL }, dims } = buildRig(body);
      const hipW = torso.ring(torso.m('hips')).r[0], seat = torso.ring(torso.m('hips', -0.045)).r[3], chest = torso.ring(torso.m('chest')).r[0] - dims.shX;
      const top = legL.ring(legL.tOf(0.02)), wide = dims.hipX + top.r[0] - hipW, shelf = seat - top.r[3];
      let gap = 1;
      for (let d = 0; d <= dims.legU; d += 0.005) gap = Math.min(gap, dims.hipX - legL.ring(legL.tOf(d)).r[1]);
      return { wide, shelf, gap, chest, cap: armL.ring(armL.m('shoulder')).r[0] };
    };
    const usual = at({});
    for (const body of [{ legs: 0.7 }, { legs: 1.6 }, { hips: 0.8 }, { hips: 1.4 }, { hips: 1.4, legs: 0.7 }, { hips: 0.8, legs: 1.6 }, { legs: 1.6, legLength: 0.7 }]) {
      const b = at(body), who = JSON.stringify(body);
      // the top of a thigh is as wide as the hips it comes out of, whatever the leg under it: not a stick under a box
      expect(Math.abs(b.wide - usual.wide), who).toBeLessThan(0.002);
      // the seat stands over it by a fold, not a shelf, and a thick thigh does not stand out behind the seat
      expect(b.shelf, who).toBeGreaterThan(0.012);
      expect(b.shelf, who).toBeLessThan(0.04);
      // and the two legs stay clear of each other all the way down to the knee
      expect(b.gap, who).toBeGreaterThan(0.0015);
    }
    // a chest is no wider than the shoulders it hangs from: what a big one has over them goes forward and back
    expect(at({ chest: 1.45, shoulders: 0.75 }).chest).toBeLessThan(0.025);
    // the cap of a thick arm is thicker, but it is of the trunk: not a ball stuck on its side
    const thick = at({ arms: 1.7 });
    expect(thick.cap).toBeGreaterThan(usual.cap + 0.01);
    expect(thick.cap).toBeLessThan(usual.cap * 1.3);
  });

  it('runs the neck into the back of a bald head without a step, in form and in light', () => {
    for (const frame of FRAMES) for (const style of ['inked', 'realistic', 'faceted'] as const) {
      const who = `${frame}, ${style}`, f = new Flexoid({ frame, style, parts: {} });
      f.play('TPose', { fade: 0 }), f.update(0);
      const K = f.rig.K, hs = f.rig.dims.hs * K, top = f.rig.joints.Head.y * K + 0.15 * hs, ray = new Raycaster();
      const all: Mesh[] = [];
      f.object.traverse((o) => { const m = o as Mesh; if (m.isMesh && (m.name === 'body_skin' || m.name === 'body_head')) all.push(Object.assign(new Mesh(m.geometry, new MeshBasicMaterial({ side: DoubleSide })), { name: m.name })); });
      for (const x of [-0.03, 0, 0.03]) {
        // what is seen from behind, from the middle of the skull down to the neck
        const seen: { name: string; z: number; n: Vector3; light: number }[] = [];
        for (let y = top; y > top - 0.25 * hs; y -= 0.002 * K) {
          ray.set(new Vector3(x * hs, y, -1), new Vector3(0, 0, 1));
          const [i] = ray.intersectObjects(all, false);
          const at = (name: string) => { const a = (i.object as Mesh).geometry.getAttribute(name), v = new Vector3(), w = i.barycoord!; return [i.face!.a, i.face!.b, i.face!.c].reduce((s, k, q) => s.addScaledVector(v.fromBufferAttribute(a, k), w.getComponent(q)), new Vector3()); };
          seen.push({ name: i.object.name, z: i.point.z, n: at('normal').normalize(), light: at('color').y });
        }
        const join = seen.findIndex((s) => s.name === 'body_skin');
        expect(join, `${who}: the skull is over the neck`).toBeGreaterThan(20);
        if (style !== 'faceted') expect(seen.slice(join).every((s) => s.name === 'body_skin'), `${who}: one line between them`).toBe(true);
        const [a, b] = [seen[join - 1], seen[join]];
        expect(Math.abs(a.z - b.z) / hs, `${who}: no ledge`).toBeLessThan(style === 'faceted' ? 0.012 : 0.004);
        if (style === 'faceted') continue;
        expect(MathUtils.radToDeg(a.n.angleTo(b.n)), `${who}: it faces the same way`).toBeLessThan(14);
        expect(Math.abs(a.light - b.light), `${who}: and is as light`).toBeLessThan(0.06);
      }
      f.dispose();
    }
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

  // every age, build and frame, though not every one with every other
  const KINDS = AGES.flatMap((age) => BUILDS.flatMap((build) => FRAMES.map((frame) => ({ age, build, frame })))).filter((_, i) => i % 3 === 0);
  it.each([1, 2, 3])('builds every kind of person, dressed, %i of 3', (lot) => {
    const parts = { hair: 'short', top: 'coverall', bottom: 'coverall', boots: 'workboots', harness: 'apron', belt: 'toolbelt', hat: 'flatcap' };
    for (const kind of KINDS.filter((_, i) => i % 3 === lot - 1)) {
      const f = new Flexoid({ ...kind, parts });
      check(f, `${kind.age} ${kind.build} ${kind.frame}`);
      f.dispose();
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
    for (const theme of THEMES) expect(PRESET_GROUPS.filter((g) => g.theme === theme).flatMap((g) => g.everyday).length, theme).toBeGreaterThan(1);
    for (const group of PRESET_GROUPS) {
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

  it.each([1, 2, 3])('round-trips the everyday presets through JSON, %i of 3', (lot) => {
    // a sample of about twelve however long the list gets: tests/presets.test.ts builds every preset, and the list grows with every batch of clothes
    for (const [name, e] of Object.entries(EVERYDAY_PRESETS).filter((_e, i, all) => i % Math.ceil(all.length / 12) === 0).filter((_e, i) => i % 3 === lot - 1)) {
      const a = new Flexoid(e.config);
      const b = new Flexoid(JSON.parse(JSON.stringify(a.toJSON())) as FlexoidConfig);
      expect(b.toJSON(), name).toEqual(a.toJSON());
      expect(b.stats(), name).toEqual(a.stats());
      a.dispose();
      b.dispose();
    }
  });

  it('puts earrings in the ears of some: more women than men, a man more often in one ear, nobody in the waste and nobody under a helm', () => {
    const wear = (frame: 'feminine' | 'masculine', walk: (typeof WALKS)[number] = 'townsfolk', theme: (typeof THEMES)[number] = 'modern') => {
      const got = [];
      for (let seed = 1; seed <= 300; seed++) {
        const cfg = randomPerson(seed, { theme, walk, frame, age: 'adult' }), ears = cfg.parts!.ears;
        if (!ears) continue;
        const sel = typeof ears === 'string' ? { id: ears } : ears;
        expect(getPart('ears', sel.id), `${frame} ${seed}`).toBeTruthy();
        expect(getPart('hat', (typeof cfg.parts!.hat === 'string' ? cfg.parts!.hat : cfg.parts!.hat?.id) ?? '')?.hat?.hidesEars, `${frame} ${seed}`).toBeFalsy();
        expect(validateConfig(cfg, theme).changes, `${frame} ${seed}`).toEqual([]);
        got.push(sel);
      }
      return got;
    };
    const women = wear('feminine'), men = wear('masculine');
    expect(women.length).toBeGreaterThan(70);
    expect(women.length).toBeLessThan(140);
    expect(men.length).toBeGreaterThan(5);
    expect(men.length).toBeLessThan(women.length / 3);
    expect(new Set(women.map((s) => s.id)).size).toBe(3);
    expect(women.filter((s) => s.variant).length / women.length).toBeLessThan(0.2);
    expect(men.filter((s) => s.variant).length / men.length).toBeGreaterThan(0.25);
    expect(women.some((s) => s.colors?.stone) && women.some((s) => !s.colors)).toBe(true);
    expect(wear('feminine', 'gentry', 'historic').length).toBeGreaterThan(women.length);
    expect(wear('feminine', 'townsfolk', 'wasteland')).toEqual([]);
    // and by chance with no walk of life, one in five
    const any = Array.from({ length: 300 }, (_, i) => randomConfig(i + 1, { theme: 'modern' }).parts!.ears).filter(Boolean);
    expect(any.length).toBeGreaterThan(35);
    expect(any.length).toBeLessThan(90);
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

  it.each(THEMES)('builds them: %s, of every third walk of life', (theme) => {
    for (const [k, walk] of WALKS.entries()) {
      const n = THEMES.indexOf(theme) * WALKS.length + k;
      if (n % 3) continue;
      const f = new Flexoid(randomConfig(n + 1, { theme, walk }));
      check(f, `${theme} ${walk}`);
      f.dispose();
    }
  });

  it('keeps to what it is told about them', () => {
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

describe('a caricature', () => {
  it('goes further than a person on request, and back again', () => {
    const body = { noseSize: 2.4, earSize: 2, forearms: 1.8, chest: 9 };
    expect(resolveBody(body)).toMatchObject({ noseSize: 1.75, earSize: 1.6, forearms: 1.25, chest: 1.45 });
    for (const p of BODY_PARAMS) if (p.wide) expect(p.wide[0] <= p.min && p.wide[1] >= p.max, p.key).toBe(true);
    const f = new Flexoid({ caricature: true, body, parts: { hair: 'short', top: 'tee', bottom: 'jeans', glasses: 'round' } }, { faceResolution: 64 });
    check(f, 'caricature');
    expect(f.getBody()).toMatchObject({ noseSize: 2.4, earSize: 2, forearms: 1.8, chest: 1.65 });
    expect(f.toJSON().caricature).toBe(true);
    f.setCaricature(false);
    expect(f.getBody()).toMatchObject({ noseSize: 1.75, earSize: 1.6, forearms: 1.25, chest: 1.45 });
    expect('caricature' in f.toJSON()).toBe(false);
    expect(validateConfig({ caricature: true, body: { earSize: 2.5 }, parts: { bottom: 'jeans' } }).changes).toEqual([]);
    expect(validateConfig({ body: { earSize: 2.5 }, parts: { bottom: 'jeans' } }).config.body).toEqual({ earSize: 1.6 });
  });

  it('keeps every shape of face whole at the ends of its sliders', () => {
    const wide = (k: string, end: 0 | 1) => sliderRange(BODY_PARAMS.find((p) => p.key === k)!, true)[end];
    for (const noseBridge of [-1, 0, 1]) for (const end of [0, 1] as const) {
      const body = Object.fromEntries(['eyeSize', 'noseSize', 'noseWidth', 'jaw', 'chin', 'cheeks', 'lips', 'mouthWidth', 'faceWidth'].map((k) => [k, wide(k, end)]));
      const f = new Flexoid({ caricature: true, body: { ...body, noseBridge }, parts: { hair: 'bald', top: 'tee', bottom: 'jeans' } }, { faceResolution: 64 });
      const head = f.getMeshes('body').find((m) => m.name === 'body_head')!, box = new Box3().setFromBufferAttribute(head.geometry.getAttribute('position') as BufferAttribute), z = f.rig.dims.headZ * f.rig.K;
      // (no nose is longer than half the head is high: a form that came apart shoots metres out of the face)
      expect(box.max.z - z, `${noseBridge} ${end}`).toBeLessThan(0.9 * f.rig.dims.hh * f.rig.K);
      expect(box.max.z - z).toBeGreaterThan(0.3 * f.rig.dims.hh * f.rig.K);
    }
  });
});

describe('a bare hand', () => {
  const mesh = (f: FLEXOID.Flexoid, name: string) => f.getMeshes('body').find((m) => m.name === name);
  const reach = (f: FLEXOID.Flexoid, name: string) => new Box3().setFromBufferAttribute(mesh(f, name)!.geometry.getAttribute('position') as never).max.x;

  it('is one closed skin from the wrist to the fingertips, the same on both sides', () => {
    const f = new FLEXOID.Flexoid({}), g = mesh(f, 'body_skin')!.geometry, pos = g.getAttribute('position'), idx = g.getIndex()!, K = f.rig.K;
    const cut = f.rig.dims.wristX * K + 0.012 * K, counts: number[] = [];
    for (const s of [1, -1]) {
      // welded by place: the triangles wholly past the wrist, and how many of them meet at every edge
      const ids = new Map<string, number>(), at: number[] = [], edges = new Map<string, number>();
      const id = (i: number) => {
        const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => Math.round(v * 1e5)).join(',');
        if (!ids.has(key)) ids.set(key, at.push(s * pos.getX(i)) - 1);
        return ids.get(key)!;
      };
      let tris = 0;
      for (let t = 0; t < idx.count; t += 3) {
        const v = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
        if (!v.every((i) => s * pos.getX(i) > cut)) continue;
        tris++;
        v.forEach((a, k) => ((x, y) => edges.set(x < y ? `${x} ${y}` : `${y} ${x}`, (edges.get(x < y ? `${x} ${y}` : `${y} ${x}`) ?? 0) + 1))(id(a), id(v[(k + 1) % 3])));
      }
      counts.push(tris);
      expect(tris, 'a palm, four fingers and a thumb').toBeGreaterThan(1500);
      // no edge with a third triangle on it; an open one only where this test cut the hand off the arm
      const open = [...edges].filter(([, n]) => n !== 2);
      expect(open.every(([, n]) => n === 1)).toBe(true);
      expect(Math.max(...open.flatMap(([e]) => e.split(' ').map((i) => at[+i]))) - cut).toBeLessThan(0.03 * K);
      expect(open.length).toBeLessThan(80);
    }
    expect(counts[0]).toBe(counts[1]);
    // every finger bone has skin of its own
    const bones = g.getAttribute('skinIndex'), weights = g.getAttribute('skinWeight'), most = new Map<number, number>();
    for (let i = 0; i < bones.count; i++) for (let k = 0; k < 4; k++) most.set(bones.getComponent(i, k), Math.max(most.get(bones.getComponent(i, k)) ?? 0, weights.getComponent(i, k)));
    for (const b of BONE_NAMES.filter((n) => /Thumb|Index|Middle|Ring|Little/.test(n))) expect(most.get(f.skeleton.bones.findIndex((x) => x.name === b)) ?? 0, b).toBeGreaterThan(0.8);
    // a coarser build has the fingers as grids of their own, which a game build can thin, and its nails still
    const coarse = new FLEXOID.Flexoid({ detail: 0.8 });
    expect(mesh(coarse, 'body_skin')!.geometry.getIndex()!.count).toBeLessThan(idx.count);
    expect(mesh(coarse, 'body_nail')!.geometry.getIndex()!.count).toBeGreaterThan(0);
    coarse.dispose();
    f.dispose();
  });

  it('has nails that are as long as asked, painted or of the skin’s own tone, and gone under a glove that covers them', () => {
    const f = new FLEXOID.Flexoid({}), nail = () => mesh(f, 'body_nail')!.material as MeshStandardMaterial;
    expect(f.getColor('nails')).toBe(FLEXOID.bareNails(f.getPalette().skin));
    const bare = nail().color.getHex();
    // cut short they end before the fingertip does; long, well past it
    expect(reach(f, 'body_nail')).toBeLessThan(reach(f, 'body_skin'));
    const long = new FLEXOID.Flexoid({ body: { nails: 1 }, colors: { nails: '#b3122b' } });
    expect(reach(long, 'body_nail') - reach(long, 'body_skin')).toBeGreaterThan(0.012 * long.rig.K);
    expect(long.getColor('nails')).toBe('#b3122b');
    expect((mesh(long, 'body_nail')!.material as MeshStandardMaterial).color.getHex()).not.toBe(bare);
    long.dispose();
    // painted and unpainted again without a rebuild
    f.setColor('nails', '#2f6f8f');
    expect(nail().color.getHex()).not.toBe(bare);
    f.setColor('nails', null);
    expect(f.getPalette().nails).toBeUndefined();
    expect(nail().color.getHex()).toBe(bare);
    // the skin's tone goes into nails that are not painted
    f.setColor('skin', '#6b4a35');
    expect(nail().color.getHex()).not.toBe(bare);
    f.dispose();
    // a glove with fingers has no nails under it; one without has them
    const gloved = new FLEXOID.Flexoid({ parts: { gloves: 'short' } }), half = new FLEXOID.Flexoid({ parts: { gloves: 'fingerless' } });
    expect(mesh(gloved, 'body_nail')).toBeUndefined();
    expect(mesh(half, 'body_nail')).toBeDefined();
    gloved.dispose();
    half.dispose();
  });
});
