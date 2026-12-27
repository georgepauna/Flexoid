import { describe, expect, it } from 'vitest';
import { Line3, Quaternion, Vector3 } from 'three';
import '../src/node';
import { Animal } from '../src/animals';
import { AnimalFigure, animalData, packAnimal, unpackAnimal } from '../src/animals/figure';
import { animalLevels } from '../src/animals/game';
import { animalPlaces, woundSize } from '../src/animals/places';
import { bareOf, type Ground, layPatches, PATCH_SITES } from '../src/patch';

describe('the game build of an animal', () => {
  // one with wool on four legs, and one with six legs, wings that are no grid, and less than half a metre high
  for (const [species, budget] of [['sheep', [8000, 4000, 2000]], ['bee', [2000, 1000, 600]]] as const)
    it(`is one mesh that keeps to its triangles: ${species}`, () => {
      const { levels, animal } = animalLevels({ species }), bones = animal.skeleton.bones.length;
      expect(levels.map((l) => l.lod)).toEqual([1, 2, 3]);
      levels.forEach((l, i) => {
        const a = l.opaque, n = a.position.length / 3;
        expect(l.triangles).toBeLessThanOrEqual(budget[i]);
        expect(l.triangles).toBeGreaterThan(budget[i] * 0.6);
        expect(l.triangles).toBe((a.index.length + (l.glass?.index.length ?? 0)) / 3);
        expect(l.atlas.length).toBe(l.side * l.side * 4);
        for (const v of a.index) if (v >= n) expect.fail(`a corner ${v} of ${n}`);
        for (let v = 0; v < n; v++) {
          let all = 0;
          for (let k = 0; k < 4; k++) { all += a.skinWeight[v * 4 + k]; if (a.skinIndex[v * 4 + k] >= bones) expect.fail('a bone that is not there'); }
          if (all !== 255) expect.fail(`the weights of ${v} are ${all}`);
        }
        for (let k = 0; k < n * 2; k++) if (!(a.uv![k] >= 0 && a.uv![k] <= 1)) expect.fail('a place outside the picture');
      });
      // (as large and in the same place at every level, but for what a hair is long)
      const box = (p: ArrayLike<number>, e: number) => { let lo = Infinity, hi = -Infinity; for (let i = e; i < p.length; i += 3) (lo = Math.min(lo, p[i])), (hi = Math.max(hi, p[i])); return [lo, hi]; };
      for (const l of levels) for (let e = 0; e < 3; e++) box(l.opaque.position, e).forEach((v, k) => expect(Math.abs(v - box(animal.meshes[0].geometry.getAttribute('position').array, e)[k]), `${l.lod} ${e}`).toBeLessThan(0.35 * animal.leg + 0.12));
      expect(animalLevels({ species }, [1], 256).levels[0].side).toBe(256);
    });
});

describe('an animal that moves without its body', () => {
  const boar = new Animal({ species: 'boar', detail: 0.4 }), data = unpackAnimal(packAnimal(animalData(boar, ['Idle', 'Walk', 'Attack', 'Gore', 'Die', 'Dead'])));
  const place = new Vector3(), other = new Vector3();
  const apart = (a: AnimalFigure): number => {
    a.object.updateMatrixWorld(true);
    boar.object.updateMatrixWorld(true);
    return Math.max(...a.bones.map((b, i) => place.setFromMatrixPosition(b.matrixWorld).distanceTo(other.setFromMatrixPosition(boar.skeleton.bones[i].matrixWorld))));
  };
  it('stands as the whole one does, clip after clip', () => {
    const one = new AnimalFigure(data);
    expect(one.bones.map((b) => b.name)).toEqual(boar.skeleton.bones.map((b) => b.name));
    for (const clip of ['Walk', 'Attack', 'Die']) {
      boar.play(clip), one.play(clip);
      for (let i = 0; i < 90; i++) boar.update(1 / 30), one.update(1 / 30);
      expect(apart(one), clip).toBeLessThan(1e-9);
    }
    // (it died, and went on into lying there)
    expect(one.current).toBe('Dead');
    expect(() => one.play('Run')).toThrow('was not kept with a clip "Run"');
  });
  it('tells the marks of its clip as they are passed, each once', () => {
    const one = new AnimalFigure(data), told = (clip: string, n: number) => { one.play(clip); return Array.from({ length: n }, () => one.update(1 / 60)).flat(); };
    expect(told('Attack', 200).map((m) => m.kind)).toEqual(['bite']);
    const gore = told('Gore', 300);
    expect(gore.map((m) => m.kind)).toEqual(['hit', 'again']);
    for (const m of gore) expect(m.at).toBe(boar.info('Gore').marks[m.kind]);
  });
  it('looks at a point with its neck, its head and its eyes, and leaves nothing of that behind', () => {
    const one = new AnimalFigure(data), eye = one.bones[data.look.eyes[0]], q = new Quaternion(), rest = eye.quaternion.clone();
    const off = (at: Vector3): number => { one.object.updateMatrixWorld(true); return new Vector3(0, 0, 1).applyQuaternion(eye.getWorldQuaternion(q)).angleTo(at.clone().sub(one.eye())) * 57.3; };
    one.play('Idle', { fade: 0 });
    for (const at of [new Vector3(3, 0.4, 2), new Vector3(-2, 0.1, 2.5), new Vector3(0.5, 2, 3)]) {
      one.watched = at;
      for (let i = 0; i < 90; i++) one.update(1 / 60);
      expect(off(at), `${at.toArray()}`).toBeLessThan(6);
    }
    one.watched = null;
    for (let i = 0; i < 200; i++) one.update(1 / 60);
    boar.play('Idle', { fade: 0 }), one.play('Idle', { fade: 0 }), boar.update(0.3), one.update(0.3);
    expect(apart(one)).toBeLessThan(1e-9);
    one.stop();
    expect(eye.quaternion.angleTo(rest)).toBeLessThan(1e-6);
  });
});

