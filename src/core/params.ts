/** Body shape sliders. Everything is a multiplier around 1 unless noted. */
export interface BodyParams {
  /** Total standing height in metres (crown to floor, no shoes or hat). */
  height: number;
  headSize: number;
  neckLength: number;
  shoulders: number;
  chest: number;
  waist: number;
  hips: number;
  /** 0..1 */
  bust: number;
  /** 0..1 */
  belly: number;
  arms: number;
  legs: number;
  armLength: number;
  legLength: number;
  hands: number;
  feet: number;
  jaw: number;
  eyeSize: number;
  eyeSpacing: number;
  noseSize: number;
  earSize: number;
  /** 0 = round ears, 1 = long pointed ears. */
  earPoint: number;
}

export interface ParamSpec {
  key: keyof BodyParams;
  label: string;
  min: number;
  max: number;
  def: number;
  group: 'Build' | 'Proportions' | 'Face';
}

export const BODY_PARAMS: ParamSpec[] = [
  { key: 'height', label: 'Height (m)', min: 1.0, max: 2.3, def: 1.75, group: 'Build' },
  { key: 'shoulders', label: 'Shoulders', min: 0.75, max: 1.4, def: 1, group: 'Build' },
  { key: 'chest', label: 'Chest', min: 0.8, max: 1.45, def: 1, group: 'Build' },
  { key: 'waist', label: 'Waist', min: 0.75, max: 1.6, def: 1, group: 'Build' },
  { key: 'hips', label: 'Hips', min: 0.8, max: 1.4, def: 1, group: 'Build' },
  { key: 'bust', label: 'Bust', min: 0, max: 1, def: 0, group: 'Build' },
  { key: 'belly', label: 'Belly', min: 0, max: 1, def: 0, group: 'Build' },
  { key: 'arms', label: 'Arm thickness', min: 0.7, max: 1.7, def: 1, group: 'Build' },
  { key: 'legs', label: 'Leg thickness', min: 0.7, max: 1.6, def: 1, group: 'Build' },
  { key: 'headSize', label: 'Head size', min: 0.8, max: 1.7, def: 1, group: 'Proportions' },
  { key: 'neckLength', label: 'Neck length', min: 0.5, max: 1.6, def: 1, group: 'Proportions' },
  { key: 'armLength', label: 'Arm length', min: 0.8, max: 1.2, def: 1, group: 'Proportions' },
  { key: 'legLength', label: 'Leg length', min: 0.7, max: 1.25, def: 1, group: 'Proportions' },
  { key: 'hands', label: 'Hand size', min: 0.8, max: 1.5, def: 1, group: 'Proportions' },
  { key: 'feet', label: 'Foot size', min: 0.8, max: 1.5, def: 1, group: 'Proportions' },
  { key: 'jaw', label: 'Jaw width', min: 0.75, max: 1.25, def: 1, group: 'Face' },
  { key: 'eyeSize', label: 'Eye size', min: 0.6, max: 1.6, def: 1, group: 'Face' },
  { key: 'eyeSpacing', label: 'Eye spacing', min: 0.8, max: 1.25, def: 1, group: 'Face' },
  { key: 'noseSize', label: 'Nose size', min: 0, max: 2, def: 1, group: 'Face' },
  { key: 'earSize', label: 'Ear size', min: 0.6, max: 1.6, def: 1, group: 'Face' },
  { key: 'earPoint', label: 'Ear point', min: 0, max: 1, def: 0, group: 'Face' },
];

export const DEFAULT_BODY: BodyParams = Object.fromEntries(BODY_PARAMS.map((p) => [p.key, p.def])) as unknown as BodyParams;

export function resolveBody(p?: Partial<BodyParams>): BodyParams {
  const out = { ...DEFAULT_BODY };
  if (p)
    for (const spec of BODY_PARAMS) {
      const v = p[spec.key];
      if (typeof v === 'number' && isFinite(v)) out[spec.key] = Math.min(spec.max, Math.max(spec.min, v));
    }
  return out;
}
