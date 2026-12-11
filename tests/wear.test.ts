import { describe, expect, it } from 'vitest';
import { MeshStandardMaterial, SkinnedMesh } from 'three';
import '../src/node';
import { CONDITIONS, Flexoid, FlexoidConfig, listParts, SLOTS } from '../src';
import { BODIES, check } from './kit';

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
  // A test has 60 s, and a slot has as many parts as the wardrobe has grown to: a slot that tears is built in runs
  // of a dozen parts, a test each, so that a new garment is a little more of one test and not the end of one.
  const RUN = 12;
  for (const slot of SLOTS) {
    const tears = TEARS.includes(slot), parts = [...listParts(slot).entries()];
    for (let from = 0; from < parts.length; from += tears ? RUN : parts.length) {
      const run = tears ? parts.slice(from, from + RUN) : parts;
      it(`every ${slot} builds worn out${tears && parts.length > RUN ? `, ${from + 1} to ${from + run.length}` : ''}`, () => {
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
});
