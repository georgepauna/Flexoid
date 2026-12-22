// How long a flexoid takes to make and to move, in milliseconds (the middle of several runs, after one to warm up):
// npx tsx scripts/dev/bench.ts [--runs 5] [--only new,game,frame] [Preset ...]
// `new`: the whole figure (its face painted before; the first line is with everything still to do); `face`: the head's
// shapes, when the expression is first asked for; `recolour`: one colour of the top; `game 1`, `game 3`: a game build of
// that level; `first Walk`: a clip baked; `frame`: an update with a clip playing, without drawing.
// Times are of this machine and of one busy with nothing else; compare two runs of it on the same one.
import '../../src/node';
import { Flexoid, PRESETS } from '../../src';

const args = process.argv.slice(2), opt = (name: string, d: string) => { const i = args.indexOf(name); return i < 0 ? d : args.splice(i, 2)[1]; };
const runs = Number(opt('--runs', '5')), only = opt('--only', 'new,game,frame').split(',');
const names = (args.length ? args : ['Farmer', 'Knight', 'Salvager', 'Nurse']);
const middle = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1];
const time = (what: () => void, n = runs, warm = 1) => {
  const t: number[] = [];
  for (let i = -warm; i < n; i++) {
    const t0 = performance.now();
    what();
    if (i >= 0) t.push(performance.now() - t0);
  }
  return middle(t);
};
const rows: Record<string, Record<string, number | string>> = {};
const t0 = performance.now();
new Flexoid(PRESETS[names[0]]).dispose();
console.log(`the first flexoid of a process, ${names[0]}: ${(performance.now() - t0).toFixed(0)} ms`);
for (const name of names) {
  const row: Record<string, number | string> = (rows[name] = {});
  const put = (k: string, v: number, d = 0) => (row[k] = Number(v.toFixed(d)));
  if (only.includes('new')) {
    put('new', time(() => new Flexoid(PRESETS[name]).dispose()));
    const f = new Flexoid(PRESETS[name]);
    put('meshes', f.stats().meshes), put('triangles', f.stats().triangles);
    const g = new Flexoid(PRESETS[name]), s = performance.now();
    void g.expression;
    put('face', performance.now() - s);
    let red = 0;
    put('recolour', time(() => f.setPart('top', { ...(f.toJSON().parts!.top as object), colors: { main: red++ % 2 ? '#aa3322' : '#22aa33' } } as any)));
    f.dispose(), g.dispose();
  }
  if (only.includes('game')) for (const lod of [1, 3] as const) put(`game ${lod}`, time(() => new Flexoid(PRESETS[name], { game: { lod } }).dispose(), Math.min(3, runs)));
  if (only.includes('frame')) {
    const f = new Flexoid(PRESETS[name]);
    void f.expression;
    const s = performance.now();
    f.play('Walk');
    put('first Walk', performance.now() - s);
    const frame = () => { for (let i = 0; i < 200; i++) f.update(1 / 60), f.object.updateMatrixWorld(true), f.getMeshes('body')[0].skeleton.update(); };
    put('frame', time(frame) / 200, 3);
    f.dispose();
  }
}
console.table(rows);
