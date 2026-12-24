import { expect, it } from 'vitest';
import '../src/node';
import { Flexoid, FlexoidConfig, listParts, PRESET_GROUPS, PRESETS, SLOTS, validateConfig } from '../src';
import { BODIES, check } from './kit';

/**
 * The long loops of the suite: every part built, every part built worn out, every preset there and back. Most of its time
 * was theirs, so their tests are dealt out in turn to files that run side by side (`wardrobe1.test.ts` and on, a share
 * each), and what is added to the wardrobe falls to one of them by itself.
 */
export const SHARES = 16;
/** Parts to a test: it has 60 s, on a slow core and beside all the others, and a slot has as many parts as the wardrobe has grown to. */
const RUN = 8;

/** Deals lists out in runs, a run to a test, by turns to the shares; says which run it is where a list has several. */
function dealer(share: number, first = 1) {
  let turn = first - 1;
  return function* <T>(all: T[], size: number): Generator<{ run: [number, T][]; range: string }> {
    for (let from = 0; from < all.length; from += size) {
      if (turn++ % SHARES !== share - 1) continue;
      const to = Math.min(all.length, from + size);
      yield { run: all.slice(from, to).map((item, j) => [from + j, item]), range: all.length > size ? ` (${from + 1} to ${to})` : '' };
    }
  };
}

export function everyPart(share: number): void {
  const deal = dealer(share), others = Object.keys(BODIES).filter((b) => b !== 'default');
  for (const slot of SLOTS) for (const { run, range } of deal(listParts(slot), RUN)) {
    it(`every ${slot} builds a valid mesh, on the usual body and on an extreme one${range}`, () => {
      // every part on the default body, and on one of the others in turn: between them the parts of a slot see every body
      for (const [i, part] of run) for (const bodyName of ['default', others[i % others.length]]) {
        // a false limb is worn where a limb is gone
        const missing = slot === 'falseleg' ? { leg: 'L' as const } : slot === 'falsehand' ? { hand: 'R' as const } : undefined;
        const f = new Flexoid({ body: BODIES[bodyName], parts: { [slot]: part.id }, missing });
        check(f, `${slot}/${part.id} on ${bodyName}`);
        expect(f.getMeshes(slot).length, `${slot}/${part.id} on ${bodyName} produced geometry`).toBeGreaterThan(0);
        f.dispose();
      }
    });
  }
}

/** Cloth tears in these slots; everything else only fades, so one torn build of each is enough. */
const TEARS = ['top', 'bottom', 'cape'];

export function everyPartWorn(share: number): void {
  const deal = dealer(share, 1 + SHARES / 2);
  for (const slot of SLOTS) {
    const tears = TEARS.includes(slot);
    for (const { run, range } of deal(listParts(slot), tears ? RUN : 3 * RUN)) {
      it(`every ${slot} builds worn out${range}`, () => {
        for (const [i, part] of run) {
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
  }
}

export function everyPreset(share: number): void {
  const deal = dealer(share);
  for (const group of PRESET_GROUPS) for (const { run, range } of deal(group.names.filter((n) => !group.everyday.includes(n)), 6)) {
    it(`round-trips the ${group.label} presets through JSON${range}`, () => {
      for (const [i, name] of run) {
        const a = new Flexoid(PRESETS[name]);
        const json = JSON.parse(JSON.stringify(a.toJSON())) as FlexoidConfig;
        // every preset builds and says what it is; every third is built again from what it said
        expect(validateConfig(json).changes, name).toEqual([]);
        if (i % 3 === 0) {
          const b = new Flexoid(json);
          expect(b.toJSON(), name).toEqual(a.toJSON());
          expect(b.stats(), name).toEqual(a.stats());
          b.dispose();
        }
        a.dispose();
      }
    });
  }
}
