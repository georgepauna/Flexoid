import { Matrix4, Mesh, Object3D, Vector3 } from 'three';
import { DEG, clamp, smoothstep as ss, hyp } from './core/math';
import { unmarked } from './letters';

/**
 * A face that moves. Shapes lie over the head and the eyes as morph targets, in the
 * built character and in the exported file under the same names.
 *
 * On the head:
 *
 *   mouthOpen  the jaw swings down and the lips part
 *   blink      the eyelids close over the eyes
 *   smile      the corners of the mouth go up and out, and the cheeks rise
 *   frown      the corners go down, the lower lip pushes up
 *   stretch    the mouth is pulled wide and thin: a grimace, gritted teeth
 *   pucker     the lips draw together and push forward: "oo", a whistle
 *   sneer      the upper lip lifts off the lower and the nose wrinkles
 *   browUp     the brows rise
 *   browDown   the brows come down and together
 *   browSad    their inner ends rise, the outer ones sink
 *   squint     the lower lids come up, the upper ones a little down
 *   wide       the upper lids draw back
 *   browLeft, browRight    that brow alone goes up in an arch, the other a little down: a brow cocked
 *   smirkLeft, smirkRight  that corner of the mouth alone goes up and back, and the mouth a little its way
 *   press      the lips are pressed together and rolled in, thin: something held back
 *   pout       the lower lip is pushed up and out, and the chin bunches under it
 *   winkLeft, winkRight    that eye alone shuts, the cheek under it coming up
 *
 * Left is the character's own left. A face has a side of its own (`Expression.side`): on a face of the other side
 * an expression's one-sided shapes are worn the other way round, so a cast does not all smirk alike.
 *
 * On the eyes, whose irises are discs of their own on the white:
 *
 *   lookLeft, lookRight, lookUp, lookDown   the irises go that way (left is the character's own left)
 *   irisSmall                               the irises shrink: a fright
 *
 * `Expression` drives them: a named expression (`EXPRESSIONS`), the playing clip's own (`act`), eyes that look
 * about and at things, blinks, and a mouth that talks. Nothing is rebuilt and no clip is touched.
 */
export const HEAD_SHAPES = ['mouthOpen', 'blink', 'smile', 'frown', 'stretch', 'pucker', 'sneer', 'browUp', 'browDown', 'browSad', 'squint', 'wide', 'browLeft', 'browRight', 'smirkLeft', 'smirkRight', 'press', 'pout', 'winkLeft', 'winkRight', 'bare', 'puff'] as const;
/**
 * The shapes of the eyes: where they look (left is the character's own), and an iris drawn small. The last four set
 * a small iris right on an eye that is turned: each is worn as much as `irisSmall` times the look it is named for.
 */
export const EYE_SHAPES = ['lookLeft', 'lookRight', 'lookUp', 'lookDown', 'irisSmall', 'irisSmallLeft', 'irisSmallRight', 'irisSmallUp', 'irisSmallDown'] as const;
export const FACE_SHAPES = [...HEAD_SHAPES, ...EYE_SHAPES] as const;
export type HeadShape = (typeof HEAD_SHAPES)[number];
export type EyeShape = (typeof EYE_SHAPES)[number];
export type FaceShape = (typeof FACE_SHAPES)[number];
/** The shapes of one side, each with its twin of the other. */
const TWINS: [HeadShape, HeadShape][] = [['browLeft', 'browRight'], ['smirkLeft', 'smirkRight'], ['winkLeft', 'winkRight']];

/** How far of the jaw's whole drop the mouth opens at the loudest syllable of `talking`. */
const SPEECH = 0.56;

/** The mouth for one sound of a line: how far open, how round and how wide (each 0 to 1), and how long it takes beside the others. */
export interface Sound {
  open: number;
  round: number;
  wide: number;
  len: number;
  /** The lips meet for it (an m, a b, a p), whatever the face holds them at. */
  shut?: boolean;
}
const sound = (open: number, round: number, wide: number, len: number): Sound => ({ open, round, wide, len });
const SHUT: Sound = { ...sound(0, 0.1, 0, 0.6), shut: true }, TONGUE = sound(0.2, 0, 0.2, 0.5), HISS = sound(0.14, 0, 0.35, 0.55);
// (by letter, not by phoneme: a spelling is near enough for a mouth seen from across a room, in most languages written in Latin letters)
const SOUNDS: Record<string, Sound> = {
  a: sound(0.85, 0, 0.15, 1), e: sound(0.48, 0, 0.5, 0.9), i: sound(0.26, 0, 0.7, 0.8), y: sound(0.26, 0, 0.7, 0.8), o: sound(0.62, 0.7, 0, 1), u: sound(0.3, 0.95, 0, 0.9),
  w: sound(0.2, 1, 0, 0.5), r: sound(0.22, 0.35, 0, 0.5), m: SHUT, b: SHUT, p: SHUT, f: sound(0.08, 0, 0.25, 0.6), v: sound(0.08, 0, 0.25, 0.6), s: HISS, z: HISS, t: HISS, c: HISS, j: HISS, x: HISS,
  l: TONGUE, n: TONGUE, d: TONGUE, k: TONGUE, g: TONGUE, h: sound(0.3, 0, 0.1, 0.4), q: TONGUE,
};
const REST = (len: number) => sound(0, 0, 0, len);
// letters that are one sound together, where a mouth shows the difference: the lips pushed out for sh, the tongue at
// the teeth for th, one long vowel for two letters (as English spells them, and near enough where others do)
const HUSH = sound(0.16, 0.55, 0, 0.6), TEETH = sound(0.16, 0, 0.3, 0.55), LONG_U = sound(0.3, 0.95, 0, 1.1), LONG_I = sound(0.26, 0, 0.75, 1);
const GROUPS: [string, Sound[]][] = [['tion', [HUSH, SOUNDS.u, TONGUE]], ['sch', [HUSH]], ['sh', [HUSH]], ['ch', [HUSH]], ['th', [TEETH]], ['ph', [SOUNDS.f]], ['wh', [SOUNDS.w]], ['ck', [TONGUE]], ['ng', [TONGUE]], ['oo', [LONG_U]], ['ee', [LONG_I]], ['ea', [LONG_I]]];
/**
 * What a mouth does to say a line: one `Sound` for each letter that is heard (or for a few letters that are one sound:
 * sh, ch, th, ph, ng, oo, ee), and the lips at rest for the spaces and the stops (a comma is a breath, a full stop a
 * longer one). `length` is the sum of the sounds' lengths: about twelve to a second of ordinary speech. What stands in
 * brackets is not said.
 */
