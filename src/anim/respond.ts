import type { BoneName } from '../core/bones';
import { CUP } from './chores';
import { DRAGGED } from './afoot';
import { SLUNG_OVER, WALTZ } from './company';
import { BUMPED, CLASPED } from './greetings';
import { ROPE_THROWS } from './roped';
import { CLIP_INFO, ClipName, MarkKind } from './clips';

/**
 * What a second flexoid can do when the first plays a clip at it: be struck, keep the blow off, get out of its way,
 * do its half of something done together, or answer.
 *
 * EVERY clip has an entry in `RESPONSES`, and the type checker refuses a new clip without one: when a clip is added,
 * decide here what it can bring about in someone else, an empty list if nothing, and add the clips that are missing.
 */
export interface Response {
  /** The clip the other one plays. */
  clip: ClipName;
  /**
   * `struck`: the blow lands, on `at`. `guard`: it is kept off with the arms. `evade`: it meets nothing.
   * `join`: the other half of something two do together, hands meeting. `answer`: a reply, nothing touching.
   */
  as: 'struck' | 'guard' | 'evade' | 'join' | 'answer';
  /** Where a blow lands on the one who is struck. */
  at?: Extract<BoneName, 'Head' | 'Chest' | 'Hips'>;
  /** How far apart the two stand, between the spots under them, facing each other: reference metres, as for two figures of 1.75 m. */
  apart: number;
  /** Seconds from the start of the clip to the start of the response; under 0 the response starts first. */
  after: number;
  /**
   * The hand that reaches is laid on the other one, not on a hand: on the near `shoulder`, or round onto the `back`.
   * In an `answer` it is the hand of the one who responds; in a `join` both do it to each other.
   */
  touch?: 'shoulder' | 'back';
  /** The one who responds walks up while the response plays, and stops this far away (as `apart`). */
  comes?: number;
}

type Row = (of: ClipName) => Response;
const when = (name: ClipName, ...kinds: MarkKind[]): number | undefined => CLIP_INFO[name].marks?.find((m) => kinds.includes(m.kind))?.t;
const blow = (of: ClipName) => when(of, 'strike', 'launch') ?? 0;
/** The blow lands: the response begins so that its `struck` mark is on the clip's `strike` (or `launch`). */
const struck = (clip: ClipName, at: Response['at'] = 'Chest'): Row => (of) => ({ clip, as: 'struck', at, apart: 0, after: blow(of) - (when(clip, 'struck') ?? 0) });
/** Kept off: the arms are up `lead` seconds before the blow, or at the response's own `struck` mark. */
const guard = (clip: ClipName, lead = 0.4): Row => (of) => ({ clip, as: 'guard', apart: 0, after: blow(of) - (when(clip, 'struck') ?? lead) });
const evade = (clip: ClipName, lead = 0.25): Row => (of) => ({ clip, as: 'evade', apart: 0, after: blow(of) - lead });
/** Done together: the hands are on each other at the same moment (a `reach`, or the `release` of what is handed over). */
const join = (clip: ClipName, after?: number, more: Partial<Response> = {}): Row => (of) => ({ clip, as: 'join', apart: 0, after: after ?? (when(of, 'reach', 'release') ?? 0) - (when(clip, 'reach') ?? 0), ...more });
const answer = (clip: ClipName, after = 0.5, more: Partial<Response> = {}): Row => () => ({ clip, as: 'answer', apart: 0, after, ...more });
/** A set of responses at one distance. */
const at = (apart: number, ...rows: Row[]): Row[] => rows.map((row) => (of) => ({ ...row(of), apart }));

const TALK = 1.1;
/** What a blade or a club is answered with. */
const armed = (apart: number, ...more: Row[]) => at(apart, struck('Hit'), struck('Knockdown'), struck('Die'), guard('Parry'), guard('Block'), evade('Dodge'), ...more);
/** Under a blow that comes in high: down a good third of a second before it. */
const duck = evade('Duck', 0.35);
/** A hand on the shoulder of someone who is low. */
const comfort = at(0.8, answer('Comfort', 0.6, { touch: 'shoulder' }));
/** What a shot or a spell is answered with, from across a room. */
const shot = (apart: number) => at(apart, struck('Hit'), struck('Knockdown'), struck('Die'), evade('Dodge'));

