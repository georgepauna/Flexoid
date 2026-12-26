import { BufferGeometry, ExtrudeGeometry, Group, Matrix3, Matrix4, Mesh, MeshStandardMaterial, Path, PlaneGeometry, Quaternion, Shape, Vector2, Vector3 } from 'three';
import { Skin } from '../core/bones';
import { addGeometry, MeshBuilder, rigid, Sink, sweep } from '../core/builder';
import { clamp, DEG, lerp, TAU } from '../core/math';
import { chance } from '../facet/cut';
import { ball, box, cyl, lathe, xf, facing } from '../core/prims';
import { Condition, CONDITIONS } from '../config';
import { SLUNG } from '../hold';
import { makeMaterial } from '../materials';
import type { ChannelDef, Theme } from '../parts/types';
import { Among, belongs, erasIn, erasOf, Filed, themesOf } from '../parts/worlds';
import type { Handling } from '../handling';

/**
 * Things for the hands that nothing on the body keeps: the broom a floor is swept with, the pen a note is written
 * with. Each is made the way a held thing should be (`hold.ts`): its origin where the hand takes it, +Y along the
 * handle and out of the fist past the thumb, +Z the way it faces, +X its own left, in metres. A clip that was drawn
 * for one names it (`CLIP_INFO[name].hands[hand].prop`), and `Flexoid.propsFor(name)` makes the things of a clip for
 * the body that plays it.
 *
 * A prop has its own size, whoever holds it: the clips are drawn for a broom of this length and a pot of this
 * height. Only what the hand closes round (a stick, a cup) goes a little with the size of the hand (`hand`).
 */
