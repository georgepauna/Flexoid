import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Box3, type BufferAttribute, DataTexture, Euler, Mesh, MeshStandardMaterial, Object3D, Ray, Raycaster, SkinnedMesh, Triangle, Vector3 } from 'three';
import '../src/node';
import { spread, SWINGS, swings, swung } from '../src/game/bake';
import { CoverMesh, type CoverResult, Covers, Field, findCovered, settle } from '../src/game/hidden';
import { Lie, thin, ThinMesh } from '../src/game/simplify';
import { BONE_NAMES, BuildWorker, CARRY_NAMES, CarryId, CONDITIONS, exportGLB, EYE_SHAPES, FACE_SHAPES, HEAD_SHAPES, Flexoid, FlexoidConfig, gameBuffers, gameMeshes, gameSettings, INK_ID, localWorker, makeProp, packGame, packProps, PRESETS, PropPack, PropId, propHand, propPackData, clipProps, randomConfig, rng, SCANNER, SlotId, SLOTS, tintGame, unpackGame, unpackProps } from '../src';
import { propPieces } from '../src/props';
import { BODIES, check, side } from './kit';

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

  it('keeps the band of a skirt outside the skirt when both are thinned', () => {
    // The band is rolled round the hem: an edge row, and one turned under. With its edge row thinned away it ends inside
    // the skirt and its lower half is behind the cloth (the Innkeeper at level 2, and at level 1 once other lines cost more).
    const config = { ...PRESETS.Innkeeper, parts: { ...PRESETS.Innkeeper.parts, bottom: { id: 'longskirt', colors: { main: '#0000ff', band: '#ff0000' } } } };
    for (const lod of [1, 2] as const) {
      const f = new Flexoid(config, { game: { lod } });
      const K = f.rig.K, g = f.getMeshes('game' as any)[0].geometry, ix = g.index!, p = g.getAttribute('position'), n = g.getAttribute('normal'), c = g.getAttribute('color');
      const of = (i: number) => (c.getX(i) > 4 * Math.max(c.getY(i), c.getZ(i)) + 0.02 ? 2 : c.getZ(i) > 4 * Math.max(c.getX(i), c.getY(i)) + 0.02 ? 1 : 0);
      const at = (i: number) => new Vector3().fromBufferAttribute(p, i), facing = (i: number) => new Vector3().fromBufferAttribute(n, i);
      const band: number[][] = [], skirt: Vector3[][] = [];
      for (let t = 0; t < ix.count; t += 3) {
        const v = [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)];
        if (Math.min(...v.map((i) => p.getY(i))) > 0.45 * K) continue;
        if (v.some((i) => of(i) === 2)) band.push(v);
        else if (v.every((i) => of(i) === 1)) skirt.push(v.map(at));
      }
      // from the corners and the middle of every triangle of the band, along its facing: the skirt is behind it, not in front
      const ray = new Ray(), hit = new Vector3();
      let looked = 0, through = 0;
      for (const v of band) {
        const mid = at(v[0]).add(at(v[1])).add(at(v[2])).divideScalar(3), out = facing(v[0]).add(facing(v[1])).add(facing(v[2])).normalize();
        for (const [o, d] of [[at(v[0]), facing(v[0])], [at(v[1]), facing(v[1])], [at(v[2]), facing(v[2])], [mid, out]]) {
          let near = Infinity;
          for (const way of [1, -1]) {
            ray.set(o, d.clone().multiplyScalar(-way).normalize());
            for (const [a, b, e] of skirt) if (ray.intersectTriangle(a, b, e, false, hit) && o.distanceTo(hit) < Math.min(0.03 * K, Math.abs(near))) near = way * o.distanceTo(hit);
          }
          if (Number.isFinite(near)) looked++;
          if (near < 0) through++;
        }
      }
      expect(looked, `level ${lod}: points of the band over the skirt`).toBeGreaterThan(100);
      expect(through, `level ${lod}: points of the band with the skirt in front of them`).toBe(0);
      f.dispose();
    }
  });

  it('keeps the lining of a hood inside its cloth when both are thinned', () => {
    // The two are 6 mm apart, meshes of one part, and the lining has fewer rows: thinned each for itself, it came through
    // the back of the Nomad's hood as dark patches (9 mm out at 52 of 141 points at level 2).
    const config = { ...PRESETS.Nomad, parts: { ...PRESETS.Nomad.parts, cape: { id: 'hooded', colors: { main: '#ff0000', lining: '#0000ff' } } } };
    const f = new Flexoid(config, { game: { lod: 2 } });
    const K = f.rig.K, g = f.getMeshes('game' as any)[0].geometry, ix = g.index!, p = g.getAttribute('position'), n = g.getAttribute('normal'), c = g.getAttribute('color');
    const of = (i: number) => (c.getX(i) > 4 * Math.max(c.getY(i), c.getZ(i)) + 0.02 ? 2 : c.getZ(i) > 4 * Math.max(c.getX(i), c.getY(i)) + 0.02 ? 1 : 0);
    const at = (i: number) => new Vector3().fromBufferAttribute(p, i), facing = (i: number) => new Vector3().fromBufferAttribute(n, i);
    const cloth: Vector3[][] = [], lining: number[][] = [];
    for (let t = 0; t < ix.count; t += 3) {
      const v = [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)];
      if (Math.min(...v.map((i) => p.getY(i))) < (f.rig.dims.shoulderY + 0.08) * K) continue;
      if (v.every((i) => of(i) === 2)) cloth.push(v.map(at));
      else if (v.every((i) => of(i) === 1)) lining.push(v);
    }
    // the lining faces the head: from its points behind the ears, the way it faces, there is no cloth
    const ray = new Ray(), hit = new Vector3();
    let looked = 0, deep = 0;
    for (const v of lining) {
      const mid = at(v[0]).add(at(v[1])).add(at(v[2])).divideScalar(3), inward = facing(v[0]).add(facing(v[1])).add(facing(v[2])).normalize();
      for (const [o, d] of [[at(v[0]), facing(v[0])], [at(v[1]), facing(v[1])], [at(v[2]), facing(v[2])], [mid, inward]]) {
        if (o.z > f.rig.dims.headZ * K) continue;
        looked++;
        ray.set(o, d.clone().normalize());
        for (const [a, b, e] of cloth) if (ray.intersectTriangle(a, b, e, false, hit) && o.distanceTo(hit) < 0.015 * K) deep = Math.max(deep, o.distanceTo(hit));
      }
    }
    expect(looked, 'points of the lining behind the ears').toBeGreaterThan(60);
    expect(deep / K, 'how far the lining stands outside the cloth').toBeLessThan(0.003);
    f.dispose();
  });

  it('keeps a cloak and its lining each on its own side when both are thinned', () => {
    // The two faces are thinned each for itself and are 7 mm apart: where the lining lost a fold the cloth kept, a third
    // of the Knight's cloak was lining from behind. And the cloth turns in to the lining at its edge: with the hem's
    // last row gone, a triangle of each lay on the other at a corner. Held in the thinning, the two still met at a corner
    // or two (the Wizard at level 2, and the Knight with a millimetre more seat): each is moved clear of the other after it.
    for (const [name, lod] of [['Knight', 3], ['Knight', 2], ['Wizard', 3], ['Wizard', 2], ['Royal', 3]] as const) {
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

  it('carries the face that moves through the thinning, in a mesh of its own', () => {
    const named = (f: Flexoid, name: string) => f.getMeshes('game' as any).find((m) => m.name === name)!;
    for (const [lod, budget] of [[1, 8000], [3, 2500]] as const) {
      const f = new Flexoid(PRESETS.Adventurer, { game: { lod } });
      const mesh = () => named(f, 'game_face');
      const what = (s: string) => `level ${lod}: ${s}`;
      expect(mesh(), what('not asked for')).toBeUndefined();
      expect(named(f, 'game_opaque').geometry.morphAttributes.position, what('not asked for')).toBeUndefined();
      expect(f.gameOptions!.face).toBe(false);
      const whole = named(f, 'game_opaque').geometry.getAttribute('position').count;
      // asking for the expression makes the build again, with the shapes
      const face = f.expression;
      expect(f.gameOptions!.face).toBe(true);
      const shapes = mesh().geometry.morphAttributes.position!;
      expect(shapes.map((a) => a.name), what('shapes')).toEqual([...FACE_SHAPES]);
      expect(mesh().geometry.morphTargetsRelative).toBe(true);
      expect(mesh().morphTargetDictionary).toEqual(Object.fromEntries(FACE_SHAPES.map((n, i) => [n, i])));
      expect(f.stats().triangles, what('budget')).toBeLessThanOrEqual(budget);
      // the shapes are on the face alone: the rest of the figure pays nothing for them, and no vertex is there twice
      expect(named(f, 'game_opaque').geometry.morphAttributes.position, what('the figure has no shapes')).toBeUndefined();
      // (a copy of the figure's material, or three.js looks the program up again at every draw: `shadowSort`)
      const own = mesh().material as MeshStandardMaterial, figure = named(f, 'game_opaque').material as MeshStandardMaterial;
      expect(own, what('a material of its own')).not.toBe(figure);
      expect(own.map, what('one texture')).toBe(figure.map);
      expect(mesh().geometry.getAttribute('position').count, what('vertices of the face')).toBeLessThan(whole / 4);
      expect(mesh().geometry.getAttribute('position').count + named(f, 'game_opaque').geometry.getAttribute('position').count, what('vertices in all')).toBeLessThan(whole * 1.2);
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
        expect(moved, what(`${a.name} leaves most of the face where it is`)).toBeLessThan(a.count * 0.7);
        // (what sets a small iris right on a turned eye is a fraction of a millimetre)
        expect(far, what(`${a.name} goes somewhere`)).toBeGreaterThan((/^irisSmall./.test(a.name) ? 0.0001 : 0.0008) * K);
        expect(far).toBeLessThan(0.03 * K);
      }
      face.blinking = face.wandering = face.acting = false;
      face.mouth = 0.6;
      face.eyes = 0.3;
      face.update(1 / 60);
      const zeros = FACE_SHAPES.slice(2).map(() => 0);
      expect(mesh().morphTargetInfluences).toEqual([0.6, 0.3, ...zeros]);
      // a change of clothes makes a new mesh: the face stays as it was set
      const was = mesh().geometry;
      f.setPart('hat', 'wizard');
      expect(mesh().geometry).not.toBe(was);
      expect(mesh().geometry.morphAttributes.position!.map((a) => a.name)).toEqual([...FACE_SHAPES]);
      expect(mesh().morphTargetInfluences).toEqual([0.6, 0.3, ...zeros]);
      check(f, what('with a face'));
      f.dispose();
    }
    // asked for from the start; a beard rides on the jaw, and the lips the thinning leaves still part
    const g = new Flexoid(PRESETS.Farmhand, { game: { face: true } });
    const mouth = named(g, 'game_face').geometry.morphAttributes.position!.find((a) => a.name === 'mouthOpen')!;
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
    const eye = full.getMeshes('body').find((m) => m.name === 'body_eye')!.geometry.morphAttributes.position!;
    const one = named(baked, 'game_face').geometry.morphAttributes.position!;
    for (const name of HEAD_SHAPES) expect(reach(one.find((a) => a.name === name)!), name).toBeCloseTo(reach(head.find((a) => a.name === name)!), 6);
    for (const name of EYE_SHAPES) expect(reach(one.find((a) => a.name === name)!), name).toBeCloseTo(reach(eye.find((a) => a.name === name)!), 6);
    full.dispose();
    baked.dispose();
  });

  it('has four levels, each a ready set of options that can still be given one by one', () => {
    expect(gameSettings({})).toEqual({ lod: 1, triangles: 8000, tolerance: Infinity, atlas: 1024, bones: 'all', detail: 0.5, lines: false, sharp: false, face: false, thing: 400, smallest: 0.004, hatch: 1, oneSurface: {}, channels: false, only: 'all' });
    expect(gameSettings({ lod: 0 }, 0.8)).toEqual({ lod: 0, triangles: 0, tolerance: 0.0002, atlas: 2048, bones: 'all', detail: 0.8, lines: 'ink', sharp: true, face: false, thing: 0, smallest: 0, hatch: 1, oneSurface: {}, channels: false, only: 'all' });
    expect([2, 3].map((lod) => gameSettings({ lod: lod as 2 }).thing)).toEqual([250, 120]);
    expect([2, 3].map((lod) => gameSettings({ lod: lod as 2 }).smallest)).toEqual([0.012, 0.03]);
    expect(gameSettings({ lod: 2, thing: 90 }).thing).toBe(90);
    expect(gameSettings({ lod: 3, atlas: 512, bones: 'all' })).toMatchObject({ triangles: 2500, atlas: 512, bones: 'all', detail: 0.5 });
    for (const [lod, triangles, atlas] of [[2, 5000, 512], [3, 2500, 256]] as const) {
      const f = new Flexoid(PRESETS.Knight, { game: { lod } });
      check(f, `Knight, level ${lod}`);
      expect(f.gameOptions).toMatchObject({ lod, triangles, atlas, bones: 'all' });
      expect(f.stats().triangles).toBeLessThanOrEqual(triangles);
      expect(f.stats().triangles).toBeGreaterThan(triangles * 0.95);
      const [mesh] = f.getMeshes('game' as any);
      expect(side(mesh.material as MeshStandardMaterial)).toBe(atlas);
      // every level says which surface a vertex is of, for the ink lines between them
      expect(mesh.geometry.getAttribute(INK_ID).count).toBe(mesh.geometry.getAttribute('position').count);
      f.dispose();
    }
  });

  it('keeps a jewel in an ear as its plainest solid at the levels that show a thing that small, and leaves it out whole at the others', () => {
    const who = (ears: unknown): FlexoidConfig => ({ frame: 'feminine', parts: { hair: 'bun', top: 'tee', bottom: 'jeans', ears } }) as FlexoidConfig;
    // the triangles of a build that lie where the full build has the earrings: there is nothing else there
    const space = (ears: unknown) => {
      const full = new Flexoid(who(ears)), at = new Box3();
      for (const m of full.getMeshes('ears')) at.union(m.geometry.boundingBox ?? (m.geometry.computeBoundingBox(), m.geometry.boundingBox!));
      full.dispose();
      return at.expandByScalar(0.0005);
    };
    const inside = (at: Box3, ears: unknown, game: Parameters<typeof gameSettings>[0]) => {
      const f = new Flexoid(who(ears), { game }), g = f.getMeshes('game' as any)[0].geometry, p = g.getAttribute('position'), ix = g.index!, v = new Vector3();
      let n = 0;
      for (let t = 0; t < ix.count; t += 3) if ([0, 1, 2].every((k) => at.containsPoint(v.fromBufferAttribute(p, ix.getX(t + k))))) n++;
      if (ears) check(f, `${JSON.stringify(ears)} at level ${game.lod}`);
      f.dispose();
      return n;
    };
    const levels = (ears: unknown) => [1, 2, 3].map((lod) => inside(space(ears), ears, { lod: lod as 1 }));
    // a stud is a setting and a stone of six sides each, at level 1 and nowhere after
    expect(levels('stud')).toEqual([48, 0, 0]);
    // a drop is a cap with a spike up to the lobe and a stone of eight faces, down to level 2
    expect(levels('drop')).toEqual([40, 40, 0]);
    // a hoop is six straight runs of three sides, less what of them is inside the lobe (which is not the same lobe at both levels)
    const hoop = levels('hoop');
    for (const n of hoop.slice(0, 2)) expect(n > 54 && n <= 72, `${hoop}`).toBe(true);
    expect(hoop[2]).toBe(0);
    const one = inside(space('hoop'), { id: 'hoop', variant: 'right' }, { lod: 2 });
    expect(one > 27 && one <= 36, `${one}`).toBe(true);
    // with nothing in the ears there is nothing there, and what a level shows can be said outright: none of them, or all
    expect(inside(space('hoop'), null, { lod: 2 })).toBe(0);
    expect(inside(space('hoop'), 'hoop', { lod: 1, smallest: 0.05 })).toBe(0);
    expect(inside(space('stud'), 'stud', { lod: 3, smallest: 0 })).toBe(48);
  });

  it('keeps a finger a finger: a blunt end at every level, and its four corners where the width of a finger reads', () => {
    for (const lod of [1, 2, 3] as const) {
      const f = new Flexoid({ parts: { bottom: 'jeans' } }, { game: { lod } }), [figure] = f.getMeshes('game' as any) as SkinnedMesh[];
      const pos = figure.geometry.getAttribute('position'), si = figure.geometry.getAttribute('skinIndex'), sw = figure.geometry.getAttribute('skinWeight');
      // (the rig is in reference metres, the mesh in the figure's own)
      const K = f.rig.K, D = f.rig.joints.LeftIndexDistal.clone().multiplyScalar(K), dir = D.clone().sub(f.rig.joints.LeftIndexIntermediate.clone().multiplyScalar(K)).normalize(), r = f.rig.fingers.Index.radius * K;
      // the points of the last bone of the left index finger, as (along, below its line, across)
      const tip: [number, number, number][] = [], p = new Vector3();
      for (const v of new Set(figure.geometry.index!.array as ArrayLike<number> as number[])) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (figure.skeleton.bones[si.getComponent(v, k)].name === 'LeftIndexDistal') w += sw.getComponent(v, k);
        if (w < 0.9) continue;
        p.fromBufferAttribute(pos, v).sub(D);
        const t = p.dot(dir);
        p.addScaledVector(dir, -t);
        tip.push([t, -p.y, p.z]);
      }
      const len = Math.max(...tip.map((q) => q[0]));
      expect(len, `level ${lod}`).toBeGreaterThan(1.5 * r);
      // its pad near the end (a nail is on the back): a finger that runs from its last joint to a point has none
      const pad = tip.filter((q) => q[0] > 0.6 * len && q[1] > 0.2 * r);
      expect(pad.length, `level ${lod}: the pad of the fingertip`).toBeGreaterThan(0);
      if (lod < 3) expect(Math.max(...pad.map((q) => q[2])) - Math.min(...pad.map((q) => q[2])), `level ${lod}: two corners under the fingertip`).toBeGreaterThan(0.6 * r);
      expect(f.stats().triangles, `level ${lod}`).toBeLessThanOrEqual(f.gameOptions!.triangles);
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
      expect((thing.material as MeshStandardMaterial).map, `${what}: drawn with the figure's picture`).toBe((figure.material as MeshStandardMaterial).map);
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
        // (every bone: a level has few of them only where it is asked to)
        expect(json.skins[0].joints.length).toBe(BONE_NAMES.length);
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
    expect((thing.material as MeshStandardMaterial).map).toBe((far.getMeshes('game' as any)[0].material as MeshStandardMaterial).map);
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

  it('takes for a cover what stands off further than a layer lies, where it goes with what is under it', () => {
    // the skirt of a thick coat stands 4 cm off the seat it is cut over: nothing of the seat is seen, though no layer lies that far off
    const quad = (id: number, z: number, lo: number, hi: number, bone: number): CoverMesh => ({
      pos: new Float32Array([lo, lo, z, hi, lo, z, hi, hi, z, lo, hi, z]),
      nor: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
      idx: [0, 1, 2, 0, 2, 3],
      piece: new Int32Array(4).fill(id),
      solid: true,
      si: new Uint16Array(16).fill(bone),
      sw: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
    });
    const hidden = (over: CoverMesh, far?: number) => {
      const meshes = [quad(1, 0, 0, 0.1, 1), over];
      return [...findCovered(new Field(meshes, 0.0225), meshes, 0.03, [0.01, 0.035], new Set(), far).hidden[0]];
    };
    expect(hidden(quad(2, 0.04, -0.05, 0.15, 1)), 'no layer lies there').toEqual([0, 0]);
    expect(hidden(quad(2, 0.04, -0.05, 0.15, 1), 0.06), 'a cover that goes where the seat goes').toEqual([1, 1]);
    expect(hidden(quad(2, 0.04, -0.05, 0.15, 2), 0.06), 'one that swings on another bone').toEqual([0, 0]);
    expect(hidden(quad(2, 0.07, -0.05, 0.15, 1), 0.06), 'and one too far off for either').toEqual([0, 0]);
  });

  it('finds with others left out what it would find if it began with them', () => {
    // three sheets of patches over each other, each patch a piece, some of them loose
    const N = 12, sheet = (id: number, z: number, size: number, loose: boolean): CoverMesh => {
      const at = Array.from({ length: (N + 1) ** 2 }, (_, v) => [v % (N + 1), Math.floor(v / (N + 1))]), patch = ([x, y]: number[]) => Math.floor(x / size) + Math.floor(y / size) * 20;
      return {
        pos: Float32Array.from(at.flatMap(([x, y]) => [x * 0.02, y * 0.02, z + 0.004 * Math.sin(x * y)])), nor: Float32Array.from(at.flatMap(() => [0, 0, 1])),
        idx: at.flatMap(([x, y], v) => (x < N && y < N ? [v, v + 1, v + N + 2, v, v + N + 2, v + N + 1] : [])), piece: Int32Array.from(at, (p) => id + patch(p)), solid: true, loose: Uint8Array.from(at, ([x]) => (loose && x > 8 ? 1 : 0)),
      };
    };
    const meshes = [sheet(1, 0, 13, false), sheet(100, 0.006, 5, false), sheet(500, 0.013, 3, true)], field = new Field(meshes, 0.0225), again = new Covers(field, meshes, 0.03, [0.01, 0.035], 0.06);
    const what = ({ over, ...rest }: CoverResult) => ({ ...rest, over: [...over].filter(([, n]) => n).sort((a, b) => a[0] - b[0]) });
    for (const skip of [[], [101], [101, 522, 541], [500, 521], [1], []]) expect(what(again.without(new Set(skip))), skip.join()).toEqual(what(findCovered(field, meshes, 0.03, [0.01, 0.035], new Set(skip), 0.06)));
    expect(again.result.hidden[0]).toContain(1);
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
    // and a part's own band on its hanging cloth is sewn to it and knows the cloth under it; a band of another part's does not
    const sewn = (k: number) => links([{ ...quad(1, 0, { loose: true }), kin: 3 }, { ...quad(2, 0.003, { loose: true }), kin: k }]);
    expect([sewn(3).above, sewn(3).under]).toEqual([[false, false], [false, true]]);
    expect([sewn(4).above, sewn(4).under]).toEqual([[false, false], [false, false]]);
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

  it('keeps the line a pose of the figure folds a surface at, over one it only bends at as it stands', () => {
    // a strip of seven rows, all but flat as it is built (a low ridge at row 1); in a stride it folds at row 3
    const R = 7, pos: number[] = [], fold: number[] = [], idx: number[] = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < 2; c++) {
      pos.push(c * 0.1, r * 0.05, r === 1 ? 0.002 : 0);
      fold.push(c * 0.1, r * 0.05, 0.05 * (1 - Math.abs(r - 3) / 3));
    }
    for (let r = 0; r + 1 < R; r++) idx.push(r * 2, r * 2 + 1, r * 2 + 3, r * 2, r * 2 + 3, r * 2 + 2);
    const sw = new Float32Array(R * 8);
    for (let v = 0; v < R * 2; v++) sw[v * 4] = 1;
    const rows = (poses?: number[][]) => [...new Set([...thin([{ pos, si: new Uint16Array(R * 8), sw, idx, grids: [0, R, 2], poses }], 4, 0.1).idx[0]].map((v) => v >> 1))].sort();
    expect(rows(), 'as it stands').toEqual([0, 1, 6]);
    expect(rows([fold]), 'held to the stride').toEqual([0, 3, 6]);
  });

  it('holds a thinned surface to poses that are where the skeleton takes the same turns', () => {
    const f = new Flexoid({ parts: { top: 'parka', bottom: 'jeans' } });
    const K = f.rig.K, poses = swings(BONE_NAMES.flatMap((b) => f.rig.joints[b].toArray().map((x) => x * K)));
    const meshes = ['top_main', 'bottom_main', 'body_skin'].map((n) => f.object.getObjectByName(n) as SkinnedMesh), v = new Vector3();
    const bones = new Map(meshes[0].skeleton.bones.map((b) => [b.name, b]));
    expect(poses.length).toBe(SWINGS.length);
    SWINGS.forEach((pose, k) => {
      for (const b of bones.values()) b.quaternion.identity();
      for (const [name, x, y, z] of pose) bones.get(name)!.quaternion.setFromEuler(new Euler((x * Math.PI) / 180, (y * Math.PI) / 180, (z * Math.PI) / 180, 'XYZ'));
      f.object.updateMatrixWorld(true);
      let off = 0, moved = 0;
      for (const m of meshes) {
        const p = m.geometry.getAttribute('position'), mine = swung(p.array, m.geometry.getAttribute('skinIndex').array, m.geometry.getAttribute('skinWeight').array, poses[k]);
        for (let i = 0; i < p.count; i += 7) {
          m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
          off = Math.max(off, Math.hypot(v.x - mine[i * 3], v.y - mine[i * 3 + 1], v.z - mine[i * 3 + 2]));
          moved = Math.max(moved, Math.hypot(v.x - p.getX(i), v.y - p.getY(i), v.z - p.getZ(i)));
        }
      }
      expect(off, `pose ${k}`).toBeLessThan(1e-5);
      expect(moved, `pose ${k} is a pose`).toBeGreaterThan(0.25);
    });
    f.dispose();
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

describe('what a game asks of a build', () => {
  const SLEEPER: FlexoidConfig = { parts: { hair: 'short', top: 'tee', bottom: { id: 'pyjamabottoms', colors: { main: '#a9bccb', stripe: '#5f86ad' } }, boots: 'slippers' } };

  it('gives what differs in kind materials of their own, for body, face and shadows', () => {
    const f = new Flexoid(SLEEPER, { game: { lod: 2, face: true } });
    const get = (n: string) => f.object.getObjectByName(n) as SkinnedMesh, body = get('game_opaque'), face = get('game_face');
    const A = body.material as MeshStandardMaterial, B = face.material as MeshStandardMaterial;
    expect(A).not.toBe(B);
    expect(A.map).toBe(B.map);
    expect(body.customDepthMaterial && face.customDepthMaterial).toBeTruthy();
    expect(body.customDepthMaterial).not.toBe(face.customDepthMaterial);
    // and the same ones on the next figure
    const g = new Flexoid(SLEEPER, { game: { lod: 3 } });
    expect((g.object.getObjectByName('game_opaque') as Mesh).customDepthMaterial).toBe(body.customDepthMaterial);
  });

  it('shares one build among several figures until the last of them goes', () => {
    const data = Flexoid.gameData(SLEEPER, { lod: 3, face: true });
    const [a, b, own] = [Flexoid.fromGameData(data, { share: true }), Flexoid.fromGameData(data, { share: true }), Flexoid.fromGameData(data)];
    const mesh = (f: Flexoid) => f.object.getObjectByName('game_opaque') as SkinnedMesh;
    expect(mesh(a).geometry).toBe(mesh(b).geometry);
    expect(mesh(a).material).toBe(mesh(b).material);
    expect(mesh(a).skeleton).not.toBe(mesh(b).skeleton);
    expect(mesh(own).geometry).not.toBe(mesh(a).geometry);
    let gone = 0;
    const geometry = mesh(a).geometry;
    geometry.addEventListener('dispose', () => gone++);
    // one that is changed goes its own way, and the other keeps what it has
    a.setPart('bottom', 'shorts');
    expect(mesh(a).geometry).not.toBe(geometry);
    expect(mesh(b).geometry).toBe(geometry);
    expect(gone).toBe(0);
    a.dispose();
    expect(gone).toBe(0);
    // in colours of its own, on a copy that is still there when it goes: what was lent is given back, and the picture the others show stays
    const c = Flexoid.fromGameData(data, { share: true }), own2 = (mesh(c).geometry = mesh(c).geometry.clone()), picture = (mesh(b).material as MeshStandardMaterial).map!;
    const went: string[] = [];
    own2.addEventListener('dispose', () => went.push('copy'));
    picture.addEventListener('dispose', () => went.push('picture'));
    c.dispose();
    expect(went).toEqual(['copy']);
    expect(gone).toBe(0);
    b.dispose();
    expect(gone).toBe(1);
    // (told twice: by the body and by the face that is on it too)
    expect([...new Set(went)]).toEqual(['copy', 'picture']);
  });

  it('names the vertices of every channel, for another colour without another bake', () => {
    const o = { lod: 2 as const, channels: true, oneSurface: { bottom: ['stripe'] } };
    const data = Flexoid.gameData(SLEEPER, o), arrays = data.opaque!, count = arrays.position.length / 3, ch = arrays.channels!;
    const hits = new Uint8Array(count);
    for (const c of Object.values(ch)) for (let i = 0; i < c.at.length; i += 2) for (let v = c.at[i]; v < c.at[i] + c.at[i + 1]; v++) hits[v]++;
    expect(hits.every((n) => n === 1), 'each vertex is of one channel').toBe(true);
    // as good as baked in that colour, and the build itself is left as it was
    const red = tintGame(arrays, { bottom_main: '#c02020' }), was = arrays.color.slice();
    const real = Flexoid.gameData({ parts: { ...SLEEPER.parts, bottom: { id: 'pyjamabottoms', colors: { main: '#c02020', stripe: '#5f86ad' } } } }, o).opaque!;
    expect(real.color.length).toBe(red.length);
    let far = 0;
    for (let i = 0; i < red.length; i++) far = Math.max(far, Math.abs(red[i] - real.color[i]));
    expect(far / 65535).toBeLessThan(0.002);
    expect(arrays.color).toEqual(was);
    // the stripes are one surface with their cloth, only when asked
    const id = (d: typeof data, k: string) => d.opaque!.inkId![d.opaque!.channels![k].at[0]] & 127;
    expect(id(data, 'bottom_stripe')).toBe(id(data, 'bottom_main'));
    const apart = Flexoid.gameData(SLEEPER, { lod: 2, channels: true });
    expect(id(apart, 'bottom_stripe')).not.toBe(id(apart, 'bottom_main'));
    expect(unpackGame(packGame(data)).opaque!.channels).toEqual(ch);
    expect(Flexoid.gameData(SLEEPER, { lod: 2 }).opaque!.channels).toBeUndefined();
  });

  it('closes the toe of a shoe, however few triangles it has', () => {
    // over the toes every edge of the upper has a triangle on either side: where it is made of two pieces, each is
    // thinned by itself, and a slit opens between them
    const data = Flexoid.gameData({ parts: { ...SLEEPER.parts, bottom: 'shorts' } }, { lod: 2, channels: true }), { position: p, index, channels } = data.opaque!;
    const at = channels!.boots_main.at, own = (v: number) => at.some((a, i) => i % 2 === 0 && v >= a && v < a + at[i + 1]);
    const { dims: d, K } = Flexoid.fromGameData(data).rig, spot = (v: number) => [0, 1, 2].map((k) => Math.round(p[v * 3 + k] * 1e4)).join();
    const edges = new Map<string, { n: number; y: number }>();
    for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = index[t + k], b = index[t + ((k + 1) % 3)], key = [spot(a), spot(b)].sort().join(' ');
      if (!own(a) || Math.min(p[a * 3 + 2], p[b * 3 + 2]) < 0.8 * d.toesZ * K || spot(a) === spot(b)) continue;
      const e = edges.get(key) ?? { n: 0, y: Math.min(p[a * 3 + 1], p[b * 3 + 1]) / K };
      e.n++;
      edges.set(key, e);
    }
    expect(edges.size).toBeGreaterThan(10);
    // (down in the sole it is left out)
    expect([...edges].filter(([, e]) => e.n === 1 && e.y > 0.03)).toEqual([]);
  });
});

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
    // a thick coat moves everything strapped over it (and the waist of the trousers lies flat under it), and nothing under or beside it
    const coat = redrawn(() => f.setPart('top', 'parka'));
    expect(coat).toEqual(expect.arrayContaining(['top', 'back', 'belt', 'harness', 'body']));
    for (const o of ['hair', 'hat', 'boots']) expect(coat, o).not.toContain(o);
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

  it('is a character again from a build kept as bytes, with nothing built', async () => {
    // an outfit with a sword to draw, a face that moves and a body of its own
    const config: FlexoidConfig = { ...PRESETS.Footman, body: { ...PRESETS.Footman.body, height: 1.62, legLength: 0.9 } };
    const data = Flexoid.gameData(config, { lod: 2, face: true }, undefined, 'all');
    expect(data.things!.map((t) => t.id)).toEqual(data.source!.out);
    expect(data.things!.length).toBeGreaterThan(0);
    const bytes = packGame(data);
    // as a file read in Node comes: somewhere in a buffer of its own
    const file = new Uint8Array(bytes.length + 5);
    file.set(bytes, 5);
    const back = unpackGame(file.subarray(5));
    expect(back.source).toEqual(data.source);
    expect(back.stats).toEqual(data.stats);
    expect(back.opaque.position).toEqual(data.opaque.position);
    expect(Object.keys(back.face!.shapes!)).toEqual(Object.keys(data.face!.shapes!));
    expect(Object.keys(back.face!.shapes!).sort()).toEqual([...FACE_SHAPES].sort());

    const posts: unknown[] = [];
    const inner = localWorker(), worker: BuildWorker = { ...inner, postMessage: (m) => (posts.push(m), inner.postMessage(m)) };
    const f = Flexoid.fromGameData(unpackGame(bytes.buffer as ArrayBuffer), { worker });
    // whole at once, and of the arrays it was given
    expect(await f.ready).toBe(f);
    expect(posts.length).toBe(0);
    const direct = new Flexoid(config, { game: { lod: 2, face: true }, out: data.source!.out as CarryId[] });
    expect(f.stats()).toEqual(direct.stats());
    expect(print(f)).toBe(print(direct));
    expect(f.toJSON()).toEqual(direct.toJSON());
    expect(f.stance).toEqual(direct.stance);
    expect(Object.keys(f.carry).sort()).toEqual(Object.keys(direct.carry).sort());
    check(f, "Footman from a kept build");
    // the face moves without another build, and looks from where this head has its eyes
    const face = f.expression;
    expect(posts.length).toBe(0);
    expect(face.eyeAt.toArray()).toEqual(direct.expression.eyeAt.toArray());
    expect(face.eyeAt.y).not.toBe(0.085);
    // its sword is an object of its own from the start: a draw takes it without the character being made again
    const sword = f.thing('hipL')!;
    expect(sword.parent).toBe(f.carry.hipL!.node);
    f.play('DrawSword');
    for (let i = 0; i < 40; i++) f.update(1 / 30);
    expect(f.holding('R')).toBe(sword);
    expect(posts.length).toBe(0);
    // and from then on it is a character like any other: a change is built, in its worker
    await f.setPart('hat', 'wizard').ready;
    expect(posts.length).toBe(1);
    expect(print(f)).toBe(print(new Flexoid(f.toJSON(), { game: { lod: 2, face: true }, out: data.source!.out as CarryId[] })));

    // a build given to another body is refused, as is one that is no build
    expect(() => new Flexoid({ ...config, body: { height: 1.9 } }, { game: { lod: 2 }, data: unpackGame(bytes) })).toThrow(/another body/);
    expect(() => new Flexoid(config, { data: unpackGame(bytes) })).toThrow(/game/);
    expect(() => unpackGame(new Uint8Array(64))).toThrow(/packed game build/);
    f.dispose();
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
    const mesh = () => f.getMeshes('game' as any).find((m) => m.name === 'game_face');
    expect(mesh()).toBeUndefined();
    const face = f.expression;
    face.blinking = face.wandering = face.acting = false;
    face.mouth = 1;
    face.update(0);
    // nothing to move yet: the build with the shapes is on its way
    expect(mesh()).toBeUndefined();
    await f.ready;
    expect(Object.keys(mesh()!.morphTargetDictionary!)).toEqual([...FACE_SHAPES]);
    expect(mesh()!.morphTargetInfluences!.slice(0, 2), 'what was set shows when the build arrives').toEqual([1, 0]);
    // and it holds through the next change
    await f.setPart('hat', 'wizard').ready;
    expect(mesh()!.morphTargetInfluences!.slice(0, 2)).toEqual([1, 0]);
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

describe('levels', () => {
  const ladder = [1, 2, 3].map((lod) => ({ lod: lod as 1 | 2 | 3, bones: 'few' as const, face: true }));
  const config: FlexoidConfig = { ...PRESETS.Footman, body: { ...PRESETS.Footman.body, height: 1.62 } };
  const world = (f: Flexoid) => (f.object.updateMatrixWorld(true), BONE_NAMES.flatMap((n) => f.getBone(n).matrixWorld.toArray()));
  const game = (f: Flexoid) => f.object.children.filter((o) => o instanceof SkinnedMesh) as SkinnedMesh[];

  it('keeps several levels of one character in one block and changes between them with nothing built', () => {
    const data = Flexoid.gameData(config, ladder, undefined, 'all');
    // each is the build it would be alone, of the one configuration for the one skeleton, with the same carry points
    expect(data.further!.length).toBe(2);
    const alone = Flexoid.gameData(config, ladder[2], undefined, 'all');
    for (const key of ['position', 'index', 'uv', 'skinIndex'] as const) expect(data.further![1].opaque[key], key).toEqual(alone.opaque[key]);
    expect(data.further![1].atlas).toEqual(alone.atlas);
    expect(data.further!.map((d) => d.source!.game.lod)).toEqual([2, 3]);
    for (const d of data.further!) {
      expect(d.source!.skeleton).toBe(data.source!.skeleton);
      expect(d.carry).toEqual(data.carry);
      expect(d.things!.map((t) => t.id)).toEqual(data.things!.map((t) => t.id));
    }
    const bytes = packGame(data);
    const back = unpackGame(bytes);
    expect(back.further!.map((d) => d.opaque.index.length)).toEqual(data.further!.map((d) => d.opaque.index.length));
    expect(gameBuffers(back).length).toBe(1);

    const posts: unknown[] = [];
    const inner = localWorker(), worker: BuildWorker = { ...inner, postMessage: (m) => (posts.push(m), inner.postMessage(m)) };
    const f = Flexoid.fromGameData(back, { worker });
    expect(f.levels.map((l) => [l.lod, l.triangles, l.atlas, l.bones, l.face])).toEqual([[1, 8000, 1024, 'few', true], [2, 5000, 512, 'few', true], [3, 2500, 256, 'few', true]]);
    expect(f.level).toBe(0);
    expect(f.gameOptions!.lod).toBe(1);
    const near = game(f), triangles = f.stats().triangles;
    // in the middle of a run, a sword in the hand, a face on
    const sword = f.thing('hipL')!;
    f.hold(sword, 'R');
    const run = f.play('Run');
    f.expression.face = 'angry';
    for (let i = 0; i < 12; i++) f.update(1 / 30);
    const pose = world(f), time = run.time, grip = f.grips.R.matrixWorld.toArray();
    const worn = (m: SkinnedMesh | undefined) => Object.keys(m!.morphTargetDictionary!).filter((n) => m!.morphTargetInfluences![m!.morphTargetDictionary![n]] > 0.05).sort();
    const face = worn(near.find((m) => m.name === 'game_face'));
    expect(face.length).toBeGreaterThan(1);

    f.setLevel(2);
    expect(f.level).toBe(2);
    expect(f.gameOptions!.lod).toBe(3);
    expect(f.stats().triangles).toBeLessThanOrEqual(2500);
    expect(f.stats().game).toEqual(data.further![1].stats);
    const far = game(f);
    expect(far.map((m) => m.name).sort()).toEqual(near.map((m) => m.name).sort());
    for (const m of far) {
      expect(near).not.toContain(m);
      expect(m.skeleton).toBe(f.skeleton);
    }
    for (const m of near) expect(m.parent).toBe(null);
    expect(side(far[0].material as MeshStandardMaterial)).toBe(256);
    // the pose, the clip, the hand and the face are where they were
    expect(world(f)).toEqual(pose);
    expect(f.grips.R.matrixWorld.toArray()).toEqual(grip);
    expect(run.isRunning()).toBe(true);
    expect(run.time).toBe(time);
    expect(f.holding('R')).toBe(sword);
    expect(worn(far.find((m) => m.name === 'game_face'))).toEqual(face);
    // the sword in the hand is the far level's, on its picture
    const blade = sword.children[0] as Mesh;
    expect(blade.geometry.index!.array).toBe(back.further![1].things!.find((t) => t.id === 'hipL')!.arrays.index);
    expect((blade.material as MeshStandardMaterial).map).toBe((far.find((m) => m.name === 'game_opaque')!.material as MeshStandardMaterial).map);
    check(f, 'Footman at its third level');

    // and back: the very meshes it had, their textures never let go
    const pictures = new Set([...near, ...far].map((m) => (m.material as MeshStandardMaterial).map).filter(Boolean)), gone = new Set<unknown>();
    expect(pictures.size).toBe(2);
    for (const t of pictures) t!.addEventListener('dispose', () => gone.add(t));
    f.setLevel(0);
    expect(game(f).sort((a, b) => a.name.localeCompare(b.name))).toEqual([...near].sort((a, b) => a.name.localeCompare(b.name)));
    expect(f.stats().triangles).toBe(triangles);
    f.setLevel(1).setLevel(2).setLevel(0);
    expect(gone.size).toBe(0);
    expect(posts.length).toBe(0);
    expect(() => f.setLevel(3)).toThrow(/Level 3 of a character with 3/);
    expect(() => new Flexoid(config).setLevel(1)).toThrow(/full build/);
    // one of another character is refused as a further level
    const other = Flexoid.gameData({ ...config, parts: { ...config.parts, hat: 'wizard' } }, ladder[1], undefined, 'all');
    expect(() => Flexoid.fromGameData({ ...alone, further: [other] })).toThrow(/another character/);
    // all of it goes with the character
    f.dispose();
    expect(gone).toEqual(pictures);
  });

  it('builds a level that is not at hand, and builds the others again after a change', async () => {
    const f = new Flexoid(config, { game: ladder });
    expect(f.levels.length).toBe(3);
    expect(print(f)).toBe(print(new Flexoid(config, { game: ladder[0] })));
    f.setLevel(1);
    expect(print(f)).toBe(print(new Flexoid(config, { game: ladder[1] })));
    const mid = game(f), was = mid[0].geometry;
    f.setLevel(0).setLevel(1);
    expect(game(f)).toEqual(mid);
    // a change: the level shown is made again, the other when it is next shown
    f.setPart('hat', 'wizard');
    expect(game(f)[0].geometry).not.toBe(was);
    expect(print(f)).toBe(print(new Flexoid(f.toJSON(), { game: ladder[1] })));
    f.setLevel(0);
    expect(print(f)).toBe(print(new Flexoid(f.toJSON(), { game: ladder[0] })));
    f.dispose();

    // with a worker the level shown stays until the one asked for is there, and is then at hand
    let posts = 0;
    const inner = localWorker(), worker: BuildWorker = { ...inner, postMessage: (m) => (posts++, inner.postMessage(m)) };
    const w = new Flexoid(config, { game: ladder, worker });
    await w.ready;
    const first = w.stats().triangles;
    w.setLevel(2);
    expect(w.level).toBe(2);
    expect(w.stats().triangles).toBe(first);
    await w.ready;
    expect(w.stats().triangles).toBeLessThanOrEqual(2500);
    expect(print(w)).toBe(print(new Flexoid(config, { game: ladder[2] })));
    w.setLevel(0);
    expect(w.stats().triangles).toBe(first);
    // asked for and left again before it was sent: nothing is built
    w.setLevel(1).setLevel(2);
    await w.ready;
    expect(posts).toBe(2);
    // left while it is being made: kept for when it is asked for again
    w.setLevel(1);
    await Promise.resolve();
    w.setLevel(0);
    await w.ready;
    expect(w.stats().triangles).toBe(first);
    expect(posts).toBe(3);
    w.setLevel(1);
    expect(print(w)).toBe(print(new Flexoid(config, { game: ladder[1] })));
    expect(posts).toBe(3);
    w.dispose();
  });

  it('keeps a clip the way round that is asked for, and has everybody made of one build play the one clip', () => {
    const data = Flexoid.gameData(config, { lod: 3 }, undefined, [], ['Wave', { clip: 'Wave', mirror: true }, { clip: 'Throw', mirror: true }]);
    expect(data.clips!.map((c) => [c.name, c.mirror])).toEqual([['Wave', false], ['Wave', true], ['Throw', true]]);
    const back = unpackGame(packGame(data)), [a, b] = [Flexoid.fromGameData(back), Flexoid.fromGameData(back)], direct = new Flexoid(config, { game: { lod: 3 } });
    for (const [name, mirror] of [['Wave', false], ['Wave', true], ['Throw', true]] as const) {
      expect(b.getClip(name, mirror), name).toBe(a.getClip(name, mirror));
      expect(a.getClip(name, mirror).tracks.map((t) => [...t.times, ...t.values])).toEqual(direct.getClip(name, mirror).tracks.map((t) => [...t.times, ...t.values]));
    }
    // (what was not kept is each one's own)
    expect(b.getClip('Throw', false)).not.toBe(a.getClip('Throw', false));
    // one plays it and is gone: the other goes on as if there had been nobody
    a.gesture('Wave', { mirror: true }), a.update(0.5), a.dispose();
    b.gesture('Wave', { mirror: true }), direct.gesture('Wave', { mirror: true });
    for (let i = 0; i < 20; i++) b.update(1 / 30), direct.update(1 / 30);
    const turned = (f: Flexoid) => Object.values(f.bones).map((o) => o.quaternion.toArray());
    expect(turned(b)).toEqual(turned(direct));
  });

  it('plays the clips kept with its build as they were kept, for as long as they are its own', () => {
    const data = Flexoid.gameData({ ...config, leftHanded: true }, ladder[1], undefined, 'all', ['Sit', 'Write', 'DrawSword']);
    expect(data.clips!.map((c) => [c.name, c.mirror])).toEqual([['Sit', false], ['Write', true], ['DrawSword', true]]);
    const back = unpackGame(packGame(data));
    const direct = new Flexoid({ ...config, leftHanded: true }, { game: ladder[1] });
    const f = Flexoid.fromGameData(back);
    for (const [i, name] of (['Sit', 'Write', 'DrawSword'] as const).entries()) {
      const clip = f.getClip(name), baked = direct.getClip(name);
      // of the arrays of the block, and the clip a bake gives
      expect(clip.tracks[3].values.buffer, name).toBe(back.clips![i].values.buffer);
      expect(clip.tracks.map((t) => [t.name, t.constructor.name])).toEqual(baked.tracks.map((t) => [t.name, t.constructor.name]));
      expect(clip.tracks.map((t) => [...t.times, ...t.values])).toEqual(baked.tracks.map((t) => [...t.times, ...t.values]));
      expect(clip.duration).toBe(baked.duration);
      expect(clip.userData).toEqual(baked.userData);
    }
    expect(f.contacts('Sit')).toEqual(direct.contacts('Sit'));
    expect(f.getClip('Write', false).tracks[3].values.buffer).not.toBe(back.clips![1].values.buffer);
    // sat down in it, and up again
    f.play('Sit');
    for (let i = 0; i < 20; i++) f.update(1 / 30);
    expect(f.getBone('Hips').position.y).toBeLessThan(direct.getBone('Hips').position.y * 0.8);
    // they stay its own when the others are taken from somebody else, and through a change of colour
    f.clipsFrom(new Flexoid(PRESETS.Knight));
    expect(f.getClip('Sit').tracks[3].values.buffer).toBe(back.clips![0].values.buffer);
    f.setColor('skin', '#8a5a3c');
    expect(f.getClip('DrawSword').tracks[3].values.buffer).toBe(back.clips![2].values.buffer);
    // another body bakes its own, and so does an outfit that keeps the sword elsewhere or not at all
    f.setPart('belt', null);
    expect(f.getClip('DrawSword').tracks[3].values.buffer).not.toBe(back.clips![2].values.buffer);
    f.setBody({ height: 1.8 });
    expect(f.getClip('Sit').tracks[3].values.buffer).not.toBe(back.clips![0].values.buffer);
    expect(f.contacts('Sit')).not.toEqual(direct.contacts('Sit'));
    f.dispose();
  });
});

describe('a pack of props', () => {
  it('is every prop asked for as one stiff mesh on one atlas, as big as the prop made alone, there again out of its bytes, and what `propsFor` hands out', () => {
    expect(clipProps(['TakeNotes', 'Sweep'])).toEqual(['board', 'pen', 'broom']);
    expect(clipProps(['TakeNotes'], true)).toContain('slate');
    const data = propPackData(['broom', 'board', 'pen', 'sack', { id: 'book', key: 'ledger', colors: { main: '#20ff20' } }, { id: 'board', key: 'board-big', hand: 1.2 }], { lod: 2, atlas: 256 });
    expect(() => propPackData(['pen', 'pen'])).toThrow(/key/);
    expect(data.game.opaque.index.length).toBe(0);
    const pack = new PropPack(unpackProps(packProps(data)));
    expect(pack.keys).toEqual(['broom', 'board', 'pen', 'sack', 'ledger', 'board-big']);
    const size = (o: Object3D) => new Box3().setFromObject(o);
    for (const key of pack.keys) {
      const g = pack.make(key)!, mesh = g.children[0] as Mesh, id = data.props.find((p) => p.key === key)!;
      expect(g.children.length, key).toBe(1);
      expect(mesh.material, key).toBe(pack.material);
      expect(mesh.geometry, key).toBe((pack.make(key)!.children[0] as Mesh).geometry);
      expect(mesh.geometry.getAttribute('skinIndex'), key).toBeUndefined();
      expect(mesh.geometry.getAttribute('uv').count, key).toBe(mesh.geometry.getAttribute('color').count);
      expect(mesh.geometry.index!.count / 3, key).toBeLessThanOrEqual(250);
      expect(g.userData.prop, key).toBe(id.id);
      // (as big as the prop made alone, to what thinning takes off a round thing)
      const full = makeProp(id.id, { hand: id.hand }), a = size(g), b = size(full);
      expect(Math.max(a.min.distanceTo(b.min), a.max.distanceTo(b.max)), key).toBeLessThan(0.012);
      // the other way round it is the same mesh, seen mirrored
      const other = pack.make(key, { mirror: true })!, m = size(other);
      expect((other.children[0] as Mesh).geometry, key).toBe(mesh.geometry);
      expect(Math.abs(m.min.x + a.max.x) + Math.abs(m.max.x + a.min.x), key).toBeLessThan(1e-6);
      for (const c of full.children as Mesh[]) c.geometry.dispose(), (c.material as MeshStandardMaterial).dispose();
    }
    // the colour asked for is in the vertices: the ledger's cover is green, the book of the library's is not
    const tint = (pack.make('ledger')!.children[0] as Mesh).geometry.getAttribute('color'), greens = Array.from({ length: tint.count }, (_, i) => tint.getY(i) - tint.getX(i));
    expect(Math.max(...greens)).toBeGreaterThan(0.4);
    expect(pack.make('book')).toBeNull();
    // a clip's props come out of the pack where it has them (for a big hand, the one made for it), and are made as ever where it has not
    const f = new Flexoid({ ...PRESETS.Farmer });
    const notes = f.propsFor('TakeNotes', { pack });
    expect(notes.map((p) => [p.id, p.object.name, !!p.object.userData.packed])).toEqual([['board', 'board', true], ['pen', 'pen', true]]);
    expect([pack.keyFor('board', 0.9), pack.keyFor('board', 1.15), pack.keyFor('book'), pack.keyFor('cup')]).toEqual(['board', 'board-big', 'ledger', null]);
    expect(f.propsFor('TakeNotes', { pack, keys: { board: 'board-big' } }).find((p) => p.id === 'board')!.object.name).toBe('board-big');
    const read = f.propsFor('Read', { pack });
    expect(read.map((p) => [p.id, p.object.name])).toEqual([['book', 'ledger']]);
    const made = f.propsFor('Drink', { pack });
    expect(made[0].object.userData.packed).toBeUndefined();
    expect(made[0].object.children.length).toBeGreaterThan(1);
    // held as one made alone is: the same place in the hand
    const hand = notes.find((p) => p.id === 'pen')!, alone = f.propsFor('TakeNotes').find((p) => p.id === 'pen')!;
    f.hold(hand.object, hand.hand, hand.hold);
    const at = hand.object.position.clone(), turn = hand.object.quaternion.clone();
    f.release(hand.hand);
    f.hold(alone.object, alone.hand, alone.hold);
    expect(alone.object.position.distanceTo(at)).toBeLessThan(1e-6);
    expect(alone.object.quaternion.angleTo(turn)).toBeLessThan(1e-6);
    f.dispose();
    pack.dispose();
  });
  it('keeps the shape of a thing at every level: nothing of it that is long is gone for being thin, or for a budget its boxes alone are over', () => {
    // the case between the keys and the folds, the tube round the bell, a stock, the links of two chains, a handle, a stick
    const parts: [PropId, string][] = [['accordion', 'main'], ['trumpet', 'main'], ['anchor', 'main'], ['warflail', 'trim'], ['parasol', 'handle'], ['incense', 'stick'], ['chain', 'main']];
    const tri = new Triangle(), p = new Vector3(), q = new Vector3();
    for (const lod of [1, 2, 3] as const) {
      const all = propPackData(parts.map(([id]) => id), { lod, atlas: 64 }).game.things!;
      for (const [id, channel] of parts) {
        // (each against the thing it is of in the pack: a chain is one by itself, straight)
        for (const piece of propPieces(id).filter((p) => p.channel === channel)) {
          const drawn = all.filter((t) => t.id === (piece.part ? `${id}/${piece.part}` : id)).map((t) => t.arrays), pos = piece.geometry.getAttribute('position'), size = new Box3().setFromBufferAttribute(pos as BufferAttribute).getSize(new Vector3()).length();
          let far = 0;
          for (let v = 0; v < pos.count; v += Math.max(1, Math.floor(pos.count / 80))) {
            p.fromBufferAttribute(pos, v);
            let near = Infinity;
            for (const a of drawn) for (let i = 0; i < a.index.length; i += 3) {
              tri.a.fromArray(a.position, a.index[i] * 3), tri.b.fromArray(a.position, a.index[i + 1] * 3), tri.c.fromArray(a.position, a.index[i + 2] * 3);
              near = Math.min(near, tri.closestPointToPoint(p, q).distanceToSquared(p));
            }
            far = Math.max(far, near);
          }
          expect(Math.sqrt(far) / size, `${id} at level ${lod}`).toBeLessThan([0.05, 0.06, 0.1][lod - 1]);
        }
      }
    }
  });
  it('bends what bends: a bow with its arrow on the string, a crossbow and a bellows out of a pack as made alone', () => {
    const pack = new PropPack(unpackProps(packProps(propPackData(['longbow', 'crossbow', 'bellows', { id: 'longbow', key: 'far', whole: true }], { lod: 1, atlas: 64 }))));
    const names = (o: Object3D) => Object.keys((o.children[0] as Mesh).morphTargetDictionary ?? {}).sort();
    expect([names(pack.make('longbow')!), names(pack.make('crossbow')!), names(pack.make('bellows')!), names(pack.make('far')!)]).toEqual([['draw'], ['slack'], ['breath'], []]);
    // drawn, the string is at the nock's place a hand's breadth or more behind where it was
    const bow = pack.make('longbow')!, mesh = bow.children[0] as Mesh, on = mesh.geometry.morphAttributes.position![0];
    const most = Math.max(...Array.from({ length: on.count }, (_, i) => Math.hypot(on.getX(i), on.getY(i), on.getZ(i))));
    expect(most).toBeCloseTo((makeProp('longbow').userData.strung as { reach: number }).reach, 1);
    expect(bow.children.map((c) => c.visible), 'the arrow is there while it is drawn').toEqual([true, ...bow.children.slice(1).map(() => false)]);
    expect(bow.children.length).toBeGreaterThan(1);
    expect(pack.make('far')!.children.length).toBe(1);
    pack.dispose();
  });
  it('knows the hand a thing was made for, where that is one hand alone', () => {
    expect([propHand('board'), propHand('pen'), propHand('shield')]).toEqual(['L', 'R', 'L']);
  });
  it('takes the scanner whole: within what a pack gives a thing, with what is on its screen still in front of the pane', () => {
    const count = (o: Object3D) => { let n = 0; o.traverse((m) => { const g = (m as Mesh).geometry; if (g) n += (g.index ? g.index.count : g.getAttribute('position').count) / 3; }); return n; };
    expect(count(makeProp('scanner'))).toBeLessThan(gameSettings({ lod: 1 }).thing);
    for (const lod of [1, 2] as const) {
      const a = propPackData(['scanner'], { lod }).game.things!.find((t) => t.id === 'scanner')!.arrays, [, C, Z] = SCANNER.face;
      const z = (v: number) => a.position[v * 3 + 2], inside = (v: number) => Math.abs(a.position[v * 3]) < SCANNER.w / 2 + 1e-5 && Math.abs(a.position[v * 3 + 1] - C) < SCANNER.h / 2 + 1e-5;
      let marks = 0, pane = -Infinity;
      for (let i = 0; i < a.index.length; i += 3) {
        const v = [a.index[i], a.index[i + 1], a.index[i + 2]];
        if (v.every((k) => inside(k) && z(k) > Z + 0.0002)) marks++;
        else if (v.every((k) => inside(k) && Math.abs(z(k) - Z) < 0.0002)) pane = Math.max(pane, ...v.map(z));
      }
      // two bars of a title, eight strokes of a trace and four blocks, two triangles each: as made at the first level,
      // and at the second, where the thing is thinned and its layers are held apart, still all there over the pane
      if (lod === 1) expect([marks, pane]).toEqual([28, expect.closeTo(Z, 4)]);
      else expect(marks, `level ${lod}`).toBeGreaterThanOrEqual(28);
    }
  });
});