const ROWS: Record<ClipName, Row[]> = {
  // standing about, getting about: nobody else is needed
  TPose: [], Idle: [], AtEase: [], Captive: [], Cuffed: [], Cuff: at(0.8, answer('Cuffed', 0)), Sit: [], Crouch: [], Kneel: [], KneelBoth: [], Squat: [], SitKnees: [], SitFloorCross: [], Faint: [], Hide: [], TieBoot: [], KickBall: [], WaveFlag: [], BearStandard: at(3, answer('Salute', 0.8)), RollDice: [], PickFruit: [], Feed: [], Sing: at(2.2, answer('Listen', 0.3), answer('Clap', 3.2)), Jeer: at(0.95, answer('Angry', 0.4), answer('Sad', 0.5), answer('Shrug', 0.6)), CarryTray: [], PlayPipe: [], Grind: [], Drum: [], Photograph: [], Pet: [], Deal: [], Weigh: [], FanSelf: [], Announce: at(2.5, answer('Listen', 0.5), answer('Clap', 3), answer('Cheer', 3.2)), Lecture: at(1.6, answer('Nod', 2), answer('Think', 1.5)), Preach: at(3, answer('Listen', 0.5), answer('Pray', 5.6)), Haggle: at(TALK, answer('Haggle', 0.6), answer('Shrug', 1.2), answer('ShakeHead', 1)), BlowHorn: at(1.5, answer('LookAround', 1), answer('Startled', 0.3)), Knead: [], ScrubFloor: [], Greet: at(1.1, answer('Greet', 0.3), answer('Bow', 0.5), answer('Nod', 1)), Kowtow: at(2.6, answer('Nod', 0.6), answer('Beckon', 0.4)), Toast: at(TALK, answer('Toast', 0.3)), Bless: at(TALK, answer('Pray', 0.6)), Wake: [], SearchBody: [], Drag: at(DRAGGED, join('Dragged', 0)), Dragged: at(DRAGGED, join('Drag', 0)), Wash: [], Sleep: [], Lie: [], SitGround: [], Lean: [], ArmsCrossed: [], HandsOnHips: [], Wait: [], Stretch: [], Meditate: [], Stand: [], StandEasy: [], HandsClasped: [], SitDown: [], StandUp: [],
  Amble: [], Saunter: [], Walk: [], Stride: [], Jog: [], Run: [], Dash: [], Bounding: [], Soaring: [], Sneak: [], Push: [], Carry: [], WalkBack: [], StrafeLeft: [], StrafeRight: [], PaceAheadLeft: [], PaceAheadRight: [], PaceLeft: [], PaceRight: [], PaceBackLeft: [], PaceBackRight: [], PaceBack: [], JogAheadLeft: [], JogAheadRight: [], JogLeft: [], JogRight: [], JogBackLeft: [], JogBackRight: [], JogBack: [], RunAheadLeft: [], RunAheadRight: [], RunLeft: [], RunRight: [], RunBackLeft: [], RunBackRight: [], RunBack: [], Sprint: [], TurnLeft: [], TurnRight: [], Limp: [], Pull: [], Shamble: [], March: [], Wade: [], Balance: [], Stroll: [], Wounded: [], Skip: [], Drunk: [],
  Jump: [], JumpHigh: [], Hop: [], HopHigh: [], Leap: [], LeapHigh: [], Bound: [], BoundHigh: [], Soar: [], SoarHigh: [], Climb: [], Fall: [], Dodge: [], DodgeBack: [], DodgeLeft: [], DodgeRight: [], DodgeBackLeft: [], DodgeBackRight: [], DodgeAheadLeft: [], DodgeAheadRight: [], DodgeRoll: [], Land: [], Roll: [], Slide: [], Crawl: [], Swim: [], Tread: [], Hang: [], Mantle: [], ClimbUp: [], Vault: [], Flip: [], Fly: [],

  // a look at the time, at somebody: they have been told
  CheckWatch: at(TALK, answer('Shrug', 1.4), answer('Nod', 1.4)),

  // talk
  Wave: at(2.5, answer('Wave'), answer('Nod', 0.8)),
  Bow: at(1.4, answer('Bow', 0.3), answer('Nod', 1)),
  Talk: at(TALK, answer('Nod', 1), answer('Listen', 0.2), answer('Talk', 0.2), answer('ShakeHead', 1.2), answer('Shrug', 1.2), answer('Laugh', 1.5), answer('Think', 1), answer('Argue', 0.8)),
  // said low, for a camera on the face: answered as talk is, and listened to
  TalkLow: at(TALK, answer('Listen', 0.2), answer('Nod', 1), answer('TalkLow', 0.2), answer('TalkClasped', 0.3), answer('ShakeHead', 1.2), answer('Shrug', 1.2), answer('Laugh', 1.5), answer('Think', 1)),
  TalkClasped: at(TALK, answer('Listen', 0.2), answer('Nod', 1), answer('TalkClasped', 0.2), answer('TalkLow', 0.3), answer('ShakeHead', 1.2), answer('Shrug', 1.2), answer('Think', 1)),
  // listening asks nothing of the one who talks
  Listen: [],
  Nod: [],
  ShakeHead: [],
  Shrug: [],
  Point: at(TALK, answer('LookAround', 0.6), answer('Nod', 0.9)),
  Clap: at(1.6, answer('Bow', 0.3), answer('Cheer', 0.3)),
  Salute: at(1.4, answer('Salute', 0.3), answer('Nod', 0.9)),
  ThumbsUp: at(TALK, answer('ThumbsUp'), answer('Nod', 0.7)),
  Beckon: at(2.5, answer('Walk', 0.9, { comes: 1 }), answer('Nod', 0.9), answer('ShakeHead', 0.9), answer('Wave', 0.8)),
  Halt: at(1.5, answer('Startled', 0.3), answer('Shrug', 0.7), answer('Nod', 0.8)),
  Handshake: at(0.75, join('Handshake'), answer('ShakeHead', 0.5)),
  HighFive: at(0.85, join('HighFive')),
  Phone: [],
  Argue: at(TALK, answer('Argue', 0.4), answer('Shrug', 1), answer('Angry', 0.6), answer('Halt', 0.8)),
  Comfort: [],
  Hug: at(0.5, join('Hug', 0, { touch: 'back' }), answer('Halt', 0.2)),

  // feelings shown at someone
  Dance: at(1.4, answer('Dance', 0), answer('Clap', 0.4), answer('Laugh', 0.6)),
  Cheer: at(TALK, answer('Cheer', 0.2), answer('Clap', 0.3)),
  Think: [],
  LookAround: [],
  Laugh: at(TALK, answer('Laugh', 0.4), answer('Angry', 0.6), answer('Shrug', 0.8)),
  Sad: comfort,
  Angry: at(TALK, answer('Scared', 0.3), answer('Halt', 0.4), answer('Shrug', 0.7), answer('Angry', 0.4)),
  Startled: [],
  Cry: comfort,
  Facepalm: [],
  Yawn: [],
  Scared: [],
  Shiver: [],
  Tired: [],
  Flex: at(1.4, answer('Clap', 1), answer('Laugh', 1), answer('Flex', 1.2)),
  Taunt: at(1.6, answer('Angry', 0.6), answer('Taunt', 1.2), answer('Laugh', 0.8), answer('Shrug', 0.8)),
  Defeat: at(1.6, answer('Cheer', 0.4), answer('Laugh', 0.6), answer('Comfort', 0.8, { touch: 'shoulder' })),
  HandsUp: [],

  // things handled
  BowDeep: at(1.6, answer('BowDeep', 0.3), answer('Bow', 0.4), answer('Nod', 1)), FistSalute: at(0.9, answer('FistSalute', 0.3), answer('Salute', 0.4), answer('Nod', 0.8)), CountFingers: [], HandOnHeart: at(1.4, answer('HandOnHeart', 0.4), answer('Nod', 0.9)), Peek: [], OpenDoor: [],
  Knock: [], PressButton: [], Swipe: [], PullLever: [], WarmHands: [], Pray: [], TellBeads: [],
  Whistle: at(8, answer('Wave', 0.8), answer('LookAround', 0.4)), Attention: [], Sneeze: [], Cough: [],
  Shout: at(6, answer('Wave', 0.6), answer('Shrug', 0.8)), BlowWhistle: at(6, answer('Listen', 0.9), answer('Shrug', 1.2)), Whisper: at(0.55, answer('Listen', 0.2), answer('Nod', 2.2)), Count: [], Curtsy: at(1.4, answer('Bow', 0.4), answer('Nod', 1)),
  PickUp: [], Lift: [], Interact: [], Drink: [], Swig: [], Eat: [], Read: [], Type: [], Catch: [], Take: [], Search: [], Drive: [], Ride: [], GlovesOff: [],
  Give: at(0.95, join('Take'), answer('ShakeHead', 0.6)),
  ShowPapers: at(1.1, answer('Nod', 1.4), answer('ShakeHead', 1.4)),
  // the thing is a quarter of a second in the air
  Bat: at(2.5, evade('Dodge'), struck('Hit')),
  Throw: at(3, join('Catch', (when('Throw', 'launch') ?? 0) + 0.25 - (when('Catch', 'reach') ?? 0)), evade('Dodge', 0), struck('Hit')),
  Chop: [], ChopLog: [], Mine: [], Dig: [], Hammer: [], Chisel: [], Fish: [], Gather: [], Water: [], Repair: [],
  // (whoever carries, and whoever is carried: where the one is in the other's hold is worked out from both bodies, `src/world/borne.ts`)
  SitLap: [], OnArm: [], HoldChild: [], InArms: [], BearInArms: [], BorneByTwo: [], BearShoulders: [], LeanOn: [], PropUp: [], BearLegs: [], BearPole: [],
  StandGrave: [], SitCold: [], LieSick: [], LastBreath: [], SitBedside: [], LowerRope: [], PileStone: [], TakeSlow: [], EatHungry: [], WalkLaden: [], PlayGround: [],
  ClimbRope: [], Rappel: [], ZipLine: [], Parachute: [], Ski: [], Skate: [], Dive: [], RidePillion: [], Mount: [], Dismount: [], DriveCart: [],
  Waltz: at(WALTZ.apart, join('WaltzFollow', 0)), WaltzFollow: at(WALTZ.apart, join('Waltz', 0)), CarryBody: at(SLUNG_OVER, join('CarriedBody', 0)), CarriedBody: at(SLUNG_OVER, join('CarryBody', 0)), Dress: [], RingDance: [], FolkDance: at(1.6, answer('FolkDance', 0), answer('Clap', 0.4), answer('Laugh', 0.6)),
  Auction: at(3, answer('Nod', 1), answer('ShakeHead', 1.4), answer('Think', 0.5)), MimeWall: at(2, answer('Laugh', 1), answer('Clap', 1.5)), Fold: [], Shear: [],
  Iron: [], Spin: [], Knit: [], Comb: [], Shave: [], Stamp: [], PaintPicture: [], GrindQuern: [], WashClothes: [], Dust: [],
  Churn: [], Plough: [], Winnow: [], Bore: [], Plane: [], File: [], Weave: [], ThrowPot: [], Pan: [], SetTrap: [], Pole: [], Steer: [],
  Float: [], PushOff: [], MagWalk: [], JetHover: [], JetDash: [], Teleport: at(4, answer('Startled', 0.1)), Stasis: [], Levitate: [], Console: [], Hack: [],
  OpenHand: at(5, answer('OpenHand', 0.9), answer('Nod', 1.2)), ClaspArm: at(CLASPED, join('ClaspArm'), answer('ShakeHead', 0.5)), SweepBow: at(2.5, answer('SweepBow', 0.6), answer('Curtsy', 0.6), answer('Nod', 1)), TipHat: at(4, answer('TipHat', 0.5), answer('Nod', 0.7)), FistBump: at(BUMPED, join('FistBump')), FlickSalute: at(5, answer('FlickSalute', 0.5), answer('Wave', 0.6)),
  Serve: at(8, evade('Dodge')), Swing: at(6, answer('Clap', 0.8), evade('Duck')), PressBar: [], PlayTrumpet: [], PlayPanpipes: [], Game: [], Drip: [], Peer: [], ChalkUp: [], BearStretcher: [], Protest: [], PlantFlag: at(3, answer('Salute', 0.8), answer('Cheer', 0.6)),
  Signal: [], Blow: [], Plunge: at(6, answer('Startled', 0.25), evade('Duck')), SkipRope: at(4, answer('Clap', 0.6)), FlyKite: [], PlayBagpipes: at(4, answer('Dance', 0.7), answer('Clap', 0.8)), PlayAccordion: at(3, answer('Dance', 0.7), answer('Clap', 0.8)), ListenChest: [], Dowse: [], PickLitter: [], BlowLeaves: [],
  SwingCenser: [], CastLots: [], Shake: [], HoldRegalia: at(3, answer('Bow', 0.8), answer('Kneel', 0.8)), Couch: at(4, evade('Dodge')), ShoulderFire: at(8, struck('Knockdown'), struck('Die'), evade('Dodge'), duck),
  Falcon: at(2.7, answer('LookAround', 0.4), answer('Point', 0.8)), RingBell: at(5, answer('Listen', 0.9), answer('LookAround', 0.4)), Cradle: at(1.1, answer('Listen', 0.5), answer('Nod', 0.8)), SipTea: at(1.4, answer('SipTea', 0.8), answer('Nod', 1)),
  Lead: [], Span: [], Ramrod: [], SwapCell: [], SetBeacon: [], Scry: at(1.1, answer('Listen'), answer('Startled', 0.4)), Dribble: [], Juggle: at(2.2, answer('Clap', 0.6), answer('Laugh', 0.6)),
  ThrowHook: [], Hose: [], CastNet: [], Lasso: at(4.6, answer('Stumble', ROPE_THROWS.noose + 1), answer('Startled', ROPE_THROWS.noose + 0.6), evade('Dodge')),
  Hoe: [], Mow: [], Saw: [], Paddle: [], Fiddle: [], PlayLute: [], Smoke: [], Conduct: [], Reap: [], ReadMap: [], Paint: [], Sow: [], Haul: [], Plant: [], Weld: [], Fry: [], RollDough: [], Cycle: [], Curl: [], Measure: [], Pitch: [], Milk: [], HangWash: [], Barrow: [], Snip: [], Pump: [], Thresh: [], Lay: [], Jackhammer: [], Chainsaw: [], Drill: [], Row: [], Wring: [], Forge: [], Sew: [], PresentArms: at(1.6, answer('Salute', 0.4)),
  Stir: [], Slice: [], Sweep: [], Wipe: [], Write: [], TakeNotes: [], Lever: [], Prune: [], CarryHung: [], Spray: [], StrikeLight: [], CarryCrook: [], SetDownPail: [], TakeUpPail: [], CarryShoulder: [], CarryArms: [], ShoulderSack: [], SetDownSack: [],
  // the other one has the sack's other shoulder and hauls when this one eases: the sack between them, 0.46 m before each
  TugSack: at(0.92, join('TugSack', 0.75)),
  // (poured into the cup in the other hand. Into a cup a second flexoid holds out would be an answer here: no clip holds one out and keeps it there yet)
  Pour: [], PourJug: [],
  // the cup is out before the kettle is over it, and stays until the stream is cut off: the two 0.85 m apart
  PourOut: at(CUP.apart, join('OfferCup', -0.15)),
  OfferCup: at(CUP.apart, join('PourOut', 0.15)),
  // whoever stands by wants to know at what: once the glass is at the eye they look out the same way
  Examine: [], Inject: [], ReadCompass: [], Text: [],
  Binoculars: at(TALK, answer('LookAround', 1.2)),
  ReadGauge: [], // a reading is the reader's own business
  Spyglass: at(TALK, answer('LookAround', 1.2)),

  // a fight with bare hands
  Punch: at(0.8, struck('Hit'), struck('HitHead', 'Head'), struck('HitGut', 'Hips'), struck('Knockdown', 'Head'), struck('Die'), guard('Block'), guard('Parry'), guard('Guard'), evade('Dodge'), duck),
  Uppercut: at(0.62, struck('HitHead', 'Head'), struck('Knockdown', 'Head'), guard('Block'), evade('Dodge')),
  Kick: at(0.75, struck('HitGut', 'Hips'), struck('Knockdown', 'Hips'), guard('Block'), evade('Dodge')),
  Roundhouse: at(0.85, struck('HitHead', 'Head'), struck('Knockdown', 'Head'), guard('Block'), evade('Dodge'), duck),
  Shove: at(0.7, struck('Stagger'), struck('Knockdown'), guard('Block'), evade('Dodge')),
  // the shoulder lands a long step from where it set off, at the belt: the other goes over, or is carried back, or is not there
  Tackle: at(0.95, struck('Knockdown', 'Hips'), struck('Stagger', 'Hips'), evade('Dodge')),
  // and with something in the hand
  Attack: armed(1.1, duck),
  Slash: armed(1.1, duck),
  CutAcross: armed(1.2, duck),
  CutBack: armed(1.2, duck),
  CutDown: armed(1.3),
  HewAcross: armed(1.7, duck),
  BladeParry: [], Riposte: armed(1.3), ReverseStab: armed(1),
  // (they stand with their back to it)
  CutQuick: armed(1.3), HewQuick: armed(1.6), StaffQuick: armed(1.8), StabQuick: armed(1.2), CastQuick: shot(4), BurstQuick: shot(4), ChannelQuick: [],
  PunchQuick: at(0.8, struck('Hit'), struck('HitHead', 'Head'), struck('HitGut', 'Hips'), struck('Knockdown', 'Head'), struck('Die'), guard('Block'), guard('Parry'), guard('Guard'), evade('Dodge'), duck),
  BackStab: at(0.62, struck('Die'), evade('Dodge')),
  TwinCut: armed(1.05),
  HewBack: armed(1.7, duck),
  HewDown: armed(1.6),
  StaffSweep: armed(1.9, duck),
  StaffButt: armed(1.3),
  StaffDown: armed(1.9),
  Stab: armed(1.15), Lunge: armed(1.5), ShieldBash: at(0.8, struck('Stagger'), struck('Knockdown'), guard('Block'), evade('Dodge')),
  SpearThrust: armed(1.9),
  // (wound up, held back and let go: what the whole blow brings about, the letting go does; the other two are seen coming)
  SmashReady: [], SmashHold: [], SmashStrike: at(1.1, struck('Knockdown'), struck('Die'), guard('Block'), evade('Dodge')), GreatSlashReady: [], GreatSlashHold: [], GreatSlashStrike: armed(1.7, duck),
  LungeReady: [], LungeHold: [], LungeStrike: armed(1.5), SpearThrustReady: [], SpearThrustHold: [], SpearThrustStrike: armed(1.9),
  ShieldBashReady: [], ShieldBashHold: [], ShieldBashStrike: at(0.8, struck('Stagger'), struck('Knockdown'), guard('Block'), evade('Dodge')), TackleReady: [], TackleHold: [], TackleStrike: at(0.95, struck('Knockdown', 'Hips'), struck('Stagger', 'Hips'), evade('Dodge')),
  ThrowReady: [], ThrowHold: [], ThrowStrike: at(3, struck('Hit'), evade('Dodge')), ShootReady: [], ShootHold: [], ShootStrike: shot(5),
  CastReady: [], CastHold: [], CastRelease: shot(4), CastHighReady: [], CastHighHold: [], CastHighRelease: shot(4), CastStaffReady: [], CastStaffHold: [], CastStaffRelease: shot(4), CastBroken: [],
  ChargeLow: [], ChargeMid: [], ChargeFull: [], ChargeRelease: shot(4), CastGroundReady: [], CastGroundHold: [], CastGroundRelease: shot(6), WardReady: [], WardHold: [], WardEnd: [],
  ChopReady: [], ChopEnd: [], MineReady: [], MineEnd: [], GatherReady: [], GatherEnd: [], SkinReady: [], Skin: [], SkinEnd: [],
  BannerShoulder: [], BannerSet: at(3, answer('Cheer', 0.6), answer('Salute', 0.8)), BannerTake: [], KneelArmedReady: [], KneelArmedHold: [], KneelArmedEnd: [],
  Fainted: [], FaintWalk: [], RiseWeak: [], WeakStand: [], WeakWalk: [], HurtStand: [], HurtWalk: [], HoldStiff: [], HoldSide: [], HungryIdle: [], CastFails: [], CastStaffFails: [],
  BandageArmReady: [], BandageArmHold: [], BandageArmEnd: [], BandageSideReady: [], BandageSideHold: [], BandageSideEnd: [], BandageThighReady: [], BandageThighHold: [], BandageThighEnd: [],
  TendHold: [], StitchHold: [], TendStandHold: at(0.66, answer('HoldStill', 0)), LieStill: [], HoldStill: [],
  MendReady: [], MendHold: [], MendEnd: [], MendStandReady: [], MendStandHold: [], MendStandEnd: at(0.66, answer('Nod', 0.5)),
  CarryBlade: [], CarryReversed: [], CarryShield: [], RaiseShield: [], BraceShield: [], PlantShield: [], TakeUpShield: [], SetSnare: [], CarryStaff: [], CarryGreat: [], CarryCrossbow: [], ShieldGuard: [], SpearGuard: [], ShieldBlock: [], HoldTorch: [], RaiseLantern: [], Umbrella: [], Strum: [],
  StaffStrike: armed(1.9, duck),
  Crack: at(2.6, struck('Hit'), struck('HitHead', 'Head'), answer('Startled', 1), answer('Scared', 1), evade('Dodge'), duck),
  GreatSlash: armed(1.7, duck),
  Smash: at(1.1, struck('Knockdown'), struck('Die'), guard('Block'), evade('Dodge')),
  Guard: [], Block: [], Parry: [], Hit: [], HitHead: [], HitGut: [], HitBehind: [], HitSide: [], Rooted: [], Dazed: [], WoundedStand: [], KnockedBack: [], PulledIn: [], Die: [], Knockdown: [], GetUp: [], GetUpFront: [], KnockdownFront: [], KnockdownSide: [], GetUpSide: [], Slain: [], Stunned: [], Stagger: [], Stumble: [], StaggerSide: [], Duck: [],

  // from a distance
  Cast: shot(4),
  ThrowSpear: shot(6), Atlatl: shot(6), Sling: shot(8), BlowDart: shot(7), SlingQuick: shot(8), ShootCrossbow: shot(7), ShootBehind: shot(8),
  Lob: at(4.5, struck('Hit'), answer('Startled', 0.1), evade('Dodge'), duck),
  WandCast: shot(4),
  Shoot: shot(5),
  FirePistol: shot(4),
  FireRifle: shot(6),
  FireKneel: shot(6),
  FireProne: shot(8),
  RiseProne: at(8, answer('Scared', 0.5), answer('Dodge', 0.6)),
  DropProne: at(8, answer('Duck', 0.4), answer('Hide', 0.4)),
  Summon: shot(4),
  // held at gunpoint
  AimPistol: at(3, answer('HandsUp', 0.4), answer('Scared', 0.4), answer('Halt', 0.5)),
  AimRifle: at(4, answer('HandsUp', 0.4), answer('Scared', 0.4), answer('Halt', 0.5)),
  AimProne: at(8, answer('Hide', 0.4), answer('Scared', 0.4), answer('Dodge', 0.5)),
  AimKneel: at(4, answer('HandsUp', 0.4), answer('Scared', 0.4), answer('Halt', 0.5)),
  Rack: at(4, answer('HandsUp', 0.4), answer('Scared', 0.4)),
  Reload: [], ReloadPistol: [], Channel: [],
  AimCrossbow: at(4, answer('HandsUp', 0.4), answer('Scared', 0.4), answer('Halt', 0.5)), AimBehind: at(6, answer('Halt', 0.5), answer('Duck', 0.3)),
  AimGun: at(4, answer('HandsUp', 0.4), answer('Scared', 0.4), answer('Halt', 0.5)), FireGun: shot(6), BlindFire: at(5, answer('Duck', 0.1), answer('Scared', 0.3)),
  LeanLeft: at(4, answer('HandsUp', 0.5), answer('Duck', 0.3)), LeanRight: at(4, answer('HandsUp', 0.5), answer('Duck', 0.3)), RadioGun: [], KickDoor: at(0.8, struck('HitGut', 'Hips'), struck('Knockdown', 'Hips'), guard('Block'), evade('Dodge')), PlantCharge: [], ThrowGun: at(6, answer('Duck', 1.5), answer('Startled', 1.4)),
  // down but alive: one comes to help, and stands beside (`REVIVE`), not before; the two of a revival start together
  DownFall: [], DownAim: at(0.78, answer('ReviveGive', 1)), DownFire: shot(4), DownDrag: [], DownRise: [], ReviveGive: at(0.78, join('ReviveTake', 0)), ReviveTake: at(0.78, join('ReviveGive', 0)),
  // (and with nothing in anybody's hand, however the one lies: where the two stand to each other is in `ClipInfo.with`)
  Fallen: at(0.69, answer('HelpUpGive', 1)), FallenFront: at(0.97, answer('HelpUpGive', 1)), FallenSide: at(0.69, answer('HelpUpGive', 1)),
  Yield: [], YieldHold: at(0.56, answer('BindHands', 1)), YieldHard: at(0.56, answer('BindHands', 1)), YieldAfraid: at(0.56, answer('BindHands', 1)), YieldBound: at(0.56, join('BindHands', 0)), BindHands: at(0.56, join('YieldBound', 0)), YieldKept: [], YieldRise: [], FleeRun: [], FleeCaught: [],
  StarvedIdle: [], StarvedWalk: [], StarvedRun: [], StarvedGrab: at(0.8, struck('Stagger'), guard('Block'), evade('DodgeBack')), StarvedGrabReady: [], StarvedGrabHold: [], StarvedGrabStrike: at(0.8, struck('Stagger'), guard('Block'), evade('DodgeBack')),
  StarvedBite: at(0.8, struck('Stagger'), struck('Knockdown'), guard('Block'), evade('Dodge')), StarvedBiteReady: [], StarvedBiteHold: [], StarvedBiteStrike: at(0.8, struck('Stagger'), struck('Knockdown'), guard('Block'), evade('Dodge')),
  StarvedEatDown: [], StarvedEat: [], StarvedEatUp: [], StarvedReturn: [], StarvedDazed: at(1.07, answer('HandUpGive', 0.6)),
  KneesUp: [], HandUpGive: at(1.07, join('HandUpTake', 0)), HandUpTake: at(1.07, join('HandUpGive', 0)),
  HelpUpGive: [...at(0.69, join('HelpUpTake', 0)), ...at(0.97, join('HelpUpTakeFront', 0)), ...at(0.69, join('HelpUpTakeSide', 0))],
  HelpUpTake: at(0.69, join('HelpUpGive', 0)), HelpUpTakeFront: at(0.97, join('HelpUpGive', 0)), HelpUpTakeSide: at(0.69, join('HelpUpGive', 0)),
  // (one's own hands before one's own eyes: what others see of it is the whole figure's clip, and that has the answers)
  ViewIdle: [], ViewRaise: [], ViewLower: [], ViewAim: [], ViewUnaim: [], ViewFire: [], ViewFireAim: [], ViewRack: [], ViewRackAim: [], ViewReload: [], ViewReloadEmpty: [], ViewShellIn: [], ViewShell: [], ViewShellOut: [], ViewSprintIn: [], ViewSprint: [], ViewSprintOut: [], ViewMelee: [], ViewThrow: [], ViewInject: [], ViewPlant: [],

  // from where the body keeps things, and back
  DrawCut: at(1.15, struck('HitGut', 'Hips'), struck('Hit', 'Chest'), struck('Knockdown', 'Chest'), evade('Stagger'), guard('Parry')),
  DrawSword: [], SheatheSword: [], DrawDagger: [], SheatheDagger: [], DrawPistol: [], HolsterPistol: [], DrawBack: [], SheatheBack: [], DrawDaggers: [], SheatheDaggers: [], DrawAxe: [], StowAxe: [], DrawShield: [], StowShield: [], DrawStaff: [], StowStaff: [], DrawCrossbow: [], StowCrossbow: [], BeltTake: [], BeltPut: [], SlateTake: [], SlatePut: [],
  HoldItem: [], PocketTake: [], PocketPut: [], BackPocketTake: [], BackPocketPut: [], BreastPocketTake: [], BreastPocketPut: [], CoatPocketTake: [], CoatPocketPut: [],
  PouchTake: [], PouchPut: [], BagTake: [], BagPut: [], PackTake: [], PackPut: [],
};

