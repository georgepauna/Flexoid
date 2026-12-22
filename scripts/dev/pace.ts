import '../../src/node';
import { Flexoid, mannerOf } from '../../src';
// the speed each kind of body makes of the gaits: `npx tsx scripts/dev/pace.ts`
for (const person of [{}, { age: 'child' }, { age: 'elder' }, { build: 'heavy' }, { age: 'elder', build: 'heavy' }] as const) {
  const f = new Flexoid(person as any);
  const m = mannerOf(f.rig.params);
  console.log(JSON.stringify(person).padEnd(34), `old ${m.old.toFixed(2)} heavy ${m.heavy.toFixed(2)} young ${m.young.toFixed(2)}`, (['Amble', 'Walk', 'Stride', 'Jog', 'Run', 'Sprint', 'Soaring'] as const).map((n) => `${n} ${(f.getClip(n).userData.speed as number).toFixed(2)}`).join('  '));
}