export type GunId = 'carbine' | 'compactsmg' | 'lmg' | 'pumpgun' | 'marksman' | 'sidearm';
export type PropId =
  // house.ts: the first thirty-one, what the clips of a house and its yard were drawn with
  | 'broom' | 'spoon' | 'knife' | 'cloth' | 'pen' | 'board' | 'book' | 'sheet' | 'key' | 'keys' | 'wrench' | 'cup' | 'slate' | 'hammer' | 'mallet' | 'spade' | 'prybar' | 'kettle' | 'shears' | 'bucket' | 'basket' | 'lantern' | 'sack' | 'grainsack' | 'datapad' | 'pot' | 'telescope' | 'gauge' | 'bottle' | 'scanner' | 'trivet'
  // field.ts: field, forest, mine and water
  | 'axe' | 'pickaxe' | 'rod' | 'wateringcan' | 'shovel' | 'pitchfork' | 'rake' | 'hoe' | 'scythe' | 'sickle'
  // arms.ts
  | 'sword' | 'club' | 'maul' | 'pistol' | 'rifle' | 'hatchet' | 'mace' | 'truncheon' | 'dagger' | 'sabre' | 'machete' | 'greatsword' | 'greataxe' | 'bat' | 'spear' | 'staff' | 'shield'
  // light.ts
  | 'torch' | 'candle' | 'hurricane'
  // ancient.ts
  | 'hideshield' | 'stabspear' | 'gem' | 'egg' | 'bone' | 'powercell' | 'tinderbox' | 'laptop' | 'longbow' | 'tote' | 'signshield' | 'gladius' | 'javelin' | 'trident' | 'scutum' | 'amphora' | 'lyre'
  // prehistoric.ts
  | 'stoneaxe' | 'flintknife' | 'skinningknife' | 'firesteel' | 'handaxe'
  // quest.ts
  | 'wand' | 'wizardstaff' | 'spellbook' | 'potion' | 'stone' | 'grenade' | 'revolver' | 'kiteshield' | 'firstaid' | 'purse'
  // ranged.ts, and what came later to desk.ts and food.ts
  | 'shotgun' | 'huntingrifle' | 'sniperrifle' | 'crossbow' | 'blaster' | 'blastrifle' | 'letter' | 'scroll' | 'map' | 'plate' | 'goblet'
  // later still, into the files of their kinds
  | 'katana' | 'rapier' | 'warhammer' | 'halberd' | 'flintlock' | 'musket' | 'smg' | 'cleaver' | 'mop' | 'quill' | 'banner' | 'football' | 'basketball'
  | 'handbag' | 'oxybottle' | 'fireaxe' | 'drinkinghorn' | 'flowers' | 'giftbox' | 'keycard' | 'datachip'
  // study.ts
  | 'magnifier' | 'testtube' | 'labflask' | 'medbottle' | 'syringe' | 'scalpel' | 'bandage' | 'herbs' | 'binoculars' | 'compass'
  // ranged.ts and food.ts, later
  | 'bow' | 'arrow' | 'jug' | 'chisel'
  // arms of every age, later: arms.ts, prehistoric.ts, ranged.ts
  | 'cutlass' | 'scimitar' | 'throwknife' | 'arcblade' | 'shockbaton' | 'stoneclub' | 'raygun' | 'plasmarifle'
  // everyday things, later: food.ts, tech.ts, desk.ts
  | 'wineglass' | 'papercup' | 'hipflask' | 'ladle' | 'drumstick' | 'radio' | 'banknotes' | 'fryingpan' | 'rollingpin' | 'sandwich' | 'fish' | 'poker' | 'trowel' | 'brick' | 'flare' | 'beacon' | 'sunsymbol' | 'skull' | 'handmirror' | 'brush' | 'scissors' | 'teapot' | 'chalice' | 'sceptre' | 'flag' | 'orb' | 'handcuffs' | 'dice' | 'scrubbrush' | 'towel' | 'tincan' | 'pocketwatch' | 'cards' | 'badge' | 'tray' | 'horn' | 'pipe' | 'handdrum' | 'mortar' | 'pestle' | 'camera' | 'microphone' | 'scales' | 'fan' | 'fiddle' | 'fiddlebow' | 'lute' | 'guitar' | 'paddle' | 'tobaccopipe' | 'baton' | 'wallbrush' | 'paintcan' | 'seedbag' | 'weldtorch' | 'wheelbarrow' | 'bicycle' | 'waxtablet' | 'stylus' | 'ladder' | 'rule' | 'dumbbell' | 'harpoon' | 'blowpipe' | 'stungun' | 'kindling' | 'whistle' | 'prayerbeads' | 'flail' | 'masontrowel' | 'bindle' | 'carrypole' | 'jackhammer' | 'plasmacutter' | 'chainsaw' | 'drill' | 'oar' | 'tongs' | 'minelamp' | 'needle' | 'riotshield' | 'fork' | 'pliers' | 'multitool' | 'oillamp' | 'milkpail' | 'cablecoil' | 'castnet' | 'newspaper'
  // loads.ts
  | 'parcel' | 'blanket' | 'firewood' | 'crate' | 'timber' | 'ropecoil'
  // road.ts, craft.ts
  | 'suitcase' | 'briefcase' | 'shoppingbag' | 'toolbox' | 'jerrycan' | 'extinguisher' | 'umbrella' | 'sledgehammer' | 'screwdriver' | 'saw'
  // cords.ts
  | 'whip' | 'leadrope' | 'sling' | 'lasso' | 'grapplinghook' | 'climbingrope' | 'firehose' | 'reins'
  // standing.ts, and more for craft.ts and light.ts
  | 'bellows' | 'anvil' | 'minecart' | 'cellport' | 'nails' | 'stonehammer' | 'stonechisel' | 'ritetorch' | 'skipole' | 'gavel' | 'sheepshears' | 'linen'
  // food.ts, desk.ts, play.ts, tech.ts
  // guns.ts
  | GunId | 'fraggrenade' | 'smokegrenade' | 'flashgrenade' | 'breachcharge'
  // kitchen.ts, home.ts, and later for desk.ts
  | 'cheese' | 'chopsticks' | 'teacup' | 'saucer' | 'messtin' | 'rationpack' | 'lunchbox' | 'ricebowl' | 'skewer' | 'whisk' | 'quern' | 'gourd' | 'thermos' | 'servingdish'
  | 'washtub' | 'washboard' | 'featherduster' | 'matchbox' | 'chamberstick' | 'pillow' | 'clothesiron' | 'spindle' | 'knitting' | 'knitneedle' | 'comb' | 'hairbrush' | 'razor' | 'handbell' | 'parasol' | 'baby' | 'doll' | 'toyhorse'
  | 'stamp' | 'inkwell' | 'ledger' | 'abacus' | 'megaphone' | 'ticket' | 'bankcard' | 'chalk' | 'paintbrush' | 'palette' | 'easel' | 'claytablet' | 'papyrus'
  // farm.ts, trade.ts
  | 'twomansaw' | 'billhook' | 'winnowbasket' | 'diggingstick' | 'dibber' | 'handfork' | 'splittingmaul' | 'wedge' | 'milkingstool' | 'churn' | 'goad' | 'feedbucket' | 'eggbasket' | 'gardenhose' | 'plough' | 'creel' | 'fishstring' | 'snare' | 'jawtrap' | 'gamebird' | 'rabbit' | 'bola' | 'boomerang' | 'atlatl' | 'falcon'
  | 'plumbline' | 'spiritlevel' | 'tapemeasure' | 'brace' | 'handplane' | 'adze' | 'broadaxe' | 'pulleyblock' | 'paintroller' | 'handfile' | 'awl' | 'leatherknife' | 'loom' | 'shuttle' | 'distaff' | 'potterswheel' | 'solderingiron' | 'anglegrinder' | 'boltcutters' | 'drillsteel' | 'drillhammer' | 'goldpan' | 'dynamite' | 'geohammer' | 'sampletube' | 'mininglaser' | 'saddlebag' | 'ridingcrop' | 'puntpole' | 'tiller' | 'sextant' | 'hourglass' | 'tentpole' | 'tentpeg' | 'iceaxe' | 'passport'
  // melee.ts, shot.ts, rite.ts
  | 'pike' | 'glaive' | 'lance' | 'falchion' | 'warflail' | 'morningstar' | 'fightnet' | 'buckler' | 'knuckledusters' | 'chain' | 'brokenbottle' | 'boneclub' | 'obsidianclub' | 'khopesh' | 'tomahawk' | 'chainblade' | 'vibroknife'
  | 'horsebow' | 'throwaxe' | 'firebottle' | 'blunderbuss' | 'rocketlauncher' | 'flamethrower' | 'flaregun' | 'railgun'
  | 'censer' | 'offeringbowl' | 'incense' | 'ritualknife' | 'runestones' | 'runecloth' | 'fatecards' | 'stateorb' | 'crookofoffice' | 'flailofoffice' | 'heraldtrumpet' | 'laurelwreath' | 'spiritdrum' | 'rattle' | 'featherfan' | 'totemstaff'
  // arts.ts, learn.ts, gadget.ts
  | 'tambourine' | 'smallharp' | 'trumpet' | 'panpipes' | 'boneflute' | 'conch' | 'chesspiece' | 'tennisracket' | 'golfclub' | 'hockeystick' | 'foil' | 'barbell' | 'trophy'
  | 'pillbottle' | 'thermometer' | 'stretcher' | 'poulticebowl' | 'beaker' | 'pipette' | 'microscope' | 'specimenjar' | 'tweezers' | 'samplebag' | 'astrolabe' | 'measuringrod' | 'callipers' | 'blackboard' | 'pointer' | 'biocanister'
  | 'menu' | 'cashbox' | 'squeegee' | 'vacuum' | 'newsbundle' | 'placard' | 'remote' | 'gamepad' | 'dronecontroller' | 'fuelrod' | 'sampledrill' | 'magclamp' | 'tetherreel' | 'foamgun' | 'creditchit' | 'stim' | 'artefact' | 'containmentjar' | 'plantflag' | 'probe' | 'controlpanel'
  | 'loaf' | 'apple' | 'bowl' | 'tankard' | 'waterskin' | 'coin' | 'ball' | 'injector' | 'holoprojector' | 'phone'
  // oddments.ts, pastimes.ts: the rare ones
  | 'corkscrew' | 'nutcracker' | 'rugbeater' | 'soap' | 'chamberpot' | 'typewriter' | 'telegraphkey' | 'signalflag' | 'tallystick' | 'bambooslips' | 'quipu' | 'beesmoker' | 'fruitpicker' | 'leafblower' | 'hedgetrimmer' | 'ard' | 'glasspipe' | 'chalkline' | 'nailgun' | 'carjack' | 'detonator' | 'crabpot' | 'duckcall' | 'boathook' | 'anchor' | 'scooter' | 'signallamp' | 'shopsign' | 'stoppaddle' | 'litterpicker' | 'hairdryer' | 'shoebrush' | 'balloon'
  | 'pavise' | 'kukri' | 'swordcane' | 'handdart' | 'throwstar' | 'matchlock' | 'handcannon' | 'pepperspray' | 'tranqgun' | 'harpoongun' | 'netgun' | 'needlegun' | 'diviningrod' | 'crowncushion' | 'prayerwheel' | 'ramshorn' | 'bagpipes' | 'accordion' | 'hoop' | 'skippingrope' | 'kite' | 'discus' | 'surfboard' | 'stopwatch' | 'puppet' | 'stickmask' | 'leechjar' | 'bonesaw' | 'armillary' | 'globe';

