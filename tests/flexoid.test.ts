import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { AnimationClip, AnimationMixer, DataTexture, MeshStandardMaterial, SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import '../src/node';
import { CoverMesh, Field, findCovered, settle } from '../src/game/hidden';
import { bakeClip, BODY_PARAMS, BodyParams, BONE_NAMES, BuildWorker, CLIP_GROUPS, CLIP_INFO, CONDITIONS, exportClips, exportGLB, fitClip, Flexoid, FlexoidConfig, gameBuffers, gameMeshes, gameSettings, INK_ID, listParts, localWorker, PRESET_GROUPS, PRESETS, randomConfig, rng, SlotId, SLOTS, THEMES } from '../src';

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
    it(`every ${slot} builds worn out`, () => {
      for (const part of listParts(slot)) {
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
});

describe('configuration', () => {
  for (const group of PRESET_GROUPS) {
    it(`round-trips the ${group.label} presets through JSON`, () => {
      for (const name of group.names) {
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

  it('has four levels, each a ready set of options that can still be given one by one', () => {
    expect(gameSettings({})).toEqual({ lod: 1, triangles: 8000, tolerance: Infinity, atlas: 1024, bones: 'all', detail: 0.5, lines: false, sharp: false });
    expect(gameSettings({ lod: 0 }, 0.8)).toEqual({ lod: 0, triangles: 0, tolerance: 0.0002, atlas: 2048, bones: 'all', detail: 0.8, lines: 'ink', sharp: true });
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

  it('writes a game build as one mesh on a skeleton of 38 bones when it has few', async () => {
    const f = new Flexoid(PRESETS.Woodsman, { game: { bones: 'few' } });
    const json = read(await exportGLB(f, { animations: ['Idle', 'Walk'] }));
    expect(json.meshes.length).toBe(1);
    expect(json.images.length).toBe(1);
    expect(json.skins[0].joints.length).toBe(38);
    expect(json.extensionsRequired ?? []).toEqual([]);
    const names = json.nodes.map((n: { name: string }) => n.name);
    for (const bone of ['Hips', 'LeftMiddleProximal', 'RightThumbIntermediate', 'Cape4']) expect(names).toContain(bone);
    for (const bone of ['LeftRingProximal', 'RightLittleDistal', 'LeftIndexDistal']) expect(names).not.toContain(bone);
    // no cape is worn: its bones stay for clips to find, their tracks are left out
    const moved = new Set(json.animations.flatMap((a: any) => a.channels.map((c: any) => json.nodes[c.target.node].name)));
    expect(moved.has('LeftUpperLeg') && !moved.has('Cape1') && !moved.has('LeftRingProximal')).toBe(true);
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

  it('shares clips between bodies and plants their feet again', async () => {
    const ref = new Flexoid({});
    const clips = read(await exportClips(ref, { animations: ['Idle', 'Walk', 'Sit'] }));
    expect(clips.meshes).toBeUndefined();
    expect(clips.animations.map((a: { name: string }) => a.name)).toEqual(['Idle', 'Walk', 'Sit']);
    expect(clips.nodes.length).toBe(BONE_NAMES.length);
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
