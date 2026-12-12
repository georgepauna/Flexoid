import { Vector3 } from 'three';
import { Sink, sweep } from '../core/builder';
import { DEG, TAU } from '../core/math';
import { ball, lathe } from '../core/prims';
import { earFrame, LOBE } from '../body/head';
import { Ctx, PartDef, registerPart, Theme } from './types';
import { stand } from './hair';

export const EAR_METAL = (color = '#c9a13c') => ({ label: 'Metal', color, kind: 'metal' as const });
export const EAR_STONE = (color: string) => ({ label: 'Stone', color, kind: 'glass' as const });
/** Worn in one ear: what a part of this slot offers beside the pair. */
export const ONE_EAR: NonNullable<PartDef['variants']> = { left: { label: 'In the left ear only' }, right: { label: 'In the right ear only' } };
/** Jewellery is worn wherever people have had metal and a stone; nobody out in the waste keeps it in an ear. */
const WORLDS: Theme[] = ['ancient', 'historic', 'modern', 'scifi'];
const DOWN = new Vector3(0, -1, 0);

/** An ear that wears something, as `earFrame` has it, with `P` a point of its outline (towards the rim, up, out of its face; the ear's own units), where its lobe is pierced and the faces of the lobe there. */
export interface Lobe extends ReturnType<typeof earFrame> {
  sgn: number;
  P: (back: number, up: number, out: number) => Vector3;
  hole: Vector3;
  front: Vector3;
  behind: Vector3;
}

/** The lobes the part being built hangs in: none under what covers the ears, one where it is made for one ear. */
export function lobes(c: Ctx): Lobe[] {
  if (c.hideEars) return [];
  return [1, -1]
    .filter((sgn) => c.variant !== (sgn > 0 ? 'right' : 'left'))
    .map((sgn) => {
      const f = earFrame(c, sgn);
      const P = (back: number, up: number, out: number) => f.O.clone().addScaledVector(f.back, back * f.es).addScaledVector(f.up, up * f.es).addScaledVector(f.out, out * f.es);
      return { ...f, sgn, P, hole: P(LOBE.back, LOBE.up, (LOBE.front + LOBE.behind) / 2), front: P(LOBE.back, LOBE.up, LOBE.front), behind: P(LOBE.back, LOBE.up, LOBE.behind) };
    });
}

/**
 * Draws one piece of a jewel and says of it what a build that thins must know (`Sink.small`): how big the jewel reads
 * (reference metres), and the rows and columns of the piece's plainest solid, which stay where the jewel does.
 */
export function jewel(sink: Sink, reads: number, draw: () => void, rows: number[] = [], cols: number[] = []): void {
  const g = sink.grids.length / 3;
  draw();
  sink.small.push(g, reads);
  for (const r of rows) sink.frame.push(g, 0, r);
  for (const q of cols) sink.frame.push(g, 1, q);
}
/** Round a turned piece: twelve columns, of which a thinned build keeps six, or four. */
const ROUND = 12, SIX = [0, 2, 4, 6, 8, 10], FOUR = [0, 3, 6, 9];

registerPart({
  id: 'stud',
  slot: 'ears',
  label: 'Ear studs',
  themes: WORLDS,
  about: 'A small stone in a round metal setting on each earlobe; anyone who wears a little jewellery every day.',
  channels: { main: EAR_METAL(), stone: EAR_STONE('#e9e4d6') },
  variants: ONE_EAR,
  build(c) {
    const hd = c.rigid('Head');
    for (const e of lobes(c)) {
      const s = e.U, reads = 0.0086 * s, at = e.front.clone().addScaledVector(e.out, -0.0004 * s);
      // a setting on the front of the lobe with the stone proud of it, and the clasp on the post behind
      jewel(c.m('main'), reads, () => lathe(c.m('main'), [[0, 0], [0.0039 * s, 0], [0.0043 * s, 0.001 * s], [0.0035 * s, 0.002 * s], [0, 0.002 * s]], stand(at, e.out, [1, 1, 1], e.up), hd, { cols: ROUND }), [2], SIX);
      if (!c.torn) jewel(c.m('stone'), reads, () => ball(c.m('stone'), stand(at.clone().addScaledVector(e.out, 0.002 * s), e.out, [0.0031 * s, 0.0024 * s, 0.0031 * s], e.up), hd, { rows: 4, cols: ROUND }), [2], SIX);
      jewel(c.m('main'), 0.0048 * s, () => lathe(c.m('main'), [[0, 0], [0.0024 * s, 0], [0.0024 * s, 0.0014 * s], [0, 0.0014 * s]], stand(e.behind, e.out.clone().negate(), [1, 1, 1], e.up), hd, { cols: ROUND }));
    }
  },
});

