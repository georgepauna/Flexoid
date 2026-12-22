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
  /** 0..1.5 */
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
  /** 0..1: posture, from standing straight to the bent back of great age. Changes every clip, not the mesh. */
  stoop: number;
  faceWidth: number;
  cheeks: number;
  chin: number;
  noseWidth: number;
  /** -1..1: the nose in profile, from scooped and turned up, through straight (0), to high and hooked. */
  noseBridge: number;
  lips: number;
  mouthWidth: number;
  /** -1..1: the outer corners of the eyes turned down, level with the stylised default (0), or turned up. */
  eyeTilt: number;
  /** 0..1: how far the fingernails run out past the fingertips. */
  nails: number;
  /** Fullness of the buttocks. */
  seat: number;
  /** Thickness of the forearms, on top of `arms`. */
  forearms: number;
}

export interface ParamSpec {
  key: keyof BodyParams;
  label: string;
  min: number;
  max: number;
  def: number;
  /** How far the slider goes for a caricature (`FlexoidConfig.caricature`), where that is further than a person's. */
  wide?: [number, number];
  group: 'Build' | 'Proportions' | 'Face';
  /** What the slider does, in a sentence. */
  about: string;
}

export const BODY_PARAMS: ParamSpec[] = [
  { key: 'height', label: 'Height (m)', min: 1.0, max: 2.3, def: 1.75, group: 'Build', about: 'Standing height in metres. 1.75 is an average adult; a child is 1.1 to 1.5.' },
  { key: 'shoulders', label: 'Shoulders', min: 0.75, max: 1.4, wide: [0.65, 1.7], def: 1, group: 'Build', about: 'Shoulder width. 1 is broad and heroic; 0.85 to 0.92 for a slight or feminine frame.' },
  { key: 'chest', label: 'Chest', min: 0.8, max: 1.45, wide: [0.7, 1.65], def: 1, group: 'Build', about: 'Depth and width of the rib cage. 1 is a deep, athletic chest.' },
  { key: 'waist', label: 'Waist', min: 0.75, max: 1.6, wide: [0.6, 2.1], def: 1, group: 'Build', about: 'Girth at the waist. Under 0.9 is narrow; over 1.15 reads as stout.' },
  { key: 'hips', label: 'Hips', min: 0.8, max: 1.4, wide: [0.7, 1.8], def: 1, group: 'Build', about: 'Width of the hips.' },
  { key: 'bust', label: 'Bust', min: 0, max: 1.5, def: 0, group: 'Build', about: '0 is a flat chest, 1 a full bust, 1.5 a very full one.' },
  { key: 'belly', label: 'Belly', min: 0, max: 1, def: 0, group: 'Build', about: '0 is a flat stomach, 1 a big round belly.' },
  { key: 'arms', label: 'Arm thickness', min: 0.7, max: 1.7, wide: [0.5, 2.2], def: 1, group: 'Build', about: 'Thickness of the arms: muscle or bulk. 1 is strong, 0.8 thin, 1.4 a strongman.' },
  { key: 'legs', label: 'Leg thickness', min: 0.7, max: 1.6, wide: [0.5, 2.2], def: 1, group: 'Build', about: 'Thickness of the legs.' },
  { key: 'headSize', label: 'Head size', min: 0.8, max: 1.7, wide: [0.7, 2.2], def: 1, group: 'Proportions', about: 'Head size against the body. Children are 1.15 to 1.35.' },
  { key: 'neckLength', label: 'Neck length', min: 0.5, max: 1.6, wide: [0.3, 2.2], def: 1, group: 'Proportions', about: 'Length of the neck.' },
  { key: 'armLength', label: 'Arm length', min: 0.8, max: 1.2, def: 1, group: 'Proportions', about: 'Length of the arms.' },
  { key: 'legLength', label: 'Leg length', min: 0.7, max: 1.25, def: 1, group: 'Proportions', about: 'Length of the legs against the trunk. Children and stocky people are under 1.' },
  { key: 'hands', label: 'Hand size', min: 0.8, max: 1.5, wide: [0.65, 2], def: 1, group: 'Proportions', about: 'Hand size. 1 is the oversized comic-book hand; 0.85 is natural.' },
  { key: 'feet', label: 'Foot size', min: 0.8, max: 1.5, wide: [0.65, 2], def: 1, group: 'Proportions', about: 'Foot size. 1 is large; 0.85 is natural.' },
  { key: 'jaw', label: 'Jaw width', min: 0.75, max: 1.25, wide: [0.65, 1.5], def: 1, group: 'Face', about: 'Jaw width: 0.8 narrow and soft, 1.2 square and heavy.' },
  { key: 'eyeSize', label: 'Eye size', min: 0.75, max: 1.3, wide: [0.6, 1.8], def: 1, group: 'Face', about: 'Eye size. Larger eyes read as younger and softer.' },
  { key: 'eyeSpacing', label: 'Eye spacing', min: 0.9, max: 1.12, wide: [0.85, 1.25], def: 1, group: 'Face', about: 'Distance between the eyes.' },
  { key: 'noseSize', label: 'Nose size', min: 0.3, max: 1.75, wide: [0.2, 2.6], def: 1, group: 'Face', about: '0.3 is a button nose, 1 average, 1.75 very large.' },
  { key: 'earSize', label: 'Ear size', min: 0.6, max: 1.6, wide: [0.4, 3], def: 1, group: 'Face', about: 'Ear size.' },
  { key: 'earPoint', label: 'Ear point', min: 0, max: 1, def: 0, group: 'Face', about: '0 is a round human ear, 1 a long pointed ear.' },
  { key: 'stoop', label: 'Stoop', min: 0, max: 1, def: 0, group: 'Proportions', about: 'Posture: 0 stands straight, 1 has the bent back, forward head and soft knees of great age.' },
  { key: 'faceWidth', label: 'Face width', min: 0.88, max: 1.14, wide: [0.84, 1.25], def: 1, group: 'Face', about: 'Width of the whole head against its height: under 1 a long, narrow face, over 1 a broad one.' },
  { key: 'cheeks', label: 'Cheeks', min: 0.6, max: 1.5, wide: [0.4, 2], def: 1, group: 'Face', about: 'Fullness of the cheeks and the lower face: 0.7 hollow and gaunt, 1.3 round and full; children are about 1.4.' },
  { key: 'chin', label: 'Chin', min: 0.6, max: 1.4, wide: [0.4, 2], def: 1, group: 'Face', about: 'Size of the chin: under 1 small, round and set back, over 1 broad and jutting.' },
  { key: 'noseWidth', label: 'Nose width', min: 0.7, max: 1.5, wide: [0.6, 1.6], def: 1, group: 'Face', about: 'Width of the nose at the nostrils.' },
  { key: 'noseBridge', label: 'Nose bridge', min: -1, max: 1, def: 0, group: 'Face', about: 'The nose in profile: -1 scooped and turned up (a snub nose), 0 straight, 1 high-bridged and hooked.' },
  { key: 'lips', label: 'Lips', min: 0.5, max: 1.6, wide: [0.4, 2.2], def: 1, group: 'Face', about: 'Fullness of the lips: 0.6 thin and pale, 1.4 full.' },
  { key: 'mouthWidth', label: 'Mouth width', min: 0.8, max: 1.3, wide: [0.75, 1.45], def: 1, group: 'Face', about: 'Width of the mouth.' },
  { key: 'eyeTilt', label: 'Eye tilt', min: -1, max: 1, def: 0, group: 'Face', about: 'Slant of the eyes: -1 the outer corners turned down, 1 turned up.' },
  { key: 'nails', label: 'Nail length', min: 0, max: 1, def: 0, group: 'Proportions', about: 'Fingernails: 0 cut short, 0.4 long, 1 very long. Their colour is `colors.nails`; left out, they are unpainted.' },
  { key: 'seat', label: 'Seat', min: 0.5, max: 1.6, wide: [0.4, 2], def: 1, group: 'Build', about: 'Fullness of the buttocks: 0.6 flat, 1 firm and athletic; over 1 the cheeks round out and stand out higher up, 1.6 very full.' },
  { key: 'forearms', label: 'Forearms', min: 0.8, max: 1.25, wide: [0.6, 2], def: 1, group: 'Build', about: 'Thickness of the forearms against the rest of the arm: 1 is strong, 1.25 a dock worker.' },
];