/** What a thing is for: what a catalogue is asked by (`listProps({ kind })`). */
export const PROP_KINDS = ['tool', 'weapon', 'vessel', 'food', 'light', 'writing', 'load', 'device', 'token', 'toy', 'stand'] as const;
export type PropKind = (typeof PROP_KINDS)[number];

/**
 * A part of a prop that moves (`PropDef.moves`): it is a node of its own in the prop's group, named for it, at `at`,
 * drawn in the prop's own frame as it lies at rest. `propPart(prop, name, k)` moves it `k` (0..1) of its way.
 */
export interface PropMove {
  about: string;
  /** Where its node is, and what it turns about: the prop's frame, metres. */
  at: [number, number, number];
  /** How far it slides at the end of its way (metres), and how far it is turned (degrees about x, y, z). */
  slide?: [number, number, number];
  turn?: [number, number, number];
  /** Not shown until it is used: a shell that is brought to the gun. */
  loose?: true;
  /** Where a hand has it, as it lies on the thing: the thing's own frame, the grip point at `at`, that hand's grip `up` and `fwd` along these. Said for a part a clip puts in a hand (`GunWork.held`). */
  hand?: { at: [number, number, number]; up: [number, number, number]; fwd?: [number, number, number] };
  /**
   * It does not slide or turn but bends the thing itself (the leather of a bellows, the arms of a crossbow): how far a
   * point of a channel has gone at the end of its way. The thing's meshes get a second shape for it (a morph target
   * named for the part), and it has no node.
   */
  shift?(channel: string, p: Vector3, out: Vector3): void;
}

