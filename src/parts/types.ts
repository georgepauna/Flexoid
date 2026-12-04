import { Vector3 } from 'three';
import { BoneName, Skin } from '../core/bones';
import { loft, LoftOpts, MeshBuilder, rigid, Sink } from '../core/builder';
import { Dims, Rig, TubeName } from '../core/rig';
import { Tube } from '../core/tube';
import { shoulderSkin, ShoulderSkin } from '../body/shoulder';

export const SLOTS = ['hair', 'beard', 'hat', 'glasses', 'top', 'bottom', 'boots', 'gloves', 'cape', 'neck', 'back', 'belt', 'harness', 'arms', 'legs', 'wear'] as const;
export type SlotId = (typeof SLOTS)[number];

export const SLOT_LABELS: Record<SlotId, string> = {
  hair: 'Hair',
  beard: 'Facial hair',
  hat: 'Hat',
  glasses: 'Glasses',
  top: 'Top',
  bottom: 'Bottom',
  boots: 'Boots',
  gloves: 'Gloves',
  cape: 'Cape',
  neck: 'Neckwear',
  back: 'Back',
  belt: 'Belt',
  harness: 'Harness',
  arms: 'Arm gear',
  legs: 'Leg gear',
  wear: 'Wear & tear',
};

/** How a colour channel is shaded. */
export type MatKind = 'cloth' | 'denim' | 'knit' | 'felt' | 'straw' | 'leather' | 'rubber' | 'metal' | 'skin' | 'hair' | 'fur' | 'glass' | 'plastic' | 'eye' | 'glow';

export interface ChannelDef {
  label: string;
  /** Hex colour, or "@skin" / "@hair" / "@eyes" to follow the character palette. */
  color: string;
  kind?: MatKind;
  /** 0..1, only for glass. */
  opacity?: number;
}

/** A stretch of a body tube that a part hides completely (saves triangles). */
export interface Cover {
  tube: TubeName;
  from: number;
  to: number;
}

export interface PartDef {
  id: string;
  slot: SlotId;
  label: string;
  channels: Record<string, ChannelDef>;
  build(c: Ctx): void;
  covers?(c: Ctx): Cover[];
  /** Hats: where the hat sits and how it treats hair. */
  hat?: { line?: number; hair?: 'keep' | 'tuck' | 'hide'; hidesEars?: boolean };
  /** Tags other parts can react to (e.g. "hood", "longsleeve"). */
  tags?: string[];
}

export type Side = 'L' | 'R';

/** Everything a part needs while it draws itself. All lengths are reference metres. */
export class Ctx {
  d: Dims;
  t: Record<TubeName, Tube>;
  /** Mesh density multiplier. */
  detail = 1;
  b!: MeshBuilder;
  worn: Partial<Record<SlotId, PartDef>> = {};
  /** Set while a hat that tucks hair is worn. */
  hatLine: number | null = null;
  hideHair = false;
  hideEars = false;
  /** A hood is up: hair should stay flat and close to the head. */
  hoodUp = false;

  constructor(public rig: Rig) {
    this.d = rig.dims;
    this.t = rig.tubes;
  }

  m(channel: string): Sink {
    return this.b.sink(channel);
  }
  n(cols: number): number {
    return Math.max(6, Math.round(cols * this.detail));
  }
  J(bone: BoneName): Vector3 {
    return this.rig.joints[bone];
  }
  rigid(bone: BoneName): Skin {
    return rigid(bone);
  }
  has(slot: SlotId, tag?: string): boolean {
    const p = this.worn[slot];
    return !!p && (!tag || !!p.tags?.includes(tag));
  }
  /** Run once per side: sgn is +1 for the character's left, -1 for the right. */
  sides(fn: (side: Side, sgn: number, bone: (n: string) => BoneName) => void): void {
    fn('L', 1, (n) => ('Left' + n) as BoneName);
    fn('R', -1, (n) => ('Right' + n) as BoneName);
  }
  tube(name: 'arm' | 'hand' | 'leg' | 'foot', side: Side): Tube {
    return this.t[(name + side) as TubeName];
  }
  loft(channel: string, tube: Tube | TubeName, o: LoftOpts): void {
    const tb = typeof tube === 'string' ? this.t[tube] : tube;
    const defCols: Record<string, number> = { torso: 28, neck: 14, head: 24, arm: 14, hand: 12, leg: 16, foot: 14 };
    const base = defCols[tb.name.replace(/[LR]$/, '')] ?? 16;
    const r = o.rows ?? 18;
    const rows = typeof r === 'function' ? (t: number) => r(t) * this.detail : r * this.detail;
    // whatever is worn over the shoulder moves with it the way the skin does, unless it brings weights of its own
    let skin = o.skin;
    if (!skin && (tb === this.t.torso || tb === this.t.armL || tb === this.t.armR)) {
      const ss = (this.shoulder ??= shoulderSkin(this));
      skin = tb === this.t.torso ? (s, _k, _th, _t, p) => ss.torso(s, p) : (s, _k, _th, _t, p) => ss.arm(s, p);
    }
    loft(this.m(channel), tb, { ...o, skin, cols: this.n(o.cols ?? base), rows });
  }
  private shoulder?: ShoulderSkin;
}

const REGISTRY = new Map<SlotId, Map<string, PartDef>>();
for (const s of SLOTS) REGISTRY.set(s, new Map());

/** Add a part to the catalogue. Your own parts register the same way. */
export function registerPart(def: PartDef): PartDef {
  REGISTRY.get(def.slot)!.set(def.id, def);
  return def;
}
export function getPart(slot: SlotId, id: string | null | undefined): PartDef | undefined {
  return id ? REGISTRY.get(slot)!.get(id) : undefined;
}
export function listParts(slot: SlotId): PartDef[] {
  return [...REGISTRY.get(slot)!.values()];
}