/** Sliders added after the first release come last, and `randomConfig`'s first generator leaves them alone. */
export const LATER_PARAMS: (keyof BodyParams)[] = ['stoop', 'faceWidth', 'cheeks', 'chin', 'noseWidth', 'noseBridge', 'lips', 'mouthWidth', 'eyeTilt', 'nails', 'seat', 'forearms'];

export const DEFAULT_BODY: BodyParams = Object.fromEntries(BODY_PARAMS.map((p) => [p.key, p.def])) as unknown as BodyParams;

/** The ends of a slider: a person's, or a caricature's. */
export const sliderRange = (spec: ParamSpec, caricature = false): [number, number] => (caricature && spec.wide) || [spec.min, spec.max];

/** Sliders on top of a base: the defaults, or what `personBody` gives for an age, build, frame and features. `caricature`: as far as each goes for one. */
export function resolveBody(p?: Partial<BodyParams>, base: BodyParams = DEFAULT_BODY, caricature = false): BodyParams {
  const out = { ...base };
  if (p)
    for (const spec of BODY_PARAMS) {
      const v = p[spec.key], [min, max] = sliderRange(spec, caricature);
      if (typeof v === 'number' && isFinite(v)) out[spec.key] = Math.min(max, Math.max(min, v));
    }
  return out;
}