/**
 * A cord of a prop (`PropDef.cords`): a part of it that goes as a rope does (`cord.ts`). It is drawn through
 * `d.part(name)` in a frame of its own, straight along +Z from where it leaves the thing (`cordTube`), and what is past
 * its `length` is stiff and hangs on its end: a hook, a loop, a pouch.
 */
export interface PropCord {
  about: string;
  /** Where on the thing it begins, the prop's frame, metres; and which way it leaves it there (default +Z). */
  at: [number, number, number];
  out?: [number, number, number];
  /** How long it is, metres, and how thick (its radius): it lies on the ground by that. */
  length: number;
  thick: number;
  /** How many joints it moves by (default: one every 8.5 cm, 8 to 30). */
  points?: number;
  /** How much lighter it is at its end than where it begins, 1 (as heavy) to 0.05: what makes a whip crack. */
  taper?: number;
  /** What hangs at its end, against the whole of the cord (0). */
  weight?: number;
  /** 0 limp to 1 a rod: how far round it bends, and how far it keeps the way it leaves the thing. A hose has 0.5. */
  stiff?: number;
  /** How fast the air slows it, a second (0.35). */
  drag?: number;
  /** What is at its end is this long, stiff, past `length`; and how high its middle lies over the ground it is on. */
  tip?: number;
  tipThick?: number;
  /** Thrown, it runs out to this length (a line off its coil). Left out: it is as long as it is. */
  runs?: number;
  /** The other hand can have it, this far along, metres (`Cord.other`): the hand that swings the hook while this one has the coil. */
  other?: number;
  /** How long it is while the other hand has it not and nobody has thrown it: the rest is in the coil. Left out: `length`. */
  idle?: number;
  /**
   * What is at its end has a second shape, open: a noose that is swung, a net that is thrown, a sling that has let go
   * of its stone. `to`: where a point of it (from the cord's end, its +Z on along it) goes then. `part`: another part,
   * drawn in the same frame as the thing is when it is wide open, that comes in the place of this one and is drawn
   * together across the cord while it is on its way. It opens swung faster than `from` (2 m/s), or, with `thrown`, only
   * once it is thrown or let go; `rate`: how fast (9 a second). With `level` it comes to lie flat as it opens; `holds`: how far open it still is where it was thrown and holds (a noose that is drawn in round a neck).
   */
  opens?: { to?(p: Vector3, out: Vector3): void; part?: string; from?: number; thrown?: true; rate?: number; level?: true; holds?: number };
  /** How it lies while nothing moves it, for a catalogue or a shelf: its line in the prop's frame, 0..1. Left out: straight out. */
  rest?(u: number): [number, number, number];
}