/** For every clip, what it can bring about in a second flexoid; an empty list where it takes nobody else. */
export const RESPONSES = Object.fromEntries((Object.keys(ROWS) as ClipName[]).map((name) => [name, ROWS[name].map((row) => row(name))])) as Record<ClipName, Response[]>;

/** The other one of an act of two, seen from the one who plays the clip: what they play, where they stand (metres of two of 1.75 m to the left and ahead, and turned so many degrees to the left of the way the one faces), and how many seconds after the one they begin; under 0 they begin first. */
export interface Partner { clip: ClipName; left: number; ahead: number; yaw: number; after: number }
/** Whom a clip is done with, one for each clip the other may play: both halves of an act say it, and it is the same act from either. Empty for a clip that is done alone, whatever others answer to it (`RESPONSES`). */
export function partners(name: ClipName): Partner[] {
  const join = (one: ClipName, two: ClipName) => RESPONSES[one].find((r) => r.as === 'join' && r.clip === two);
  const from = (clip: ClipName): number => join(name, clip)?.after ?? 0 - (join(clip, name)?.after ?? 0);
  const all: Partner[] = (CLIP_INFO[name].with ?? []).map(({ clip, left, ahead, yaw }) => ({ clip: clip as ClipName, left, ahead, yaw, after: from(clip as ClipName) }));
  for (const clip of Object.keys(CLIP_INFO) as ClipName[]) {
    const r = join(name, clip) ?? join(clip, name);
    if (r && !all.some((p) => p.clip === clip)) all.push({ clip, left: 0, ahead: r.apart, yaw: 180, after: from(clip) });
  }
  return all;
}

