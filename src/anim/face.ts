import type { FaceKey, FaceName, FaceTrack } from '../expression';
import type { ClipName } from './clips';
import type { ClipMark, MarkKind } from './gait';

/**
 * What each clip asks of the face while it plays: which expression from when, where the eyes go, whether the mouth
 * works at words (`EXPRESSIONS`, `FaceKey` in expression.ts).
 *
 * EVERY clip has an entry in `FACES`, and the type checker refuses a new clip without one: when a clip is added,
 * say here what its face does. A face is not one look held: it changes as the clip goes, at the clip's own moments.
 * In a loop the last look runs on into the first, so a loop's rows need not begin at 0.
 */
type More = Partial<Omit<FaceKey, 't' | 'face'>>;
/**
 * When a look begins: seconds into the clip, or one of the clip's marks and seconds from it (`['strike', -0.12]`;
 * a third number takes the second or a later mark of that kind). In a face spread `over` several rounds of a loop,
 * a number of rounds (2.5: half-way through the third).
 */
type When = number | [MarkKind, number?, number?];
type Row = [When, FaceName, More?];
type Rows = Row[] & { rounds?: number };

/** A short loop's face takes several rounds of it, so that a walk is not the same glance once a second. Times are in rounds, also where it takes one round (0.5: half-way through the clip); rows without `over` are in seconds. */
const over = (rounds: number, ...rows: [number, FaceName, More?][]): Rows => Object.assign(rows as Row[], { rounds });

// where the eyes go: [to the character's left, up], each -1 to 1
type Look = [number, number];
const DOWN: Look = [0, -0.8], UP: Look = [0, 0.8], HAND: Look = [-0.4, -0.7];
/** No wandering: the eyes are on one thing. */
const FIXED = { dart: 0 };

/** A blow given: set, the face of it from just before it lands, and what is left after. */
const blow = (hit: FaceName, set: FaceName = 'focus', after: FaceName = 'stern', kind: MarkKind = 'strike'): Row[] => [
  [0, set, FIXED],
  [[kind, -0.13], hit, { ease: 0.04 }],
  [[kind, 0.22], after],
];
/** A stroke of work, over and over: eyes on the work, the effort as the tool comes down, breath out after. */
const stroke = (hit: FaceName, y = -0.6): Row[] => [
  [0, 'focus', { look: [0, y] }],
  [['strike', -0.18], hit, { ease: 0.05, look: [0, y] }],
  [['strike', 0.02], hit, { blink: true, look: [0, y] }],
  [['strike', 0.2], 'puff', { look: [0, y] }],
];
/** A thing taken from where it is kept, or put back: the eyes go to the place while the hand is at it; where the place is out of sight they go up and away, the hand feeling for it. */
const fetch = (kind: 'take' | 'put', look: Look | null, after: FaceName = 'calm', lead = 0.4): Row[] => [
  [0, 'neutral'],
  [[kind === 'take' ? 'reach' : 'stow', -lead], look ? 'focus' : 'doubt', { amount: 0.6, look: look ?? [0.35, 0.55] }],
  [[kind === 'take' ? 'take' : 'release', 0.22], after, look && kind === 'take' ? { look: HAND, amount: 0.6 } : { amount: 0.6 }],
];
/** Eyes going along a line of print and back to the start of the next. */
const lines = (from: number, each: number, ...faces: [FaceName, number][]): Row[] =>
  faces.flatMap(([face, y], i) => [0.4, 0, -0.4].map((x, k): Row => [from + (i + k / 3) * each, face, { look: [x, y], dart: 0, amount: 0.6, ...(k === 0 && i > 0 ? { blink: i % 2 === 0 } : {}) }]));

