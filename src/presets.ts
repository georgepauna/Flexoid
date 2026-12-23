import { FlexoidConfig } from './config';
import { Theme } from './parts/types';
import { Among, asked, belongs, themesOf, WORLD_IDS, WorldId, WORLDS } from './parts/worlds';
import { HISTORIC_PRESETS } from './parts/historic';
import { MEDIEVAL_PRESETS } from './parts/medieval';
import { NATIONS_PRESETS } from './parts/nations';
import { EMPIRE_PRESETS } from './parts/empire';
import { ANCIENT_PRESETS } from './parts/ancient';
import { IRONAGE_PRESETS } from './parts/ironage';
import { WAYFARER_PRESETS } from './parts/wayfarer';
import { NORSE_PRESETS } from './parts/norse';
import { ANTIQUITY_PRESETS } from './parts/antiquity';
import { ESTATES_PRESETS } from './parts/estates';
import { FIRSTCITIES_PRESETS } from './parts/firstcities';
import { HOMELAND_PRESETS } from './parts/homelands';
import { SALON_PRESETS } from './parts/salon';
import { CALLINGS_PRESETS } from './parts/callings';
import { FIXTURE_PRESETS } from './parts/fixtures';
import { PAGEANT_PRESETS } from './parts/pageant';
import { BEYOND_PRESETS } from './parts/beyond';
import { HEYDAY_PRESETS } from './parts/heyday';
import { KINDRED_PRESETS } from './parts/kindred';
import { HUNTER_PRESETS } from './parts/hunters';
import { NILE_PRESETS } from './parts/nile';
import { SOUTHSEAS_PRESETS } from './parts/southseas';
import { AFRICA_PRESETS } from './parts/africa';
import { SOUTHASIA_PRESETS } from './parts/southasia';
import { STEPPE_PRESETS } from './parts/steppe';
import { AMERICAS_PRESETS } from './parts/americas';
import { CARAVAN_PRESETS } from './parts/caravan';
import { PREHISTORIC_PRESETS } from './parts/prehistoric';
import { MODERN_PRESETS } from './parts/modern';
import { SCIFI_PRESETS } from './parts/scifi';
import { FUTURE_PRESETS } from './parts/future';
import { OTHERFOLK_PRESETS } from './parts/otherfolk';
import { EVERYDAY_PRESETS } from './parts/everyday';

