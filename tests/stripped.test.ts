import { describe, expect, it } from 'vitest';
import '../src/node';
import { Animal, getSpecies, strippedAs } from '../src/animals';
import { animalLevels } from '../src/animals/game';
import { Spot } from '../src/animals/paint';

/** The coat's colour at every so many places of the skin, by the form they are on. */
const painted = (a: Animal): { part: string; c: number[] }[] => {
  const { flesh, skin } = a.inside, one = (a as unknown as { painter(): (p: Spot) => void }).painter(), out: { part: string; c: number[] }[] = [];
  for (let i = 0; i < skin.pos.length; i += 21) {
    const p = Object.assign(new Spot(), { x: skin.pos[i], y: skin.pos[i + 1], z: skin.pos[i + 2] });
    flesh.placed(p.x, p.y, p.z, p);
    const part = p.part;
    one(p), out.push({ part, c: [...p.c] });
  }
  return out;
};
const corners = (a: Animal): number => a.meshes.filter((m) => m.name === 'coat').reduce((n, m) => n + m.geometry.getAttribute('position').count, 0);

describe('an animal that has been skinned or plucked', () => {
  it('is said of what has a hide or feathers, and changes nothing of the others', () => {
    expect(['deer', 'bat', 'snake', 'hen', 'snail', 'crab', 'fish', 'octopus'].map((s) => strippedAs(getSpecies(s === 'hen' ? 'chicken' : s)))).toEqual(['skinned', 'skinned', 'skinned', 'plucked', null, null, null, null]);
    const [as, off] = [false, true].map((stripped) => new Animal({ species: 'crab', detail: 0.3, stripped }));
    expect(painted(off)).toEqual(painted(as));
  });

  it('is the same animal on the same bones, flesh behind the head and its own coat on it', () => {
    const [was, now] = [false, true].map((stripped) => new Animal({ species: 'wolf', detail: 0.4, stripped }));
    expect(now.skeleton.bones.map((b) => [b.name, ...b.position.toArray()])).toEqual(was.skeleton.bones.map((b) => [b.name, ...b.position.toArray()]));
    // (it lies as it lay: a game lets the pose go on and draws the other body)
    for (const a of [was, now]) a.play('Dead', { fade: 0 }), a.update(0.5);
    now.skeleton.bones.forEach((b, i) => expect(b.quaternion.angleTo(was.skeleton.bones[i].quaternion), b.name).toBeLessThan(1e-3));
    const a = painted(was), b = painted(now), red = (c: number[]) => c[0] > 1.6 * c[1] && c[0] > 0.35;
    a.forEach((p, i) => { if (p.part === 'head' || p.part === 'muzzle' || p.part === 'paw') expect(b[i]).toEqual(p); });
    const trunk = b.filter((p) => p.part === 'trunk');
    expect(trunk.filter((p) => red(p.c)).length / trunk.length).toBeGreaterThan(0.5);
    // the locks of the back and the breast are gone, those of the head and the tail are not
    expect(corners(now)).toBeLessThan(corners(was) * 0.75);
    expect(corners(now)).toBeGreaterThan(0);
  });

  it('is said while it plays, and taken back', () => {
    const a = new Animal({ species: 'chicken', detail: 0.3 }), feathered = corners(a);
    a.play('Walk', { fade: 0 }), a.update(0.2), a.set({ stripped: true });
    expect(a.current).toBe('Walk');
    expect(corners(a)).toBeLessThan(feathered * 0.4);
    // (the feathers of its head and the arms of its wings are left)
    expect(corners(a)).toBeGreaterThan(0);
    // another colour only paints it again
    const mesh = a.meshes[0];
    a.set({ colors: { plucked: '#ffffff' } });
    expect(a.meshes[0]).toBe(mesh);
    expect(corners(a.set({ stripped: false }))).toBe(feathered);
  });

  it('has a game build of its own, and a sheep has no wool under it', () => {
    const [was, now] = [false, true].map((stripped) => animalLevels({ species: 'sheep', detail: 0.4, stripped }, [2]).levels[0]), wide = (p: ArrayLike<number>) => { let w = 0; for (let i = 0; i < p.length; i += 3) w = Math.max(w, Math.abs(p[i])); return w; };
    expect(now.triangles).toBeGreaterThan(1500);
    expect(wide(now.opaque.position)).toBeLessThan(wide(was.opaque.position) * 0.85);
  });
});