/** How hard a blow lands: taken over whatever plays, sent off balance, sent down, and dead. */
export type Struck = 'light' | 'heavy' | 'down' | 'dead';
/** What a body does about a blow by the side it comes from: from in front, from behind, and on its right (mirrored: on its left). */
export const STRUCK = {
  light: { front: 'Hit', behind: 'HitBehind', side: 'HitSide' },
  heavy: { front: 'Stagger', behind: 'Stumble', side: 'StaggerSide' },
  down: { front: 'Knockdown', behind: 'KnockdownFront', side: 'KnockdownSide' },
  dead: { front: 'Die', behind: 'Slain', side: 'Slain' },
} as const satisfies Record<Struck, Record<'front' | 'behind' | 'side', ClipName>>;
export interface StruckAnswer {
  clip: ClipName;
  /** Whether it is played the other way round. */
  mirror: boolean;
  /** Whether it is laid over what plays (`gesture`), which goes on under it; else it is played, and breaks that off. */
  over: boolean;
  side: 'front' | 'behind' | 'left' | 'right';
}
/**
 * The answer to a blow that comes from `from`, degrees to the left of the way the one who is struck faces (0 in front, 90 on
 * the left, 180 behind). Each of them begins with the blow: start it on the blow's `strike`.
 */
export function struckFrom(from: number, how: Struck = 'light'): StruckAnswer {
  const a = (((from % 360) + 540) % 360) - 180, side = Math.abs(a) <= 45 ? 'front' : Math.abs(a) >= 135 ? 'behind' : a > 0 ? 'left' : 'right';
  return { clip: STRUCK[how][side === 'left' || side === 'right' ? 'side' : side], mirror: side === 'left', over: how === 'light', side };
}

/** The clips that bring something about in someone else, in the order of the clip list. */
export const LEADS = (Object.keys(CLIP_INFO) as ClipName[]).filter((name) => RESPONSES[name]?.length);