export function speechOf(text: string): { sounds: Sound[]; length: number } {
  const sounds: Sound[] = [], said = unmarked(text.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')).toLowerCase();
  let was = '';
  for (let i = 0; i < said.length; ) {
    const group = GROUPS.find(([g]) => said.slice(i, i + g.length) === g), ch = group ? group[0] : said[i];
    i += ch.length;
    const of = group ? group[1] : [SOUNDS[ch] ?? (/[0-9]/.test(ch) ? SOUNDS.e : /\s/.test(ch) ? REST(0.35) : /[,;:–—-]/.test(ch) ? REST(1.6) : /[.!?…]/.test(ch) ? REST(2.6) : null)];
    // (a letter written twice is said once, and a rest after a rest is the longer of the two)
    if (ch === was) continue;
    for (const s of of) {
      if (!s) continue;
      const last = sounds[sounds.length - 1];
      if (last && !s.open && !last.open && !s.shut && !last.shut) last.len = Math.max(last.len, s.len);
      else sounds.push({ ...s });
      was = ch;
    }
  }
  while (sounds.length && !sounds[sounds.length - 1].open && sounds[sounds.length - 1].round === 0) sounds.pop();
  while (sounds.length && !sounds[0].open && sounds[0].round === 0) sounds.shift();
  return { sounds, length: sounds.reduce((sum, s) => sum + s.len, 0) };
}
/** Seconds one unit of a `Sound`'s length takes at an ordinary pace of speech. */
export const SPEECH_PACE = 0.11;
/** How far the eyes turn at a look of 1, radians: sideways until the iris is in the corner of the eye, less far up and down. */
export const GAZE = { side: 21 * DEG, up: 11 * DEG, down: 15 * DEG };
// ---- expressions ---------------------------------------------------------------------------------------------------

type Mix = Partial<Record<HeadShape | 'irisSmall', number>>;
/**
 * The expressions a face can be asked for by name, each a mix of the shapes. `blink` in a mix is how far the eyes
 * are shut while it lasts (blinks come on top), `mouthOpen` how far the mouth hangs open (talking comes on top).
 * A one-sided shape is written for the left; the face's own `side` says which side it is worn on.
 * `EXPRESSION_FAMILIES` groups them for a list, `GLANCES` says where the eyes go under one, and what the body does
 * with one is `BODY_LANGUAGE` (`bearing.ts`).
 */
export const EXPRESSIONS = {
  neutral: {},
  // ---- at ease ----
  calm: { smile: 0.12, blink: 0.06 },
  content: { smile: 0.35, blink: 0.3, squint: 0.2 },
  smile: { smile: 0.7, squint: 0.25 },
  warm: { smile: 0.65, browSad: 0.3, squint: 0.45, blink: 0.1 },
  fond: { smile: 0.5, browSad: 0.6, blink: 0.3, squint: 0.25 },
  tender: { smile: 0.3, browSad: 0.85, blink: 0.15, squint: 0.2 },
  kind: { browSad: 0.6, smile: 0.4, blink: 0.12 },
  grateful: { smile: 0.45, browSad: 0.65, blink: 0.5, browUp: 0.3 },
  polite: { smile: 0.35, browUp: 0.4, press: 0.35 },
  greet: { smile: 0.75, browUp: 0.6, wide: 0.1, mouthOpen: 0.1 },
  grin: { smile: 1, bare: 0.8, squint: 0.3, browUp: 0.15 },
  chuckle: { smile: 0.85, mouthOpen: 0.32, squint: 0.6, blink: 0.3, browUp: 0.1 },
  laugh: { smile: 1, mouthOpen: 0.75, squint: 0.6, blink: 0.55, browUp: 0.3 },
  cheer: { smile: 0.8, mouthOpen: 0.85, browUp: 0.6, wide: 0.2 },
  delight: { smile: 0.9, mouthOpen: 0.45, browUp: 0.7, wide: 0.35, squint: 0.15 },
  glee: { smile: 1, mouthOpen: 0.5, squint: 0.75, browUp: 0.5 },
  eager: { smile: 0.6, browUp: 0.5, wide: 0.3, mouthOpen: 0.12 },
  relish: { smile: 0.8, bare: 0.35, squint: 0.5, browDown: 0.35 },
  hopeful: { browUp: 0.5, browSad: 0.45, smile: 0.3, wide: 0.15 },
  relieved: { browUp: 0.3, browSad: 0.4, blink: 0.45, mouthOpen: 0.15, smile: 0.3 },
  flattered: { smile: 0.5, browUp: 0.5, browSad: 0.3, blink: 0.2 },
  dreamy: { smile: 0.25, blink: 0.4, browUp: 0.25 },
  proud: { smile: 0.4, browUp: 0.3, blink: 0.18 },
  triumph: { smile: 0.9, bare: 0.4, mouthOpen: 0.3, browDown: 0.3, squint: 0.3 },
  smug: { smile: 0.5, squint: 0.3, blink: 0.22, browDown: 0.3 },
  // ---- with a twist: one corner, one brow ----
  smirk: { smirkLeft: 1, squint: 0.2 },
  amused: { smile: 0.45, smirkLeft: 0.5, squint: 0.45, browUp: 0.3 },
  wry: { smirkLeft: 0.8, browRight: 0.7, blink: 0.2 },
  rueful: { smirkLeft: 0.55, browSad: 0.7, blink: 0.3, press: 0.4 },
  dry: { smirkLeft: 0.3, press: 0.45, browLeft: 0.55, blink: 0.25 },
  deadpan: { press: 0.5, browUp: 0.3, blink: 0.2 },
  stifle: { press: 0.9, smile: 0.55, puff: 0.4, squint: 0.45, browUp: 0.3 },
  sly: { smirkLeft: 0.7, squint: 0.55, browDown: 0.3, blink: 0.15 },
  tease: { smile: 0.5, smirkLeft: 0.5, browLeft: 0.8, squint: 0.2 },
  wink: { winkLeft: 1, smile: 0.5, smirkLeft: 0.45, browRight: 0.3 },
  // ---- a mind at work ----
  listen: { browUp: 0.3, wide: 0.1 },
  intent: { browDown: 0.35, wide: 0.25 },
  interest: { browUp: 0.5, smile: 0.2, wide: 0.2 },
  curious: { browUp: 0.55, wide: 0.25 },
  intrigued: { browLeft: 0.9, squint: 0.25, smirkLeft: 0.3 },
  thinking: { browDown: 0.3, press: 0.5, squint: 0.2, browLeft: 0.25 },
  ponder: { browDown: 0.4, pucker: 0.5, squint: 0.25 },
  consider: { browLeft: 0.5, pucker: 0.35, pout: 0.4, squint: 0.2 },
  puzzled: { browDown: 0.55, browLeft: 0.7, squint: 0.3, mouthOpen: 0.1, pucker: 0.2 },
  confused: { browSad: 0.55, browLeft: 0.75, mouthOpen: 0.18, squint: 0.1 },
  doubt: { browUp: 0.7, frown: 0.6, pucker: 0.25 },
  skeptic: { browLeft: 1, squint: 0.4, press: 0.5, frown: 0.3 },
  recall: { browUp: 0.3, blink: 0.3, smile: 0.08 },
  realise: { browUp: 0.8, wide: 0.6, mouthOpen: 0.15, irisSmall: 0.2 },
  reading: { blink: 0.25, browDown: 0.22 },
  peer: { squint: 0.8, browDown: 0.5, stretch: 0.25 },
  rote: { blink: 0.32, frown: 0.1 },
  blank: { blink: 0.1, mouthOpen: 0.05 },
  // ---- on guard, and caught out ----
  wary: { browDown: 0.3, browSad: 0.3, wide: 0.35, frown: 0.15 },
  guarded: { browDown: 0.3, press: 0.65, blink: 0.1 },
  suspicious: { browDown: 0.6, squint: 0.7, browLeft: 0.4, press: 0.4 },
  evasive: { smile: 0.2, press: 0.55, browUp: 0.35, blink: 0.15 },
  uneasy: { browSad: 0.6, press: 0.45, wide: 0.15, frown: 0.15 },
  nervous: { browSad: 0.6, browUp: 0.4, stretch: 0.45, bare: 0.35, wide: 0.3, smile: 0.12 },
  hesitant: { browSad: 0.45, browUp: 0.3, mouthOpen: 0.12, pout: 0.3 },
  caught: { press: 0.9, browUp: 0.5, wide: 0.3 },
  sheepish: { smile: 0.4, press: 0.5, browUp: 0.5, browSad: 0.5 },
  shy: { smile: 0.35, browSad: 0.35, blink: 0.35 },
  abashed: { browSad: 0.7, press: 0.65, smile: 0.2, blink: 0.3 },
  sorry: { browSad: 0.9, browUp: 0.4, press: 0.4, frown: 0.2 },
  guilty: { browSad: 0.75, press: 0.5, frown: 0.3, blink: 0.25 },
  ashamed: { browSad: 0.9, frown: 0.45, press: 0.4, blink: 0.3 },
  hush: { pucker: 0.5, browUp: 0.4, squint: 0.25 },
  // ---- low ----
  sad: { browSad: 0.9, frown: 0.8, blink: 0.18 },
  wistful: { smile: 0.15, browSad: 0.55, blink: 0.35, browUp: 0.15 },
  letdown: { browSad: 0.5, frown: 0.55, blink: 0.3, press: 0.35 },
  hurt: { browSad: 0.8, browDown: 0.35, frown: 0.4, squint: 0.35, press: 0.3 },
  troubled: { browSad: 0.4, browDown: 0.45, frown: 0.25, blink: 0.12 },
  worried: { browSad: 0.75, frown: 0.3, wide: 0.15 },
  concern: { browSad: 0.6, browDown: 0.3, press: 0.25, squint: 0.15 },
  pity: { browSad: 0.85, frown: 0.3, squint: 0.25, press: 0.3 },
  plead: { browSad: 1, browUp: 0.5, wide: 0.35, mouthOpen: 0.12 },
  lost: { browSad: 0.5, browUp: 0.35, mouthOpen: 0.12, wide: 0.2 },
  grief: { browSad: 1, blink: 0.4, press: 0.75, frown: 0.4, pucker: 0.15 },
  brave: { browSad: 0.8, smile: 0.3, press: 0.5, blink: 0.2 },
  tearful: { browSad: 0.9, squint: 0.4, frown: 0.5, pout: 0.5, blink: 0.25 },
  cry: { browSad: 1, frown: 0.8, stretch: 0.6, mouthOpen: 0.3, bare: 0.3, squint: 0.7, blink: 0.6 },
  sob: { browSad: 1, frown: 0.6, stretch: 0.8, mouthOpen: 0.5, bare: 0.4, squint: 0.9, blink: 0.8 },
  despair: { browSad: 1, frown: 0.7, mouthOpen: 0.2, blink: 0.35, stretch: 0.3 },
  dread: { browSad: 0.8, browUp: 0.3, wide: 0.5, frown: 0.3, press: 0.3, irisSmall: 0.3 },
  resigned: { browSad: 0.5, blink: 0.45, press: 0.35, browUp: 0.2 },
  tired: { blink: 0.5, browSad: 0.3, frown: 0.2 },
  weary: { blink: 0.62, browSad: 0.5, frown: 0.3, mouthOpen: 0.08 },
  numb: { blink: 0.3, mouthOpen: 0.1, frown: 0.12 },
  bored: { blink: 0.38, frown: 0.25, browDown: 0.1 },
  pout: { pout: 1, browSad: 0.4, browDown: 0.15 },
  sulk: { pout: 0.8, browDown: 0.5, frown: 0.3, blink: 0.15 },
  // ---- eyes shut ----
  asleep: { blink: 1, mouthOpen: 0.07, browSad: 0.1 },
  peace: { blink: 1, smile: 0.2 },
  out: { blink: 1, mouthOpen: 0.18, browSad: 0.25 },
  yawn: { mouthOpen: 1, blink: 0.9, squint: 0.5, browUp: 0.35, pucker: 0.25 },
  savour: { smile: 0.4, blink: 0.85, browUp: 0.3, press: 0.3 },
  // ---- set, and hot ----
  firm: { browDown: 0.35, press: 0.6, smile: 0.12 },
  resolve: { press: 0.8, browDown: 0.4, squint: 0.25 },
  stern: { browDown: 0.5, frown: 0.2 },
  focus: { browDown: 0.45, squint: 0.3, frown: 0.12 },
  grim: { browDown: 0.55, frown: 0.55, press: 0.65, blink: 0.12 },
  warn: { browDown: 0.55, browSad: 0.25, wide: 0.35, press: 0.3 },
  reproach: { browDown: 0.25, browSad: 0.4, press: 0.45, frown: 0.25 },
  blame: { browDown: 0.7, browSad: 0.35, frown: 0.5, squint: 0.3 },
  defiant: { browDown: 0.5, press: 0.6, pout: 0.4, wide: 0.15 },
  stubborn: { browDown: 0.6, pout: 0.5, press: 0.3 },
  miffed: { browDown: 0.4, pucker: 0.6, blink: 0.3, browLeft: 0.3 },
  indignant: { browUp: 0.5, browDown: 0.3, mouthOpen: 0.3, wide: 0.3, frown: 0.3 },
  impatient: { browDown: 0.5, press: 0.45, blink: 0.2, frown: 0.25, browLeft: 0.35 },
  fedup: { blink: 0.4, browUp: 0.55, press: 0.4, frown: 0.3 },
  annoyed: { browDown: 0.6, squint: 0.35, press: 0.45, sneer: 0.15 },
  bitter: { browDown: 0.4, squint: 0.5, sneer: 0.3, frown: 0.4, smirkLeft: 0.2 },
  contempt: { smirkLeft: 0.6, sneer: 0.5, blink: 0.35, browLeft: 0.45 },
  scorn: { sneer: 0.8, smirkLeft: 0.6, squint: 0.4, mouthOpen: 0.08, browDown: 0.3 },
  disgust: { sneer: 1, browDown: 0.55, squint: 0.45, frown: 0.5 },
  appalled: { browUp: 0.5, browDown: 0.4, wide: 0.5, sneer: 0.5, mouthOpen: 0.25, frown: 0.4 },
  glare: { browDown: 0.9, wide: 0.4, press: 0.4, irisSmall: 0.35 },
  menace: { browDown: 0.8, smile: 0.4, bare: 0.5, squint: 0.5, irisSmall: 0.4 },
  seethe: { browDown: 1, squint: 0.6, press: 1, sneer: 0.25, irisSmall: 0.3 },
  angry: { browDown: 1, squint: 0.4, frown: 0.5, sneer: 0.35 },
  snarl: { sneer: 1, bare: 0.4, browDown: 0.9, mouthOpen: 0.22, stretch: 0.4, squint: 0.4 },
  rage: { browDown: 1, sneer: 0.6, bare: 0.6, stretch: 0.6, mouthOpen: 0.6, squint: 0.3, irisSmall: 0.4 },
  command: { browDown: 0.5, mouthOpen: 0.4, stretch: 0.2, wide: 0.15 },
  shout: { browDown: 0.7, mouthOpen: 0.9, bare: 0.4, stretch: 0.3, sneer: 0.2, squint: 0.2 },
  // (out of their mind with hunger: nobody at home behind it)
  ravenous: { wide: 0.8, irisSmall: 0.9, browDown: 0.35, mouthOpen: 0.34, bare: 0.45, stretch: 0.2 },
  // ---- taken aback ----
  oh: { browUp: 0.6, wide: 0.3, mouthOpen: 0.15, pucker: 0.3 },
  surprise: { browUp: 1, wide: 1, mouthOpen: 0.32, pucker: 0.4, irisSmall: 0.45 },
  startled: { browUp: 0.9, wide: 0.9, mouthOpen: 0.15, stretch: 0.3, irisSmall: 0.6 },
  amazed: { browUp: 1, wide: 0.8, mouthOpen: 0.5, smile: 0.3 },
  wonder: { browUp: 0.5, wide: 0.4, mouthOpen: 0.15, smile: 0.2 },
  awe: { browUp: 0.7, browSad: 0.3, wide: 0.6, mouthOpen: 0.3 },
  disbelief: { browLeft: 0.6, browDown: 0.3, mouthOpen: 0.25, squint: 0.2, wide: 0.1 },
  stunned: { wide: 0.6, mouthOpen: 0.14, browUp: 0.2, irisSmall: 0.3 },
  shock: { browUp: 1, browSad: 0.3, wide: 1, mouthOpen: 0.8, pucker: 0.2, irisSmall: 1 },
  alarm: { browUp: 0.6, browDown: 0.3, wide: 0.8, mouthOpen: 0.35, irisSmall: 0.5 },
  urgent: { browDown: 0.3, browSad: 0.5, wide: 0.5, mouthOpen: 0.3, stretch: 0.25 },
  steady: { wide: 0.6, browSad: 0.7, browUp: 0.3, press: 0.85, irisSmall: 0.4 },
  fear: { browUp: 0.7, browSad: 0.9, wide: 1, stretch: 0.7, bare: 0.4, mouthOpen: 0.2, irisSmall: 0.8 },
  panic: { browSad: 0.9, browUp: 0.5, wide: 0.9, mouthOpen: 0.4, stretch: 0.4, irisSmall: 0.7 },
  horror: { browUp: 0.6, browSad: 1, wide: 1, mouthOpen: 0.55, bare: 0.3, stretch: 0.5, sneer: 0.2, irisSmall: 1 },
  terror: { browUp: 0.8, browSad: 1, wide: 1, mouthOpen: 0.9, bare: 0.35, stretch: 0.8, irisSmall: 1 },
  // ---- the body at work ----
  effort: { browDown: 0.75, squint: 0.6, stretch: 0.85, bare: 0.6, sneer: 0.2 },
  strain: { browDown: 1, squint: 0.85, blink: 0.35, stretch: 1, bare: 0.9, sneer: 0.3 },
  grit: { browDown: 0.6, browSad: 0.3, squint: 0.6, stretch: 0.5, bare: 0.7 },
  puff: { puff: 1, pucker: 0.45, press: 0.2, browSad: 0.35, blink: 0.12 },
  breath: { mouthOpen: 0.22, browSad: 0.15 },
  sigh: { blink: 0.6, mouthOpen: 0.12, pucker: 0.35, puff: 0.3, browUp: 0.3, browSad: 0.2 },
  cold: { stretch: 0.65, bare: 0.55, browSad: 0.6, squint: 0.35 },
  sleepy: { blink: 0.7, browUp: 0.3, mouthOpen: 0.06 },
  dizzy: { blink: 0.4, browSad: 0.4, browLeft: 0.3, mouthOpen: 0.2, squint: 0.2 },
  ill: { browSad: 0.6, blink: 0.45, frown: 0.35, mouthOpen: 0.1, squint: 0.2 },
  sick: { browSad: 0.6, sneer: 0.3, frown: 0.5, puff: 0.4, blink: 0.3, press: 0.4 },
  sour: { pucker: 0.6, squint: 0.8, browDown: 0.6, sneer: 0.4, blink: 0.3 },
  // ---- struck ----
  wince: { browDown: 0.8, browSad: 0.4, squint: 1, blink: 0.75, stretch: 0.9, bare: 0.7, sneer: 0.3 },
  pain: { browSad: 0.8, browDown: 0.5, squint: 0.8, blink: 0.45, stretch: 0.7, mouthOpen: 0.5, bare: 0.5, sneer: 0.2 },
  dazed: { blink: 0.45, mouthOpen: 0.18, browSad: 0.5, browUp: 0.2 },
  // ---- the mouth at something ----
  whistle: { pucker: 1, puff: 0.25, browUp: 0.3 },
  ooh: { pucker: 0.7, mouthOpen: 0.25, browUp: 0.6, wide: 0.3 },
  kiss: { pucker: 1, blink: 0.7, browUp: 0.15, pout: 0.3 },
  sip: { pucker: 0.8, blink: 0.3 },
  chew: { pucker: 0.35, puff: 0.35, mouthOpen: 0.04, squint: 0.1 },
  bite: { mouthOpen: 0.6, browUp: 0.2 },
  sing: { mouthOpen: 0.5, browUp: 0.5, browSad: 0.3, pucker: 0.2 },
  call: { mouthOpen: 0.7, browUp: 0.5, pucker: 0.2, wide: 0.15 },
} satisfies Record<string, Mix>;
export type FaceName = keyof typeof EXPRESSIONS;
export const FACE_NAMES = Object.keys(EXPRESSIONS) as FaceName[];

/** The expressions by kind, in the order of the table: each family runs from the name given here to the next one's. */
const FAMILY_FROM = {
  'at ease': 'neutral',
  'with a twist': 'smirk',
  'a mind at work': 'listen',
  'on guard': 'wary',
  low: 'sad',
  'eyes shut': 'asleep',
  'set and hot': 'firm',
  'taken aback': 'oh',
  'the body': 'effort',
  struck: 'wince',
  'the mouth': 'whistle',
} satisfies Record<string, FaceName>;
export type FaceFamily = keyof typeof FAMILY_FROM;
/** Every expression in one family, for a list to choose from. */
export const EXPRESSION_FAMILIES = (() => {
  const starts = Object.entries(FAMILY_FROM).map(([family, first]) => [family, FACE_NAMES.indexOf(first)] as const);
  return Object.fromEntries(starts.map(([family, at], i) => [family, FACE_NAMES.slice(at, starts[i + 1]?.[1])])) as Record<FaceFamily, FaceName[]>;
})();

/**
 * What the eyes do by themselves under an expression, where nothing else has them (a clip's own look, a point they
 * are kept on): thought looks up and aside, shame at the floor, a mind made up straight at whoever it is.
 */
export interface Glance {
  /** Where they go, each -1 to 1: to the face's own side (`Expression.side`), and up. */
  look?: [number, number];
  /** How much of the time they are there, the rest back where they were looking (default 0.75): eyes that never come back are a mask. */
  hold?: number;
  /** How restless they are, as `FaceKey.dart`: 0 a fixed stare, 1 as anyone's, 3 darting about. */
  dart?: number;
  /** How often they blink beside the usual (default 1): 0 not at all. */
  blinks?: number;
}
export const GLANCES: Partial<Record<FaceName, Glance>> = {
  dreamy: { look: [0.3, 0.5], hold: 0.85, dart: 0.4 },
  relish: { dart: 0.4 },
  sly: { look: [0.6, 0], hold: 0.7 },
  listen: { dart: 0.4 },
  intent: { dart: 0.2 },
  thinking: { look: [0.5, 0.45], hold: 0.8, dart: 0.5 },
  ponder: { look: [-0.35, -0.5], hold: 0.8, dart: 0.4 },
  consider: { look: [0.4, -0.2], hold: 0.6 },
  puzzled: { look: [0.5, -0.15], hold: 0.6, dart: 1.3 },
  confused: { dart: 1.8 },
  skeptic: { look: [0.5, 0], hold: 0.8, dart: 0.5 },
  recall: { look: [0.45, 0.4], hold: 0.8, dart: 0.4 },
  realise: { dart: 0, blinks: 0.3 },
  reading: { look: [0, -0.7], hold: 1, dart: 0.6 },
  peer: { dart: 0.3 },
  rote: { dart: 0, blinks: 0.6 },
  blank: { dart: 0, blinks: 0.3 },
  suspicious: { look: [0.55, 0], hold: 0.85, dart: 0.4 },
  evasive: { look: [0.7, -0.15], hold: 0.75, dart: 1.5 },
  uneasy: { dart: 2 },
  nervous: { dart: 3, blinks: 2 },
  hesitant: { look: [0.3, -0.3], hold: 0.5 },
  caught: { look: [0.2, -0.6], hold: 0.9, blinks: 0.5 },
  sheepish: { look: [0.6, -0.2], hold: 0.6 },
  shy: { look: [0.4, -0.5], hold: 0.7 },
  abashed: { look: [0.2, -0.7], hold: 0.85 },
  sorry: { dart: 0.4 },
  guilty: { look: [0.5, -0.5], hold: 0.8 },
  ashamed: { look: [0, -0.8], hold: 0.95 },
  wistful: { look: [0.4, 0.1], hold: 0.85, dart: 0.3 },
  letdown: { look: [0.2, -0.4], hold: 0.6 },
  hurt: { look: [0.5, -0.2], hold: 0.6 },
  troubled: { look: [0.15, -0.55], hold: 0.7 },
  concern: { dart: 0.4 },
  plead: { dart: 0.3 },
  lost: { dart: 2.2 },
  grief: { look: [0.1, -0.7], hold: 0.9, dart: 0.3 },
  tearful: { look: [0, -0.4], hold: 0.5 },
  despair: { look: [0, -0.5], hold: 0.8, dart: 0.3 },
  dread: { dart: 0.3, blinks: 0.5 },
  resigned: { look: [0.2, -0.5], hold: 0.7 },
  weary: { look: [0, -0.3], hold: 0.6, dart: 0.5 },
  numb: { dart: 0, blinks: 0.25 },
  sulk: { look: [0.7, -0.2], hold: 0.85 },
  firm: { dart: 0.3 },
  resolve: { dart: 0.2 },
  warn: { dart: 0.2 },
  reproach: { dart: 0, blinks: 0.5 },
  miffed: { look: [0.6, 0.1], hold: 0.6 },
  fedup: { look: [0.3, 0.9], hold: 0.5 },
  bitter: { look: [0.6, -0.1], hold: 0.6 },
  contempt: { look: [0, -0.3], hold: 0.8, dart: 0.3 },
  glare: { dart: 0, blinks: 0.3 },
  menace: { dart: 0, blinks: 0.3 },
  seethe: { dart: 0.2, blinks: 0.5 },
  wonder: { dart: 0.5 },
  awe: { look: [0, 0.5], hold: 1, dart: 0.3, blinks: 0.4 },
  ravenous: { dart: 0, blinks: 0.1 },
  stunned: { dart: 0, blinks: 0 },
  steady: { dart: 0.3 },
  panic: { dart: 3, blinks: 1.5 },
  horror: { dart: 0, blinks: 0 },
  terror: { dart: 0, blinks: 0 },
  sleepy: { look: [0, -0.3], hold: 0.8, dart: 0.3 },
  dizzy: { dart: 2.5 },
  ill: { look: [0, -0.3], hold: 0.7, dart: 0.5 },
  sick: { look: [0.3, -0.5], hold: 0.7 },
};

/** One moment of what a clip asks of the face: from `t` seconds into the clip until the next. */
export interface FaceKey {
  t: number;
  face: FaceName;
  /** How much of it, 0 to 1 (default 1). */
  amount?: number;
  /** Where the eyes look, each -1 to 1: to the character's left, and up. Default straight ahead. */
  look?: [number, number];
  /** How restless the eyes are: 0 a fixed stare, 1 as anyone's (the default), 3 darting about. */
  dart?: number;
  /** The mouth works at words. */
  talk?: boolean;
  /** The eyes blink as it begins. */
  blink?: boolean;
  /** How quickly the face gets there, seconds (default 0.08): a blow lands faster, a mood comes on slower. */
  ease?: number;
}
/** What a clip asks of the face while it plays: `clip.userData.face`, and `CLIP_INFO[name].face`. */
export interface FaceTrack {
  /** In order of time. */
  keys: FaceKey[];
  /**
   * A loop's face goes round once in so many rounds of the clip (default 1): a walk of one second wears a face that
   * changes over ten. The keys' `t` then runs on past the clip's length, up to `rounds` times it.
   */
  rounds?: number;
}

/**
 * The key of a track that is in force at a time: the last one begun; in a loop, before the first, the last.
 * For a face that takes several rounds, `time` counts on through them (`round * duration + time`).
 */
export function faceAt(track: FaceTrack | null | undefined, time: number, loop = true): FaceKey | null {
  const keys = track?.keys;
  if (!keys?.length) return null;
  let at = loop ? keys[keys.length - 1] : keys[0];
  for (const key of keys) if (key.t <= time + 1e-6) at = key;
  return at;
}

// a small repeatable source of chance, so two people do not blink together and a test can
function chance(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MIX: (keyof Mix)[] = [...HEAD_SHAPES, 'irisSmall'];
// each number of a mix as a face of the other side wears it
const OTHER = MIX.map((n) => {
  const twin = TWINS.find((t) => t.includes(n as HeadShape));
  return twin ? MIX.indexOf(twin[twin[0] === n ? 1 : 0]) : MIX.indexOf(n);
});
const _m = new Matrix4(), _v = new Vector3();

/**
 * Drives the face shapes of one character: a Flexoid (`flexoid.expression`) or a file exported with its face
 * and loaded back (`new Expression(gltf.scene)`). Call `update(dt)` once a frame, after the animation.
 */
export class Expression {
  /** How far the mouth is open, 0 to 1: set it from the loudness of a voice, or leave it at 0 and use `talking`. */
  mouth = 0;
  /** How far the eyes are shut, 0 to 1: 1 asleep, 0.3 narrowed. Blinks come on top. */
  eyes = 0;
  /** Speak without a voice: the mouth works at words, with rests between them, for as long as this is true. */
  talking = false;
  /** Off, `update` does nothing and the face stays as it is, whatever is asked of it meanwhile: for one too far off for a face to show. */
  on = true;
  /** Blink every few seconds. */
  blinking = true;
  /** The expression worn whatever plays, or null: then the face is the playing clip's (`acting`), and at rest the `mood`. */
  face: FaceName | null = null;
  /** How much of `face`, 0 to 1. */
  amount = 1;
  /** Faces worn beside `face`, each with its own amount (`wear`). */
  also: { face: FaceName; amount: number }[] = [];
  /** A person's own resting face: what shows where nothing else is asked, and under what is asked in part. */
  mood: FaceName = 'neutral';
  /** Wear what the playing clip asks for (`act`). Off, a clip plays with the face it finds. */
  acting = true;
  /** The eyes move about by themselves, in small jumps, as anyone's do. */
  wandering = true;
  /** The eyes go where an expression sends them by itself (`GLANCES`): aside in thought, down in shame. */
  glancing = true;
  /**
   * The side a face does one-sided things on: the corner a smirk goes up at, the brow that is cocked, the eye that
   * winks, and the side the eyes slide away to. Expressions are written for the left; a face of the right wears them
   * the other way round. Give the people of a scene different ones.
   */
  side: 'L' | 'R' = 'L';
  /** Where the eyes are told to look, each -1 to 1: `x` to the character's left, `y` up. A clip's own look and `lookAt` go before it. */
  readonly look = { x: 0, y: 0 };
  /** Where the eyes are in the head bone's own space, metres at the character's size: what `lookAt` measures from. A Flexoid sets it. */
  readonly eyeAt = new Vector3(0, 0.085, 0.075);
  /** Shapes set by hand, each 0 to 1, on top of everything else: `shapes.browUp = 1`. */
  readonly shapes: Partial<Record<FaceShape, number>> = {};

  private targets: { mesh: Mesh; at: number[] }[] = [];
  private rand: () => number;
  private said = 0; // the mouth as the talking has it now
  private line: { sounds: Sound[]; t: number; pace: number } | null = null;
  private lips = { round: 0, wide: 0, shut: 0, talk: 0 }; // what a line makes of the lips besides opening them
  private syllable = { t: 0, len: 0, peak: 0, left: 0 };
  private lid = { wait: 0, t: -1 };
  private worn = new Float32Array(MIX.length); // the expression as it is on the face now
  private cue: FaceKey | null = null;
  private playing: { clip: object | null; time: number; round: number } = { clip: null, time: 0, round: 0 };
  private gaze = { x: 0, y: 0, ox: 0, oy: 0, wait: 0.5, lost: 0, away: true, of: '' };
  private target: Vector3 | null = null;
  private firm = false;
  private far = false;
  /** A face that is on its way, in the time it was given. */
  private way: { from: Float32Array; t: number; over: number } | null = null;
  private head: Object3D | null = null;

  constructor(
    private root: Object3D,
    seed?: number,
  ) {
    let s = seed ?? 0;
    if (seed === undefined) for (const ch of root.uuid) s = (Math.imul(s, 31) + ch.charCodeAt(0)) | 0;
    this.rand = chance(s);
    this.lid.wait = 0.5 + 3.5 * this.rand();
    this.refresh();
  }

  /** True if anything under this object carries a face shape. */
  static has(root: Object3D): boolean {
    let found = false;
    root.traverse((o) => {
      const d = (o as Mesh).morphTargetDictionary;
      if (d && FACE_SHAPES.some((n) => n in d)) found = true;
    });
    return found;
  }

  /** Find the meshes again: after the character was rebuilt, or the loaded tree changed. */
  refresh(): void {
    this.targets = [];
    this.head = null;
    this.root.traverse((o) => {
      if (o.name === 'Head' && !this.head) this.head = o;
      const mesh = o as Mesh;
      const d = mesh.morphTargetDictionary;
      if (!mesh.isMesh || !d || !mesh.morphTargetInfluences) return;
      const at = FACE_SHAPES.map((n) => d[n] ?? -1);
      if (at.some((i) => i >= 0)) this.targets.push({ mesh, at });
    });
    this.show();
  }

  /**
   * Wear several faces at once, each with its amount (0 to 1: they are added up, so half a grief and half an anger are one face), or none
   * (the clip's own again), and take so many seconds to get there: grief that comes over four of them, evenly from the face there is
   * now, however long a frame is. Said once; 0 is the usual quick change.
   */
  wear(faces: { face: FaceName; amount?: number }[], over = 0): void {
    (this.face = faces[0]?.face ?? null), (this.amount = faces[0]?.amount ?? 1);
    this.also = faces.slice(1).map((f) => ({ face: f.face, amount: clamp(f.amount ?? 1, 0, 1) }));
    this.way = over > 0 ? { from: this.worn.slice(), t: 0, over } : null;
  }

  /** What is on the face now: the mouth and the lids as `mouth`, `eyes` and blinks have them, every shape as it is shown, and where the eyes look. */
  readonly shown = { mouth: 0, eyes: 0, look: { x: 0, y: 0 }, shapes: Object.fromEntries(FACE_SHAPES.map((n) => [n, 0])) as Record<FaceShape, number> };

  /** Blink now. */
  blink(): void {
    if (this.lid.t < 0) this.lid.t = 0;
  }

  /**
   * Keep the eyes on a point of the scene (world space), as far as they turn: past that they give up and look ahead.
   * `null` lets go. The head is the clip's business; this is the eyes alone. Where the playing clip sends the eyes
   * somewhere itself (down to a pocket, along a line of print) the clip has them, unless `firm`. `far`: past their reach they
   * wait in the corner for the head that comes after them (`Watcher.turn`).
   */
  /**
   * Say a line without a voice: the mouth makes the shape of each sound of the text in turn (open for an a, round for
   * an o, shut for an m, at rest at a comma), over `seconds`, or at an ordinary pace. Gives back how long that takes,
   * for whoever times the scene by it. `say('')` breaks off. It is the mouth alone: an expression stays on the face
   * round it, and `talking` is for speech with no words to go by.
   */
  say(text: string, seconds?: number): number {
    const { sounds, length } = speechOf(text);
    if (!sounds.length) return (this.line = null), 0;
    const len = seconds ?? length * SPEECH_PACE;
    this.line = { sounds, t: 0, pace: len / length };
    return len;
  }
  /** A line is being said (`say`). */
  get speaking(): boolean {
    return !!this.line;
  }

  lookAt(point: Vector3 | null, firm = false, far = false): void {
    this.target = point ? (this.target ?? new Vector3()).copy(point) : null;
    this.firm = firm;
    this.far = far;
  }

  /**
   * What the playing clip asks of the face at this moment: hand over the clip (a baked one, or one loaded from a file:
   * its `userData.face` is read) and the time it is at. `Flexoid.update` does this for the clip it plays.
   * A loop's face may take several rounds of the clip (`FaceTrack.rounds`): they are counted here as the time comes
   * round, or say which `round` it is where that has to be the same for everyone.
   */
  act(clip: { userData?: Record<string, unknown>; duration?: number } | null, time = 0, loop = true, round?: number): void {
    const track = this.acting && clip ? (clip.userData?.face as FaceTrack | undefined) : undefined, p = this.playing;
    if (clip !== p.clip) (p.clip = clip), (p.round = 0);
    else if (time < p.time - 1e-4) p.round++;
    if (round !== undefined) p.round = Math.max(0, Math.floor(round));
    p.time = time;
    const rounds = (loop && track?.rounds) || 1;
    const key = faceAt(track, (p.round % rounds) * (clip?.duration ?? 0) + time, loop);
    // a new look on the face is often begun with a blink
    if (key && key !== this.cue && (key.blink || (this.cue && key.face !== this.cue.face && this.rand() < 0.35))) this.blink();
    this.cue = key;
  }

  /** Be at once what `update` would come to in time: for a still picture. */
  settle(): void {
    this.update(0, true);
  }

  update(dt: number, now = false): void {
    if (!this.on && !now) return;
    // ---- the expression: the one held, else the clip's, over the mood ----
    const cue = this.cue, name = this.face ?? cue?.face ?? 'neutral', much = clamp(this.face ? this.amount : (cue?.amount ?? 1), 0, 1);
    const ask = EXPRESSIONS[name] as Mix, rest = EXPRESSIONS[this.mood] as Mix, own = name === 'neutral' ? 0 : much;
    const also = this.face ? this.also : [], held = Math.min(1, also.reduce((n, a) => n + (a.face === 'neutral' ? 0 : a.amount), own));
    // (one that was given its time goes evenly from the face there was)
    const way = now ? (this.way = null) : this.way;
    if (way) way.t += dt;
    const k0 = way ? clamp(way.t / way.over, 0, 1) : 1, come = way ? k0 * k0 * k0 * (10 - 15 * k0 + 6 * k0 * k0) : 1;
    const tau = this.face ? 0.08 : (cue?.ease ?? 0.08);
    for (let k = 0; k < MIX.length; k++) {
      const from = MIX[this.side === 'R' ? OTHER[k] : k], goal = also.reduce((n, a) => n + ((EXPRESSIONS[a.face] as Mix)[from] ?? 0) * a.amount, (ask[from] ?? 0) * own) + (rest[from] ?? 0) * (1 - held);
      if (way) {
        this.worn[k] = way.from[k] + (goal - way.from[k]) * come;
        continue;
      }
      // (a face lets go more slowly than it takes hold)
      this.worn[k] = now ? goal : this.worn[k] + (goal - this.worn[k]) * (1 - Math.exp(-dt / (goal > this.worn[k] ? tau : 1.8 * tau + 0.05)));
    }
    if (way && way.t >= way.over) this.way = null;
    const worn = (n: keyof Mix) => this.worn[MIX.indexOf(n)] + (this.shapes[n] ?? 0);

    // ---- words: a syllable is one opening of the mouth; a few of them, then the lips rest ----
    let say = 0, round = 0, wide = 0, shutLips = 0;
    const line = this.line;
    if (line) {
      line.t += dt;
      let t = line.t / line.pace, i = 0;
      while (i < line.sounds.length && t >= line.sounds[i].len) t -= line.sounds[i++].len;
      const s = line.sounds[i];
      if (!s) this.line = null;
      else (say = SPEECH * 1.25 * s.open), (round = s.round), (wide = s.wide), (shutLips = s.shut ? 1 : 0);
      this.syllable.t = this.syllable.len = this.syllable.left = 0;
    } else if (this.talking || cue?.talk) {
      const s = this.syllable;
      s.t += dt;
      while (s.t >= s.len) {
        s.t -= s.len;
        if (s.left > 0) {
          s.left--;
          s.len = 0.12 + 0.12 * this.rand();
          s.peak = SPEECH * (0.3 + 0.7 * this.rand());
        } else {
          s.left = 2 + Math.floor(5 * this.rand());
          s.len = 0.12 + 0.3 * this.rand();
          s.peak = 0;
        }
      }
      const e = Math.sin((Math.PI * s.t) / s.len);
      say = s.peak * e * e;
    } else this.syllable.t = this.syllable.len = this.syllable.left = 0;
    const quickly = dt > 0 ? 1 - Math.exp(-dt / 0.035) : 0;
    this.said += (say - this.said) * quickly;
    this.lips.round += (round - this.lips.round) * quickly;
    this.lips.wide += (wide - this.lips.wide) * quickly;
    this.lips.shut += (shutLips - this.lips.shut) * quickly;
    this.lips.talk += ((this.line ? 1 : 0) - this.lips.talk) * quickly;

    // ---- lids: shut fast, open slower ----
    let lids = 0;
    const l = this.lid;
    const glance = this.glancing && held > 0 ? GLANCES[name] : undefined;
    if (l.t < 0 && this.blinking) {
      l.wait -= dt * (glance?.blinks ?? 1);
      if (l.wait <= 0) l.t = 0;
    }
    if (l.t >= 0) {
      l.t += dt;
      if (l.t < 0.06) lids = l.t / 0.06;
      else if (l.t < 0.09) lids = 1;
      else if (l.t < 0.21) lids = 1 - ss(0.09, 0.21, l.t);
      else {
        l.t = -1;
        // now and then two in a row
        l.wait = this.rand() < 0.15 ? 0.12 : 1.8 + 4 * this.rand();
      }
    }

    // ---- eyes: where they are told to look, or the point they hold; and about that, small jumps of their own ----
    const z = this.gaze;
    let tx = cue?.look?.[0] ?? this.look.x, ty = cue?.look?.[1] ?? this.look.y, hold = false;
    if (this.target && this.head && (this.firm || !cue?.look)) {
      // the point as the head sees it: so far to its left, so far up
      _v.copy(this.target).applyMatrix4(_m.copy(this.head.matrixWorld).invert()).sub(this.eyeAt);
      const yaw = Math.atan2(_v.x, _v.z), pitch = Math.atan2(_v.y, hyp(_v.x, _v.z));
      const x = yaw / GAZE.side, y = pitch / (pitch > 0 ? GAZE.up : GAZE.down);
      // (a point they cannot reach is let go, and taken up again once it is well within reach)
      z.lost = !this.far && Math.max(Math.abs(x), Math.abs(y)) > (z.lost ? 1.15 : 1.6) ? 1 : 0;
      if (!z.lost) (tx = x), (ty = y), (hold = true);
    }
    const dart = cue?.dart ?? glance?.dart ?? 1, aside = hold || cue?.look ? undefined : glance?.look;
    // (eyes that an expression sends off go there as it begins)
    if (z.of !== name) (z.of = name), (z.away = true), aside && (z.wait = Math.max(z.wait, 0.7));
    if (aside && z.away) (tx += (this.side === 'R' ? -1 : 1) * aside[0] * held * come), (ty += aside[1] * held * come);
    if (this.wandering && dart > 0) {
      z.wait -= dt * (hold ? 0.6 : 1) * Math.max(0.5, dart);
      if (z.wait <= 0) {
        // and come back now and then to whoever is there
        if (aside) z.away = this.rand() < (glance?.hold ?? 0.75);
        // mostly back to where they were looking, or near it; now and then well aside
        const r = this.rand(), far = (hold ? 0.12 : r < 0.4 ? 0 : r < 0.85 ? 0.3 : 0.7) * Math.min(1.5, dart), a = this.rand() * 2 * Math.PI;
        z.ox = far * Math.cos(a);
        z.oy = 0.5 * far * Math.sin(a);
        z.wait = 0.5 + 2.6 * this.rand() * this.rand() + (far === 0 ? 0.8 : 0);
        // a long jump takes a blink with it
        if (far > 0.5 && this.rand() < 0.5) this.blink();
      }
    } else (z.ox = z.oy = 0), (z.away = true);
    let gx = clamp(tx + z.ox, -1, 1), gy = clamp(ty + z.oy, -1, 1);
    // (as far to the side as they go, eyes do not also go as far up as they go)
    const far = hyp(gx, gy) / 1.15, quick = now ? 1 : 1 - Math.exp(-dt / 0.028);
    if (far > 1) (gx /= far), (gy /= far);
    z.x += (gx - z.x) * quick;
    z.y += (gy - z.y) * quick;

    // ---- together ----
    const o = this.shown.shapes;
    this.shown.mouth = Math.max(clamp(this.mouth, 0, 1), this.said);
    this.shown.eyes = Math.max(clamp(this.eyes, 0, 1), lids);
    this.shown.look.x = z.x;
    this.shown.look.y = z.y;
    // (the mouth of an expression is the least it is open: words open it further, but for the sounds that shut the lips;
    // and a mouth held wide gives some of that up while there is a line to say, or the words are lost in it)
    const part = (1 - 0.95 * this.lips.shut) * (1 - 0.45 * this.lips.talk), held0 = worn('mouthOpen') * part;
    o.mouthOpen = clamp(Math.max(held0, this.shown.mouth, held0 + 0.6 * this.said), 0, 1);
    // the upper lid goes down with eyes that look down, and up with eyes that look up
    const shut = clamp(Math.max(worn('blink') + 0.3 * Math.max(0, -z.y), this.shown.eyes), 0, 1);
    o.blink = shut;
    // (lids that shut, shut: what holds them apart or narrows them lets go as they do)
    // (and an eye that winks is shut by the wink alone: under a blink it lets go too)
    o.winkLeft = clamp(worn('winkLeft'), 0, 1) * (1 - shut);
    o.winkRight = clamp(worn('winkRight'), 0, 1) * (1 - shut);
    const open = (1 - shut) * (1 - Math.max(o.winkLeft, o.winkRight));
    // (cheeks that a smile pushes up take the lower lids with them: one that does not reach the eyes is put on)
    const glad = clamp(Math.max(worn('smile'), 0.6 * Math.max(worn('smirkLeft'), worn('smirkRight'))), 0, 1);
    o.squint = clamp(worn('squint') + 0.25 * glad * (1 - clamp(worn('squint'), 0, 1)), 0, 1) * open;
    o.wide = clamp(worn('wide') + 0.35 * Math.max(0, z.y), 0, 1) * open;
    for (const n of ['smile', 'frown', 'stretch', 'pucker', 'sneer', 'browUp', 'browDown', 'browSad', 'browLeft', 'browRight', 'smirkLeft', 'smirkRight', 'puff', 'irisSmall'] as const) o[n] = clamp(worn(n), 0, 1);
    // (a mouth that opens lets the air out)
    o.puff *= 1 - ss(0.05, 0.35, o.mouthOpen);
    // (lips pressed together, or pushed out, give as the mouth opens to speak)
    o.press = clamp(worn('press'), 0, 1) * (1 - 0.7 * this.said);
    o.pout = clamp(worn('pout'), 0, 1) * (1 - 0.5 * this.said);
    // (a smile that opens shows its teeth: the upper lip goes up off them as the jaw goes down)
    o.bare = clamp((worn('bare') + 0.75 * glad * ss(0.02, 0.3, o.mouthOpen)) * (1 - 0.95 * this.lips.shut), 0, 1);
    // (a line's own lips over the expression's: round for an o, wide for an e)
    o.pucker = clamp(o.pucker + 0.75 * this.lips.round, 0, 1);
    o.stretch = clamp(o.stretch + 0.5 * this.lips.wide, 0, 1);
    o.lookLeft = Math.max(0, z.x) + (this.shapes.lookLeft ?? 0);
    o.lookRight = Math.max(0, -z.x) + (this.shapes.lookRight ?? 0);
    o.lookUp = Math.max(0, z.y) + (this.shapes.lookUp ?? 0);
    o.lookDown = Math.max(0, -z.y) + (this.shapes.lookDown ?? 0);
    // a small iris turns with the eye
    o.irisSmallLeft = o.irisSmall * o.lookLeft;
    o.irisSmallRight = o.irisSmall * o.lookRight;
    o.irisSmallUp = o.irisSmall * o.lookUp;
    o.irisSmallDown = o.irisSmall * o.lookDown;
    this.show();
  }

  private show(): void {
    for (const t of this.targets) {
      const inf = t.mesh.morphTargetInfluences!;
      for (let k = 0; k < FACE_SHAPES.length; k++) if (t.at[k] >= 0) inf[t.at[k]] = this.shown.shapes[FACE_SHAPES[k]];
    }
  }
}
