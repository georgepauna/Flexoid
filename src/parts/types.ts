import { Vector3 } from 'three';
import { BoneName, Skin } from '../core/bones';
import { loft, LoftOpts, MeshBuilder, rigid, Sink } from '../core/builder';
import { Dims, Rig, TubeName } from '../core/rig';
import { Tube } from '../core/tube';
import { shoulderSkin, ShoulderSkin } from '../body/shoulder';
import { Limb, Tears } from './tear';

export const SLOTS = ['hair', 'beard', 'hat', 'glasses', 'top', 'bottom', 'boots', 'gloves', 'cape', 'neck', 'back', 'belt', 'harness', 'arms', 'legs', 'mask', 'shoulders', 'hip', 'wear'] as const;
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
  mask: 'Mask',
  shoulders: 'Shoulders',
  hip: 'Hip',
  wear: 'Wear & tear',
};

/** The kinds of world a part belongs in. A part with no theme goes anywhere. */
export const THEMES = ['historic', 'modern', 'scifi', 'wasteland'] as const;
export type Theme = (typeof THEMES)[number];
export const THEME_LABELS: Record<Theme, string> = { historic: 'Historic & fantasy', modern: 'Present day', scifi: 'Sci-fi', wasteland: 'Wasteland' };

/** How a colour channel is shaded. */
export type MatKind = 'cloth' | 'denim' | 'knit' | 'felt' | 'straw' | 'leather' | 'rubber' | 'metal' | 'mail' | 'skin' | 'hair' | 'fur' | 'glass' | 'plastic' | 'eye' | 'glow';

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
  /** Hats, and masks that cover the head: where it sits and how it treats hair. */
  hat?: { line?: number; hair?: 'keep' | 'tuck' | 'hide'; hidesEars?: boolean };
  /** Tags other parts can react to (e.g. "hood", "longsleeve"). */
  tags?: string[];
  /** The worlds it belongs in (see THEMES); leave out for a part that goes anywhere. */
  themes?: Theme[];
}

export type Side = 'L' | 'R';

/** Everything a part needs while it draws itself. All lengths are reference metres. */
export class Ctx {
  d: Dims;
  t: Record<TubeName, Tube>;
  /** Mesh density multiplier. */
  detail = 1;
  /** The part being built, and how worn it is: 0 pristine, 1 worn, 2 ragged, 3 torn. */
  part: PartDef | null = null;
  condition = 0;
  /** The tears of the part being built. */
  tears = new Tears(this);
  /** Start a part: `keepHem` builds it again with the body hem left whole, `hemAt` with only the hem at that height torn. */
  begin(part: PartDef | null, condition: number, keepHem = false, hemAt: number | null = null): void {
    this.part = part;
    this.condition = condition;
    this.tears = new Tears(this);
    if (keepHem) this.tears.keep('torso');
    this.tears.hemAt = hemAt;
  }
  /** Leave the hems on this limb whole whatever the condition: a bodice that ends in a waist seam, a sleeve sewn to a glove. */
  keepHem(limb: Limb): void {
    this.tears.keep(limb);
  }
  /** Nothing of this part tears, however worn: it only fades, stains and scratches. */
  whole(): void {
    this.tears.off = true;
  }
  /** Hems fray and trims come off from here on. */
  get ragged(): boolean {
    return this.condition >= 2;
  }
  get torn(): boolean {
    return this.condition >= 3;
  }
  /** A number in 0..1 that stays the same for this part and this n: which button is missing, which plate is dented. */
  rand(n = 0): number {
    const id = this.part ? this.part.slot + '/' + this.part.id : '';
    let h = 2166136261 ^ Math.imul(n + 1, 0x9e3779b1);
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
    h ^= h >>> 15;
    h = Math.imul(h, 0x2c1b3c6d);
    h ^= h >>> 12;
    return (h >>> 0) / 4294967296;
  }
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
    const sink = this.m(channel);
    this.tears.draw(channel, tb, { ...o, skin, cols: this.n(o.cols ?? base), rows }, sink, (opts) => loft(sink, tb, opts));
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
/** A `registerPart` that files everything under one theme unless the part names its own. */
export const themed =
  (...themes: Theme[]) =>
  (def: PartDef): PartDef =>
    registerPart({ themes, ...def });
/** The parts of a slot; with a theme, only those that belong in it (or anywhere). */
export function listParts(slot: SlotId, theme?: Theme | null): PartDef[] {
  const all = [...REGISTRY.get(slot)!.values()];
  return theme ? all.filter((p) => !p.themes || p.themes.includes(theme)) : all;
}
