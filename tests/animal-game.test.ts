import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import '../src/node';
import { Animal } from '../src/animals';
import { AnimalFigure, animalData, packAnimal, unpackAnimal } from '../src/animals/figure';
import { animalLevels } from '../src/animals/game';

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
