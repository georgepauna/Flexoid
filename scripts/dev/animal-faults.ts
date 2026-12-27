// What is wrong with an animal, in numbers. `animal-check.ts` prints it for whoever makes one, `tests/animals*.test.ts` want it empty.
import { DEG } from '../../src/core/math';
import { Quaternion, SkinnedMesh, Vector3 } from 'three';
import { Animal } from '../../src/animals/Animal';
import { exportAnimal } from '../../src/animals/export';
import { getSpecies, wearFor } from '../../src/animals/types';

export interface Look {
  breeds?: string[];
  /** The clips gone through; none given: all of them. */
  clips?: string[];
  /** Every breed's clips, not only the first's. */
  all?: boolean;
  detail?: number;
  /** Moments looked at in a clip, at the most (60). */
  moments?: number;
  /** Vertices looked at for what is under the ground (500). */
  points?: number;
}
const SHELLED = new Set<string>(['crawler', 'tentacled']);

/** Calls `say` with everything found: a fault (true), or something to look at. Returns a line about the first breed. */
export async function look(id: string, o: Look, say: (bad: boolean, s: string) => void): Promise<string> {
  const def = getSpecies(id), breeds = Object.keys(def.breeds).filter((b) => !o.breeds || o.breeds.includes(b)), detail = o.detail ?? 0.4;
  let head = '';
  for (const [n, breed] of breeds.entries()) {
    const a = new Animal({ species: id, breed, detail }), { skel, solver, skin } = a.inside, L = solver.L, wet = skel.afloat;
    // meshes
    let tris = 0;
    a.object.traverse((obj) => {
      const m = obj as SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      const g = m.geometry, p = g.getAttribute('position').array, nor = g.getAttribute('normal').array, w = g.getAttribute('skinWeight').array;
      tris += g.index!.count / 3;
      for (let i = 0; i < p.length; i++) if (!isFinite(p[i]) || !isFinite(nor[i])) return say(true, `${breed}: ${m.name} has a vertex that is no number`);
      for (let i = 0; i < w.length; i += 4) if (Math.abs(w[i] + w[i + 1] + w[i + 2] + w[i + 3] - 1) > 1e-3) return say(true, `${breed}: ${m.name} has weights that do not add up to 1`);
    });
    if (skel.names.length > 90) say(true, `${breed}: ${skel.names.length} bones (90 at the most)`);
    let low = Infinity;
    for (let i = 1; i < skin.pos.length; i += 3) low = Math.min(low, skin.pos[i]);
    if (!wet && Math.abs(low) > 0.035 * Math.max(L, 0.3)) say(true, `${breed}: stands ${low > 0 ? 'over' : 'under'} the ground by ${low.toFixed(3)} units`);
    // (a coarse skin loses a thin foot: that is no fault of the animal. A shell is plates, and what hangs from a bell hangs on its own)
    if (!SHELLED.has(def.plan)) for (const p of pieces(skin).slice(1)) if (p.share > 0.06) say(true, `${breed}: ${Math.round(p.share * 100) || 'under 1'}% of the skin has come off the body, round ${p.at.toArray().map((x) => x.toFixed(2))}`);
    // (the skin's go with the square of the detail; what is laid on it, feathers and locks, hardly do)
    const own = a.object.getObjectByName('body') as SkinnedMesh, skinTris = own.geometry.index!.count / 3, full = skinTris / detail ** 2 + (tris - skinTris) / Math.max(detail, 0.7);
    if (full > 120000) say(false, `${breed}: about ${Math.round(full / 1000)}k triangles at full detail`);
    if (n === 0) {
      const box = [0, 1, 2].map((c) => { let lo = Infinity, hi = -Infinity; for (let i = c; i < skin.pos.length; i += 3) (lo = Math.min(lo, skin.pos[i])), (hi = Math.max(hi, skin.pos[i])); return (hi - lo) * a.scale; });
      head = `${skel.names.length} bones, about ${Math.round(full / 1000)}k triangles, ${box.map((v) => v.toFixed(2)).join(' × ')} m (wide, high, long), legs ${a.leg.toFixed(2)} m, places: ${Object.keys(a.anchors).join(' ')}`;
    }
    // (every breed under `all`: a hat that sits on a hen may find no head on a chick)
    if (!n || o.all) {
      const on = (wear: ReturnType<typeof wearFor>) => new Animal({ species: id, breed, detail: Math.min(detail, 0.3), wear: Object.fromEntries(wear.map((w) => [w.slot, w.id])) }).dispose();
      // (in outfits, a thing to a slot: a build for each thing would take most of the time there is; where one will not go on, each by itself says which)
      const all = wearFor(id), slots = [...new Set(all.map((w) => w.slot))].map((s) => all.filter((w) => w.slot === s));
      for (let i = 0; i < Math.max(0, ...slots.map((l) => l.length)); i++) {
        const outfit = slots.flatMap((l) => l[i] ?? []);
        try { on(outfit); } catch (whole) {
          let found = false;
          for (const w of outfit) try { on([w]); } catch (e) { found = true; say(true, `${breed} wearing ${w.id}: ${(e as Error).message}`); }
          if (!found) say(true, `${breed} wearing ${outfit.map((w) => w.id).join(' and ')}: ${(whole as Error).message}`);
        }
      }
    }
    if (n && !o.all) { a.dispose(); continue; }
    // clips
    const names = (o.clips ?? a.clipNames).filter((c) => a.clipNames.includes(c)), step = Math.max(1, Math.floor(skin.pos.length / 3 / (o.points ?? 500))), most = o.moments ?? 60, q = new Vector3(), d = new Vector3();
    for (const c of names) {
      const i = a.info(c), N = Math.min(most, Math.max(24, Math.round(i.duration * 20))), feet: Record<string, Vector3[]> = {}, short: Record<string, number> = {}, when: Record<string, number> = {}, f0 = a.frame(c, 0), tag = n ? `${breed} ${c}` : c;
      if (i.into && !a.clipNames.includes(i.into)) say(true, `${tag}: goes on into ${i.into}, which it does not have`);
      let under = Infinity, where = 0, what = '', jump = 0, jumpAt = '', last: Quaternion[] | null = null, lastRoot: Vector3 | null = null;
      for (let k = 0; k <= N; k++) {
        const u = k / N, f = a.frame(c, i.loop && k === N ? 0.99999 : u);
        for (const l of skel.legs) { (feet[l.id] ??= []).push(solver.bone(l.toe).p.clone()); if (f.short[l.id] > (short[l.id] ?? -1)) (short[l.id] = f.short[l.id]), (when[l.id] = u); }
        if (!isFinite(f.root.x + f.root.y + f.root.z) || f.q.some((r) => !isFinite(r.x + r.y + r.z + r.w))) { say(true, `${tag}: a turn that is no number at ${u.toFixed(2)}`); break; }
        if (!wet && (i.kind !== 'water' || k % 4 === 0)) for (let v = 0; v < skin.pos.length / 3; v += step) {
          q.set(0, 0, 0);
          for (let e = 0; e < 4; e++) { const w = skin.sw[v * 4 + e]; if (!w) continue; const b = skin.si[v * 4 + e], at = skel.at[b]; q.addScaledVector(solver.carry(b, d.set(skin.pos[v * 3] - at.x, skin.pos[v * 3 + 1] - at.y, skin.pos[v * 3 + 2] - at.z)), w); }
          if (q.y < under) (under = q.y), (where = u), (what = skel.names[skin.si[v * 4]]);
        }
        if (last) f.q.forEach((r, b) => { const deg = (2 * Math.acos(Math.min(1, Math.abs(r.dot(last![b])))) * 180) / Math.PI / (i.duration / N); if (deg > jump) (jump = deg), (jumpAt = `${skel.names[b]} at ${u.toFixed(2)}`); });
        // (what is small leaps many leg lengths in a moment: up to 2.5 m a second is only worth a look)
        if (lastRoot && f.root.distanceTo(lastRoot) > 0.4 * L * Math.max(1, (i.duration / N) * 20) && L > 0) say(f.root.distanceTo(lastRoot) > (2.5 * (i.duration / N)) / a.scale, `${tag}: the body jumps ${(f.root.distanceTo(lastRoot) / L).toFixed(2)} leg lengths at ${u.toFixed(2)}`);
        last = f.q;
        lastRoot = f.root;
        if (i.loop && k === N) { const off = Math.max(...f.q.map((r, b) => (2 * Math.acos(Math.min(1, Math.abs(r.dot(f0.q[b])))) * 180) / Math.PI)); if (off > 1.5 || f.root.distanceTo(f0.root) > 0.01) say(true, `${tag}: the loop does not close: ${off.toFixed(1)}° and ${f.root.distanceTo(f0.root).toFixed(3)} apart`); }
      }
      const far = Object.entries(short).filter(([, v]) => v > 0.05);
      if (far.length) say(far.some(([, v]) => v > 0.15), `${tag}: the leg does not reach where the foot is asked: ${far.map(([k, v]) => `${k} ${v.toFixed(2)} at ${when[k].toFixed(2)}`).join(', ')} leg lengths short`);
      // (in the water y = 0 is its surface, but for those that live on the bed)
      if (i.kind === 'water' && !skel.bed) { if (!wet && i.loop && under > -0.03 * Math.max(0.3, L)) say(true, `${tag}: is over the water, ${under.toFixed(3)} units (y = 0 is the surface: APose.draft)`); }
      else if (under < -0.05 * Math.max(0.3, L)) say(under < -0.12 * Math.max(0.3, L), `${tag}: ${(-under).toFixed(3)} units under the ground at ${where.toFixed(2)} (${what})`);
      // (a small thing is quick: what a joint may do goes by the length of its legs, a dog's or longer having the least)
      const quick = Math.min(2.5, Math.max(1, Math.sqrt(0.3 / (L * a.scale))));
      if (jump > 2200 * quick) say(jump > 4200 * quick, `${tag}: ${jumpAt} turns ${Math.round(jump)}° a second`);
      // a foot that is on the ground goes back as fast as the body goes ahead
      if (i.kind === 'move' && Math.abs(i.speed) > 0) for (const l of skel.legs) {
        const p = feet[l.id], dt = i.duration / N, want = -i.speed / a.scale, side = Math.sin((i.heading ?? 0) * DEG) * want, on = Math.cos((i.heading ?? 0) * DEG) * want, floor = skel.at[skel.index[l.toe]].y + 0.004 * L;
        let worst = 0;
        for (let k = 1; k < p.length; k++) if (p[k].y < floor && p[k - 1].y < floor) worst = Math.max(worst, Math.hypot((p[k].z - p[k - 1].z) / dt - on, i.heading ? (p[k].x - p[k - 1].x) / dt - side : 0) / Math.abs(want));
        if (worst > 0.5) { say(false, `${tag}: ${l.id} slides (${Math.round(worst * 100)}% off the ground's speed)`); break; }
      }
    }
    if (n === 0) {
      try { const file = await exportAnimal(a, { animations: names.slice(0, 2) }); if (file.byteLength < 20000) say(true, 'the file is all but empty'); } catch (e) { say(true, `export: ${(e as Error).message}`); }
    }
    a.dispose();
  }
  return head;
}
/** The pieces a skin comes in, each as its share of the whole and its middle: a body has one. */
export function pieces(skin: { pos: ArrayLike<number>; idx: ArrayLike<number> }): { share: number; at: Vector3 }[] {
  const n = skin.pos.length / 3, up = Int32Array.from({ length: n }, (_, i) => i), top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < skin.idx.length; t += 3) for (const e of [1, 2]) up[top(skin.idx[t + e])] = top(skin.idx[t]);
  const all = new Map<number, { share: number; at: Vector3 }>();
  for (let i = 0; i < n; i++) { const r = top(i); let p = all.get(r); if (!p) all.set(r, (p = { share: 0, at: new Vector3() })); p.share++; p.at.add(new Vector3(skin.pos[i * 3], skin.pos[i * 3 + 1], skin.pos[i * 3 + 2])); }
  return [...all.values()].map((p) => ({ share: p.share / n, at: p.at.multiplyScalar(1 / p.share) })).sort((a, b) => b.share - a.share);
}