/** The names a prop's cords are drawn under, each with the cord it is of: its own, and the one its open shape has. */
export const cordParts = (def: PropDef | undefined): Record<string, string> =>
  Object.fromEntries(Object.entries(def?.cords ?? {}).flatMap(([name, c]) => [[name, name], ...(c.opens?.part ? [[c.opens.part, name]] : [])]));

/** What a prop is drawn with: a sink a colour channel, and how big the hand is that will hold it (1: an adult's). */
export interface PropDraw {
  m(channel: string): Sink;
  /** The sinks of a part that moves (`PropDef.moves`) or of a cord (`PropDef.cords`), channel by channel. */
  part(name: string): (channel: string) => Sink;
  sk: Skin;
  /** For a figure some way off (`PropOptions.plain`): without what is under a centimetre, for the props that ask. */
  plain?: boolean;
  hand: number;
  /** How big the one who has it is against the usual body of 1.75 m: what a thing that lies on the body is draped by (a sack over a shoulder). */
  body: number;
  /** How worn: 0 pristine to 3 torn, as a part's `condition`. */
  worn: number;
  /** For a thing that is made to measure (`PropOptions.tall`, `across`): how high it stands, and how wide what stands on it is; metres. */
  tall: number;
  across: number;
}

export interface PropDef extends Filed {
  id: PropId;
  label: string;
  /** What it is, in a line, for a catalogue. */
  about: string;
  /** What it is for. A thing made before there were kinds has its from a table (`house.ts`). */
  kind?: PropKind;
  /** The themes its eras come to, as a part's `themes`, filled in when it is registered; a thing written with `ages` and no eras gets its eras from them. Where it belongs is its `eras`, `cultures` and `genres`, as a part's (`...filed('sail europe')`); with none it is of any age. */
  ages?: Theme[];
  channels: Record<string, ChannelDef>;
  /** 'handle': the fist closes round it. 'item': it lies in the fingers or on the palm as the clip has them. */
  grip: 'handle' | 'item';
  /** A small thing between thumb and forefinger (`Flexoid.hold` with `fingers: 'pinch'`). */
  pinch?: true;
  /**
   * How thick it is where the fist has it, for a hand of an adult's size, metres: round, or `[across, deep]` (its X,
   * its Z). Left out, it is measured on the thing (`girthIn`): said for one that has more by the hand than what the
   * fist is on (a trigger guard, a basket hilt).
   */
  thick?: number | readonly [number, number];
  /** The hand is left to the clip that holds it (`fingers: false`), which has the fingers on it its own way: two hands on a camera, a glass put to the eye. */
  wide?: true;
  /** Held by a bail or a hoop that turns in the fist: in a hand it hangs straight down, its +Z to the ground, however the arm is (`HoldOptions.hangs`). */
  hangs?: true;
  /** For a thing that is made to measure: how high it is where nobody says (default 0.4), metres. */
  tall?: number;
  build(d: PropDraw): void;
  /**
   * A part of it is drawn back by the other hand (the string of a bow): its meshes get a second shape (a morph target,
   * `shift`: how far a point of a channel has gone at full draw, `reach` metres back from `nock`), and `Flexoid` sets
   * how far it is drawn from where the other hand is, while the thing's `userData.strung.on` is set (`Flexoid.propAt`
   * sets it from the clip). The channels of `with` are what is on the string, shown only then (an arrow).
   */
  draws?: { reach: number; nock: [number, number, number]; with?: string[]; shift(channel: string, p: Vector3, out: Vector3): void };
  /** The parts of it that move, by name: a magazine, a bolt. Each is drawn through `d.part(name)`. */
  moves?: Record<string, PropMove>;
  /** The cords of it, by name: a thong, a line, a hose. Each is drawn through `d.part(name)`, straight, and moves by itself (`cord.ts`). */
  cords?: Record<string, PropCord>;
  /** Points of it by name, in its own frame: what it stands on (`foot`) and the way that is up then (`up`, a direction), where else a hand has it. For a thing that is also stood in the world or borne on the body. */
  spots?(o: { hand: number; body: number }): Record<string, [number, number, number]>;
}

