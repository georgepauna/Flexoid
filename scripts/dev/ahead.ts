// Where a gesture strikes, over gaits: seen from above, the way from shoulder to hand and the weapon at the mark; and how far the chest turns before it and after.
import '../../src/node';
import { Vector3 } from 'three';
import { CLIP_INFO, Flexoid, type ClipName } from '../../src';
const names = (process.argv[2] ?? 'CutQuick,HewQuick,StaffQuick,StabQuick,PunchQuick,CastQuick,BurstQuick,ChannelQuick').split(',') as ClipName[];
const gaits = [null, 'Walk', 'Run', 'PaceLeft', 'PaceRight', 'RunLeft', 'RunRight', 'JogBackLeft', 'PaceBack'] as (ClipName | null)[];
const f = new Flexoid({}), D = Math.PI / 180, at = (b: string) => f.getBone(b as never).getWorldPosition(new Vector3());
const over = (v: Vector3) => (Math.atan2(v.x, v.z) / D).toFixed(0).padStart(4), deep = (v: Vector3) => (Math.asin(v.y / v.length()) / D).toFixed(0);
for (const n of names) for (const g of gaits) {
  const m = CLIP_INFO[n].marks?.find((m) => m.kind === 'strike' || m.kind === 'launch')?.t ?? 1; let worst = '', lo = 0, hi = 0, hits = 0, off = 0;
  for (const phase of [0, 0.25, 0.5, 0.75]) {
    f.stop(); if (g) f.play(g, { fade: 0, at: phase * CLIP_INFO[g].duration }), f.gesture(n, { fade: 0.1 }); else f.play(n, { fade: 0 });
    f.onMark = (k) => k.kind !== 'step' && hits++;
    let t = 0, was = 0;
    while (t < CLIP_INFO[n].duration) {
      f.update(1 / 60), (t += 1 / 60), f.object.updateMatrixWorld(true);
      const c = new Vector3(0, 0, 1).transformDirection(f.getBone('Chest').matrixWorld), y = Math.atan2(c.x, c.z) / D;
      if (t < m) lo = Math.min(lo, y); else hi = Math.max(hi, y);
      if (was < m && t >= m) {
        const hand = at('RightHand').sub(at('RightUpperArm')), blade = new Vector3(0, 1, 0).transformDirection(f.grips.R.matrixWorld);
        const o = Math.abs(Math.atan2(hand.x, hand.z) / D); off = Math.max(off, o);
        worst += ` ${over(hand)}/${over(blade)}`;
        if (phase === 0) worst += ` (up ${deep(hand)}/${deep(blade)}, chest ${y.toFixed(0)})`;
      }
      was = t;
    }
  }
  console.log(n.padEnd(12), String(g).padEnd(11), 'hand/weapon', worst, '| chest', lo.toFixed(0), 'to', hi.toFixed(0), '| marks', hits);
}