/** Legs grown together: skin with corners on two of them, and how far it is drawn out when they part. Only the full mesh shows it, so it takes a second a breed. */
export function webs(id: string, say: (bad: boolean, s: string) => void): void {
  for (const breed of Object.keys(getSpecies(id).breeds)) {
    const a = new Animal({ species: id, breed, detail: 1 }), { skel, skin, solver } = a.inside, n = skin.pos.length / 3, of = new Int8Array(n).fill(-1), T: number[] = [], d = new Vector3();
    const leg = skel.names.map((_, b) => { for (let i = b; i >= 0; i = skel.parent[i]) { const k = skel.legs.findIndex((l) => l.toe === skel.names[i] || l.bones.includes(skel.names[i])); if (k >= 0) return k; } return -1; });
    for (let v = 0; v < n; v++) { const w: number[] = []; for (let e = 0; e < 4; e++) { const k = leg[skin.si[v * 4 + e]]; if (k >= 0) w[k] = (w[k] ?? 0) + skin.sw[v * 4 + e]; } w.forEach((x, k) => x > 0.6 && (of[v] = k)); }
    for (let t = 0; t < skin.idx.length; t += 3) { const s = [0, 1, 2].map((c) => of[skin.idx[t + c]]).filter((k) => k >= 0); if (s.length > 1 && Math.min(...s) !== Math.max(...s)) T.push(t); }
    const at = (v: number): Vector3 => { const q = new Vector3(); for (let e = 0; e < 4; e++) { const w = skin.sw[v * 4 + e]; if (!w) continue; const b = skin.si[v * 4 + e], r = skel.at[b]; q.addScaledVector(solver.carry(b, d.set(skin.pos[v * 3] - r.x, skin.pos[v * 3 + 1] - r.y, skin.pos[v * 3 + 2] - r.z)), w); } return q; };
    let worst = 0, what = '';
    if (T.length) for (const c of ['Walk', 'Run', 'Sit', 'Lie'].filter((c) => a.clipNames.includes(c))) for (let k = 0; k < 10; k++) { a.frame(c, k / 10); for (const t of T) { const [x, y, z] = [0, 1, 2].map((e) => at(skin.idx[t + e])), l = Math.max(x.distanceTo(y), y.distanceTo(z), z.distanceTo(x)); if (l > worst) (worst = l), (what = `${c} at ${k / 10}, ${skel.names[skin.si[skin.idx[t] * 4]]}`); } }
    if (!SHELLED.has(getSpecies(id).plan)) for (const p of pieces(skin).slice(1)) if (p.share > 0.004) say(true, `${breed}: ${(p.share * 100).toFixed(1)}% of the skin has come off the body, round ${p.at.toArray().map((x) => x.toFixed(2))}`);
    if (worst > 0.12) say(T.length > 4 && worst > 0.35, `${breed}: two legs are grown together, their skin is drawn out to ${worst.toFixed(2)} units (${what}, ${T.length} triangles)`);
    a.dispose();
  }
}
