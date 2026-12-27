import '../src/node';
import { describe, expect, it } from 'vitest';
import { Flexoid, type FlexoidConfig, layPatches, type Patch, PATCH_KINDS, PATCH_SITES, unpackGame, packGame, PRESETS, woundsOf } from '../src';
import { bareOf, type Ground } from '../src/patch';
import type { GameData } from '../src/game/data';
import { PlayFigure } from '../src/play';
import { BONE_NAMES } from '../src/core/bones';

const WHO: FlexoidConfig = { parts: { hair: 'bun', top: 'tee', bottom: 'briefs', boots: 'shoes' } };
const joints = (f: Flexoid) => BONE_NAMES.flatMap((b) => f.rig.joints[b].toArray().map((x) => x * f.rig.K));
const groundOf = (f: Flexoid, d: GameData, lod: number): Ground => {
  const meshes = [d.opaque, ...(d.face ? [d.face] : [])];
  return { K: d.K, faceted: d.faceted, white: d.white, tone: d.tone, joints: joints(f), lod, meshes, bare: meshes.map((a) => bareOf(a, d.skin)) };
};

const placeOf = (a: { position: ArrayLike<number> }, v: number) => [0, 1, 2].map((k) => a.position[v * 3 + k]);
/** How far a place is from a triangle. */
function off(p: number[], a: number[], b: number[], c: number[]): number {
  const sub = (x: number[], y: number[]) => x.map((v, k) => v - y[k]), dot = (x: number[], y: number[]) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), bp = sub(p, b), cp = sub(p, c);
  const at = (s: number, t: number) => Math.hypot(...ap.map((x, k) => x - s * ab[k] - t * ac[k]));
  const d1 = dot(ab, ap), d2 = dot(ac, ap), d3 = dot(ab, bp), d4 = dot(ac, bp), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d1 <= 0 && d2 <= 0) return at(0, 0);
  if (d3 >= 0 && d4 <= d3) return at(1, 0);
  if (d6 >= 0 && d5 <= d6) return at(0, 1);
  const va = d3 * d6 - d5 * d4, vb = d5 * d2 - d1 * d6, vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(d1 / (d1 - d3), 0);
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(0, d2 / (d2 - d6));
  if (va <= 0 && d4 >= d3 && d5 >= d6) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return at(1 - w, w); }
  return at(vb / (va + vb + vc), vc / (va + vb + vc));
}

describe('wounds and bandages', () => {
  it('lie on the surface at every place, of every kind, at each level and in the faceted look', () => {
    for (const style of ['inked', 'faceted'] as const) {
      const data = Flexoid.gameData({ ...WHO, style }, [{ lod: 1, face: true }, { lod: 3 }], 64), f = Flexoid.fromGameData(data);
      [data, data.further![0]].forEach((d, i) => {
        const ground = groundOf(f, d, i ? 3 : 1);
        for (const [n, where] of PATCH_SITES.entries()) for (const side of ['L', 'R'] as const) {
          const what = PATCH_KINDS[(n + (side === 'L' ? 0 : 2)) % PATCH_KINDS.length], { meshes, missed } = layPatches(ground, [{ what, where, side, bleeds: n % 2 === 0 }]);
          expect([what, where, side, missed, meshes.some(Boolean)]).toEqual([what, where, side, [], true]);
          meshes.forEach((a, m) => {
            if (!a) return;
            // each corner a hair off the surface, no further than linen is thick (and further off at the coarsest level, which is seen from thirty metres)
            const g = ground.meshes[m], many = a.position.length / 3;
            for (let v = 0; v < many; v += 11) {
              const p = placeOf(a, v);
              let near = Infinity;
              for (let t = 0; t < g.index.length; t += 3) {
                const c = [0, 1, 2].map((q) => placeOf(g, g.index[t + q]));
                if (Math.abs(c[0][1] - p[1]) < 0.3) near = Math.min(near, off(p, c[0], c[1], c[2]));
              }
              expect(near, `${what} ${where} ${side}`).toBeLessThan(what !== 'bandage' ? 0.006 : i ? 0.028 : 0.01);
              expect([0, 1, 2, 3].reduce((x, k) => x + a.skinWeight[v * 4 + k], 0)).toBe(255);
            }
            for (const x of a.position) if (!Number.isFinite(x)) throw new Error('a corner that is nowhere');
          });
        }
      });
    }
  });

  it('are put on and taken off without anything being made again, and stay on at another level', () => {
    const f = new Flexoid(WHO, { game: [{ lod: 1, face: true }, { lod: 2 }] }), on = () => f.object.children.filter((o) => o.name === 'patch'), body = f.object.children.find((o) => o.name === 'game_opaque');
    const list: Patch[] = [{ what: 'cut', where: 'cheek', bleeds: true }, { what: 'bandage', where: 'thigh', side: 'R' }];
    expect(on()).toHaveLength(0);
    expect(f.patch(list)).toEqual([]);
    // (the cheek is on the face, which moves by itself)
    expect(on()).toHaveLength(2);
    expect(on().some((m) => Object.keys((m as { morphTargetDictionary?: object }).morphTargetDictionary ?? {}).length > 0)).toBe(true);
    expect(f.object.children).toContain(body);
    f.setLevel(1);
    expect(on().length).toBeGreaterThan(0);
    f.setLevel(0);
    expect(on()).toHaveLength(2);
    f.patch([]);
    expect(on()).toHaveLength(0);
    // a limb that is not there has none
    const lame = new Flexoid({ ...WHO, missing: { leg: 'L', legAt: 'thigh' } }, { game: true });
    expect(lame.patch([{ what: 'cut', where: 'shin' }, { what: 'cut', where: 'shin', side: 'R' }]).map((p) => p.side)).toEqual([undefined]);
    // and a figure of the light door has them from its build alone
    const light = new PlayFigure(unpackGame(packGame(Flexoid.gameData(WHO, { lod: 2 }, 64))));
    expect(light.patch(list)).toEqual([]);
    for (const x of [f, lame, light]) x.dispose();
  });

  it('go from hurt to badly hurt with nothing healed or moved, the same for the same seed', () => {
    for (const bleeds of [true, false]) {
      const hurt = woundsOf('hurt', { bleeds, seed: 5 }), badly = woundsOf('badly', { bleeds, seed: 5 });
      expect(woundsOf('whole')).toEqual([]);
      expect(badly.slice(0, hurt.length)).toEqual(hurt);
      expect(badly.length).toBeGreaterThan(hurt.length + 3);
      expect(badly.every((p) => p.bleeds === bleeds)).toBe(true);
      expect(woundsOf('hurt', { bleeds, seed: 6 })).not.toEqual(hurt);
    }
  });
  it('a bandage goes round the thigh under a skirt, and no scrap of it lies on that', () => {
    const d = Flexoid.gameData(PRESETS.Farmer, [{ lod: 1, face: true }], 64), g = groundOf(Flexoid.fromGameData(d), d, 1), ring = layPatches(g, [{ what: 'bandage', where: 'thigh' }]);
    expect(ring.missed).toEqual([]);
    // (what goes round a leg is no further from its middle than the skirt is before it)
    const [knee, hip] = ['LeftLowerLeg', 'LeftUpperLeg'].map((b) => BONE_NAMES.indexOf(b as (typeof BONE_NAMES)[number]) * 3), at = [0, 2].map((k) => (g.joints[knee + k] + g.joints[hip + k]) / 2);
    for (const a of ring.meshes) for (let v = 0; a && v < a.position.length; v += 3) expect(Math.hypot(a.position[v] - at[0], a.position[v + 2] - at[1])).toBeLessThan(0.14);
  });
});