const ROWS: Record<ClipName, Rows> = {
  // ---- standing about ----
  TPose: [[0, 'neutral', FIXED]],
  Idle: [[1.55, 'curious', { look: [0.6, 0.1], amount: 0.6 }], [2.6, 'smile', { look: [0.3, 0.1], amount: 0.5 }], [3.3, 'calm'], [5.15, 'curious', { look: [-0.6, 0.1], amount: 0.5 }], [6.2, 'bored', { look: [-0.3, 0], amount: 0.4 }], [7, 'calm', { blink: true }]],
  SitDown: [[0, 'calm', { look: [-0.8, -0.4] }], [0.6, 'focus', { amount: 0.4, look: DOWN }], [1.15, 'breath', { ease: 0.15 }], [1.5, 'calm']],
  StandUp: [[0, 'calm'], [0.25, 'focus', { amount: 0.5, look: DOWN }], [0.6, 'effort', { amount: 0.4 }], [1.2, 'breath'], [1.5, 'calm']],
  Sit: [[0.85, 'curious', { look: [-0.6, 0.1], amount: 0.6 }], [1.9, 'calm', { look: [-0.3, 0] }], [2.95, 'smile', { look: [0.6, 0.1], amount: 0.5 }], [4.75, 'bored', { look: [0, -0.4], amount: 0.7 }], [6.3, 'calm', { blink: true }]],
  Crouch: [[0.25, 'focus', { look: [0.7, 0.1] }], [1.85, 'wary', { look: [0.3, -0.3] }], [3.05, 'focus', { look: [-0.7, 0.1], dart: 0 }], [4.3, 'doubt', { look: [-0.4, 0.2], amount: 0.5 }], [5.3, 'wary', { blink: true, dart: 2 }]],
  KneelBoth: [[0, 'calm', { look: [0, -0.4] }], [1.9, 'peace', { ease: 0.6 }], [3.45, 'calm', { look: [0.3, 0.1], ease: 0.4 }], [5.6, 'sad', { amount: 0.4, look: [0, -0.5], ease: 0.6 }]],
  SitFloorCross: over(1, [0, 'calm'], [0.34, 'content', { amount: 0.5, look: [0, -0.3] }], [0.7, 'ponder', { amount: 0.5 }]),
  SitKnees: [[0.45, 'smile', { amount: 0.4, look: [0.5, 0.1] }], [2.65, 'calm', { look: [0, -0.4] }], [4.45, 'curious', { amount: 0.5, look: [-0.6, 0.2] }], [5.8, 'calm', { look: [-0.3, 0.1] }], [6.7, 'bored', { amount: 0.4, blink: true }]],
  Wounded: [[0, 'pain', { amount: 0.7, ease: 0.15, look: [0, -0.4] }], [0.45, 'effort', { amount: 0.6 }], [['step', -0.05, 1], 'wince', { amount: 0.9, ease: 0.05 }], [['step', 0.3, 1], 'pain', { amount: 0.8 }]],
  Skip: over(2, [0, 'smile'], [0.5, 'grin', { amount: 0.8 }], [1, 'smile', { look: [0.4, 0.2] }], [1.5, 'whistle', { amount: 0.6 }]),
  Faint: [[0, 'tired', { ease: 0.2 }], [0.5, 'pain', { amount: 0.4, look: [0, 0.3] }], [1.0, 'ooh', { amount: 0.5, look: [0, 0.8], ease: 0.2 }], [1.4, 'out', { ease: 0.3, dart: 0 }]],
  Hide: [[0.45, 'fear', { amount: 0.5, look: [0.7, 0.3], dart: 0 }], [1.4, 'focus', { look: [0.5, 0.2], dart: 0 }], [2.2, 'wary', { look: [0, -0.2] }], [3.05, 'focus', { look: [-0.7, 0.3], dart: 0, blink: true }], [4.4, 'fear', { amount: 0.4, look: [-0.5, 0.2] }], [5.5, 'wary', { dart: 0.1, blink: true }]],
  Drunk: over(2, [0, 'dazed', { look: [0.3, -0.3], dart: 0 }], [0.5, 'smile', { amount: 0.6, look: [0.5, 0] }], [1, 'dazed', { look: [-0.4, -0.3], dart: 0 }], [1.5, 'tired', { amount: 0.7, blink: true }]),
  Wake: [[0, 'asleep'], [0.6, 'tired', { ease: 0.4 }], [1.3, 'effort', { amount: 0.4 }], [2.2, 'tired'], [2.7, 'asleep', { amount: 0.7, ease: 0.2 }], [3.9, 'dazed', { amount: 0.5 }], [4.3, 'calm', { look: [0.5, 0] }]],
  Cuff: [[0, 'stern', { look: DOWN, dart: 0 }], [['reach', -0.1], 'focus', { look: DOWN, dart: 0 }], [1.8, 'stern', { look: [0, 0.1] }], [2.6, 'calm']],
  Cuffed: [[0, 'sad', { amount: 0.6, look: DOWN }], [0.8, 'wary', { amount: 0.5, look: [0.5, 0.2] }], [2.2, 'strain', { amount: 0.5, look: DOWN, dart: 0 }], [4, 'tired', { amount: 0.6, look: DOWN, blink: true }], [4.65, 'doubt', { amount: 0.5, look: [-0.5, 0.1] }]],
  SearchBody: over(1, [0, 'focus', { look: DOWN, dart: 0 }], [0.56, 'ooh', { amount: 0.4, look: DOWN }], [0.68, 'focus', { look: [0, -0.3] }], [0.88, 'wary', { look: [0.5, 0] }]),
  Drag: over(4, [0, 'strain', { amount: 0.8, look: DOWN }], [1, 'effort', { look: DOWN }], [1.8, 'puff'], [2.5, 'strain', { look: DOWN }], [3.4, 'breath']),
  BearStandard: [[0, 'stern', { look: [0, 0.1] }], [1.25, 'calm', { look: [0.5, 0.1] }], [2.65, 'focus', { look: [0, 0.2], blink: true }], [3.85, 'stern', { look: [-0.5, 0.1] }]],
  WaveFlag: over(3, [0, 'grin', { look: UP }], [1.2, 'effort', { amount: 0.4 }], [2, 'smile', { look: [0.4, 0.3] }]),
  Toast: [[0, 'smile', { amount: 0.6 }], [0.6, 'grin', { talk: true, look: [0, 0.2] }], [1.6, 'smile'], [2.3, 'calm']],
  RollDice: [[0, 'focus', { look: HAND }], [0.9, 'effort', { amount: 0.4, look: DOWN }], [['launch', 0.1], 'curious', { look: DOWN, dart: 0 }], [1.9, 'grin', { look: DOWN }], [2.3, 'calm']],
  Greet: [[0, 'calm'], [0.4, 'kind', { look: [0, -0.15] }], [1.0, 'peace', { ease: 0.2, look: DOWN }], [2.0, 'smile', { amount: 0.6, ease: 0.3 }]],
  Kowtow: over(1, [0, 'calm', { look: [0, -0.4] }], [0.1, 'worried', { amount: 0.5, look: DOWN, dart: 0 }], [0.38, 'peace', { ease: 0.5 }], [0.7, 'worried', { amount: 0.4, look: DOWN, ease: 0.5 }]),
  Knead: over(1, [0, 'focus', { amount: 0.5, look: DOWN, dart: 0 }], [0.3, 'effort', { amount: 0.5, look: DOWN, dart: 0 }], [0.7, 'calm', { look: DOWN }]),
  ScrubFloor: over(1, [0, 'effort', { amount: 0.5, look: DOWN, dart: 0 }], [0.45, 'puff', { amount: 0.6, look: [-0.3, -0.8] }], [0.6, 'tired', { amount: 0.5, look: DOWN }], [0.8, 'effort', { amount: 0.6, look: DOWN, dart: 0 }]),
  CarryTray: [[0.75, 'kind', { amount: 0.6, look: [0.6, 0] }], [2.45, 'focus', { amount: 0.4, look: [-0.3, -0.5], dart: 0 }], [3.85, 'smile', { amount: 0.4, look: [-0.5, 0] }], [5.5, 'calm', { blink: true }]],
  Announce: over(1, [0, 'cheer', { amount: 0.6, talk: true, look: [0.5, 0.1] }], [0.22, 'proud', { amount: 0.6, talk: true, look: [0.3, 0.2] }], [0.5, 'kind', { amount: 0.6, talk: true, look: [-0.5, 0.1] }], [0.72, 'cheer', { amount: 0.8, talk: true, look: [-0.3, 0.2] }], [0.92, 'smile', { amount: 0.5, look: [0, 0.1] }]),
  Weigh: [[0, 'calm', { look: HAND }], [0.7, 'focus', { amount: 0.6, look: [-0.3, -0.5], dart: 0 }], [['reach', 0.1], 'curious', { amount: 0.6, look: [-0.3, -0.5], dart: 0 }], [3.0, 'smug', { amount: 0.5, look: [-0.3, -0.4] }], [3.8, 'calm', { look: [0, 0] }]],
  FanSelf: over(2, [0, 'breath', { amount: 0.6, look: [0.3, 0.4], ease: 0.3 }], [0.6, 'bored', { amount: 0.7, look: [-0.4, 0.2] }], [1.2, 'puff', { amount: 0.5, ease: 0.2, look: [0, 0.5] }], [1.6, 'peace', { amount: 0.6, ease: 0.3 }]),
  Pet: [[0, 'curious', { amount: 0.6, look: [-0.2, -0.6] }], [0.5, 'kind', { look: DOWN }], [['reach', 0.2], 'smile', { amount: 0.7, look: DOWN, dart: 0 }], [2.4, 'cheer', { amount: 0.5, look: DOWN }], [3.2, 'kind', { amount: 0.6, look: [-0.2, -0.5] }]],
  Haggle: over(1, [0, 'curious', { amount: 0.6, talk: true, look: [0.2, 0] }], [0.25, 'smug', { amount: 0.5, talk: true }], [0.5, 'disgust', { amount: 0.6, look: [-0.4, 0.2], dart: 0 }], [0.62, 'shout', { amount: 0.5, talk: true, ease: 0.1 }], [0.86, 'kind', { amount: 0.5, talk: true, look: [0.2, 0] }]),
  Preach: over(1, [0, 'kind', { amount: 0.5, look: [0, 0.1] }], [0.14, 'cheer', { amount: 0.7, talk: true, look: [0, 0.5] }], [0.3, 'shout', { amount: 0.5, talk: true, look: [0.3, 0.3] }], [0.5, 'stern', { amount: 0.7, talk: true, look: [0.5, 0] }], [0.66, 'stern', { amount: 0.6, talk: true, look: [-0.5, 0] }], [0.84, 'peace', { amount: 0.8, look: [0, -0.5], blink: true }]),
  Lecture: over(1, [0, 'focus', { amount: 0.5, talk: true, look: [0.4, 0.1] }], [0.2, 'proud', { amount: 0.5, talk: true, look: [-0.2, 0.1] }], [0.42, 'calm', { look: [0, 0.3] }], [0.52, 'kind', { amount: 0.6, talk: true, look: [-0.5, 0] }], [0.84, 'curious', { amount: 0.5, look: [0.3, 0.1] }]),
  Deal: over(3, [0, 'focus', { amount: 0.5, look: HAND, dart: 0 }], [0.4, 'calm', { look: [0.6, -0.2] }], [1.0, 'focus', { amount: 0.5, look: HAND, dart: 0 }], [1.4, 'smug', { amount: 0.4, look: [0, -0.1] }], [2.0, 'focus', { amount: 0.5, look: HAND, dart: 0 }], [2.4, 'calm', { look: [0.2, -0.2] }]),
  Grind: [[0, 'focus', { amount: 0.5, look: DOWN, dart: 0 }], [1.2, 'effort', { amount: 0.4, look: DOWN, dart: 0 }], [1.7, 'calm', { look: DOWN }], [2.7, 'effort', { amount: 0.4, look: DOWN, dart: 0 }]],
  PlayLute: [[0, 'focus', { amount: 0.5, look: [0.6, -0.5], dart: 0 }], [0.8, 'calm', { look: [0.5, -0.4] }], [1.6, 'smile', { amount: 0.6, look: [-0.2, 0.1] }], [2.4, 'peace', { amount: 0.6, ease: 0.3 }], [3.1, 'smile', { amount: 0.4, look: [0.2, 0.05], blink: true }], [3.6, 'focus', { amount: 0.4, look: [0.6, -0.5] }]],
  Fiddle: [[0, 'focus', { amount: 0.5, look: [0.5, -0.5], dart: 0 }], [0.9, 'peace', { amount: 0.6, ease: 0.3 }], [1.8, 'smile', { amount: 0.5, look: [-0.3, 0.1] }], [2.6, 'focus', { amount: 0.4, look: [0.5, -0.4], blink: true }]],
  Smoke: [[0, 'calm', { look: [0.3, -0.1] }], [0.9, 'focus', { amount: 0.4, look: [0.2, -0.5], dart: 0 }], [1.6, 'sip', { amount: 0.6, look: [0, 0.1] }], [3.0, 'peace', { amount: 0.6, ease: 0.4 }], [3.6, 'breath', { amount: 0.5, look: [-0.2, 0.3] }], [5.0, 'calm', { look: [-0.4, 0.1], blink: true }]],
  Conduct: over(2, [0, 'focus', { amount: 0.6, look: [0.3, 0.1], dart: 0 }], [0.5, 'effort', { amount: 0.3, look: [-0.4, 0.1] }], [1, 'proud', { amount: 0.5, look: [0.4, 0.15] }], [1.5, 'peace', { amount: 0.5, ease: 0.3 }]),
  PresentArms: [[0, 'stern', { look: [0, 0.05], dart: 0 }], [0.5, 'focus', { amount: 0.5, look: [0, 0.15], dart: 0 }], [2.8, 'stern', { look: [0, 0.05], dart: 0, blink: true }]],
  ReadMap: [[0, 'focus', { look: [0, -0.75], dart: 0 }], [0.8, 'curious', { look: [0.6, 0.2] }], [2.3, 'focus', { look: [0, -0.75], dart: 0 }], [3.2, 'smile', { amount: 0.4, look: [0, 0.1] }], [5.4, 'calm', { look: [0.1, -0.6], blink: true }]],
  Drum: [[0, 'smile', { amount: 0.5, look: [0.3, 0.1] }], [0.9, 'focus', { amount: 0.5, look: [0.5, -0.2], dart: 0 }], [1.7, 'proud', { amount: 0.5, look: [-0.3, 0.1] }], [2.5, 'peace', { amount: 0.6, ease: 0.3 }]],
  Photograph: [[0, 'curious', { amount: 0.6, look: [0, 0.1] }], [['reach', -0.3], 'focus', { look: [0, 0], dart: 0 }], [1.6, 'breath', { ease: 0.15, look: [0, 0], dart: 0 }], [2.3, 'smile', { amount: 0.5, look: [0, 0] }], [3.3, 'calm', { look: [0, 0.1] }]],
  BlowWhistle: [[0, 'stern', { look: [0, 0.1] }], [0.42, 'breath', { ease: 0.1 }], [0.7, 'puff', { ease: 0.05, look: [0, 0.1], dart: 0 }], [1.5, 'stern', { ease: 0.15, look: [0, 0.1] }]],
  BlowDart: [[0, 'focus', { look: [0, 0] }], [0.8, 'breath', { ease: 0.1, look: [0, 0.05], dart: 0 }], [['launch', -0.04], 'puff', { ease: 0.04, look: [0, 0.05], dart: 0 }], [['launch', 0.25], 'focus', FIXED], [2, 'calm']],
  BlowHorn: [[0, 'focus', { amount: 0.5, look: [-0.3, -0.4] }], [0.9, 'breath', { ease: 0.15 }], [1.3, 'puff', { ease: 0.08, look: [0, 0.2], dart: 0 }], [2.9, 'breath', { ease: 0.15 }], [3.4, 'proud', { amount: 0.6, look: [0, 0.1] }]],
  PlayPipe: over(1, [0, 'puff', { amount: 0.6, look: [0, -0.4], dart: 0 }], [0.3, 'peace', { amount: 0.7, ease: 0.3 }], [0.6, 'puff', { amount: 0.6, look: [0.4, -0.1] }], [0.85, 'kind', { amount: 0.5, look: [-0.3, -0.3] }]),
  Sing: over(1, [0, 'calm', { look: [0, 0.1] }], [0.1, 'cheer', { amount: 0.7, talk: true, look: [0, 0.3] }], [0.4, 'kind', { talk: true, look: [0.3, 0] }], [0.58, 'cheer', { amount: 0.9, talk: true, look: [0, 0.4], dart: 0 }], [0.8, 'peace', { amount: 0.7, talk: true, ease: 0.3 }], [0.93, 'smile', { amount: 0.5 }]),
  Jeer: [[0, 'angry', { amount: 0.5 }], [0.35, 'disgust', { amount: 0.6 }], [0.72, 'shout', { ease: 0.06 }], [2.05, 'smug', { amount: 0.8 }], [2.5, 'calm']],
  PickFruit: [[0, 'curious', { look: [-0.3, 0.6] }], [0.7, 'focus', { look: [-0.3, 0.8], dart: 0 }], [['reach', 0.1], 'effort', { amount: 0.4, look: [-0.3, 0.8], dart: 0 }], [2.0, 'smile', { amount: 0.6, look: [-0.3, -0.5] }], [3.0, 'calm']],
  Feed: over(1, [0, 'calm', { look: [0.3, -0.5] }], [0.3, 'kind', { amount: 0.6, look: [-0.5, -0.6] }], [0.6, 'smile', { amount: 0.5, look: [-0.6, -0.7], dart: 0.2 }]),
  Bless: [[0, 'calm'], [0.8, 'kind', { talk: true, look: [0, -0.2] }], [2.9, 'peace', { ease: 0.4 }], [3.6, 'calm']],
  TieBoot: [[0, 'calm', { look: DOWN }], [1.2, 'focus', { look: DOWN, dart: 0 }], [2.2, 'effort', { amount: 0.5, look: DOWN }], [3.2, 'calm', { look: DOWN }], [3.9, 'calm']],
  KickBall: [[0, 'focus', { look: DOWN }], [['strike', -0.12], 'effort', { ease: 0.05, look: DOWN }], [['strike', 0.12], 'ooh', { amount: 0.6, look: [0, 0.2] }], [1.0, 'smile', { amount: 0.5 }]],
  Squat: [[0.35, 'curious', { amount: 0.5, look: [0.6, 0.1] }], [1.7, 'calm', { look: [0.3, 0] }], [2.5, 'bored', { amount: 0.5, look: [0, -0.5] }], [4.25, 'curious', { amount: 0.5, look: [-0.6, 0] }], [6.55, 'calm', { blink: true }]],
  Wash: [[0, 'calm', { look: [0, -0.6] }], [0.9, 'focus', { amount: 0.5, look: [0, -0.8] }], [2.2, 'asleep', { amount: 0.9, ease: 0.15 }], [2.8, 'puff', { amount: 0.6 }], [3.2, 'asleep', { amount: 0.9, ease: 0.1 }], [4.1, 'breath', { ease: 0.2 }], [4.7, 'calm', { blink: true }]],
  Kneel: [[0, 'calm', { look: DOWN }], [1.4, 'peace', { ease: 0.5 }], [2.85, 'kind', { amount: 0.6, look: [0.1, 0.2], ease: 0.3 }], [4.9, 'calm', { look: DOWN, blink: true }], [5.8, 'peace', { ease: 0.4 }]],
  Sleep: over(3, [0, 'asleep'], [1.2, 'peace', { ease: 1 }], [2, 'asleep', { ease: 1 }], [2.6, 'out', { amount: 0.5, ease: 0.8 }]),
  // awake on its back: the eyes go about the ceiling and come back
  Lie: over(2, [0, 'calm'], [0.35, 'bored', { amount: 0.5, look: [0.4, 0.5] }], [0.6, 'calm', { blink: true }], [0.95, 'peace', { amount: 0.6, ease: 0.6 }], [1.3, 'curious', { amount: 0.5, look: [-0.5, 0.3] }], [1.5, 'calm'], [1.8, 'tired', { amount: 0.5 }]),
  SitGround: [[0.55, 'curious', { look: [0.6, 0.2], amount: 0.6 }], [1.8, 'smile', { look: [0.3, 0.1], amount: 0.5 }], [2.8, 'calm', { look: [0, -0.2] }], [4.65, 'curious', { look: [-0.5, 0.4], amount: 0.5 }], [6.1, 'tired', { amount: 0.5 }], [7, 'calm', { blink: true }]],
  Lean: [[0, 'bored'], [0.45, 'curious', { look: [0.7, 0], amount: 0.5 }], [1.6, 'smug', { look: [0.4, 0] }], [2.6, 'bored', { look: [0, -0.3] }], [4.25, 'smug', { amount: 0.6, look: [-0.6, 0] }], [6.65, 'calm', { look: [0.1, -0.2], blink: true }]],
  ArmsCrossed: [[0.25, 'stern', { look: [-0.5, 0] }], [1.5, 'doubt', { amount: 0.6, look: [-0.2, 0] }], [2.25, 'smug', { amount: 0.7, look: [0.5, 0] }], [4.55, 'bored', { look: [0, -0.4], blink: true }], [6.1, 'stern', { amount: 0.7 }]],
  HandsOnHips: [[0, 'proud'], [0.35, 'smile', { amount: 0.6, look: [0.5, 0.1] }], [2.65, 'stern', { amount: 0.7 }], [4.15, 'proud', { look: [-0.6, 0.1] }], [5.4, 'doubt', { amount: 0.5, look: [-0.3, 0] }], [6.5, 'calm', { blink: true }]],
  Wait: [[0, 'bored'], [0.45, 'doubt', { amount: 0.6, look: [0.7, 0.1] }], [2, 'bored', { look: [0, 0.3] }], [3.9, 'stern', { amount: 0.6, look: [0.3, -0.8], dart: 0 }], [5.75, 'puff', { amount: 0.7, ease: 0.2 }], [6.4, 'tired', { blink: true }], [6.75, 'doubt', { amount: 0.6, look: [-0.7, 0.1] }]],
  CheckWatch: [[0, 'bored'], [0.6, 'focus', { look: [-0.1, -0.75], dart: 0, ease: 0.15 }], [1.3, 'doubt', { amount: 0.6, look: [-0.1, -0.75], dart: 0 }], [2.3, 'bored', { ease: 0.25 }]],
  Stretch: [[0, 'tired'], [0.5, 'strain', { amount: 0.7, ease: 0.3 }], [1.5, 'yawn', { amount: 0.7, ease: 0.3 }], [2.3, 'peace', { ease: 0.2 }], [2.9, 'smile', { amount: 0.7 }]],
  Meditate: over(3, [0, 'peace', { ease: 0.6 }], [1.1, 'asleep', { amount: 0.7, ease: 1.2 }], [1.9, 'peace', { ease: 1.2 }], [2.6, 'calm', { amount: 0.5, ease: 0.8 }]),
  Stand: [[0, 'neutral'], [1.05, 'curious', { look: [0.5, 0.1], amount: 0.5 }], [2.2, 'calm', { look: [0.2, 0] }], [3.5, 'neutral', { look: [0, -0.2] }], [5.45, 'calm', { look: [-0.5, 0.1] }], [6.6, 'stern', { amount: 0.4, look: [-0.2, 0] }], [7.9, 'calm', { blink: true }]],
  StandEasy: [[0.65, 'calm', { look: [-0.6, 0.1] }], [2, 'smile', { amount: 0.5, look: [-0.3, 0] }], [3.05, 'bored', { amount: 0.5, look: [0, -0.4] }], [5.05, 'curious', { amount: 0.5, look: [0.5, 0.2] }], [7.45, 'calm', { blink: true }]],
  AtEase: [[1.05, 'calm', { look: [0.5, 0] }], [2.4, 'proud', { amount: 0.5 }], [3.5, 'stern', { amount: 0.5 }], [5.05, 'calm', { look: [-0.5, 0] }], [7, 'stern', { amount: 0.4, blink: true }]],
  Captive: [[0, 'sad', { amount: 0.6, look: DOWN }], [0.55, 'wary', { amount: 0.6, look: [-0.6, 0.2] }], [1.9, 'strain', { amount: 0.5, look: DOWN, dart: 0 }], [3.8, 'tired', { amount: 0.6, look: DOWN, blink: true }], [4.45, 'wary', { amount: 0.5, look: [0.5, 0.1] }]],
  HandsClasped: [[0.85, 'kind', { amount: 0.6, look: [0.4, 0] }], [2.85, 'calm', { look: DOWN }], [3.6, 'proud', { amount: 0.6 }], [4.45, 'calm', { look: [-0.4, 0.1] }], [6.7, 'kind', { amount: 0.4, blink: true }]],

  // ---- getting about on foot ----
  Walk: over(10, [0, 'calm'], [2.5, 'curious', { look: [0.8, 0.1], amount: 0.6 }], [3.6, 'calm'], [5, 'smile', { amount: 0.6 }], [6.5, 'calm'], [7.6, 'curious', { look: [-0.8, 0.15], amount: 0.6 }], [8.5, 'calm'], [9.3, 'whistle', { amount: 0.6 }]),
  Amble: over(6, [0, 'calm'], [1.2, 'curious', { look: [0.7, 0.1], amount: 0.5 }], [2.2, 'calm'], [3.1, 'smile', { amount: 0.5, look: [-0.5, 0.1] }], [4.2, 'calm', { blink: true }], [5.1, 'curious', { look: [-0.7, 0.2], amount: 0.5 }]),
  Saunter: over(8, [0, 'calm'], [1.6, 'curious', { look: [0.8, 0.1], amount: 0.6 }], [2.8, 'calm'], [4, 'whistle', { amount: 0.6 }], [5.4, 'smile', { amount: 0.6, look: [-0.6, 0.1] }], [6.8, 'curious', { amount: 0.4, look: [-0.8, 0.05] }]),
  Stride: over(10, [0, 'focus', { amount: 0.6 }], [2.5, 'calm'], [4, 'stern', { amount: 0.5 }], [5.5, 'breath', { amount: 0.6 }], [7, 'focus', { amount: 0.6, look: [0.5, 0.05] }], [8.4, 'calm']),
  Jog: over(8, [0, 'breath'], [2, 'puff', { amount: 0.6 }], [3, 'breath'], [4.5, 'focus'], [5.5, 'puff', { amount: 0.6 }], [6.5, 'smile', { amount: 0.5 }]),
  Run: over(8, [0, 'breath'], [1.5, 'effort', { amount: 0.5 }], [2.5, 'puff'], [3.5, 'breath'], [4.5, 'focus'], [5.5, 'puff'], [6.5, 'effort', { amount: 0.6 }]),
  Sprint: over(8, [0, 'effort'], [2, 'strain', { amount: 0.8 }], [3, 'puff'], [4, 'effort'], [5.5, 'shout', { amount: 0.5 }], [6.3, 'strain', { amount: 0.7 }], [7.2, 'puff']),
  Dash: over(8, [0, 'effort', { amount: 0.8 }], [1.5, 'puff'], [2.5, 'focus'], [4, 'effort', { amount: 0.7 }], [5, 'breath'], [6, 'strain', { amount: 0.6 }], [7, 'puff']),
  Bounding: over(6, [0, 'effort'], [1.4, 'focus'], [2.5, 'delight', { amount: 0.6 }], [3.6, 'effort'], [4.6, 'puff'], [5.4, 'focus']),
  Soaring: over(6, [0, 'effort'], [1.2, 'delight', { amount: 0.8 }], [2.4, 'focus'], [3.4, 'effort'], [4.4, 'shout', { amount: 0.6 }], [5.2, 'delight', { amount: 0.6 }]),
  March: over(2, [0, 'stern', { amount: 0.6, dart: 0 }], [1, 'focus', { amount: 0.4, dart: 0 }]),
  Wade: over(2, [0, 'effort', { amount: 0.4, look: [0, -0.3], dart: 0 }], [0.6, 'breath', { amount: 0.4, look: [0.2, -0.1] }], [1.2, 'doubt', { amount: 0.4, look: [-0.2, -0.5], blink: true }]),
  Balance: over(2, [0, 'focus', { amount: 0.7, look: [0, -0.8], dart: 0 }], [0.7, 'ooh', { amount: 0.4, look: [0, -0.8], dart: 0 }], [0.95, 'focus', { amount: 0.6, look: [0, -0.75], dart: 0 }], [1.5, 'smile', { amount: 0.3, look: [0, -0.7], blink: true }]),
  Stroll: over(2, [0, 'calm', { look: [0.7, 0.05] }], [0.4, 'curious', { amount: 0.5, look: [0.8, 0.15] }], [0.75, 'smile', { amount: 0.4 }], [1.06, 'calm', { look: [-0.7, 0.05] }], [1.44, 'whistle', { amount: 0.5, look: [-0.5, 0.2] }], [1.75, 'calm', { blink: true }]),
  Sneak: over(4, [0, 'wary', { look: [0.8, 0], dart: 2 }], [1, 'wary', { look: [-0.8, 0], dart: 2 }], [1.9, 'focus', FIXED], [2.6, 'fear', { amount: 0.45, look: [0.6, 0.2] }], [3, 'wary', { look: [0.5, -0.4] }], [3.6, 'focus']),
  Push: over(4, [0, 'effort'], [1, 'strain'], [2, 'puff'], [2.6, 'effort'], [3.4, 'strain', { amount: 0.8 }]),
  Pull: over(4, [0, 'strain', { amount: 0.8 }], [1, 'effort'], [1.8, 'puff'], [2.5, 'strain'], [3.4, 'breath']),
  Barrow: over(6, [0, 'effort', { amount: 0.4 }], [1.4, 'focus', { look: [0, -0.3] }], [2.6, 'puff', { amount: 0.5 }], [3.6, 'focus'], [4.7, 'effort', { amount: 0.5, look: [0, -0.4] }], [5.5, 'breath']),
  Carry: over(6, [0, 'effort', { amount: 0.5 }], [1.5, 'puff', { amount: 0.7 }], [2.5, 'focus'], [3.5, 'effort', { amount: 0.6 }], [4.6, 'breath'], [5.4, 'focus', { look: DOWN }]),
  WalkBack: over(5, [0, 'wary', FIXED], [1.5, 'focus'], [2.4, 'wary', { look: [0.6, -0.3] }], [3, 'worried', { amount: 0.6 }], [4, 'wary', { look: [-0.6, -0.3] }], [4.5, 'focus']),
  StrafeLeft: over(6, [0, 'focus', FIXED], [1.5, 'wary', { look: [0.8, 0] }], [2.3, 'focus', FIXED], [4, 'stern', { look: [0.5, 0] }], [5, 'focus']),
  StrafeRight: over(6, [0, 'focus', FIXED], [1.5, 'wary', { look: [-0.8, 0] }], [2.3, 'focus', FIXED], [4, 'stern', { look: [-0.5, 0] }], [5, 'focus']),
  // the eyes are round before the body is
  TurnLeft: [[0, 'calm', { look: [1, 0] }], [0.35, 'curious', { look: [0.6, 0], amount: 0.5, blink: true }], [0.62, 'calm']],
  TurnRight: [[0, 'calm', { look: [-1, 0] }], [0.35, 'curious', { look: [-0.6, 0], amount: 0.5, blink: true }], [0.62, 'calm']],
  // the right leg is the bad one: it hurts as the weight comes onto it
  Limp: [[0, 'pain', { amount: 0.5, ease: 0.15 }], [0.4, 'effort', { amount: 0.5 }], [['step', -0.06, 1], 'wince', { amount: 0.8, ease: 0.05 }], [['step', 0.3, 1], 'pain', { amount: 0.7 }]],
  Shamble: over(3, [0, 'dazed', { dart: 0, look: [0.2, -0.2] }], [1.2, 'out', { amount: 0.4, ease: 0.4 }], [1.8, 'dazed', { look: [-0.4, 0.1], dart: 0 }], [2.5, 'tired']),

  // ---- over and through things ----
  Jump: [[0, 'focus', { look: [0, 0.3] }], [['leap', -0.16], 'effort', { ease: 0.05 }], [['leap', 0.08], 'ooh', { amount: 0.7 }], [['land', -0.03], 'wince', { amount: 0.6, ease: 0.03, look: DOWN }], [['land', 0.28], 'breath'], [1.6, 'calm']],
  JumpHigh: [[0, 'focus', { look: [0, 0.3] }], [['leap', -0.16], 'effort', { ease: 0.05 }], [['leap', 0.08], 'ooh', { amount: 0.7 }], [['land', -0.03], 'wince', { amount: 0.6, ease: 0.03, look: DOWN }], [['land', 0.28], 'breath'], [1.6, 'calm']],
  Hop: [[0, 'calm'], [['leap', -0.12], 'effort', { amount: 0.6, look: [0, -0.4] }], [['leap', 0.06], 'grin', { amount: 0.6 }], [['land', -0.02], 'effort', { amount: 0.4 }], [['land', 0.22], 'calm']],
  HopHigh: [[0, 'focus', { look: [0, 0.3] }], [['leap', -0.14], 'effort', { amount: 0.9 }], [['leap', 0.1], 'delight', { amount: 0.8, look: [0, 0.2] }], [['land', -0.12], 'focus', { look: [0, -0.5] }], [['land', 0.02], 'wince', { amount: 0.4, ease: 0.04 }], [['land', 0.3], 'breath']],
  Leap: [[0, 'effort', { look: [0, -0.2] }], [['leap', 0.03], 'shout', { amount: 0.7, ease: 0.05 }], [['land', -0.03], 'wince', { amount: 0.5, ease: 0.03 }], [['land', 0.18], 'breath']],
  LeapHigh: [[0, 'focus', { look: [0, 0.2] }], [['leap', -0.04], 'strain', { amount: 0.8, ease: 0.05 }], [['leap', 0.14], 'shout', { amount: 0.7 }], [['land', -0.14], 'focus', { look: [0, -0.5] }], [['land', 0.01], 'wince', { amount: 0.6, ease: 0.03 }], [['land', 0.24], 'puff']],
  Bound: [[0, 'strain', { amount: 0.8 }], [['leap', 0.03], 'shout', { ease: 0.05 }], [['land', -0.03], 'effort', { ease: 0.03 }], [['land', 0.16], 'puff']],
  Soar: [[0, 'strain', { amount: 0.8 }], [['leap', 0.03], 'grin', { ease: 0.05 }], [['land', -0.03], 'effort', { ease: 0.03 }], [['land', 0.16], 'puff']],
  BoundHigh: [[0, 'strain', { amount: 0.9 }], [['leap', 0.06], 'shout', { ease: 0.05 }], [['land', -0.16], 'focus', { look: [0, -0.5] }], [['land', 0.01], 'strain', { amount: 0.8, ease: 0.03 }], [['land', 0.2], 'puff']],
  SoarHigh: [[0, 'strain', { amount: 0.9 }], [['leap', 0.06], 'shout', { ease: 0.05 }], [['land', -0.16], 'focus', { look: [0, -0.5] }], [['land', 0.01], 'strain', { amount: 0.8, ease: 0.03 }], [['land', 0.2], 'puff']],
  Climb: over(4, [0, 'effort', { look: UP, amount: 0.6 }], [1, 'puff', { look: [0, 0.6] }], [1.8, 'effort', { look: UP }], [2.6, 'strain', { amount: 0.6, look: [0, 0.7] }], [3.2, 'worried', { look: [0.2, -1] }], [3.6, 'focus', { look: UP }]),
  Fall: over(3, [0, 'shock', { look: DOWN }], [1, 'fear', { dart: 3 }], [1.8, 'shout', { look: DOWN }], [2.5, 'fear']),
  Dodge: [[0, 'surprise', { ease: 0.03, amount: 0.7 }], [0.28, 'focus', FIXED], [0.7, 'wary']],
  Land: [[0, 'focus', { look: DOWN }], [['land', -0.03], 'wince', { amount: 0.7, ease: 0.03 }], [0.42, 'breath'], [0.68, 'calm']],
  Roll: [[0, 'focus', { look: DOWN }], [0.15, 'wince', { amount: 0.8, ease: 0.04 }], [0.72, 'effort', { amount: 0.6 }], [0.95, 'focus']],
  Slide: [[0, 'effort', { amount: 0.7 }], [0.25, 'wince', { amount: 0.5 }], [0.6, 'focus', FIXED], [1.1, 'effort', { amount: 0.6 }]],
  Crawl: over(3, [0, 'effort', { amount: 0.6 }], [1, 'wary', { look: [0, 0.5] }], [1.6, 'puff'], [2.3, 'focus', { look: [0, 0.3] }]),
  // a breath to each stroke
  Swim: [[0, 'puff'], [0.5, 'breath', { ease: 0.05 }], [0.85, 'focus']],
  Tread: over(3, [0.8, 'puff'], [1.4, 'wary', { look: [0.8, 0] }], [1.8, 'wary', { look: [-0.8, 0] }], [2.3, 'breath']),
  Hang: over(2, [0, 'strain', { amount: 0.7, look: UP }], [0.5, 'worried', { look: [0.2, -1] }], [0.85, 'effort', { look: UP }], [1.4, 'puff'], [1.7, 'strain', { look: UP }]),
  Mantle: [[0, 'effort', { look: UP }], [0.4, 'strain', { ease: 0.1 }], [1, 'effort', { amount: 0.6 }], [1.4, 'breath']],
  ClimbUp: [[0, 'focus', { look: [0, 0.9] }], [['leap', -0.1], 'strain', { ease: 0.05, look: UP }], [['land', 0], 'effort', { amount: 0.6 }], [1.2, 'breath']],
  Vault: [[0, 'focus', { look: [0, -0.4] }], [['leap', 0], 'effort', { ease: 0.04 }], [['reach', 0.12], 'grin', { amount: 0.6 }], [['land', -0.02], 'effort', { amount: 0.5 }]],
  Flip: [[0, 'focus'], [['leap', -0.16], 'effort', { ease: 0.05 }], [['leap', 0.1], 'shout', { amount: 0.6 }], [['land', -0.03], 'effort', { amount: 0.7, ease: 0.03 }], [['land', 0.25], 'proud'], [1.45, 'grin', { amount: 0.7 }]],
  Fly: over(3, [0, 'proud', { look: [0, -0.3] }], [0.8, 'grin'], [1.5, 'focus', { look: [0.5, -0.5] }], [2, 'smile'], [2.6, 'cheer', { amount: 0.5 }]),

  // ---- talk ----
  Wave: over(2, [0, 'smile'], [0.5, 'grin'], [1.1, 'smile', { talk: true }], [1.6, 'laugh', { amount: 0.5 }]),
  Bow: [[0, 'calm'], [0.55, 'peace', { ease: 0.2, look: DOWN }], [1.9, 'calm', { ease: 0.2 }], [2.5, 'smile', { amount: 0.6 }]],
  Talk: over(3, [0, 'calm', { talk: true }], [0.5, 'curious', { talk: true }], [0.9, 'smile', { talk: true }], [1.4, 'doubt', { amount: 0.5, look: [0.4, 0.4] }], [1.7, 'calm', { talk: true }], [2.1, 'stern', { talk: true, amount: 0.6 }], [2.55, 'grin', { talk: true, amount: 0.6 }]),
  TalkLow: over(3, [0.45, 'kind', { talk: true, amount: 0.7 }], [0.95, 'curious', { talk: true, amount: 0.7 }], [1.35, 'calm', { look: [-0.4, -0.3], amount: 0.6 }], [1.6, 'calm', { talk: true }], [2.05, 'smile', { talk: true, amount: 0.6 }], [2.5, 'doubt', { talk: true, amount: 0.5 }], [2.8, 'calm', { talk: true }]),
  TalkClasped: over(2, [0, 'calm', { talk: true }], [0.08, 'curious', { talk: true, amount: 0.7, ease: 0.15 }], [0.42, 'calm', { look: DOWN, amount: 0.6 }], [0.54, 'kind', { talk: true, amount: 0.7 }], [0.85, 'calm', { talk: true }], [1.07, 'stern', { talk: true, amount: 0.5 }], [1.45, 'calm', { look: [0.4, 0.3] }], [1.56, 'smile', { talk: true, amount: 0.6 }]),
  // the face follows what is said a moment before the head nods to it
  Listen: over(2, [0.1, 'curious', { amount: 0.6, dart: 0 }], [0.3, 'calm', { blink: true }], [0.55, 'kind', { amount: 0.6 }], [0.78, 'calm', { look: [0.3, -0.3] }], [0.88, 'calm', FIXED], [1.1, 'doubt', { amount: 0.5, dart: 0 }], [1.4, 'curious', { amount: 0.5 }], [1.55, 'smile', { amount: 0.5, blink: true }], [1.8, 'calm', FIXED]),
  Nod: [[0, 'calm'], [0.25, 'smile', { amount: 0.5, blink: true }], [1.1, 'calm']],
  ShakeHead: [[0, 'stern', { amount: 0.6 }], [0.3, 'bored', { blink: true }], [0.9, 'doubt', { amount: 0.5 }], [1.35, 'stern', { amount: 0.5 }]],
  Shrug: [[0, 'neutral'], [0.3, 'doubt', { ease: 0.1 }], [1.35, 'calm']],
  Point: [[0, 'focus', FIXED], [0.45, 'ooh', { amount: 0.6, dart: 0 }], [1, 'stern', { amount: 0.6, talk: true }], [1.6, 'calm']],
  Clap: over(5, [0, 'smile'], [1.5, 'grin'], [3, 'laugh', { amount: 0.6 }], [4, 'cheer', { amount: 0.6 }], [4.6, 'grin']),
  Salute: [[0, 'stern', FIXED], [0.5, 'focus', { dart: 0, amount: 0.6 }], [1.3, 'proud', FIXED], [1.7, 'calm']],
  ThumbsUp: [[0, 'smile'], [0.4, 'grin'], [1.5, 'smile', { amount: 0.6 }]],
  Beckon: [[0, 'curious'], [0.4, 'smile', { talk: true }], [1.3, 'grin', { amount: 0.5 }], [1.8, 'calm']],
  Halt: [[0, 'stern'], [0.25, 'shout', { amount: 0.8, ease: 0.05 }], [0.8, 'stern', FIXED], [1.5, 'wary']],
  Handshake: [[0, 'smile', { amount: 0.6 }], [['reach', -0.05], 'grin', { amount: 0.7, look: [-0.2, -0.5] }], [1, 'smile', { talk: true }], [['release', 0.1], 'calm']],
  HighFive: [[0, 'grin', { look: [-0.3, 0.5] }], [['reach', -0.06], 'laugh', { amount: 0.8, ease: 0.04 }], [1.05, 'grin']],
  // says a thing, then listens
  Phone: over(3, [0, 'calm', { talk: true, look: [0.5, 0.2] }], [0.5, 'curious', { look: [0.3, 0.5] }], [1, 'smile', { talk: true }], [1.5, 'worried', { look: [0, -0.4] }], [2, 'stern', { talk: true }], [2.45, 'laugh', { amount: 0.5 }], [2.75, 'calm', { talk: true }]),
  Argue: over(2, [0, 'angry', { talk: true }], [0.4, 'shout', { talk: true }], [0.75, 'disgust', { amount: 0.7 }], [1.05, 'angry', { talk: true }], [1.45, 'rage', { amount: 0.7, talk: true }], [1.8, 'stern']),
  Comfort: [[0, 'worried'], [['reach', -0.1], 'kind', { ease: 0.2, look: [0, -0.3] }], [1.3, 'kind', { talk: true }], [['release', 0.2], 'calm']],
  Hug: [[0, 'smile'], [['reach', -0.1], 'peace', { ease: 0.2 }], [['release', -0.05], 'smile'], [2.9, 'calm']],

  // ---- feelings ----
  Dance: over(4, [0, 'grin'], [0.8, 'laugh', { amount: 0.6 }], [1.4, 'whistle'], [2, 'smile', { look: [0.6, 0] }], [2.5, 'ooh', { amount: 0.6 }], [3, 'grin', { look: [-0.6, 0] }], [3.6, 'cheer', { amount: 0.6 }]),
  Cheer: [[['leap', -0.06], 'cheer', { ease: 0.05 }], [['land', 0.06], 'grin']],
  // eyes up and away; then it comes to them
  Think: [[0.3, 'doubt', { look: [0.6, 0.7], amount: 0.6 }], [2.25, 'focus', { look: [0, -0.5] }], [3.75, 'curious', { look: [0.7, 0.8] }], [4.6, 'ooh', { amount: 0.5, look: [0.5, 0.6] }], [5.45, 'smile', { amount: 0.5, look: [0.3, 0.3] }], [6.4, 'calm', { look: [0.4, 0.4], blink: true }]],
  // the eyes are at each side before the head is
  LookAround: [[1.1, 'curious', { look: [0.5, 0.2] }], [2.25, 'focus', { look: [-0.8, 0], blink: true }], [3.6, 'wary', { look: [-0.5, 0.2] }], [4.75, 'focus', { look: [0.8, 0], blink: true }]],
  Laugh: [[0, 'laugh'], [1.7, 'grin'], [2.15, 'laugh'], [3.7, 'cheer', { amount: 0.6 }], [4.25, 'smile', { amount: 0.8 }]],
  Sad: [[0, 'sad', { look: DOWN }], [1.05, 'tired', { look: [0.3, -0.6] }], [2.85, 'sad', { look: [0, -0.9] }], [3.4, 'cry', { amount: 0.45, ease: 0.3 }], [4.6, 'breath', { amount: 0.6, look: DOWN, blink: true }]],
  // the stamp
  Angry: [[0, 'angry'], [['step', -0.09], 'rage', { ease: 0.05 }], [0.7, 'angry'], [1.1, 'disgust', { amount: 0.6 }]],
  Startled: [[0, 'shock', { ease: 0.02 }], [0.5, 'surprise'], [0.95, 'wary', { dart: 2 }]],
  Cry: [[0.1, 'cry'], [1.35, 'sad', { look: DOWN }], [1.7, 'cry', { amount: 0.9 }], [2.75, 'pain', { amount: 0.5 }], [3.3, 'sad', { amount: 0.8, look: DOWN }], [3.65, 'cry', { amount: 0.7 }], [4.1, 'sad']],
  Facepalm: [[0, 'bored'], [0.4, 'tired', { ease: 0.1 }], [0.7, 'wince', { amount: 0.5, ease: 0.15 }], [1.8, 'bored'], [2.15, 'doubt', { amount: 0.5 }]],
  Yawn: [[0, 'tired'], [0.6, 'yawn', { ease: 0.3 }], [2, 'tired', { ease: 0.2 }], [2.6, 'bored']],
  Scared: [[0, 'fear', { dart: 3 }], [0.85, 'shock', { amount: 0.5, look: [0.6, 0.3] }], [2.05, 'shock', { ease: 0.05, look: [0.4, 0.2] }], [2.4, 'cry', { amount: 0.4 }], [3.3, 'fear', { amount: 0.8, dart: 3 }]],
  Shiver: [[0, 'cold'], [1.5, 'puff', { amount: 0.6 }], [2.55, 'cold', { look: [0.3, 0] }], [3.7, 'wince', { amount: 0.4 }]],
  Tired: over(2, [0, 'tired'], [0.5, 'puff'], [0.9, 'tired', { look: [0, -0.7] }], [1.5, 'breath']),
  Flex: [[0, 'proud'], [0.5, 'effort', { amount: 0.8, ease: 0.15 }], [1.6, 'smug'], [2.2, 'grin', { amount: 0.6 }]],
  Taunt: [[0, 'smug'], [0.5, 'grin', { talk: true }], [1.3, 'laugh', { amount: 0.7 }], [1.8, 'smug']],
  Defeat: [[0, 'shock', { amount: 0.5 }], [0.5, 'sad', { ease: 0.3, look: DOWN }], [1.8, 'cry', { amount: 0.5, ease: 0.4, look: DOWN }]],
  HandsUp: [[0, 'surprise', { amount: 0.7 }], [0.6, 'fear', { amount: 0.6, dart: 0 }], [1.8, 'wary', { dart: 2 }], [2.7, 'worried']],

  // ---- things handled ----
  PickUp: [[0, 'calm', { look: DOWN }], [['reach', -0.2], 'focus', { look: [0, -1], amount: 0.6 }], [['reach', 0.3], 'calm', { look: [0, -0.4] }], [1.6, 'smile', { amount: 0.5 }]],
  Lift: [[0, 'focus', { look: [0, -0.9] }], [['reach', 0], 'strain', { ease: 0.1 }], [1.1, 'effort', { amount: 0.6 }]],
  BowDeep: [[0, 'calm'], [0.5, 'peace', { ease: 0.2, look: DOWN }], [2.3, 'calm', { ease: 0.3 }]],
  FistSalute: [[0, 'calm'], [0.3, 'stern', { look: [0, 0.1], dart: 0 }], [0.55, 'proud', { amount: 0.7, look: [0, 0.15], dart: 0 }], [1.6, 'stern', { amount: 0.6 }], [2.2, 'calm']],
  CountFingers: [[0, 'curious', { amount: 0.5, look: [-0.3, -0.6] }], [0.6, 'focus', { amount: 0.6, look: [-0.2, -0.7], dart: 0, talk: true }], [1.9, 'doubt', { amount: 0.5, look: [-0.2, -0.7], talk: true }], [2.8, 'focus', { amount: 0.5, look: [-0.2, -0.7] }], [3.2, 'smile', { amount: 0.6, look: [0, 0.1] }], [4.1, 'calm']],
  HandOnHeart: [[0, 'calm'], [0.4, 'smile', { amount: 0.5 }], [1.0, 'peace', { ease: 0.2, look: DOWN }], [2.0, 'smile', { amount: 0.6 }], [2.7, 'calm']],
  Peek: [[0, 'wary', { look: [-0.5, 0], dart: 0 }], [1.0, 'focus', { look: [-0.8, 0], dart: 0 }], [1.7, 'wary', { look: [-0.9, 0.05], dart: 0.1 }], [2.6, 'focus', { look: [-0.2, 0], blink: true }], [3.3, 'calm']],
  OpenDoor: [[0, 'calm', { look: [-0.2, -0.5], dart: 0 }], [['reach', 0.1], 'focus', { amount: 0.4, look: [-0.1, -0.2], dart: 0 }], [1.3, 'curious', { look: [0, 0.1] }], [['release', 0.2], 'calm']],
  Knock: [[0, 'calm'], [0.4, 'focus', { amount: 0.5 }], [1.3, 'curious', { look: [0.4, 0.1] }], [1.95, 'calm']],
  Swipe: [[0, 'calm'], [['reach', -0.1], 'focus', { look: [-0.2, -0.25], dart: 0 }], [['release', -0.25], 'wary', { amount: 0.4, look: [-0.2, -0.1], dart: 0 }], [['release', 0.1], 'calm']],
  PressButton: [[0, 'focus', { amount: 0.4 }], [['reach', -0.05], 'focus', { look: [-0.2, -0.2], dart: 0 }], [['release', 0.1], 'calm']],
  PullLever: [[0, 'focus', { amount: 0.5, look: [-0.2, 0.4] }], [['strike', -0.4], 'strain', { ease: 0.1 }], [['strike', 0.25], 'focus', { amount: 0.5 }], [['release', 0.05], 'calm']],
  WarmHands: over(1, [0, 'calm', { look: [0, -0.5] }], [0.45, 'smile', { amount: 0.4, look: [0, -0.5] }], [0.6, 'strain', { amount: 0.3 }], [0.85, 'calm', { look: [0.3, -0.4] }]),
  Whistle: [[0, 'calm'], [0.4, 'focus', { amount: 0.6 }], [0.78, 'strain', { amount: 0.5, ease: 0.06 }], [1.7, 'smile', { amount: 0.4 }], [2.2, 'calm']],
  Attention: over(1, [0, 'stern', { amount: 0.6, dart: 0 }], [0.5, 'calm', { dart: 0 }]),
  Sneeze: [[0, 'calm'], [0.3, 'doubt', { amount: 0.7 }], [0.8, 'strain', { amount: 0.6 }], [1.12, 'shout', { ease: 0.03 }], [1.45, 'bored', { amount: 0.5 }], [2.2, 'calm']],
  Cough: [[0, 'calm'], [0.4, 'strain', { amount: 0.7, ease: 0.06 }], [1.9, 'doubt', { amount: 0.4 }], [2.4, 'calm']],
  Shout: [[0, 'calm'], [0.3, 'focus', { amount: 0.6 }], [0.8, 'shout', { ease: 0.06 }], [1.85, 'strain', { amount: 0.3 }], [2.3, 'calm']],
  Whisper: [[0, 'wary', { look: [0.7, 0] }], [0.55, 'focus', { look: [-0.7, 0] }], [1.1, 'smile', { amount: 0.4, look: [-0.8, 0] }], [2.7, 'calm']],
  Count: [[0, 'calm'], [0.4, 'focus', { look: [0.3, -0.1] }], [1.5, 'doubt', { amount: 0.4, look: [-0.1, -0.1] }], [2.5, 'focus', { look: [-0.3, -0.1] }], [3.0, 'smile', { amount: 0.5 }]],
  Curtsy: [[0, 'calm'], [0.5, 'smile', { amount: 0.5 }], [1.1, 'calm', { look: [0, -0.6] }], [2.2, 'smile', { amount: 0.7 }]],
  TellBeads: over(6, [0, 'calm', { look: [0, -0.7], dart: 0 }], [1.5, 'focus', { amount: 0.3, look: [0, -0.7], dart: 0 }], [3, 'calm', { look: [0.1, -0.6], blink: true }], [4.5, 'kind', { amount: 0.4, look: [0, -0.7], dart: 0 }]),
  Pray: over(1, [0, 'calm', { look: [0, -0.7], dart: 0 }], [0.5, 'focus', { amount: 0.3, look: [0, -0.7], dart: 0 }]),
  Interact: [[0, 'focus', { amount: 0.5 }], [['reach', -0.05], 'focus', { look: [-0.2, -0.3], dart: 0 }], [['release', 0.1], 'calm']],
  ShowPapers: [[0, 'neutral'], [['reach', -0.3], 'stern', { amount: 0.6, look: [0, 0.05], dart: 0 }], [['reach', 0.5], 'bored', { amount: 0.5, look: [0, 0.05] }], [2.4, 'calm', { look: [-0.3, -0.4], blink: true }]],
  Give: [[0, 'smile', { amount: 0.6 }], [['release', -0.45], 'smile', { talk: true, look: [-0.3, -0.5] }], [['release', 0.2], 'kind']],
  Take: [[0, 'curious'], [['reach', -0.05], 'smile', { look: [-0.3, -0.5] }], [1.3, 'grin', { amount: 0.5, look: HAND }], [1.7, 'calm']],
  Drink: [[0, 'calm'], [0.6, 'sip', { ease: 0.1 }], [1.9, 'breath', { amount: 0.8 }], [2.3, 'smile', { amount: 0.6 }]],
  Swig: [[0, 'calm', { look: [-0.3, -0.5], dart: 0 }], [['reach', -0.25], 'sip', { ease: 0.1 }], [2.5, 'breath'], [3.0, 'curious', { amount: 0.6, look: [-0.45, -0.7], dart: 0 }], [3.55, 'smug', { amount: 0.5 }]],
  // watches it go
  Bat: [[0, 'focus', FIXED], [['strike', -0.2], 'effort', { ease: 0.04 }], [['strike', 0.25], 'curious', { look: [0, 0.4], dart: 0 }], [2.05, 'calm']],
  Throw: [[0, 'focus', FIXED], [['launch', -0.15], 'effort', { ease: 0.04 }], [['launch', 0.2], 'curious', { look: [0, 0.3], dart: 0 }], [1.1, 'calm']],
  // the mouth opens as the hand comes up to it
  Eat: [[0.5, 'bite', { ease: 0.1, look: HAND }], [0.95, 'chew'], [1.2, 'neutral'], [1.45, 'chew'], [1.7, 'neutral'], [1.95, 'chew'], [2.15, 'smile', { amount: 0.5, look: HAND }]],
  Read: [...lines(0, 1.5, ['calm', -0.7], ['curious', -0.78], ['smile', -0.86]), [4.5, 'calm', { look: [0.4, -0.6], blink: true }]],
  Type: over(5, [0, 'focus', { look: [0, -0.3], dart: 0.5 }], [2, 'focus', { look: [0, -0.9] }], [2.6, 'focus', { look: [0, -0.3] }], [3.5, 'doubt', { amount: 0.6, look: [0, -0.3] }], [4.2, 'smile', { amount: 0.5, look: [0, -0.3] }]),
  Catch: [[0, 'focus', { look: [0, 0.6], dart: 0 }], [['reach', -0.08], 'effort', { amount: 0.6 }], [['reach', 0.2], 'grin', { amount: 0.7, look: DOWN }], [1, 'smile']],
  Search: over(3, [0, 'focus', { look: [0.3, -0.9] }], [0.7, 'curious', { look: [-0.3, -0.9] }], [1.3, 'doubt', { look: DOWN }], [2, 'ooh', { amount: 0.6, look: [0.2, -0.9] }], [2.5, 'focus', { look: [-0.2, -0.9] }]),
  GlovesOff: [[0, 'calm'], [0.6, 'focus', { amount: 0.5, look: [0, -0.8] }], [2.15, 'calm', { look: [0, 0.1] }], [2.8, 'focus', { amount: 0.5, look: [0, -0.8] }], [3.5, 'smug', { amount: 0.5 }], [4.3, 'calm']],
  // eyes on the road, and now and then on a mirror
  Drive: over(3, [0, 'focus', { dart: 0.5 }], [0.7, 'calm', { look: [0.8, 0.3] }], [0.9, 'focus'], [1.6, 'calm', { look: [-0.7, 0] }], [1.8, 'focus'], [2.4, 'whistle', { amount: 0.7 }], [2.8, 'calm']),
  Ride: over(8, [2.5, 'grin'], [4, 'effort', { amount: 0.5 }], [6, 'shout', { amount: 0.5 }], [6.6, 'focus']),
  Chop: stroke('effort'),
  Mine: stroke('strain'),
  Dig: [[['strike', -0.1], 'effort', { look: DOWN }], [['strike', 0.3], 'strain', { amount: 0.7, look: DOWN }], [['launch', 0.1], 'puff'], [1.7, 'focus', { look: DOWN }]],
  Hammer: [[['strike', -0.1], 'effort', { amount: 0.6, look: [0, -0.7], ease: 0.04 }], [['strike', 0.01], 'effort', { amount: 0.6, look: [0, -0.7], blink: true }], [['strike', 0.14], 'focus', { look: [0, -0.7], dart: 0 }]],
  Chisel: [[['strike', -0.1], 'effort', { amount: 0.6, look: [0, -0.7], ease: 0.04 }], [['strike', 0.01], 'effort', { amount: 0.6, look: [0, -0.7], blink: true }], [['strike', 0.14], 'focus', { look: [0, -0.7], dart: 0 }]],
  Repair: over(2, [0, 'focus', { look: DOWN }], [0.5, 'doubt', { look: [0.3, -0.8] }], [0.9, 'effort', { amount: 0.6, look: DOWN }], [1.3, 'focus', { look: DOWN }], [1.7, 'smile', { amount: 0.5, look: DOWN }]),
  // the eyes follow the spoon round, go to the rim for the knocks, and shut over the smell of it
  Stir: [[0, 'calm', { look: [0, -0.8], dart: 0.3 }], [1.2, 'focus', { amount: 0.5, look: DOWN }], [['strike', -0.3], 'focus', { look: [-0.4, -0.7], dart: 0 }], [['strike', 0.02, 1], 'calm', { blink: true, look: [-0.4, -0.7] }], [3.35, 'peace', { amount: 0.8, ease: 0.2 }], [3.8, 'smile', { amount: 0.5, look: DOWN }]],
  // eyes on the blade and the fingers, a blink as it is pushed aside, a breath, and on
  Slice: [[0, 'focus', { look: [0.1, -0.85], dart: 0 }], [['strike', 0, 2], 'effort', { amount: 0.35, look: [0.1, -0.85], dart: 0 }], [['strike', 0.2, 4], 'calm', { look: [-0.3, -0.8], blink: true }], [2.5, 'breath', { amount: 0.5, look: [0.2, -0.8] }], [2.9, 'focus', { look: [0.1, -0.85] }]],
  // nobody's favourite: the eyes on the dust, a puff as the stroke ends, and a look over what is still to do
  Hoe: over(2, [0, 'focus', { look: [0, -0.8], dart: 0 }], [0.45, 'effort', { amount: 0.5, look: [0, -0.85], dart: 0 }], [0.8, 'breath', { amount: 0.4, look: [0.1, -0.7] }], [1.3, 'tired', { amount: 0.4, look: [0.4, -0.3], blink: true }], [1.7, 'focus', { look: [0, -0.8] }]),
  Paddle: over(1, [0, 'effort', { amount: 0.4, look: [0.4, -0.5], dart: 0 }], [0.3, 'effort', { amount: 0.6, look: [0.3, -0.4], dart: 0 }], [0.55, 'breath', { amount: 0.4, look: [0, 0.1] }], [0.8, 'calm', { look: [0.1, 0.15], blink: true }]),
  Paint: over(1, [0, 'focus', { amount: 0.5, look: [0.5, -0.8], dart: 0 }], [0.3, 'calm', { look: [-0.1, 0.1] }], [0.5, 'focus', { amount: 0.6, look: [-0.2, 0.5], dart: 0 }], [0.7, 'whistle', { amount: 0.5, look: [-0.3, -0.1] }], [0.9, 'calm', { look: [-0.4, 0.4], blink: true }]),
  Sow: over(1, [0, 'calm', { look: [0.4, -0.7] }], [0.3, 'focus', { amount: 0.4, look: [0.2, -0.2] }], [0.5, 'effort', { amount: 0.3, look: [-0.5, -0.3] }], [0.75, 'calm', { look: [-0.4, -0.4], blink: true }]),
  Haul: over(1, [0, 'effort', { amount: 0.6, look: [0, 0.5], dart: 0 }], [0.3, 'strain', { amount: 0.5, look: [0, 0.45], dart: 0 }], [0.5, 'effort', { amount: 0.6, look: [0, 0.5], dart: 0 }], [0.8, 'strain', { amount: 0.6, look: [0, 0.45], blink: true }]),
  Plant: over(1, [0, 'calm', { look: [0.6, -0.6] }], [0.2, 'focus', { amount: 0.5, look: [0.05, -0.85], dart: 0 }], [0.56, 'effort', { amount: 0.3, look: [0, -0.85], dart: 0 }], [0.86, 'smile', { amount: 0.4, look: [0, -0.7], blink: true }]),
  Weld: over(1, [0, 'focus', { amount: 0.8, look: [0.1, -0.85], dart: 0 }], [0.4, 'effort', { amount: 0.3, look: [-0.1, -0.85], dart: 0 }], [0.7, 'wince', { amount: 0.3, look: [-0.2, -0.8], blink: true }], [0.8, 'doubt', { amount: 0.5, look: [-0.1, -0.6] }], [0.92, 'focus', { amount: 0.6, look: [0.1, -0.8] }]),
  Forge: over(1, [0, 'effort', { amount: 0.6, look: [0, -0.7], dart: 0 }], [0.7, 'focus', { amount: 0.7, look: [0.3, -0.7], dart: 0 }], [0.93, 'breath', { amount: 0.3, look: [0, -0.7], blink: true }]),
  Sew: over(1, [0, 'focus', { amount: 0.7, look: [0, -0.85], dart: 0 }], [0.3, 'calm', { look: [-0.35, -0.5] }], [0.7, 'focus', { amount: 0.5, look: [0, -0.85], dart: 0, blink: true }]),
  Row: over(1, [0, 'breath', { amount: 0.5, look: [0, -0.2] }], [0.08, 'effort', { amount: 0.7, look: [0, -0.1], dart: 0 }], [0.5, 'breath', { amount: 0.5, look: [0.2, 0], blink: true }], [0.75, 'calm', { look: [-0.2, -0.1] }]),
  Wring: over(1, [0, 'calm', { look: [0, -0.85] }], [0.12, 'effort', { amount: 0.6, look: [0, -0.85], dart: 0 }], [0.42, 'breath', { amount: 0.3, look: [0, -0.85] }], [0.55, 'effort', { amount: 0.7, look: [0, -0.85], dart: 0 }], [0.82, 'calm', { look: [0, -0.8], blink: true }]),
  Chainsaw: over(1, [0, 'focus', { amount: 0.6, look: [-0.1, -0.7], dart: 0 }], [0.1, 'strain', { amount: 0.5, look: [-0.1, -0.75], dart: 0 }], [0.66, 'breath', { amount: 0.4, look: [-0.1, -0.7] }], [0.76, 'curious', { amount: 0.5, look: [-0.1, -0.5], blink: true }]),
  Drill: over(1, [0, 'focus', { amount: 0.6, look: [-0.3, -0.2], dart: 0 }], [0.14, 'effort', { amount: 0.5, look: [-0.3, -0.2], dart: 0 }], [0.72, 'calm', { look: [-0.3, -0.2], blink: true }]),
  Jackhammer: over(1, [0, 'focus', { amount: 0.6, look: [0, -0.9], dart: 0 }], [0.08, 'strain', { amount: 0.7, look: [0, -0.9], dart: 0 }], [0.68, 'effort', { amount: 0.6, look: [0, -0.8] }], [0.9, 'breath', { amount: 0.5, look: [0, -0.8], blink: true }]),
  Thresh: stroke('effort'),
  Lay: over(1, [0, 'focus', { look: [-0.3, -0.7], dart: 0 }], [0.33, 'focus', { amount: 0.8, look: [0.2, -0.7], dart: 0 }], [0.52, 'effort', { amount: 0.3, look: [0.15, -0.75], dart: 0 }], [0.85, 'breath', { amount: 0.3, look: [0.3, -0.5], blink: true }]),
  Snip: over(1, [0, 'focus', { look: [-0.1, -0.85], dart: 0 }], [0.62, 'calm', { look: [0.25, -0.8], blink: true }], [0.9, 'focus', { amount: 0.7, look: [-0.1, -0.85] }]),
  Pump: over(1, [0, 'effort', { amount: 0.55, look: [0, -0.3], dart: 0 }], [0.48, 'breath', { amount: 0.4, look: [0, -0.2], blink: true }]),
  Milk: over(4, [0, 'calm', { look: [0.3, -0.6] }], [1.3, 'focus', { amount: 0.5, look: [0, -0.8] }], [2.4, 'calm', { look: [0.5, -0.3], blink: true }], [3.3, 'breath', { amount: 0.3, look: [0.2, -0.7] }]),
  HangWash: over(1, [0, 'calm', { look: [0.5, -0.8] }], [0.2, 'focus', { amount: 0.6, look: [-0.1, 0.5], dart: 0 }], [0.5, 'calm', { look: [0.3, 0.45] }], [0.78, 'breath', { amount: 0.3, look: [0.4, -0.5], blink: true }]),
  Measure: over(1, [0, 'focus', { look: [0.1, -0.85], dart: 0 }], [0.24, 'focus', { amount: 0.8, look: [-0.3, -0.85], dart: 0 }], [0.6, 'calm', { look: [0.1, -0.8], blink: true }], [0.9, 'focus', { amount: 0.7, look: [0.1, -0.85] }]),
  Pitch: over(1, [0, 'focus', { look: DOWN }], [0.14, 'effort', { look: DOWN }], [0.36, 'strain', { amount: 0.7, look: [0.2, 0.1] }], [0.62, 'puff', { look: [0.35, 0.6] }], [0.84, 'breath', { amount: 0.3, look: DOWN, blink: true }]),
  Curl: over(1, [0, 'focus', { look: [0, -0.1], dart: 0 }], [0.2, 'effort', { amount: 0.6 }], [0.4, 'breath', { amount: 0.4, blink: true }], [0.7, 'effort', { amount: 0.7 }], [0.9, 'breath', { amount: 0.4 }]),
  Cycle: over(8, [0, 'focus', { look: [0, 0.2] }], [2.2, 'effort', { amount: 0.5, look: [0, 0.2] }], [4, 'puff', { amount: 0.5 }], [5.2, 'focus', { look: [0.4, 0.2] }], [6.5, 'grin', { amount: 0.5 }]),
  Fry: over(1, [0, 'calm', { look: [-0.1, -0.8] }], [0.3, 'whistle', { amount: 0.5, look: [-0.1, -0.8] }], [0.55, 'focus', { amount: 0.8, look: [-0.1, -0.7], dart: 0 }], [0.7, 'ooh', { amount: 0.5, look: [-0.1, -0.3] }], [0.84, 'smile', { amount: 0.5, look: [-0.1, -0.8], blink: true }]),
  RollDough: over(1, [0, 'calm', { look: [0, -0.85] }], [0.2, 'effort', { amount: 0.35, look: [0, -0.85], dart: 0 }], [0.6, 'breath', { amount: 0.3, look: [0, -0.8], blink: true }]),
  Reap: over(1, [0, 'calm', { look: [0.2, -0.7] }], [0.3, 'focus', { amount: 0.5, look: [0.1, -0.8], dart: 0 }], [0.52, 'effort', { amount: 0.5, look: [0, -0.8], dart: 0 }], [0.72, 'breath', { amount: 0.4, look: [0.5, -0.6], blink: true }]),
  Mow: over(2, [0, 'calm', { look: [-0.5, -0.6] }], [0.25, 'effort', { amount: 0.4, look: [0, -0.7], dart: 0 }], [0.7, 'breath', { amount: 0.4, look: [0.4, -0.6] }], [1.3, 'puff', { amount: 0.4, look: [-0.4, -0.5], blink: true }], [1.7, 'focus', { look: [-0.6, -0.5] }]),
  Saw: over(3, [0, 'focus', { look: [-0.2, -0.85], dart: 0 }], [0.8, 'effort', { amount: 0.4, look: [-0.2, -0.85], dart: 0 }], [1.7, 'strain', { amount: 0.35, look: [-0.2, -0.8] }], [2.4, 'breath', { amount: 0.4, look: [-0.1, -0.8], blink: true }]),
  Sweep: over(2, [0, 'bored', { amount: 0.6, look: [0.5, -0.7] }], [0.2, 'effort', { amount: 0.3, look: [0.2, -0.8] }], [0.35, 'puff', { amount: 0.5, look: [-0.1, -0.8] }], [0.75, 'tired', { amount: 0.5, look: [0.5, -0.6] }], [1.2, 'effort', { amount: 0.3, look: [0.2, -0.8] }], [1.4, 'calm', { look: [0.7, -0.3] }], [1.75, 'breath', { amount: 0.5, look: [0.6, -0.5], blink: true }]),
  // the eyes go with the cloth, narrow at the spot that will not come off, and are pleased when it does
  Wipe: [[0, 'calm', { look: [-0.2, -0.8] }], [0.9, 'whistle', { amount: 0.6, look: [-0.4, -0.75] }], [1.7, 'doubt', { amount: 0.6, look: [-0.2, -0.85], dart: 0 }], [2.1, 'effort', { amount: 0.5, look: [-0.2, -0.85], dart: 0 }], [3.0, 'smile', { amount: 0.5, look: [-0.2, -0.8], blink: true }]],
  // eyes along each line; before the last they come up and away for the word, and it is found
  Write: [...lines(0, 1.8, ['focus', -0.8]), ...lines(1.8, 1.65, ['calm', -0.82]), [3.45, 'doubt', { amount: 0.7, look: [0.5, 0.5], ease: 0.2 }], [3.95, 'curious', { amount: 0.6, look: [0.3, 0.6] }], [4.15, 'smile', { amount: 0.4, look: [0, -0.8], blink: true }], ...lines(4.3, 1.5, ['focus', -0.84])],
  // up at what is noted and back down to the board, a line, a tick, and up again
  TakeNotes: [[0, 'curious', { look: [0, 0.1], dart: 0.4, ease: 0.15 }], [0.9, 'doubt', { amount: 0.5, look: [0.2, 0.15] }], [1.6, 'focus', { look: [0.25, -0.75], dart: 0, blink: true }], [2.2, 'focus', { amount: 0.7, look: [0.15, -0.8], dart: 0 }], [3.6, 'calm', { look: [0.05, -0.8] }], [4.5, 'smug', { amount: 0.5, look: [0.1, -0.8] }], [4.9, 'calm', { look: [0, -0.2] }]],
  // set, and borne down on twice: the second time with everything, held, and let go with a breath
  Lever: [[0, 'focus', { look: [0.6, -0.6], dart: 0.2 }], [['strike', -0.28], 'effort', { amount: 0.8, look: [0.6, -0.6], ease: 0.06 }], [['strike', 0.12], 'focus', { look: [0.6, -0.65], blink: true }], [['strike', -0.34, 1], 'effort', { look: [0.6, -0.6], ease: 0.06 }], [['strike', -0.04, 1], 'strain', { look: [0.5, -0.5], dart: 0, ease: 0.05 }], [2.62, 'puff', { ease: 0.12 }], [3.1, 'doubt', { amount: 0.5, look: [0.6, -0.6] }]],
  // the eyes on the cup before the kettle is over it, and on the stream; pleased with it after
  Prune: [[0, 'focus', { amount: 0.6, look: [0.25, -0.5], dart: 0.2 }], [['strike', -0.3], 'focus', { look: [0.2, -0.55], dart: 0, ease: 0.08 }], [['strike', 0.06], 'calm', { look: [0.2, -0.5], blink: true }], [1.3, 'calm', { look: [0.75, -0.8], ease: 0.12 }], [1.75, 'curious', { amount: 0.5, look: [-0.2, -0.3], dart: 0.3 }], [['strike', -0.3, 1], 'focus', { look: [-0.15, -0.35], dart: 0, ease: 0.08 }], [['strike', 0.08, 1], 'smile', { amount: 0.4, look: [-0.15, -0.3], blink: true }], [3.1, 'calm', { look: [0.5, -0.7], ease: 0.2 }]],
  // a weight at the side: set, a look down at it, eased, a breath out
  // both arms full: set, a breath, a look over the top of it at the way ahead
  CarryArms: over(4, [0, 'effort', { amount: 0.5, look: [0, -0.25] }], [1.1, 'puff', { amount: 0.5 }], [1.9, 'focus', { amount: 0.5, look: [0.25, 0.1] }], [2.8, 'effort', { amount: 0.45, blink: true }], [3.4, 'breath']),
  // the eyes on the sack before the knees give, set for the heave, everything in it, and a breath out once it lies
  TugSack: [[0, 'angry', { look: [0, 0.35], dart: 0 }], [0.22, 'effort', { look: [0, -0.3], ease: 0.06 }], [0.58, 'strain', { look: [0, -0.4], dart: 0 }], [1.3, 'puff', { look: [0, 0.3], ease: 0.1, blink: true }], [1.62, 'effort', { look: [0, -0.3], ease: 0.06 }], [1.95, 'strain', { look: [0, -0.4], dart: 0 }], [2.78, 'breath', { look: [0, 0.3], ease: 0.12 }], [3.0, 'angry', { amount: 0.8, look: [0, 0.35] }]],
  SetDownPail: [[0, 'effort', { amount: 0.4, look: [-0.4, -0.5] }], [0.5, 'focus', { amount: 0.6, look: [-0.5, -0.85], dart: 0 }], [['release', -0.1], 'puff', { amount: 0.6, look: [-0.5, -0.8], ease: 0.1, blink: true }], [1.7, 'breath', { look: [0, -0.2] }], [2.15, 'calm']],
  TakeUpPail: [[0, 'calm', { look: [-0.5, -0.7] }], [0.4, 'focus', { amount: 0.6, look: [-0.5, -0.85], dart: 0 }], [['reach', 0.1], 'effort', { amount: 0.8, look: [-0.3, -0.6], dart: 0, ease: 0.06 }], [1.5, 'puff', { amount: 0.5, ease: 0.12, blink: true }], [2.05, 'effort', { amount: 0.35, look: [0, -0.15] }]],
  ShoulderSack: [[0, 'calm', { look: DOWN }], [0.38, 'focus', { look: [-0.2, -0.9], dart: 0 }], [0.68, 'effort', { amount: 0.8, look: [-0.2, -0.8], dart: 0, ease: 0.06 }], [0.98, 'strain', { look: [0, -0.2], dart: 0, ease: 0.05 }], [1.56, 'puff', { ease: 0.12, blink: true }], [2.15, 'effort', { amount: 0.4, look: [0, -0.1] }]],
  // braced to get it off, the eyes on where it goes down, a breath out over it and up with a lighter face
  SetDownSack: [[0, 'effort', { amount: 0.5, look: [-0.3, -0.5] }], [0.28, 'strain', { amount: 0.7, look: [-0.2, -0.8], dart: 0, ease: 0.06 }], [1.12, 'puff', { look: DOWN, ease: 0.1, blink: true }], [1.7, 'breath'], [2.1, 'calm']],
  CarryShoulder: over(4, [0, 'effort', { amount: 0.5, look: [0, -0.1] }], [1, 'puff', { amount: 0.5 }], [1.8, 'focus', { amount: 0.5, look: [0.3, 0] }], [2.7, 'effort', { amount: 0.4, blink: true }], [3.4, 'breath']),
  CarryCrook: over(4, [0, 'calm', { look: [0.1, -0.05] }], [0.8, 'curious', { amount: 0.5, look: [-0.45, -0.5] }], [1.6, 'calm', { look: [0.15, 0] }], [2.7, 'smile', { amount: 0.35, look: [0.3, 0.1], blink: true }], [3.4, 'calm']),
  StrikeLight: over(1, [0, 'focus', { look: [0, -0.7], dart: 0 }], [0.13, 'effort', { amount: 0.4, look: [0, -0.7], ease: 0.05 }], [0.2, 'focus', { look: [0, -0.7] }], [0.53, 'effort', { amount: 0.5, look: [0, -0.7], ease: 0.05 }], [0.62, 'breath', { ease: 0.1 }], [0.76, 'puff', { amount: 0.6, look: [0, -0.8], dart: 0 }], [0.94, 'curious', { look: [0, -0.7] }]),
  Spray: over(3, [0, 'focus', { look: [0, -0.45] }], [0.7, 'effort', { amount: 0.5, look: [0.35, -0.45] }], [1.5, 'wary', { look: [0, -0.3], blink: true }], [2.2, 'stern', { look: [-0.35, -0.45] }]),
  CarryHung: over(4, [0, 'effort', { amount: 0.35, look: [0, -0.15] }], [0.9, 'focus', { amount: 0.5, look: [-0.5, -0.7] }], [1.7, 'calm', { look: [0.1, -0.1] }], [2.6, 'tired', { amount: 0.4, blink: true }], [3.3, 'calm']),
  Pour: [[0, 'calm', { look: [0.1, -0.5] }], [0.8, 'focus', { amount: 0.7, look: [0.05, -0.85], dart: 0 }], [['launch', 1.2], 'curious', { amount: 0.5, look: [0.05, -0.85], dart: 0 }], [3.05, 'smile', { amount: 0.6, look: [0.05, -0.8], blink: true }], [3.5, 'peace', { amount: 0.7, ease: 0.25 }], [4.1, 'calm']],
  PourJug: [[0, 'calm', { look: [0.1, -0.5] }], [0.8, 'focus', { amount: 0.7, look: [0.05, -0.85], dart: 0 }], [['launch', 1.2], 'curious', { amount: 0.5, look: [0.05, -0.85], dart: 0 }], [3.05, 'smile', { amount: 0.6, look: [0.05, -0.8], blink: true }], [3.5, 'peace', { amount: 0.7, ease: 0.25 }], [4.1, 'calm']],
  PourOut: [[0, 'calm', { look: [0.1, -0.4] }], [0.7, 'focus', { amount: 0.7, look: [-0.1, -0.7], dart: 0 }], [['launch', 1.2], 'curious', { amount: 0.5, look: [-0.1, -0.7], dart: 0 }], [3.05, 'smile', { amount: 0.6, look: [-0.05, -0.5], blink: true }], [3.5, 'kind', { amount: 0.6, look: [0, 0.1], ease: 0.2 }], [4.0, 'calm']],
  OfferCup: [[0, 'smile', { amount: 0.5, look: [0, 0.1] }], [0.7, 'calm', { look: [0.15, -0.6] }], [1.5, 'curious', { amount: 0.6, look: [0.15, -0.7], dart: 0 }], [3.1, 'smile', { amount: 0.7, look: [0.1, -0.6], blink: true }], [3.6, 'kind', { look: [0, 0.15], ease: 0.15 }], [4.1, 'calm']],
  // the eyes have it before anything moves, narrowed; at the glass the brow comes down on it. Something is made out, then lost on the way round and found again, nearer; it is looked after with the bare eye, and the face lets go
  Binoculars: [[0, 'curious', { look: [0, 0.1], dart: 0, amount: 0.7 }], [['reach', 0.3], 'focus', { look: [0, 0], dart: 0 }], [3.4, 'wary', { amount: 0.5, look: [0, 0], dart: 0 }], [4.7, 'curious', { look: [0.3, 0.1] }], [5.3, 'calm']],
  ReadCompass: [[0, 'calm', { look: [-0.2, -0.6], dart: 0 }], [0.6, 'focus', { amount: 0.6, look: [-0.1, -0.8], dart: 0 }], [2.4, 'doubt', { amount: 0.5, look: [-0.1, -0.8], dart: 0 }], [3.7, 'curious', { look: [0.1, 0.1] }], [4.5, 'calm']],
  Text: [[0, 'focus', { amount: 0.4, look: [-0.1, -0.8], dart: 0 }], [3.4, 'curious', { look: [-0.1, -0.8], dart: 0 }], [4.5, 'smile', { amount: 0.6, look: [0.5, 0.2], dart: 0 }]],
  Examine: [[0, 'calm', { look: [-0.2, 0.1], dart: 0 }], [0.5, 'curious', { look: [-0.1, 0.1], dart: 0 }], [['reach', 0.2], 'focus', { amount: 0.8, look: [0, 0.05], dart: 0.1 }], [3.5, 'doubt', { amount: 0.7, look: [0, 0.05], dart: 0 }], [4.05, 'smile', { amount: 0.4 }], [4.9, 'calm']],
  Inject: [[0, 'calm', { look: [0.4, -0.5], dart: 0 }], [0.8, 'focus', { look: [0.6, -0.6], dart: 0 }], [['reach', -0.1], 'strain', { amount: 0.6, ease: 0.08, look: [0.6, -0.6], dart: 0 }], [2.8, 'breath'], [3.5, 'calm']],
  ReadGauge: [[0, 'calm', { look: [-0.3, 0.3], dart: 0 }], [0.5, 'curious', { look: [-0.2, 0.75], dart: 0 }], [['reach', 0.3], 'focus', { amount: 0.7, look: [-0.15, 0.8], dart: 0.1 }], [2.5, 'focus', { look: [-0.1, -0.1], dart: 0, blink: true }], [3.2, 'doubt', { amount: 0.8, look: [-0.1, -0.12], dart: 0 }], [3.95, 'focus', { look: [-0.1, -0.12], dart: 0, blink: true }], [4.35, 'smug', { amount: 0.5, look: [-0.1, -0.12] }], [5.0, 'calm']],
  Spyglass: [[0, 'curious', { look: [-0.5, 0.12], dart: 0, amount: 0.7 }], [0.45, 'focus', { look: [-0.2, 0.05], dart: 0 }], [['reach', 0.5], 'wary', { amount: 0.5, look: [0, 0], dart: 0 }], [2.35, 'focus', { look: [0.15, 0], dart: 0.1, blink: true }], [3.7, 'surprise', { amount: 0.45, look: [0, 0], dart: 0, ease: 0.1 }], [4.05, 'focus', { look: [0, 0], dart: 0 }], [4.55, 'doubt', { amount: 0.6, look: [0.1, 0.1], blink: true }], [5.3, 'calm']],
  // nothing; nothing; a bite?
  Fish: over(3, [0, 'bored', { look: [0, -0.3] }], [0.8, 'calm'], [1.4, 'tired'], [2, 'curious', { look: [0, -0.5], dart: 0 }], [2.4, 'focus', { look: [0, -0.5], dart: 0 }], [2.75, 'bored']),
  Gather: [[0, 'calm', { look: [0, -0.6] }], [['reach', -0.15], 'focus', { look: [0, -1] }], [['reach', 0.3], 'smile', { amount: 0.5, look: HAND }], [['release', 0], 'calm']],
  Water: over(2, [0, 'calm', { look: DOWN }], [0.5, 'smile', { look: DOWN, amount: 0.6 }], [1, 'whistle', { look: [0.2, -0.6] }], [1.5, 'kind', { amount: 0.6, look: DOWN }]),

  // ---- a fight ----
  Attack: blow('shout', 'angry'),
  Guard: over(3, [0, 'stern', FIXED], [1, 'focus', FIXED], [1.9, 'angry', { amount: 0.5, dart: 0 }], [2.5, 'wary']),
  Punch: blow('effort'),
  Kick: blow('shout'),
  Block: [[0, 'effort', { amount: 0.6, dart: 0 }], [0.6, 'wince', { amount: 0.6 }], [1.3, 'focus', FIXED], [1.86, 'wince', { amount: 0.8, ease: 0.05 }], [2.2, 'strain', { amount: 0.6 }]],
  Hit: [[0, 'wince', { ease: 0.02 }], [0.3, 'pain', { amount: 0.7, ease: 0.1 }], [0.55, 'angry', { amount: 0.6 }]],
  HitHead: [[0, 'wince', { ease: 0.02 }], [0.25, 'dazed'], [0.6, 'pain', { amount: 0.5 }]],
  // the wind goes out
  HitGut: [[0, 'shock', { amount: 0.7, ease: 0.02 }], [0.15, 'pain', { look: DOWN }], [0.6, 'puff'], [0.8, 'wince', { amount: 0.5 }]],
  Stagger: [[0, 'wince', { ease: 0.02 }], [0.3, 'dazed'], [0.95, 'pain', { amount: 0.5 }], [1.2, 'angry', { amount: 0.5 }]],
  Stumble: [[0, 'surprise', { ease: 0.03 }], [0.4, 'fear', { amount: 0.6, look: DOWN }], [1, 'breath'], [1.25, 'wary']],
  StaggerSide: [[0, 'wince', { ease: 0.02 }], [0.3, 'pain', { amount: 0.7 }], [0.95, 'dazed', { amount: 0.6 }], [1.2, 'stern']],
  Shove: blow('effort', 'angry', 'disgust'),
  Tackle: blow('effort', 'angry', 'breath'),
  Duck: [[0, 'surprise', { amount: 0.6, ease: 0.03 }], [0.15, 'wince', { amount: 0.6 }], [0.6, 'wary', { look: UP }]],
  Die: [[0, 'shock', { ease: 0.02 }], [0.3, 'pain'], [['land', -0.1], 'wince', { ease: 0.04 }], [['land', 0.3], 'out', { ease: 0.4, dart: 0 }]],
  Slash: blow('shout', 'angry'),
  Stab: blow('effort', 'focus', 'angry'),
  Lunge: blow('effort', 'focus', 'stern'),
  ShieldBash: blow('effort', 'focus', 'angry'),
  SpearThrust: blow('effort', 'focus', 'stern'),
  ShieldGuard: over(3, [0, 'wary', FIXED], [0.9, 'focus', FIXED], [1.8, 'stern', { amount: 0.6, dart: 0 }], [2.5, 'wary']),
  ShieldBlock: [[0, 'focus', FIXED], [['struck', -0.05], 'wince', { amount: 0.7, ease: 0.03, blink: true }], [0.3, 'strain', { amount: 0.6 }], [0.6, 'stern']],
  HoldTorch: [[0, 'wary'], [0.65, 'curious', { look: [0.6, 0], amount: 0.6 }], [2.25, 'focus', { look: [0.4, -0.3], dart: 0 }], [3.25, 'wary', { look: [-0.3, 0], blink: true }], [4.15, 'doubt', { look: [-0.7, 0.1], amount: 0.6 }], [5.4, 'calm', { look: [-0.1, -0.1] }]],
  RaiseLantern: [[0, 'smile', { amount: 0.8 }], [1.0, 'curious', { look: [0.5, 0.1], amount: 0.7 }], [2.4, 'wonder', { amount: 0.5, look: [0.3, 0.2], dart: 0 }], [3.4, 'wary', { look: [-0.4, 0], amount: 0.6, blink: true }], [4.5, 'focus', { look: [-0.5, 0], amount: 0.6 }], [5.4, 'smile', { look: [0, 0], blink: true, amount: 0.8 }]],
  Strum: [[0, 'calm', { look: [-0.3, -0.5] }], [1.1, 'focus', { look: [-0.4, -0.6], dart: 0 }], [2.2, 'smile', { amount: 0.5, look: [0.2, 0.1] }], [3.1, 'calm', { look: [0.5, 0.2], blink: true }], [3.7, 'focus', { amount: 0.6, look: [-0.3, -0.5] }]],
  Umbrella: [[0, 'calm', { look: [0, -0.2] }], [0.85, 'bored', { amount: 0.5, look: [-0.4, -0.2] }], [2.75, 'doubt', { amount: 0.6, look: [0.3, 0.7] }], [3.9, 'wince', { amount: 0.3, look: [0.2, 0.8], blink: true }], [4.7, 'calm', { look: [0.1, -0.2] }]],
  SpearGuard: over(3, [0, 'wary', FIXED], [0.9, 'focus', FIXED], [1.8, 'stern', { amount: 0.6, dart: 0 }], [2.5, 'wary']),
  StaffStrike: blow('effort', 'focus', 'stern'),
  GreatSlash: [[0, 'stern'], [0.3, 'strain', { ease: 0.15 }], [['strike', -0.13], 'rage', { ease: 0.04 }], [['strike', 0.25], 'puff'], [1.35, 'stern', { amount: 0.6 }]],
  Smash: [[0, 'angry'], [0.3, 'strain', { ease: 0.15 }], [['strike', -0.15], 'rage', { ease: 0.04 }], [['strike', 0.25], 'puff'], [1.45, 'stern']],
  Parry: [[0, 'focus', FIXED], [['struck', -0.04], 'effort', { amount: 0.7, ease: 0.03, blink: true }], [0.45, 'stern']],
  Uppercut: blow('rage', 'focus', 'smug'),
  Roundhouse: [[0, 'focus', FIXED], [['strike', -0.15], 'shout', { ease: 0.04 }], [['strike', 0.2], 'effort', { amount: 0.5 }], [0.95, 'stern']],
  Knockdown: [[0, 'shock', { ease: 0.02 }], [0.2, 'pain'], [['land', -0.05], 'wince', { ease: 0.03 }], [['land', 0.3], 'dazed', { ease: 0.3 }]],
  GetUp: [[0, 'dazed'], [0.4, 'pain', { amount: 0.6 }], [0.9, 'effort'], [1.4, 'angry', { amount: 0.6 }]],
  GetUpFront: [[0, 'out', { amount: 0.6 }], [0.4, 'wince', { amount: 0.6 }], [1, 'strain', { amount: 0.7 }], [1.6, 'breath']],
  // seeing stars: the eyes go round
  Stunned: [[0, 'dazed', { look: [0.7, 0.4], dart: 0 }], [0.5, 'dazed', { look: [-0.4, 0.7], dart: 0 }], [1, 'out', { amount: 0.5, look: [-0.7, -0.3], dart: 0 }], [1.5, 'dazed', { look: [0.4, -0.6], dart: 0 }]],

  // ---- from a distance ----
  WandCast: [[0, 'focus', FIXED], [0.25, 'stern', { amount: 0.7, ease: 0.2 }], [['launch', -0.1], 'shout', { ease: 0.04 }], [['launch', 0.3], 'stern'], [1.35, 'calm']],
  Lead: over(1, [0, 'calm'], [0.55, 'content', { amount: 0.4 }]),
  ClimbRope: over(1, [0, 'effort', { amount: 0.7, look: [0, 0.6], dart: 0 }], [0.45, 'strain', { amount: 0.6, look: [0, 0.5], dart: 0 }]),
  Rappel: over(1, [0, 'focus', { look: [-0.3, -0.6], dart: 0 }], [0.3, 'effort', { amount: 0.6, look: [-0.2, -0.5], dart: 0 }], [0.5, 'wary', { look: [-0.2, -0.7], dart: 0 }]),
  ZipLine: over(3, [0, 'glee', { look: [0, -0.1] }], [1.6, 'grin', { look: [0, 0.1] }]),
  Parachute: over(1, [0, 'awe', { amount: 0.5, look: [0.4, -0.5] }], [0.4, 'focus', { look: [-0.4, -0.5] }], [0.75, 'content', { amount: 0.6, look: [0, -0.4] }]),
  Ski: over(2, [0, 'focus', { look: [0, 0.1], dart: 0.4 }], [0.8, 'effort', { amount: 0.4, look: [0, 0.1] }], [1.3, 'grin', { amount: 0.6, look: [0, 0.1] }]),
  Skate: over(3, [0, 'focus', { look: [0, 0.2] }], [1.4, 'breath', { amount: 0.4, look: [0, 0.2] }], [2.2, 'content', { amount: 0.6, look: [0, 0.2] }]),
  Dive: [[0, 'focus', { look: [0, -0.4], dart: 0 }], [0.36, 'effort', { ease: 0.1, look: [0, 0.2], dart: 0 }], [0.95, 'puff', { ease: 0.1 }], [2.1, 'breath', { amount: 0.7 }]],
  RidePillion: over(8, [0, 'content'], [2.6, 'grin'], [4.4, 'alarm', { amount: 0.4 }], [5.2, 'laugh', { amount: 0.6 }], [6.6, 'smile']),
  Mount: [[0, 'focus', { look: [-0.6, 0], dart: 0 }], [0.78, 'effort', { amount: 0.7, dart: 0 }], [1.8, 'content']],
  Dismount: [[0, 'focus', { look: [0, -0.4] }], [0.7, 'effort', { amount: 0.4, look: [-0.2, -0.6], dart: 0 }], [1.6, 'calm']],
  DriveCart: over(3, [0, 'calm', { look: [0, 0.05] }], [0.7, 'peer', { amount: 0.6, look: [0.2, 0.1] }], [1.55, 'shout', { amount: 0.4 }], [1.75, 'content', { amount: 0.6 }]),
  Waltz: over(3, [0, 'smile'], [1.4, 'content', { look: [0.2, 0.1] }], [2.4, 'fond']),
  WaltzFollow: over(3, [0, 'content', { look: [0.3, 0.15] }], [1.2, 'smile'], [2.2, 'laugh', { amount: 0.5 }]),
  RingDance: over(2, [0, 'laugh', { amount: 0.6 }], [0.7, 'grin'], [1.3, 'smile']),
  FolkDance: over(2, [0, 'grin'], [0.8, 'effort', { amount: 0.4 }], [1.2, 'laugh', { amount: 0.7 }]),
  Auction: over(1, [0, 'call', { look: [0.3, 0] }], [0.34, 'eager', { look: [-0.3, 0] }], [0.62, 'call', { amount: 0.9 }], [0.8, 'stern', { look: [-0.2, -0.4], dart: 0 }], [0.9, 'grin', { amount: 0.7 }]),
  Dress: over(1, [0, 'calm'], [0.1, 'focus', { amount: 0.4, look: [0, -0.7] }], [0.27, 'wince', { amount: 0.4, blink: true }], [0.42, 'calm', { look: [0, 0.1] }], [0.5, 'focus', { amount: 0.4, look: [0, -0.7] }], [0.82, 'content', { look: [0, 0.1] }]),
  CarryBody: over(2, [0, 'effort', { amount: 0.6 }], [0.7, 'puff', { amount: 0.5 }], [1.2, 'focus', { amount: 0.6, look: [0.3, 0] }], [1.6, 'puff', { amount: 0.6 }]),
  CarriedBody: over(1, [0, 'asleep'], [0.5, 'dazed', { amount: 0.4 }]),
  MimeWall: over(1, [0, 'puzzled'], [0.3, 'amazed', { amount: 0.7, look: [0, 0.5] }], [0.55, 'wary', { look: [-0.4, 0] }], [0.8, 'alarm', { amount: 0.5 }]),
  Fold: [[0, 'calm', { look: [0.2, -0.7] }], [1.5, 'focus', { look: [0, -0.7] }], [3.5, 'content', { look: [0, -0.5] }]],
  Shear: over(2, [0, 'focus', { look: [0, -0.7], dart: 0 }], [0.6, 'effort', { amount: 0.5, look: [0, -0.7], dart: 0 }], [1.55, 'breath', { amount: 0.4, look: [0, -0.6] }]),
  Iron: over(1, [0, 'calm', { look: [-0.2, -0.75] }], [0.3, 'focus', { amount: 0.5, look: [0, -0.75], dart: 0 }], [0.62, 'breath', { amount: 0.4, look: [0.1, -0.7], blink: true }]),
  Spin: over(1, [0, 'focus', { look: [0.2, -0.7], dart: 0 }], [0.3, 'calm', { look: [0.2, 0.05] }], [0.62, 'content', { amount: 0.5, look: [0.15, 0.1], blink: true }]),
  Knit: over(1, [0, 'calm', { look: [0, -0.75], dart: 0.2 }], [0.44, 'interest', { amount: 0.6, look: [0.3, 0.1] }], [0.58, 'smile', { amount: 0.5, look: [0.3, 0.1] }], [0.78, 'focus', { amount: 0.4, look: [0, -0.75], dart: 0 }]),
  Comb: over(1, [0, 'calm', { look: [0.1, -0.1] }], [0.33, 'wince', { amount: 0.4, blink: true }], [0.45, 'calm', { look: [-0.2, 0] }], [0.75, 'content', { amount: 0.6 }]),
  Shave: over(1, [0, 'focus', { look: [0.3, -0.1], dart: 0 }], [0.3, 'focus', { amount: 0.7, look: [0.35, -0.1], dart: 0 }], [0.55, 'strain', { amount: 0.3, look: [0.3, -0.5], dart: 0 }], [0.78, 'calm', { look: [-0.4, -0.5], blink: true }]),
  RingBell: over(4, [0, 'calm', { look: [0.2, 0.05] }], [1.5, 'call', { talk: true, look: [-0.3, 0.1] }], [2.8, 'stern', { amount: 0.4, look: [0.3, 0.05] }]),
  Cradle: over(1, [0, 'tender', { amount: 0.7, look: [0.4, -0.75] }], [0.3, 'hush', { amount: 0.6, look: [0.4, -0.75] }], [0.55, 'calm', { look: [-0.2, 0.1], blink: true }], [0.8, 'fond', { amount: 0.5, look: [0.4, -0.75] }]),
  Stamp: over(1, [0, 'bored', { amount: 0.6, look: [-0.4, -0.7] }], [0.42, 'effort', { amount: 0.4, look: [0, -0.75], dart: 0 }], [0.66, 'calm', { look: [0.2, -0.7], blink: true }]),
  PaintPicture: [[0, 'focus', { look: [0, -0.7], dart: 0 }], [1.5, 'focus', { amount: 0.8, look: [0, -0.1], dart: 0 }], [5.4, 'doubt', { amount: 0.6, look: [0, -0.1], dart: 0.4 }], [6.5, 'content', { look: [0, -0.1] }], [8.2, 'calm', { look: [0, -0.7], blink: true }]],
  SipTea: [[0, 'calm', { look: [0, 0.05] }], [0.9, 'kiss', { amount: 0.4, look: [0, -0.6], dart: 0 }], [2.5, 'content', { amount: 0.7, look: [0.2, 0.05], blink: true }], [4, 'interest', { amount: 0.4, look: [0.2, 0] }]],
  GrindQuern: over(4, [0, 'effort', { amount: 0.4, look: [0, -0.8], dart: 0 }], [1.2, 'breath', { amount: 0.4, look: [0, -0.7] }], [2.2, 'effort', { amount: 0.55, look: [0, -0.8], dart: 0 }], [3.3, 'puff', { amount: 0.5, look: [0.1, -0.7], blink: true }]),
  WashClothes: over(1, [0, 'effort', { amount: 0.5, look: [0, -0.8], dart: 0 }], [0.42, 'strain', { amount: 0.35, look: [0, -0.8], dart: 0 }], [0.68, 'puff', { amount: 0.6, look: [0, -0.7], blink: true }]),
  Dust: over(1, [0, 'whistle', { amount: 0.5, look: [-0.2, 0.2] }], [0.45, 'focus', { amount: 0.6, look: [0, 0.35], dart: 0 }], [0.75, 'calm', { look: [-0.1, 0.2], blink: true }]),
  Churn: over(4, [0, 'effort', { amount: 0.35, look: [0, -0.7], dart: 0 }], [1.2, 'breath', { amount: 0.4, look: [0.1, -0.6] }], [2.1, 'calm', { look: [0.4, 0], blink: true }], [3.1, 'puff', { amount: 0.4, look: [0, -0.7] }]),
  Plough: over(4, [0, 'effort', { amount: 0.4, look: [0, -0.4], dart: 0 }], [1.3, 'steady', { amount: 0.5, look: [0, 0] }], [2.4, 'breath', { amount: 0.5, look: [0.1, -0.4], blink: true }]),
  Winnow: over(3, [0, 'steady', { amount: 0.5, look: [0, -0.6] }], [1.1, 'calm', { look: [0, -0.4], blink: true }], [2.1, 'puff', { amount: 0.4, look: [0, -0.6] }]),
  Bore: over(2, [0, 'effort', { amount: 0.5, look: [0, -0.75], dart: 0 }], [1.0, 'focus', { amount: 0.6, look: [0, -0.75], dart: 0 }], [1.6, 'breath', { amount: 0.4, look: [0.1, -0.7], blink: true }]),
  Plane: over(3, [0, 'focus', { amount: 0.6, look: [0, -0.7], dart: 0 }], [1.1, 'effort', { amount: 0.4, look: [0, -0.7], dart: 0 }], [2.2, 'puff', { amount: 0.4, look: [0.1, -0.7], blink: true }]),
  File: over(3, [0, 'focus', { amount: 0.6, look: [0, -0.75], dart: 0 }], [1.2, 'steady', { amount: 0.6, look: [0, -0.75], dart: 0 }], [2.3, 'breath', { amount: 0.4, look: [0.1, -0.7], blink: true }]),
  Weave: over(1, [0, 'focus', { amount: 0.5, look: [0.3, -0.3], dart: 0.2 }], [0.4, 'calm', { look: [0, -0.4], blink: true }], [0.7, 'focus', { amount: 0.4, look: [-0.3, -0.4], dart: 0.2 }]),
  ThrowPot: over(1, [0, 'focus', { amount: 0.7, look: [0, -0.75], dart: 0 }], [0.45, 'calm', { look: [0, -0.7], blink: true }], [0.72, 'smile', { amount: 0.4, look: [0.1, -0.5] }]),
  Pan: over(1, [0, 'focus', { amount: 0.5, look: [0, -0.75], dart: 0 }], [0.6, 'steady', { amount: 0.6, look: [0, -0.7] }], [0.76, 'interest', { amount: 0.8, look: [0, -0.7] }], [0.92, 'calm', { look: [0, -0.7], blink: true }]),
  SetTrap: over(1, [0, 'calm', { look: [0, -0.6] }], [0.2, 'effort', { amount: 0.7, look: [0, -0.75], dart: 0 }], [0.5, 'wince', { amount: 0.6, look: [0, -0.75], dart: 0 }], [0.72, 'breath', { amount: 0.6, look: [0, -0.6], blink: true }]),
  Atlatl: over(1, [0, 'focus', { amount: 0.6, look: [0, 0.1], dart: 0 }], [0.3, 'effort', { amount: 0.8, look: [0, 0.1], dart: 0 }], [0.6, 'steady', { amount: 0.5, look: [0, 0.05] }]),
  Falcon: over(1, [0, 'calm', { look: [0.5, 0] }], [0.2, 'interest', { amount: 0.5, look: [-0.3, 0.2] }], [0.38, 'wince', { amount: 0.5, look: [0.5, 0] }], [0.62, 'fond', { amount: 0.6, look: [0.45, -0.05] }]),
  Pole: over(1, [0, 'calm', { look: [0, 0] }], [0.36, 'effort', { amount: 0.4, look: [0.1, -0.1] }], [0.8, 'breath', { amount: 0.4, look: [0, 0], blink: true }]),
  Steer: over(1, [0, 'steady', { amount: 0.4, look: [0, 0.05] }], [0.28, 'calm', { look: [0.1, 0.5] }], [0.45, 'steady', { amount: 0.4, look: [0, 0] }], [0.72, 'calm', { look: [-0.4, 0], blink: true }]),
  Span: [[0, 'focus', { look: [0, -0.7], dart: 0 }], [['reach', 0.1], 'strain', { look: [0, -0.6], dart: 0 }], [['release', 0.05], 'breath', { amount: 0.4, look: [-0.2, -0.5], blink: true }], [2.1, 'focus', { look: [0, -0.7], dart: 0 }], [2.9, 'stern']],
  Ramrod: [[0, 'focus', { look: [0, -0.5] }], [0.8, 'focus', { look: [0, 0.4], dart: 0 }], [1.5, 'effort', { amount: 0.7, look: [0, -0.4], dart: 0 }], [2.4, 'focus', { look: [0, 0.3], dart: 0 }], [3.6, 'stern']],
  SwapCell: [[0, 'focus', { look: [0, -0.1], dart: 0 }], [['release', -0.12], 'effort', { amount: 0.5, look: [0, -0.1], dart: 0 }], [['release', 0.2], 'proud', { amount: 0.35 }]],
  SetBeacon: [[0, 'focus', { look: [-0.1, -0.7], dart: 0 }], [['reach', 0.12], 'wary', { amount: 0.6 }], [2.3, 'calm']],
  Scry: over(1, [0, 'awe', { amount: 0.5, look: [0, -0.55], dart: 0 }], [0.4, 'focus', { look: [0, -0.6], dart: 0 }], [0.68, 'wary', { amount: 0.7, look: [0, 0.1] }], [0.92, 'awe', { amount: 0.4, look: [0, -0.5], dart: 0 }]),
  Dribble: over(1, [0, 'focus', { amount: 0.8, look: [0.3, 0] }], [0.5, 'wary', { amount: 0.6, look: [-0.3, 0.05] }]),
  Juggle: over(1, [0, 'focus', { amount: 0.6, look: [0, 0.45], dart: 0 }], [0.5, 'amused', { amount: 0.5, look: [0, 0.45], dart: 0 }]),
  Sling: [[0, 'focus', FIXED], [0.6, 'effort', { amount: 0.5, ease: 0.3 }], [['launch', -0.15], 'strain', { ease: 0.05 }], [['launch', 0.25], 'stern', { look: [0, 0.2], dart: 0 }], [2.8, 'calm']],
  Lasso: [[0, 'focus', FIXED], [['launch', -0.15], 'effort', { ease: 0.05 }], [['launch', 0.2], 'focus', { look: [0, 0.1], dart: 0 }], [3.6, 'strain', { ease: 0.15 }], [4.8, 'grin', { amount: 0.6 }]],
  ThrowHook: [[0, 'focus', { look: [-0.3, -0.4], dart: 0 }], [1.9, 'effort', { look: [0, 0.6], dart: 0 }], [['launch', 0.25], 'focus', { look: [0, 0.8], dart: 0 }], [3.8, 'effort', { amount: 0.6, look: [0, 0.6], dart: 0 }], [4.7, 'calm']],
  Hose: over(1, [0, 'effort', { amount: 0.7, look: [0, 0.1], dart: 0 }], [0.5, 'strain', { amount: 0.5, look: [0, 0.1], dart: 0 }]),
  CastNet: [[0, 'focus'], [['launch', -0.3], 'effort', { ease: 0.1 }], [['launch', 0.25], 'focus', { look: [0, -0.2], dart: 0 }], [2.7, 'calm']],
  Crack: [[0, 'focus', FIXED], [0.4, 'effort', { amount: 0.6, ease: 0.15 }], [['strike', -0.25], 'strain', { ease: 0.05 }], [['strike', 0.15], 'stern'], [1.6, 'calm']],
  ThrowSpear: [[0, 'focus', FIXED], [0.3, 'effort', { amount: 0.6, ease: 0.15 }], [['launch', -0.12], 'strain', { ease: 0.04 }], [['launch', 0.2], 'stern', { look: [0, 0.25], dart: 0 }], [1.3, 'calm']],
  Cast: [[0, 'focus', FIXED], [0.3, 'strain', { amount: 0.6, ease: 0.2 }], [['launch', -0.1], 'shout', { ease: 0.04 }], [['launch', 0.3], 'stern'], [1.5, 'calm']],
  // one breath held, and let go with the string
  Shoot: [[0, 'focus'], [['reach', 0], 'effort', { amount: 0.5 }], [1, 'focus', FIXED], [['launch', 0], 'calm', { blink: true, dart: 0 }], [['launch', 0.3], 'curious', FIXED], [2.1, 'smug', { amount: 0.6 }]],
  AimPistol: over(2, [0, 'focus', FIXED], [0.8, 'stern', FIXED], [1.4, 'angry', { amount: 0.5, dart: 0 }]),
  FirePistol: [[0, 'wince', { amount: 0.5, ease: 0.02 }], [0.15, 'focus', FIXED]],
  AimProne: over(2, [0, 'focus', FIXED], [0.9, 'stern', FIXED], [1.5, 'focus', { dart: 0, amount: 0.7 }]),
  AimKneel: over(2, [0, 'focus', FIXED], [0.8, 'stern', FIXED], [1.4, 'focus', { dart: 0, amount: 0.7 }]),
  AimRifle: over(2, [0, 'focus', FIXED], [0.8, 'stern', FIXED], [1.4, 'focus', { dart: 0, amount: 0.7 }]),
  DropProne: [[0, 'stern'], [0.3, 'effort'], [0.9, 'strain', { amount: 0.6 }], [1.35, 'focus', { dart: 0 }]],
  RiseProne: [[0, 'focus', { dart: 0 }], [0.25, 'effort'], [0.9, 'strain', { amount: 0.6 }], [1.5, 'stern']],
  FireProne: over(8, [0, 'effort', { amount: 0.5, dart: 0 }], [3, 'stern', { amount: 0.6, dart: 0 }], [5, 'focus', { amount: 0.7, dart: 0 }], [7, 'effort', FIXED]),
  FireKneel: over(8, [0, 'effort', { amount: 0.6, dart: 0 }], [3, 'stern', { amount: 0.6, dart: 0 }], [5, 'effort', { amount: 0.7, dart: 0 }], [7, 'effort', FIXED]),
  FireRifle: over(8, [0, 'effort', { amount: 0.6, dart: 0 }], [3, 'rage', { amount: 0.6, dart: 0 }], [5, 'shout', { amount: 0.7, dart: 0 }], [7, 'effort', FIXED]),
  Rack: [[0, 'focus', FIXED], [0.16, 'effort', { amount: 0.5, ease: 0.05, dart: 0 }], [0.5, 'stern', FIXED]],
  AimGun: over(2, [0, 'focus', FIXED], [0.8, 'stern', FIXED], [1.4, 'focus', { dart: 0, amount: 0.7 }]),
  FireGun: over(8, [0, 'effort', { amount: 0.6, dart: 0 }], [3, 'rage', { amount: 0.6, dart: 0 }], [5, 'shout', { amount: 0.7, dart: 0 }], [7, 'effort', FIXED]),
  LeanLeft: over(2, [0, 'focus', FIXED], [0.7, 'wary', { dart: 0.4 }], [1.3, 'stern', FIXED]),
  LeanRight: over(2, [0, 'focus', FIXED], [0.7, 'wary', { dart: 0.4 }], [1.3, 'stern', FIXED]),
  BlindFire: over(6, [0, 'wince', { amount: 0.8 }], [2, 'alarm', { amount: 0.6 }], [4, 'strain', { amount: 0.7 }]),
  ThrowGun: [[0, 'focus', { look: [0.4, -0.6] }], [['reach', -0.1], 'effort', { amount: 0.4, look: [0, -0.4] }], [['launch', -0.25], 'strain', FIXED], [['launch', 0.15], 'stern', FIXED]],
  RadioGun: over(1, [0, 'focus', { talk: true, look: [-0.5, 0.1] }], [0.35, 'stern', { talk: true, look: [-0.2, 0] }], [0.675, 'wary', { look: [-0.7, 0.1] }], [0.825, 'focus', { talk: true }]),
  KickDoor: [[0, 'focus', FIXED], [['strike', -0.2], 'strain', FIXED], [['strike', 0.15], 'rage', { amount: 0.6, dart: 0 }], [['step', 0.1], 'stern', FIXED]],
  PlantCharge: [[0, 'focus', { look: [0, -0.3] }], [['reach', 0], 'effort', { amount: 0.5, dart: 0 }], [1.2, 'focus', { look: [0.1, -0.2] }], [1.7, 'wary']],
  DownFall: [[0, 'shock', { ease: 0.02 }], [0.25, 'pain'], [['land', -0.03], 'wince', { ease: 0.03 }], [1, 'strain', { dart: 0.3 }]],
  DownAim: over(1, [0, 'strain', { amount: 0.8, dart: 0.3 }], [0.32, 'pain', { amount: 0.6, look: [0, -0.4] }], [0.55, 'stern', FIXED], [0.8, 'wince', { amount: 0.5, dart: 0.2 }]),
  DownFire: [[0, 'effort', { ease: 0.02, dart: 0 }], [0.18, 'strain', FIXED]],
  DownDrag: over(2, [0, 'strain', FIXED], [0.6, 'pain', { amount: 0.8 }], [1.1, 'effort', { look: [0.6, 0] }], [1.7, 'wince', { amount: 0.5, dart: 0.2 }]),
  DownRise: [[0, 'pain', { look: [0, -0.5] }], [0.5, 'strain'], [1.3, 'effort', { amount: 0.7 }], [2.0, 'stern', { amount: 0.7 }]],
  ReviveGive: [[0, 'worried', { look: [0, -0.5] }], [['reach', 0], 'focus', { look: [0, -0.4] }], [['release', 0], 'calm', { look: [0, -0.2] }], [['reach', 0, 2], 'effort', { amount: 0.6 }], [['release', 0, 1], 'smile', { amount: 0.6 }]],
  ReviveTake: [[0, 'pain', { look: [0.7, 0.3] }], [['struck', 0], 'wince', { ease: 0.03 }], [1.9, 'breath', { look: [0.5, 0.3] }], [['reach', 0], 'effort', { amount: 0.6 }], [['release', 0], 'brave', { look: [0.6, 0.1] }]],
  ViewIdle: over(2, [0, 'focus', FIXED], [1.2, 'stern', FIXED]),
  ViewRaise: [[0, 'focus', FIXED], [0.12, 'stern', FIXED]],
  ViewLower: [[0, 'focus', FIXED], [0.12, 'stern', FIXED]],
  ViewAim: [[0, 'focus', FIXED], [0.12, 'stern', FIXED]],
  ViewUnaim: [[0, 'focus', FIXED], [0.12, 'stern', FIXED]],
  ViewFire: [[0, 'focus', FIXED], [0.12, 'stern', FIXED]],
  ViewFireAim: [[0, 'focus', FIXED], [0.12, 'stern', FIXED]],
  ViewRack: [[0, 'focus', FIXED], [0.12, 'stern', FIXED]],
  ViewRackAim: [[0, 'focus', FIXED], [0.12, 'stern', FIXED]],
  ViewReload: [[0, 'focus', { look: [0, -0.5] }], [['stow', 0], 'effort', { amount: 0.4 }], [1.8, 'stern', FIXED]],
  ViewReloadEmpty: [[0, 'worried', { amount: 0.4 }], [['reach', 0], 'focus', { look: [0, -0.5] }], [['stow', 0, 1], 'stern', FIXED]],
  ViewShellIn: [[0, 'focus', FIXED], [0.12, 'stern', FIXED]],
  ViewShell: [[0, 'focus', FIXED], [0.12, 'stern', FIXED]],
  ViewShellOut: [[0, 'focus', FIXED], [0.12, 'stern', FIXED]],
  ViewSprintIn: [[0, 'focus', FIXED], [0.12, 'stern', FIXED]],
  ViewSprint: over(3, [0, 'effort', { amount: 0.5 }], [1.4, 'focus', FIXED]),
  ViewSprintOut: [[0, 'focus', FIXED], [0.12, 'stern', FIXED]],
  ViewMelee: blow('effort'),
  ViewThrow: [[0, 'focus', { look: [0.2, -0.5] }], [['launch', -0.15], 'effort', FIXED], [['launch', 0.2], 'stern']],
  ViewInject: [[0, 'focus', { look: [0, -0.5] }], [['reach', -0.05], 'wince', { ease: 0.04 }], [1.2, 'stern']],
  ViewPlant: [[0, 'focus'], [['reach', 0], 'effort', { amount: 0.4 }], [1.3, 'focus', FIXED]],
  ReloadPistol: [[0, 'focus', { look: [0, -0.4] }], [['reach', 0], 'effort', { amount: 0.35, look: [0.1, -0.7] }], [['release', 0.1], 'stern', { look: [0, -0.5] }], [1.4, 'focus', FIXED]],
  Reload: [[0, 'focus', { look: [0, -0.7] }], [['reach', 0], 'effort', { amount: 0.4, look: [0.2, -0.8] }], [['release', 0.2], 'stern'], [1.5, 'focus', FIXED]],
  Channel: over(3, [0, 'strain', { amount: 0.6 }], [1, 'peace', { amount: 0.8, ease: 0.3 }], [1.6, 'effort'], [2.3, 'focus', FIXED]),
  Summon: [[0, 'focus'], [0.5, 'strain', { ease: 0.3 }], [['launch', -0.15], 'shout', { ease: 0.05 }], [['launch', 0.3], 'ooh'], [2.3, 'proud']],

  // ---- from where the body keeps things, and back ----
  DrawCut: [[0, 'stern', FIXED], [['take', 0.08], 'angry', { amount: 0.8, ease: 0.08 }], [['strike', 0.3], 'stern', FIXED]],
  DrawSword: [[0, 'stern', FIXED], [['take', 0], 'angry', { amount: 0.7 }], [1, 'focus', FIXED]],
  // the point is looked into its scabbard
  SheatheSword: [[0, 'stern'], [['stow', -0.45], 'focus', { look: [0.5, -0.9], amount: 0.6 }], [['release', 0], 'calm'], [1.9, 'proud', { amount: 0.6 }]],
  DrawDagger: [[0, 'wary'], [['take', 0], 'angry', { amount: 0.6 }], [0.75, 'focus', FIXED]],
  SheatheDagger: [[0, 'stern'], [['stow', -0.4], 'focus', { look: [-0.45, -0.9], amount: 0.6 }], [['release', 0], 'calm'], [1.4, 'smug', { amount: 0.4 }]],
  DrawPistol: [[0, 'wary'], [['take', 0], 'focus', FIXED], [0.7, 'stern', FIXED]],
  HolsterPistol: [[0, 'stern'], [['stow', -0.3], 'calm', { look: [-0.4, -0.9] }], [['release', 0.1], 'calm'], [1.2, 'smug', { amount: 0.5 }]],
  DrawBack: [[0, 'stern'], [['reach', -0.15], 'effort', { amount: 0.5 }], [['take', 0.2], 'angry', { amount: 0.7 }], [1.2, 'focus', FIXED]],
  SheatheBack: [[0, 'stern'], [['stow', -0.5], 'doubt', { look: [0.3, 0.5], amount: 0.6 }], [['release', 0], 'calm'], [2, 'smile', { amount: 0.4 }]],
  BeltTake: fetch('take', [-0.5, -1], 'calm', 0.2),
  BeltPut: fetch('put', [-0.5, -1]),
  SlateTake: [[0, 'neutral'], [['reach', -0.3], 'focus', { amount: 0.5, look: [-0.5, -1] }], [['take', 0.2], 'calm', { amount: 0.5, look: [-0.3, -0.6] }], [['take', 0.62], 'curious', { amount: 0.6, look: [-0.15, -0.85], dart: 0.2 }]],
  SlatePut: [[0, 'focus', { amount: 0.4, look: [-0.15, -0.85] }], [['stow', -0.7], 'doubt', { amount: 0.5, look: [-0.5, -1] }], [['release', 0.2], 'calm', { amount: 0.6 }]],
  // turned over in the hand
  HoldItem: over(2, [0, 'curious', { look: HAND }], [0.6, 'calm', { look: HAND }], [1, 'smile', { amount: 0.5 }], [1.5, 'doubt', { look: HAND, amount: 0.6 }]),
  PocketTake: fetch('take', [-0.5, -1]),
  PocketPut: fetch('put', [-0.5, -1]),
  BackPocketTake: fetch('take', null),
  BackPocketPut: fetch('put', null),
  BreastPocketTake: fetch('take', [0.25, -1]),
  BreastPocketPut: fetch('put', [0.25, -1], 'smile'),
  CoatPocketTake: fetch('take', [-0.5, -1]),
  CoatPocketPut: fetch('put', [-0.5, -1]),
  PouchTake: fetch('take', [-0.5, -1], 'smile'),
  PouchPut: fetch('put', [-0.5, -1]),
  BagTake: fetch('take', [-0.7, -0.9], 'curious'),
  BagPut: fetch('put', [-0.7, -0.9]),
  PackTake: fetch('take', null, 'smile'),
  PackPut: fetch('put', null),
};