export interface PropOptions {
  /** The size of the hand it is for, against an adult's of 1.75 m (`Flexoid.prop` gives its own). */
  hand?: number;
  /** The size of the body it is for, against the usual one of 1.75 m (`Flexoid.prop` gives its own; default: as the hand). Only what lies on the body goes with it: how far a sack's neck reaches over a shoulder. */
  body?: number;
  /** What its surfaces are, 0 real to 0.7 inked (`Style.surface`; `Flexoid.prop` gives its own). */
  surface?: number;
  /** A colour a channel, over the prop's own. */
  colors?: Record<string, string>;
  condition?: Condition;
  /** Without its screws, grooves and bevels, for a figure some way off: a third of the triangles. The guns of `guns.ts` know it. */
  plain?: boolean;
  /** The other way round, left for right: for the other hand, as a left-hander has it (a board with the hand under its other half). */
  mirror?: boolean;
  /** For a thing that is made to measure and stands in the world (a trivet): how high it stands (0.4; 0.1 to 1.5), and how wide the pot is that stands on it (0.26; 0.16 to 0.5). Metres, whoever uses it. */
  tall?: number;
  across?: number;
}

/** How `Flexoid.hold` takes a prop: the fist closed on a handle, two fingers on a small thing, or the hand left to the clip. */
export const propFingers = (def: PropDef): boolean | 'pinch' => (def.pinch ? 'pinch' : def.grip === 'handle' && !def.wide);

/** How far under its grip point the palm of an open hand is (an adult's): what lies on a hand has its underside there. */
export const PALM = 0.018;
/** What lies on an open right hand held out (`Give`): x across the palm, y along the fingers, z up off it. */
export const onPalm = () => new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0)).setPosition(0.003, 0, 0.03);

export const DEFS = new Map<PropId, PropDef>();
export const reg = (def: PropDef) => {
  if (!def.eras && !def.also) def.eras = erasOf(def.ages);
  def.ages = themesOf(erasIn(def));
  DEFS.set(def.id, def);
};
export const getProp = (id: string): PropDef | undefined => DEFS.get(id as PropId);
/** The things of the library, in the order of the catalogue: all of them, or those of a kind, or those at home in a theme (`age`) or in a world, an era, a culture (`among: { world: 'norse' }`). */
export const listProps = (o: { kind?: PropKind; age?: Theme; among?: Among } = {}): PropDef[] => [...DEFS.values()].filter((p) => (!o.kind || p.kind === o.kind) && belongs(p, o.among ?? o.age));

