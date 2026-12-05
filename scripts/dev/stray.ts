// Dev tool: find geometry that has come off the character. For every part (alone on three bodies, at three
// wear levels) it measures how far the part's furthest vertex is from the bare body in the bind pose, and
// counts non-finite vertices. A unit vector used as an offset puts a buckle a metre away; this finds it.
//   npx tsx scripts/dev/stray.ts [slot | slot/id] [limit in metres, default 0.2]
// Capes, long staffs and wide brims are legitimately far out: raise the limit or read the list with that in mind.
import '../../src/node';
import { BodyParams, Flexoid, listParts, SlotId, SLOTS } from '../../src';

const [onlySlot, onlyId] = (process.argv[2] ?? '').split('/');
const limit = +(process.argv[3] || 0.2);
const BODIES: Partial<BodyParams>[] = [{}, { height: 1.98, shoulders: 1.3, chest: 1.3, waist: 1.14, belly: 0.12, arms: 1.5, legs: 1.24 }, { height: 1.55, shoulders: 0.85, chest: 0.88, waist: 0.85, arms: 0.8, legs: 0.82 }];
let found = 0;
BODIES.forEach((body, bi) => {
  const bv: number[] = [];
  for (const m of new Flexoid({ body }).getMeshes('body')) {
    const a = m.geometry.getAttribute('position');
    for (let i = 0; i < a.count; i += 3) bv.push(a.getX(i), a.getY(i), a.getZ(i));
  }
  for (const condition of ['pristine', 'ragged', 'torn'] as const) {
    for (const slot of SLOTS as readonly SlotId[]) {
      if (onlySlot && slot !== onlySlot) continue;
      for (const p of listParts(slot)) {
        if (onlyId && p.id !== onlyId) continue;
        const f = new Flexoid({ body, condition, parts: { [slot]: p.id } });
        for (const m of f.getMeshes(slot)) {
          const a = m.geometry.getAttribute('position');
          let worst = 0;
          let nan = 0;
          for (let i = 0; i < a.count; i += 2) {
            const x = a.getX(i);
            const y = a.getY(i);
            const z = a.getZ(i);
            if (!Number.isFinite(x + y + z)) {
              nan++;
              continue;
            }
            let best = Infinity;
            for (let j = 0; j < bv.length; j += 3) best = Math.min(best, (bv[j] - x) ** 2 + (bv[j + 1] - y) ** 2 + (bv[j + 2] - z) ** 2);
            worst = Math.max(worst, best);
          }
          worst = Math.sqrt(worst);
          if (worst > limit || nan) {
            found++;
            console.log(`${condition} body${bi} ${m.name} (${p.id}) furthest ${worst.toFixed(3)} m, non-finite ${nan}`);
          }
        }
        f.dispose();
      }
    }
  }
});
console.log(found ? `${found} meshes over ${limit} m` : 'nothing stray');