/** What each clip asks of the face, as it was written down; `clipFace` gives it the clip's own times. */
export const FACES = ROWS;

/** The face a clip wears while it plays, in the clip's own seconds: its marks looked up, a loop's keys wrapped round it. */
export function clipFace(name: ClipName, info: { duration: number; loop: boolean; marks?: ClipMark[] }): FaceTrack {
  const rows = ROWS[name], rounds = rows.rounds ?? 1, len = info.duration * rounds;
  if (rounds > 1 && !info.loop) throw new Error(`${name}: only a loop's face can take several rounds`);
  const keys = rows.map(([at, face, more]): FaceKey => {
    let t: number;
    if (typeof at === 'number') t = rows.rounds !== undefined ? at * info.duration : at;
    else {
      const mark = (info.marks ?? []).filter((m) => m.kind === at[0])[at[2] ?? 0];
      if (!mark) throw new Error(`${name}: its face waits for a '${at[0]}' the clip does not have`);
      t = mark.t + (at[1] ?? 0);
    }
    if (t < 0 || t >= len) t = info.loop ? ((t % len) + len) % len : Math.min(Math.max(t, 0), len);
    return { t: Math.round(t * 1000) / 1000, face, ...more };
  });
  keys.sort((a, b) => a.t - b.t);
  return rounds > 1 ? { keys, rounds } : { keys };
}

/** A face track for the clip baked the other way round: the eyes go to the other side. */
export const mirrorFace = (track: FaceTrack): FaceTrack => ({ ...track, keys: track.keys.map((k) => (k.look ? { ...k, look: [-k.look[0], k.look[1]] } : k)) });