/** A rod along +Y from y0 to y1. */
export function rod(sink: Sink, sk: Skin, r: number, y0: number, y1: number, o: { x?: number; z?: number; r1?: number; segs?: number; flat?: number } = {}): void {
  cyl(sink, xf([o.x ?? 0, (y0 + y1) / 2, o.z ?? 0], [0, 0, 0], [1, 1, o.flat ?? 1]), o.r1 ?? r, r, y1 - y0, sk, o.segs ?? 8);
}

/** Along the prop's own axes: the outline's x and y as given, its thickness along z. */
export const FLAT = new Matrix4();
/** A frame at `pos` with its +Y along `dir`: for what is drawn along Y (`cyl`, `lathe`) and points somewhere else. */
export const along = (pos: Vector3, dir: Vector3) => facing(pos, dir).multiply(xf([0, 0, 0], [Math.PI / 2, 0, 0]));
/** Edge on: the outline's x along the prop's z, its y along y, its thickness along x (a blade). */
export const EDGE = new Matrix4().makeBasis(new Vector3(0, 0, 1), new Vector3(0, 1, 0), new Vector3(1, 0, 0));

/**
 * A blade in the faceted look: what is cut from sheet and more than six times as long as broad is ground to an edge there, in a few long
 * flat sides along it, one bright, one grey and one dark, between two thin light ones. False where a thing is none, and nothing drawn.
 */