describe('an animal in a fight', () => {
  const kept = ['Idle', 'Walk', 'LungeReady', 'LungeHold', 'LungeStrike', 'IdleHurt', 'WalkBadly'], wolf = new Animal({ species: 'wolf', detail: 0.4 }), data = unpackAnimal(packAnimal(animalData(wolf, kept)));
  const at = new Vector3(), places = (a: AnimalFigure): Vector3[] => { a.object.updateMatrixWorld(true); return a.bones.map((b) => new Vector3().setFromMatrixPosition(b.matrixWorld)); };
  const most = (a: Vector3[], b: Vector3[]) => Math.max(...a.map((p, i) => p.distanceTo(b[i])));
  it('says of an attack when it lands, when it is over and how far it gets, and winds up as long as is wished', () => {
    const c = data.clips.find((x) => x.name === 'LungeStrike')!, blow = c.blow!;
    expect(blow).toMatchObject({ by: 'teeth', weight: 'heavy' });
    expect(blow.at).toBeGreaterThan(0), expect(blow.free).toBeGreaterThan(blow.at), expect(blow.free).toBeLessThanOrEqual(c.duration), expect(blow.reach).toBeGreaterThan(data.body.length * 0.5);
    expect(Object.values(c.marks)).toContain(blow.at);
    for (const seconds of [0.5, 1.5, 2.5]) {
      const one = new AnimalFigure(data);
      one.play('LungeReady', { fade: 0 });
      let was: Vector3[] | null = null, jump = 0, struck = -1;
      for (let i = 0, held = 0; i < 400; i++) {
        const before = one.current, marks = one.update(1 / 60), now = places(one);
        if (was) jump = Math.max(jump, most(was, now));
        was = now;
        if (one.current === 'LungeHold' && (held += 1 / 60) >= seconds) one.play('LungeStrike', { fade: 0.08 });
        if (before === 'LungeStrike' && marks.length) struck = Math.max(struck, one.time);
      }
      // (a paw of it goes at 12 m/s as it springs: no more than that in a frame)
      expect(jump, `held ${seconds}`).toBeLessThan(0.25);
      expect(struck).toBeGreaterThan(0);
    }
  });
  it('flinches from every side over a walk that goes on, with its feet where they were, and nothing of it is left', () => {
    const one = new AnimalFigure(data), other = new AnimalFigure(data), head = data.look.head, feet = data.names.flatMap((n, i) => (/Paw|Toe/.test(n) ? [i] : []));
    one.play('Walk', { fade: 0 }), other.play('Walk', { fade: 0 });
    for (const [from, away] of [[0, [0, 0, -1]], [90, [-1, 0, 0]], [180, [0, 1, 0]], [-90, [1, 0, 0]]] as const) {
      one.flinch(from);
      let far = 0, slid = 0;
      for (let i = 0; i < 40; i++) {
        one.update(1 / 60), other.update(1 / 60);
        const a = places(one), b = places(other);
        far = Math.max(far, at.copy(a[head]).sub(b[head]).dot(new Vector3(...away)));
        for (const f of feet) slid = Math.max(slid, a[f].distanceTo(b[f]));
      }
      expect(far, `from ${from}`).toBeGreaterThan(0.02);
      expect(slid, `from ${from}`).toBeLessThan(0.05);
      expect(most(places(one), places(other))).toBeLessThan(1e-9);
      expect(one.current).toBe('Walk');
    }
  });
  it('loses what breaks off its kind when it is hurt, and more of it when it is badly hurt, with nothing made again', () => {
    const big = animalData(new Animal({ species: 'gatebreaker', detail: 0.4 }), ['Idle', 'KickStrike', 'JabStrike', 'StampStrike']), one = new AnimalFigure(big), { hurt, badly } = big.breaks, there = (some: number[]) => some.map((b) => one.bones[b].scale.x);
    expect(hurt.length).toBeGreaterThan(1), expect(badly.length).toBeGreaterThan(1);
    one.play('Idle'), one.update(0.1);
    for (const [how, a, b] of [['hurt', 0, 1], ['badly', 0, 0], ['hurt', 0, 1], ['whole', 1, 1]] as const) {
      one.condition = how, one.update(0.1);
      expect(new Set(there(hurt)), how).toEqual(new Set([a])), expect(new Set(there(badly)), how).toEqual(new Set([b]));
    }
    // it kicks at whoever is behind it, and what it says of how far that gets is seen on its body: beyond its hind legs, within its length
    const kick = big.clips.find((c) => c.name === 'KickStrike')!.blow!, jab = big.clips.find((c) => c.name === 'JabStrike')!.blow!, hind = -big.at[big.names.indexOf('LeftToe') * 3 + 2];
    expect(kick.to).toBe(180), expect(jab.to).toBeUndefined();
    expect(kick.reach).toBeGreaterThan(hind * 1.5), expect(kick.reach).toBeLessThan(big.body.length);
    expect(jab.reach).toBeGreaterThan(big.at[big.names.indexOf('Head') * 3 + 2] * 1.2), expect(jab.reach).toBeLessThan(big.body.length);
  });
  it('is hurt, and worse, and whole again, as it plays', () => {
    const one = new AnimalFigure(data);
    one.play('Walk');
    for (let i = 0; i < 20; i++) one.update(1 / 60);
    one.condition = 'badly';
    expect(one.current).toBe('WalkBadly');
    // (what was not kept of it is the next that was, or what was asked for)
    one.play('Idle'), expect(one.current).toBe('IdleHurt');
    one.play('LungeReady'), expect(one.current).toBe('LungeReady');
    one.condition = 'whole', one.play('Walk'), expect(one.current).toBe('Walk');
  });
  it('has its skin in the shapes it can be hit in, and wounds that lie on it', () => {
    for (const species of ['wolf', 'snake', 'chicken']) {
      const animal = species === 'wolf' ? wolf : new Animal({ species, detail: 0.4 }), { body, height } = animalData(animal, ['Idle']), pos = animal.meshes[0].geometry.getAttribute('position'), lines = body.shapes.map((s) => new Line3(new Vector3(...s.from), new Vector3(...s.to)));
      let inside = 0;
      for (let i = 0; i < pos.count; i++) { at.fromBufferAttribute(pos, i); if (lines.some((l, k) => l.closestPointToPoint(at, true, new Vector3()).distanceTo(at) < body.shapes[k].r + 0.03 * height)) inside++; }
      expect(inside / pos.count, species).toBeGreaterThan(0.85);
      expect(body.width).toBeLessThan(body.length);
    }
    const { levels, animal } = animalLevels({ species: 'wolf' }, [2]), { body } = animalData(animal, ['Idle']), level = levels[0];
    const ground: Ground = { K: woundSize(body.shapes), white: level.white, meshes: [level.opaque], bare: [bareOf(level.opaque, level.coat)], joints: [], places: animalPlaces(animal, body.shapes), lod: 2 };
    const laid = layPatches(ground, PATCH_SITES.flatMap((where) => (['L', 'R'] as const).map((side) => ({ what: 'cut' as const, where, side, bleeds: true }))));
    expect(laid.missed).toEqual([]);
    expect(laid.meshes[0]!.index.length / 3).toBeGreaterThan(200);
  });
});
