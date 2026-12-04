import { Ctx, Cover, registerPart } from './types';
import { band, FRONT, LAYER, near } from './util';

/** A round neckline that dips a little at the front. `depth` deepens the scoop. */
export function neckline(c: Ctx, depth = 0): (theta: number) => number {
  const t = c.t.torso;
  return (theta) => t.m('neckBase', -0.016 - (0.014 + depth) * near(theta, FRONT, 1.3));
}

/** Sleeves on both arms, from inside the shoulder to a point on the arm tube. */
export function sleeves(c: Ctx, channel: string, to: number, offset: number | ((k: number, theta: number, t: number) => number), lip = 0.006): void {
  c.sides((side) => c.loft(channel, c.tube('arm', side), { from: 0, to, offset, lipEnd: lip, rows: 24 }));
}

export const armCover = (to: number): Cover[] => [
  { tube: 'armL', from: 0, to: to - 0.03 },
  { tube: 'armR', from: 0, to: to - 0.03 },
];

registerPart({
  id: 'tee',
  slot: 'top',
  label: 'T-shirt',
  channels: { main: { label: 'Fabric', color: '#d9534a' }, trim: { label: 'Collar', color: '#f2efe8' } },
  build(c) {
    const t = c.t.torso;
    const neck = neckline(c);
    c.loft('main', 'torso', { from: () => t.m('hips', 0.03), to: neck, offset: LAYER.top, lipStart: 0.006, rows: 30 });
    c.loft('trim', 'torso', { from: (th) => neck(th) - 0.012, to: (th) => neck(th) + 0.004, steps: 4, offset: (k) => LAYER.top + 0.004 * Math.sin(Math.PI * k) });
    sleeves(c, 'main', c.t.armL.m('bicep', 0.02), (k) => LAYER.top + 0.004 * k);
  },
  covers: (c) => [{ tube: 'torso', from: c.t.torso.m('hips', 0.06), to: c.t.torso.m('collar', -0.02) }, ...armCover(c.t.armL.m('bicep', 0.02))],
});