/** A hoop's plane: degrees turned to the front from the line of the post, and degrees its foot stands out from under the lobe. */
export const HOOP = { turn: -35, lean: 12 };

registerPart({
  id: 'hoop',
  slot: 'ears',
  label: 'Hoop earrings',
  themes: WORLDS,
  about: 'A plain metal ring through each earlobe, a thumb wide; market women, sailors, fortune tellers, anyone young in town.',
  channels: { main: EAR_METAL() },
  variants: ONE_EAR,
  build(c) {
    // (a number of points that six divide: thinned, the ring is six straight runs)
    const hd = c.rigid('Head'), n = c.detail < 1 ? 12 : 18;
    for (const e of lobes(c)) {
      const s = e.U, R = 0.0105 * s;
      // The ring goes through the lobe and hangs from it. Its plane is the one the post lies in, turned to the back
      // on its outer side, so that it is a ring from in front and from the side and not a line from either; and it
      // leans out from the top, as a ring does that rests on the neck under the ear.
      const flat = new Vector3(e.out.x, 0, e.out.z).normalize(), turn = HOOP.turn * DEG * e.sgn;
      const w = new Vector3(flat.x * Math.cos(turn) - flat.z * Math.sin(turn), 0, flat.x * Math.sin(turn) + flat.z * Math.cos(turn));
      const dn = DOWN.clone().multiplyScalar(Math.cos(HOOP.lean * DEG)).addScaledVector(w, Math.sin(HOOP.lean * DEG));
      const across = w.clone().addScaledVector(dn, -w.dot(dn)).normalize();
      const C = e.hole.clone().addScaledVector(dn, R), pts: Vector3[] = [];
      for (let i = 0; i < n; i++) pts.push(C.clone().addScaledVector(dn, -R * Math.cos((i / n) * TAU)).addScaledVector(across, R * Math.sin((i / n) * TAU)));
      jewel(c.m('main'), 2 * R, () => sweep(c.m('main'), pts, 0.0013 * s, hd, { closed: true, cols: c.detail < 1 ? 4 : 6, up: new Vector3().crossVectors(dn, across) }), [1, 2, 3, 4, 5].map((k) => (k * n) / 6));
    }
  },
});

registerPart({
  id: 'drop',
  slot: 'ears',
  label: 'Drop earrings',
  themes: WORLDS,
  about: 'A stone shaped like a drop, hung under each earlobe on a short metal link; for an evening, a court or a stage.',
  channels: { main: EAR_METAL(), stone: EAR_STONE('#8a1c2a') },
  variants: ONE_EAR,
  build(c) {
    const hd = c.rigid('Head');
    for (const e of lobes(c)) {
      const s = e.U, reads = 0.02 * s;
      // A bead on the front of the lobe, a link down past its foot, and a cap that holds the stone at the end of it:
      // all turned on the one plumb line, bottom to top. Thinned, the metal is the cap and a spike up to the lobe,
      // and the stone four faces above its widest and four below.
      const top = e.front.clone().addScaledVector(e.out, 0.0012 * s), hang = stand(top.clone().addScaledVector(DOWN, 0.0105 * s), new Vector3(0, 1, 0), [s, s, s], e.out);
      jewel(c.m('main'), reads, () => lathe(c.m('main'), [[0, -0.0046], [0.0026, -0.005], [0.0027, -0.0038], [0.0012, -0.0006], [0.0007, 0.0006], [0.0007, 0.0086], [0.0019, 0.0091], [0.0021, 0.0105], [0.0015, 0.0119], [0, 0.0125]], hang, hd, { cols: ROUND }), [2, 4]);
      if (!c.torn) jewel(c.m('stone'), reads, () => lathe(c.m('stone'), [[0, -0.0182], [0.0022, -0.0172], [0.0041, -0.0142], [0.0044, -0.0112], [0.0034, -0.0074], [0.0021, -0.0042], [0, -0.0034]], hang, hd, { cols: ROUND }), [2], FOUR);
    }
  },
});