function ground(sink: Sink, sk: Skin, pts: [number, number][], d: number, m: Matrix4): boolean {
  const span = (q: number) => Math.max(...pts.map((p) => p[q])) - Math.min(...pts.map((p) => p[q])), up = span(1) >= span(0), P = pts.map(([x, y]) => (up ? [x, y] : [y, x])), n = P.length;
  const lo = Math.min(...P.map((p) => p[1])), hi = Math.max(...P.map((p) => p[1])), long = hi - lo, broad = Math.abs(P.reduce((s, p, i) => s + p[0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * p[1], 0)) / 2 / long;
  if (long < 0.14 || long < 6 * broad || d > 0.013 || n > 24) return false;
  /** From where to where it goes across, at a height. */
  const across = (y: number): [number, number] => {
    let a = Infinity, b = -Infinity;
    P.forEach((p, i) => {
      const q = P[(i + 1) % n], h = q[1] - p[1];
      if (Math.min(p[1], q[1]) > y + 1e-9 || Math.max(p[1], q[1]) < y - 1e-9) return;
      for (const x of Math.abs(h) < 1e-9 ? [p[0], q[0]] : [p[0] + (q[0] - p[0]) * clamp((y - p[1]) / h, 0, 1)]) (a = Math.min(a, x)), (b = Math.max(b, x));
    });
    return [a, b];
  };
  // parted where the outline turns, and where a side would be longer than six times its breadth
  const at = [lo, hi];
  for (;;) {
    let most = 0.1 * broad, where = 0, best = 0;
    for (const [, y] of P) {
      const k = at.findIndex((v) => v >= y);
      if (k < 1 || at[k] - y < 1e-6) continue;
      const [a, b] = [at[k - 1], at[k]], u = (y - a) / (b - a), [A, B, C] = [across(a), across(b), across(y)], off = Math.max(Math.abs(C[0] - lerp(A[0], B[0], u)), Math.abs(C[1] - lerp(A[1], B[1], u)));
      if (off > most) (most = off), (where = k), (best = y);
    }
    if (!where || at.length >= 8) break;
    at.splice(where, 0, best);
  }
  for (let k = at.length - 1; k > 0; k--) {
    const a = at[k - 1], b = at[k], many = Math.ceil((b - a) / (6 * broad));
    at.splice(k, 0, ...Array.from({ length: many - 1 }, (_, i) => a + ((b - a) * (i + 1 + 0.3 * (chance(a, b, i, 1) - 0.5))) / many));
  }
  // (what is narrow has fewer sides, and what is as narrow as a groove no edge: it lies on a blade, and would sink in where it is thinner)
  const e = clamp(0.0042 / broad, 0.07, 0.16), kind = broad < 0.017 ? 0 : broad < 0.024 ? 1 : 2;
  const cross = [[0, 0.5, 1], [0, e, 0.52, 1 - e, 1], [0, e, 0.4, 0.63, 1 - e, 1]][kind], thick = [[1, 1, 1], [0.1, 0.6, 1, 0.6, 0.1], [0.1, 0.6, 1, 0.92, 0.6, 0.1]][kind], light = [[0.55, 0.3], [1.3, 0.74, 0.34, 1.15], [1.3, 0.78, 0.5, 0.31, 1.15]][kind];
  const place = (k: number, j: number, side: number): Vector3 => {
    const [a, b] = across(at[k]), w = b - a, x = a + w * (cross[j] + (j > 0 && j < cross.length - 1 && cross.length > 3 ? 0.05 * (chance(k, j, n, 2) - 0.5) : 0)), z = (side * thick[j] * d * Math.min(1, (2 * w) / broad)) / 2;
    return (up ? new Vector3(x, at[k], z) : new Vector3(at[k], x, z)).applyMatrix4(m);
  };
  const add = (p: Vector3, q: Vector3, r: Vector3, out: Vector3, tone: number) => {
    const s = new Vector3().subVectors(q, p).cross(new Vector3().subVectors(r, p)), l = s.length();
    if (l < 1e-9) return;
    const turned = s.dot(out) < 0;
    s.multiplyScalar((turned ? -1 : 1) / l), sink.planes.push(sink.count, tone);
    const v = (turned ? [p, r, q] : [p, q, r]).map((c) => sink.vertex(c, s, 0, 0, sk));
    sink.idx.push(v[0], v[1], v[2]);
  };
  const last = cross.length - 1, face = new Vector3(0, 0, 1).transformDirection(m), along = (up ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)).transformDirection(m);
  for (const side of [1, -1]) {
    const out = face.clone().multiplyScalar(side);
    for (let k = 0; k + 1 < at.length; k++)
      for (let j = 0; j < last; j++) {
        const [a, b, c, f] = [place(k, j, side), place(k, j + 1, side), place(k + 1, j + 1, side), place(k + 1, j, side)], tone = light[side > 0 ? j : last - 1 - j], near = (i: number) => tone * (0.88 + 0.24 * chance(k, j, i, 3));
        if ((k + j) & 1) add(a, b, c, out, near(0)), add(a, c, f, out, near(1));
        else add(a, b, f, out, near(0)), add(b, c, f, out, near(1));
      }
  }
  for (const k of [0, at.length - 1]) for (let j = 0; j < last; j++) {
    const [a, b, c, f] = [place(k, j, 1), place(k, j + 1, 1), place(k, j + 1, -1), place(k, j, -1)], out = along.clone().multiplyScalar(k ? 1 : -1);
    add(a, b, c, out, 0.8), add(a, c, f, out, 0.8);
  }
  return true;
}
/** A flat piece cut from sheet: an outline (and holes in it), `d` thick, its middle at `z` on the axis it is thick along. */
export function cut(sink: Sink, sk: Skin, pts: [number, number][], d: number, o: { z?: number; holes?: [number, number][][]; m?: Matrix4 } = {}): void {
  if (sink.flat && !o.holes && ground(sink, sk, pts, d, (o.m ?? FLAT).clone().multiply(new Matrix4().makeTranslation(0, 0, o.z ?? 0)))) return;
  const shape = new Shape(pts.map(([x, y]) => new Vector2(x, y)));
  for (const h of o.holes ?? []) shape.holes.push(new Path(h.map(([x, y]) => new Vector2(x, y))));
  const m = (o.m ?? FLAT).clone().multiply(new Matrix4().makeTranslation(0, 0, (o.z ?? 0) - d / 2));
  addGeometry(sink, new ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 1 }), m, sk);
}

export const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (a0 + ((a1 - a0) * i) / n) * DEG;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as [number, number];
  });
export const circle = (cx: number, cy: number, r: number, n = 10) => arc(cx, cy, r, 0, 360 - 360 / n, n - 1);
export const ring = (y: number, r: number, n = 12) => Array.from({ length: n }, (_, i) => new Vector3(r * Math.cos((i / n) * TAU), y, r * Math.sin((i / n) * TAU)));