/** Ready-made characters. Use them as-is or as starting points. */
export const PRESETS: Record<string, FlexoidConfig> = {
  // ---- wasteland regulars: layered, mismatched, strapped together ----
  Outlaw: {
    features: 'lean',
    condition: 'worn',
    body: { height: 1.86, shoulders: 1.08, chest: 1.05, waist: 0.96, arms: 1.12, jaw: 1.06, legLength: 1.03 },
    colors: { skin: '#c98f68', hair: '#2a1d16', eyes: '#6f8a94' },
    face: { stubble: 'heavy', brows: 'thick', eyes: 'narrow', mouth: 'neutral', lines: 'heavy' },
    parts: {
      hair: 'quiff',
      beard: 'chops',
      glasses: { id: 'goggles', colors: { lens: '#c9772a', strap: '#3b2b1f' } },
      top: { id: 'vest', colors: { main: '#5a3a24', shirt: '#b9ad92' } },
      bottom: { id: 'cargo', colors: { main: '#59603f', pocket: '#4d5437' } },
      boots: { id: 'combat', colors: { main: '#2b2420', cap: '#57483a' } },
      gloves: { id: 'fingerless', colors: { main: '#2b2420' } },
      neck: { id: 'bandana', colors: { main: '#a3271f' } },
      belt: 'gunbelt',
      harness: 'bandolier',
      arms: 'bracer',
      legs: { id: 'kneepads', colors: { cap: '#b06a2c' } },
      wear: 'stitched',
    },
  },
  Scrapper: {
    features: 'fine',
    condition: 'ragged',
    body: { height: 1.7, bust: 0.42, waist: 0.86, hips: 1.06, shoulders: 0.9, arms: 1.04, legs: 1.08, legLength: 1.04, jaw: 0.82, eyeSize: 1.12, noseSize: 0.78 },
    colors: { skin: '#e6b594', hair: '#b3262a', eyes: '#3f8a8a', mouth: '#a8424a' },
    face: { lashes: 'full', brows: 'thin', eyes: 'tall', mouth: 'smile', lines: 'light' },
    parts: {
      hair: 'pigtails',
      hat: { id: 'goggles', colors: { lens: '#4d9a8c' } },
      top: { id: 'crop', colors: { main: '#d98a2b', trim: '#2f3440' } },
      bottom: { id: 'cargo', colors: { main: '#3d5a5e', pocket: '#34494d' } },
      boots: { id: 'combat', colors: { main: '#3a2c24', cap: '#8a8d93' } },
      gloves: { id: 'short', colors: { main: '#6b4a2e' } },
      neck: 'choker',
      belt: { id: 'utility', colors: { pouch: '#7a6a45' } },
      harness: { id: 'straps', colors: { pouch: '#b06a2c' } },
      arms: { id: 'rig', colors: { main: '#9aa0a6' } },
      legs: 'scavenger',
      wear: 'patched',
    },
  },
  Bruiser: {
    features: 'heavy',
    condition: 'worn',
    body: { height: 1.98, shoulders: 1.3, chest: 1.3, waist: 1.14, belly: 0.12, arms: 1.5, legs: 1.24, jaw: 1.22, hands: 1.15, headSize: 0.97, noseSize: 1.25 },
    colors: { skin: '#b9825c', hair: '#c9c2b0', eyes: '#7a8a5a' },
    face: { brows: 'angry', eyes: 'narrow', mouth: 'frown', stubble: 'heavy', lines: 'heavy' },
    parts: {
      hair: 'mohawk',
      beard: 'goatee',
      top: { id: 'tank', colors: { main: '#c9c2ac', trim: '#8f2a22' } },
      bottom: { id: 'cargo', colors: { main: '#4a4038', pocket: '#3f3630' } },
      boots: { id: 'combat', colors: { main: '#211c1a', cap: '#8a8d93' } },
      gloves: { id: 'fingerless', colors: { main: '#211c1a' } },
      belt: 'heavy',
      harness: { id: 'guard', colors: { main: '#8a4a26' } },
      arms: 'spiked',
      legs: { id: 'shinguards', colors: { main: '#8a4a26', cap: '#8a4a26' } },
    },
  },
  Gunslinger: {
    features: 'heart',
    body: { height: 1.76, bust: 0.38, waist: 0.84, hips: 1.04, shoulders: 0.9, legLength: 1.07, jaw: 0.84, eyeSize: 1.08, noseSize: 0.8 },
    colors: { skin: '#a8714c', hair: '#1a1412', eyes: '#b5873a', mouth: '#8c3038' },
    face: { lashes: 'full', brows: 'thin', eyes: 'narrow', mouth: 'neutral', lines: 'light' },
    parts: {
      hair: 'long',
      hat: { id: 'cowboy', colors: { main: '#3a2c24', band: '#a3271f' } },
      top: { id: 'coat', colors: { main: '#7a3a2a', shirt: '#d8cdb4', trim: '#2b2420' } },
      bottom: { id: 'jeans', colors: { main: '#2e3a4a' } },
      boots: { id: 'cowboy', colors: { main: '#4a2e1c' } },
      gloves: { id: 'short', colors: { main: '#2b2420' } },
      neck: { id: 'scarf', colors: { main: '#c9a34a' } },
      belt: { id: 'gunbelt', colors: { main: '#2b2420', holster: '#1d1816' } },
      legs: 'thighrig',
    },
  },
  Mechanic: {
    features: 'broad',
    condition: 'worn',
    body: { height: 1.78, shoulders: 1.04, waist: 1.06, belly: 0.1, arms: 1.15 },
    colors: { skin: '#7a4f33', hair: '#16110e', eyes: '#4a3222' },
    face: { brows: 'thick', mouth: 'smile', stubble: 'light', lines: 'light' },
    parts: {
      hair: 'afro',
      beard: 'moustache',
      glasses: { id: 'goggles', colors: { lens: '#4d7a8c' } },
      top: { id: 'tee', colors: { main: '#c9772a', trim: '#2f3440' } },
      bottom: { id: 'cargo', colors: { main: '#3d4a5e', pocket: '#34404f' } },
      boots: { id: 'ankle', colors: { main: '#3a2c24' } },
      gloves: { id: 'short', colors: { main: '#b9ad92' } },
      back: { id: 'backpack', colors: { main: '#59603f' } },
      wear: 'battered',
      belt: 'utility',
      arms: { id: 'pads', colors: { cap: '#c9c2ac' } },
      legs: { id: 'kneepads', colors: { cap: '#c9c2ac' } },
    },
  },
  Nomad: {
    features: 'long',
    condition: 'ragged',
    body: { height: 1.74, shoulders: 0.96, waist: 0.92, legLength: 1.04, jaw: 0.94 },
    colors: { skin: '#8f5c3c', hair: '#16110e', eyes: '#7d9c8a' },
    face: { eyes: 'narrow', mouth: 'neutral', lines: 'heavy' },
    parts: {
      hair: 'short',
      glasses: { id: 'goggles', colors: { lens: '#3d5a5e', main: '#b08d57' } },
      top: { id: 'longsleeve', colors: { main: '#b9a987' } },
      bottom: { id: 'jeans', colors: { main: '#5a4a38' } },
      boots: { id: 'tall', colors: { main: '#4a3524' } },
      gloves: { id: 'fingerless', colors: { main: '#4a3524' } },
      cape: { id: 'hooded', colors: { main: '#8a6a3c' } },
      neck: { id: 'scarf', colors: { main: '#7a2a22' } },
      belt: { id: 'wrap', colors: { cloth: '#3d5a5e' } },
      harness: 'bandolier',
      arms: 'wraps',
      legs: 'wraps',
      wear: 'stitched',
    },
  },
  // ---- everyday and fantasy ----
  Street: {
    condition: 'worn',
    colors: { skin: '#96603f', hair: '#16110e', eyes: '#4a3222' },
    face: { stubble: 'light' },
    parts: {
      hair: 'buzz',
      hat: { id: 'cap', colors: { main: '#2c3440' } },
      glasses: 'shades',
      top: { id: 'hoodie', colors: { main: '#8d9096', pocket: '#84878d' } },
      bottom: { id: 'jeans', colors: { main: '#3b5578' } },
      boots: { id: 'sneakers', colors: { main: '#e9e6df', accent: '#b3402e' } },
      back: 'backpack',
      legs: 'thighrig',
      wear: 'patched',
    },
  },
  Biker: {
    features: 'square',
    condition: 'worn',
    body: { height: 1.84, shoulders: 1.12, chest: 1.12, arms: 1.15, jaw: 1.1 },
    colors: { skin: '#d7a27e', hair: '#3a2618', eyes: '#5d6f78' },
    face: { stubble: 'heavy', brows: 'thick', mouth: 'neutral', lines: 'heavy' },
    parts: {
      hair: 'short',
      glasses: 'aviator',
      top: { id: 'jacket', colors: { main: '#26211e', panel: '#3a3431', shirt: '#b9b4a8' } },
      bottom: { id: 'jeans', colors: { main: '#2e3a4d' } },
      boots: { id: 'combat', colors: { main: '#221d1a' } },
      gloves: { id: 'fingerless', colors: { main: '#221d1a' } },
      neck: { id: 'bandana', colors: { main: '#7a2420' } },
      belt: 'heavy',
      arms: 'spiked',
      legs: 'kneepads',
    },
  },
  Detective: {
    features: 'long',
    body: { height: 1.8, waist: 1.08, belly: 0.15 },
    colors: { skin: '#e2b08e', hair: '#4a3222', eyes: '#56708c' },
    face: { stubble: 'light', eyes: 'sleepy', mouth: 'neutral', lines: 'heavy' },
    parts: {
      hair: 'quiff',
      top: { id: 'coat', colors: { main: '#6e5e48', shirt: '#dcd8cc' } },
      bottom: { id: 'cargo', colors: { main: '#3a3a3c', pocket: '#3a3a3c' } },
      boots: { id: 'ankle', colors: { main: '#3a2416' } },
      neck: { id: 'tie', colors: { main: '#5b2026' } },
    },
  },
  Athlete: {
    features: 'heart',
    body: { height: 1.72, bust: 0.45, waist: 0.9, shoulders: 0.92, legs: 1.06, jaw: 0.86, eyeSize: 1.1, noseSize: 0.85 },
    colors: { skin: '#b97d56', hair: '#16110e', eyes: '#4a3222', mouth: '#a04a4c' },
    face: { lashes: 'full', mouth: 'neutral', eyes: 'tall', lines: 'none' },
    parts: {
      hair: 'ponytail',
      hat: { id: 'headband', colors: { main: '#c9c5bb' } },
      top: { id: 'tank', colors: { main: '#27727a' } },
      bottom: { id: 'shorts', colors: { main: '#22252e' } },
      boots: { id: 'sneakers', colors: { main: '#d8d5cf', accent: '#27727a' } },
    },
  },
  Hiker: {
    features: 'round',
    condition: 'worn',
    body: { height: 1.68, bust: 0.35, waist: 0.92, shoulders: 0.9, jaw: 0.84, eyeSize: 1.12, noseSize: 0.8 },
    colors: { skin: '#f0cdb2', hair: '#b0733a', eyes: '#4d7a4a', mouth: '#a84e52' },
    face: { lashes: 'full', mouth: 'smile', eyes: 'tall', lines: 'none' },
    parts: {
      hair: 'bob',
      hat: { id: 'beanie', colors: { main: '#7d3b2c' } },
      top: { id: 'longsleeve', colors: { main: '#b9a987' } },
      bottom: { id: 'cargo', colors: { main: '#55604a', pocket: '#55604a' } },
      boots: { id: 'combat', colors: { main: '#5a3f2b' } },
      neck: { id: 'scarf', colors: { main: '#39566e' } },
      back: { id: 'backpack', colors: { main: '#7a4a2c' } },
      belt: 'utility',
      legs: 'kneepads',
    },
  },
  Boxer: {
    features: 'broad',
    body: { height: 1.83, shoulders: 1.22, chest: 1.22, arms: 1.35, legs: 1.12, jaw: 1.12 },
    colors: { skin: '#70442b', hair: '#16110e', eyes: '#3a2618' },
    face: { brows: 'angry', mouth: 'neutral', stubble: 'light', lines: 'heavy' },
    parts: {
      hair: 'buzz',
      bottom: { id: 'shorts', colors: { main: '#8f1f1f' } },
      boots: { id: 'sneakers', colors: { main: '#1c1c1e', accent: '#8f1f1f' } },
      gloves: { id: 'boxing', colors: { main: '#8f1f1f' } },
    },
  },
  Cowboy: {
    features: 'lean',
    condition: 'worn',
    body: { height: 1.84, legLength: 1.05 },
    colors: { skin: '#d39c75', hair: '#7a4a26', eyes: '#56708c' },
    face: { stubble: 'light', mouth: 'neutral', lines: 'heavy' },
    parts: {
      hair: 'short',
      beard: 'moustache',
      hat: { id: 'cowboy', colors: { main: '#6d5338' } },
      top: { id: 'vest', colors: { main: '#4a3221', shirt: '#cfc7b4' } },
      bottom: { id: 'jeans', colors: { main: '#3f5878' } },
      boots: { id: 'cowboy', colors: { main: '#6b4426' } },
      neck: { id: 'bandana', colors: { main: '#8c2a22' } },
      belt: 'gunbelt',
    },
  },
  Adventurer: {
    condition: 'worn',
    colors: { skin: '#e2ac84', hair: '#6b3f22', eyes: '#4d7a4a' },
    face: { mouth: 'smile' },
    parts: {
      hair: 'short',
      top: { id: 'tunic', colors: { main: '#4b6644' } },
      bottom: { id: 'cargo', colors: { main: '#6e6048', pocket: '#6e6048' } },
      boots: { id: 'tall', colors: { main: '#4d3220' } },
      gloves: 'bracers',
      cape: { id: 'capelet', colors: { main: '#6b2a28' } },
      back: 'backpack',
    },
  },
  Wizard: {
    features: 'hawk',
    body: { height: 1.72, waist: 1.08, noseSize: 1.5, shoulders: 0.92 },
    colors: { skin: '#e9c1a4', hair: '#d9d6cf', eyes: '#5b6fb0' },
    face: { brows: 'thick', eyes: 'sleepy', mouth: 'neutral', lines: 'heavy' },
    parts: {
      hair: 'long',
      beard: 'long',
      hat: { id: 'wizard', colors: { main: '#2f3566' } },
      glasses: 'round',
      top: { id: 'robe', colors: { main: '#2f3566' } },
      bottom: 'briefs',
      boots: 'elf',
      cape: { id: 'classic', colors: { main: '#22264d' } },
    },
  },
  Knight: {
    features: 'square',
    body: { height: 1.88, shoulders: 1.18, chest: 1.18, arms: 1.22, legs: 1.12 },
    colors: { skin: '#d39c75', hair: '#3a2618', eyes: '#3d6b8c' },
    face: { brows: 'angry', mouth: 'neutral', stubble: 'light', lines: 'heavy' },
    parts: {
      hair: 'short',
      hat: 'knight',
      top: 'plate',
      bottom: 'plate',
      boots: 'plate',
      gloves: 'gauntlets',
      cape: { id: 'classic', colors: { main: '#7d2023' } },
      back: 'shield',
    },
  },
  Royal: {
    features: 'fine',
    body: { height: 1.7, bust: 0.6, waist: 0.86, hips: 1.08, shoulders: 0.88, jaw: 0.84, eyeSize: 1.1, noseSize: 0.85 },
    colors: { skin: '#f0cdb2', hair: '#b0733a', eyes: '#3f8a6a', mouth: '#b0404a' },
    face: { lashes: 'full', mouth: 'smile', eyes: 'tall', lines: 'none' },
    parts: {
      hair: 'bun',
      hat: 'crown',
      top: { id: 'dress', colors: { main: '#55357a' } },
      bottom: 'briefs',
      boots: { id: 'heels', colors: { main: '#55357a', strap: '#d8b04a' } },
      gloves: 'long',
      cape: 'royal',
      neck: 'necklace',
    },
  },
  Viking: {
    features: 'heavy',
    condition: 'worn',
    body: { height: 1.92, shoulders: 1.25, chest: 1.2, waist: 1.2, belly: 0.3, arms: 1.4, legs: 1.22, jaw: 1.15 },
    colors: { skin: '#e3b08e', hair: '#a8482c', eyes: '#4a78a8' },
    face: { brows: 'thick', mouth: 'neutral', lines: 'heavy' },
    parts: {
      hair: 'long',
      beard: 'full',
      hat: 'viking',
      top: { id: 'vest', colors: { main: '#5b4029', shirt: '#b8ae98' } },
      bottom: { id: 'cargo', colors: { main: '#44483f', pocket: '#44483f' } },
      boots: 'fur',
      gloves: 'bracers',
      back: 'shield',
      belt: 'heavy',
      legs: 'wraps',
    },
  },
  Ranger: {
    features: 'lean',
    condition: 'worn',
    body: { height: 1.8, shoulders: 0.94, waist: 0.9, earPoint: 1, earSize: 1.15, jaw: 0.86, legLength: 1.06 },
    colors: { skin: '#efd3ba', hair: '#e2cf9a', eyes: '#3f8a6a' },
    face: { mouth: 'neutral', lines: 'none' },
    parts: {
      hair: 'long',
      top: { id: 'tunic', colors: { main: '#34503a' } },
      bottom: { id: 'jeans', colors: { main: '#4d3d2e' } },
      boots: { id: 'tall', colors: { main: '#3d2a1c' } },
      gloves: 'fingerless',
      cape: { id: 'hooded', colors: { main: '#3a4431' } },
      back: 'quiver',
      legs: 'thighrig',
    },
  },
  Orc: {
    features: 'broad',
    condition: 'torn',
    body: { height: 2.05, shoulders: 1.35, chest: 1.3, waist: 1.25, arms: 1.55, legs: 1.3, jaw: 1.25, headSize: 0.95, earPoint: 0.7, noseSize: 1.6, hands: 1.25 },
    colors: { skin: '#7d9c5f', hair: '#16110e', eyes: '#9c3a2a', mouth: '#5b3a35' },
    face: { brows: 'angry', mouth: 'frown', eyes: 'sleepy', lines: 'heavy' },
    parts: {
      hair: 'mohawk',
      top: null,
      bottom: { id: 'cargo', colors: { main: '#43362a', pocket: '#43362a' } },
      boots: 'combat',
      gloves: 'bracers',
      back: 'sword',
      belt: 'heavy',
      harness: { id: 'guard', colors: { main: '#5a5650' } },
      legs: { id: 'shinguards', colors: { main: '#5a5650', cap: '#5a5650' } },
    },
  },
  // walks the old road machines for plate, and wears the best of it
  Scavenger: {
    features: 'square',
    build: 'athletic',
    colors: { skin: '#a8714a', hair: '#1c1512', eyes: '#3a2618' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', stubble: 'light' },
    condition: 'worn',
    parts: { hair: 'buzz', hat: 'goggles', top: 'scrapcuirass', bottom: 'cargo', boots: 'combat', gloves: 'fingerless', neck: { id: 'bandana', colors: { main: '#6a5a3a' } }, belt: 'heavy' },
  },
  // goes into the hot zone for what was left there, in a suit that was yellow once and is mostly tape now
  Liquidator: {
    features: 'long',
    build: 'slight',
    colors: { skin: '#d9b08c', hair: '#4a4038', eyes: '#5a6a5a' },
    face: { brows: 'thin', mouth: 'neutral', stubble: 'heavy', lines: 'light' },
    condition: 'ragged',
    parts: { hair: 'buzz', mask: 'gasmask', top: { id: 'hazmat', colors: { main: '#b8a23a', tape: '#6a6d72' } }, bottom: { id: 'hazmat', colors: { main: '#b8a23a', tape: '#6a6d72' } }, boots: { id: 'wellies', colors: { main: '#2a2c30' } }, gloves: 'work', belt: 'heavy', back: 'backpack' },
  },
  ...MODERN_PRESETS,
  ...HISTORIC_PRESETS,
  ...MEDIEVAL_PRESETS,
  ...NORSE_PRESETS,
  ...HUNTER_PRESETS,
  ...ANTIQUITY_PRESETS,
  ...ESTATES_PRESETS,
  ...HOMELAND_PRESETS,
  ...SALON_PRESETS,
  ...CALLINGS_PRESETS,
  ...FIXTURE_PRESETS,
  ...PAGEANT_PRESETS,
  ...BEYOND_PRESETS,
  ...HEYDAY_PRESETS,
  ...KINDRED_PRESETS,
  ...FIRSTCITIES_PRESETS,
  ...NILE_PRESETS,
  ...SOUTHSEAS_PRESETS,
  ...AFRICA_PRESETS,
  ...SOUTHASIA_PRESETS,
  ...STEPPE_PRESETS,
  ...AMERICAS_PRESETS,
  ...CARAVAN_PRESETS,
  ...NATIONS_PRESETS,
  ...EMPIRE_PRESETS,
  ...WAYFARER_PRESETS,
  ...ANCIENT_PRESETS,
  ...IRONAGE_PRESETS,
  ...PREHISTORIC_PRESETS,
  ...SCIFI_PRESETS,
  ...FUTURE_PRESETS,
  ...OTHERFOLK_PRESETS,
  ...Object.fromEntries(Object.entries(EVERYDAY_PRESETS).map(([name, p]) => [name, p.config])),
};

export const PRESET_NAMES = Object.keys(PRESETS);

/** The worlds of the presets that are not of the first world of their theme (the stone age, classical antiquity, medieval Europe, the present day, sci-fi, the wasteland). A new preset of the Nile, of iron-age Europe or of anything `historic` but medieval Europe gets its name here. */
const AT: Partial<Record<WorldId, string>> = {
  nile: 'Scribe Dancer Weaver Pharaoh Rivermonarch Chariotrunner Embalmer Sunsinger Reedcutter Beerbrewer Tombrobber Bargepilot Templechild',
  firstcities: 'Cornerking Wallbreaker Moonpriest Bullharper Tabletscribe Brickcarrier Donkeydriver Sealthief Satrapsrider',
  ironage: 'Northman Chieftain ClanMother Shieldman Seer Bard Crofter Spinner Cattlethief Salttrader Forestspear',
  norse: 'Viking Reaver Huscarl Jarl Stemsman Seeress Wolfshead Skald Netmender Keykeeper Exile Furtrader',
  fantasy: 'Wizard Orc Witch Adventurer Ranger Tuskdoorman Hornedseer Nativityangel',
  caravan: 'Caravaneer Wayfinder Coffeeseller Porter Spicer Saltguard Gatecaptain Sanddancer Storyteller Roadmaster Rugseller Wellwoman Muleteer',
  steppe: 'Herder Lancer Hundredcaptain Eaglehunter Horsefiddler Tentmistress Winterfarmer Gatewarden Passrider',
  eastasia: 'Samurai Ronin Shinobi Teamaster Scholar Official Tailor Planter Mountainporter Clogwalker Hatscholar Belllady Teaporter',
  southasia: 'Cowherd Dyer Clothseller Princeling Fortguard Templedancer Wanderingteacher',
  southseas: 'Boatman Reefchief Clubbearer Shipmistress Starpilot Netfisher Barkbeater Wreckpicker Drumdancer',
  africa: 'Marketwoman Marketqueen Elder Quiltrider Lionhunter Harpkeeper Veiledking Cattleherd Indigodyer Nightpoacher Masquedancer Tailkilt',
  americas: 'Plainsrider Councillor Lookout Rounddancer Relayrunner Loomwoman Maizegrower Canoeman Marketweaver Knottedlord Cottonguard Icereader Jaguarwarrior Eaglewarrior',
  renaissance: 'Duelist PlagueDoctor Pikeman Cavalier Courtier Dragoon Doublepay Hoopmistress Plainpreacher Horseguard',
  sail: 'Corsair Commodore Fusilier Magistrate Debutante Governess Reveller Dairymaid Miller Farmer Haymaker Hillpiper Silkcountess Grenadier Hussar Nightcoachman',
  frontier: 'Sheriff Gambler Homesteader Bluecoat Vaquero Plainsdrover Saloonsinger',
  gaslight: 'Belle Housemaid Banker Pitman Innkeeper Wayfarer Smockfisher Promenader Nightbeat',
  gothic: 'Mummy Vampire',
  interwar: 'Colonel Gendarme Correspondent Skipper Deckhand Flapper Wardsister Fairwayman Trainguard Jiveking',
  modern: 'Surveyor Trawlerman',
  wasteland: 'Bonecollector',
};
const FIRST: Record<Theme, WorldId> = { prehistoric: 'stoneage', ancient: 'classical', historic: 'medieval', modern: 'modern', scifi: 'scifi', wasteland: 'wasteland' };
const BY_THEME: [Theme, string[]][] = [
  ['wasteland', ['Outlaw', 'Scrapper', 'Bruiser', 'Gunslinger', 'Mechanic', 'Nomad', 'Scavenger', 'Liquidator', 'Rainchild']],
  ['modern', ['Street', 'Biker', 'Detective', 'Athlete', 'Hiker', 'Boxer', 'Cowboy', ...Object.keys(MODERN_PRESETS), ...Object.keys(CALLINGS_PRESETS), ...Object.keys(FIXTURE_PRESETS), ...Object.keys(PAGEANT_PRESETS), ...Object.keys(HEYDAY_PRESETS)]],
  ['historic', ['Jaguarwarrior', 'Eaglewarrior', 'Yardmaid', 'Teaporter', 'Adventurer', 'Wizard', 'Knight', 'Royal', 'Viking', 'Ranger', 'Orc', ...Object.keys(OTHERFOLK_PRESETS), ...Object.keys(HISTORIC_PRESETS), ...Object.keys(MEDIEVAL_PRESETS), ...Object.keys(ESTATES_PRESETS), ...Object.keys(HOMELAND_PRESETS), ...Object.keys(SALON_PRESETS), ...Object.keys(NORSE_PRESETS), ...Object.keys(SOUTHSEAS_PRESETS), ...Object.keys(AFRICA_PRESETS), ...Object.keys(SOUTHASIA_PRESETS), ...Object.keys(STEPPE_PRESETS), ...Object.keys(AMERICAS_PRESETS), ...Object.keys(CARAVAN_PRESETS), ...Object.keys(NATIONS_PRESETS), ...Object.keys(EMPIRE_PRESETS), ...Object.keys(WAYFARER_PRESETS)]],
  ['scifi', [...Object.keys(SCIFI_PRESETS), ...Object.keys(FUTURE_PRESETS), ...Object.keys(BEYOND_PRESETS), 'Eightcounter', 'Toewalker']],
  ['ancient', [...Object.keys(ANCIENT_PRESETS), ...Object.keys(ANTIQUITY_PRESETS), ...Object.keys(IRONAGE_PRESETS), ...Object.keys(FIRSTCITIES_PRESETS), ...Object.keys(NILE_PRESETS), 'Templechild']],
  ['prehistoric', [...Object.keys(PREHISTORIC_PRESETS), ...Object.keys(HUNTER_PRESETS)]],
];
for (const [theme, names] of BY_THEME) names.push(...Object.keys(EVERYDAY_PRESETS).filter((n) => EVERYDAY_PRESETS[n].theme === theme && !names.includes(n)));
const worldOf = (name: string, theme: Theme): WorldId => (Object.keys(AT) as WorldId[]).find((w) => AT[w]!.split(' ').includes(name)) ?? FIRST[theme];

/**
 * The presets by the world they are most at home in, oldest world first, for menus. `theme` is the theme the world's
 * eras come to, as it was when the presets were listed by theme. `everyday` are the ordinary people among the names.
 */
export const PRESET_GROUPS: { world: WorldId; theme: Theme; label: string; names: string[]; everyday: string[] }[] = WORLD_IDS.map((world) => {
  const names = BY_THEME.flatMap(([theme, all]) => all.filter((n) => worldOf(n, theme) === world));
  return { world, theme: themesOf(WORLDS[world].eras)![0], label: WORLDS[world].label, names, everyday: names.filter((n) => n in EVERYDAY_PRESETS) };
}).filter((g) => g.names.length);

/**
 * The groups of presets that belong among what is asked: those of a theme, as ever; of a world by name; or, for an era
 * or a culture, of every world that has it.
 */
export function presetGroupsIn(among: Among): typeof PRESET_GROUPS {
  const a = asked(among);
  if (!a) return PRESET_GROUPS;
  if (typeof among === 'string') return PRESET_GROUPS.filter((g) => g.theme === among);
  if (among?.world && among.era == null && among.culture == null) return PRESET_GROUPS.filter((g) => g.world === among.world);
  return PRESET_GROUPS.filter((g) => belongs({ eras: [...WORLDS[g.world].eras], ...(WORLDS[g.world].cultures.length ? { cultures: [...WORLDS[g.world].cultures] } : {}) }, { ...a, genres: 'all' }));
}
