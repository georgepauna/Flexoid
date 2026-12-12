import { getPart, SlotId, Theme } from './types';

const A: Theme = 'ancient';
const H: Theme = 'historic';
const M: Theme = 'modern';
const S: Theme = 'scifi';
const W: Theme = 'wasteland';

/** Where the core catalogue belongs. Hair, beards, underwear and mends go anywhere and are left out. */
const CORE: Partial<Record<SlotId, Record<string, Theme[]>>> = {
  hat: { cap: [M, W], beanie: [M, W], beret: [M], tophat: [H, M], cowboy: [H, M, W], wizard: [H], straw: [H, M, W], crown: [H], knight: [H], viking: [H], headband: [M, W], party: [M], catears: [M], goggles: [H, W, S] },
  glasses: { round: [H, M], square: [M], aviator: [M, W], shades: [M, S], visor: [M, S], monocle: [H], goggles: [H, W, S], eyepatch: [H, W] },
  top: { tee: [M, W], longsleeve: [M, W, S], tank: [M, W], crop: [M], hoodie: [M], jacket: [M, W], vest: [H, M, W], coat: [H, M, W], plate: [H], robe: [H], tunic: [H], dress: [H, M] },
  bottom: { shorts: [M, W], jeans: [M, W], cargo: [M, W, S], skirt: [M], longskirt: [H, M], plate: [H] },
  boots: { sneakers: [M], ankle: [H, M], tall: [H, M, W], combat: [M, W, S], cowboy: [H, M, W], sandals: [H, M], plate: [H], fur: [H], elf: [H] },
  gloves: { short: [H, M], long: [H, M], gauntlets: [H], fingerless: [M, W], mittens: [H, M], boxing: [M], bracers: [H, W] },
  cape: { classic: [H], capelet: [H], tattered: [H, W], royal: [H], hooded: [H, W], woolcloak: [H, W] },
  neck: { scarf: [H, M, W], tie: [M], bowtie: [M], necklace: [H, M], bandana: [H, M, W], choker: [M] },
  back: { backpack: [M, W], quiver: [H], wings: [H], sword: [H, W], shield: [H] },
  belt: { utility: [M, W, S], gunbelt: [H, M, W], wrap: [H, W], heavy: [H, W] },
  harness: { bandolier: [M, W], straps: [W], guard: [H, W] },
  arms: { wraps: [H, W], bracer: [H, W], spiked: [W], pads: [M, W], rig: [W] },
  legs: { kneepads: [M, W], shinguards: [W], thighrig: [M, W, S], wraps: [H, W], scavenger: [W] },
};

for (const [slot, ids] of Object.entries(CORE) as [SlotId, Record<string, Theme[]>][]) {
  for (const [id, themes] of Object.entries(ids)) {
    const def = getPart(slot, id);
    if (def && !def.themes) def.themes = themes;
  }
}

/**
 * Everyday things that turn up in more worlds than the batch they were made with: these are added to what a part
 * already has. `historic` reaches as far as the age of steam: bib overalls, braces, work boots, leather work gloves
 * and a smith's or driver's goggles are at home there; what has a zip or a reflective band is not. `ancient` takes
 * from the historic wardrobe what was already old then: cloaks, sandals, wraps, a sword on a baldric, a shepherd's crook.
 */
const ALSO: Partial<Record<SlotId, Record<string, Theme[]>>> = {
  hat: { bandana: [H, W], hardhat: [S, W], bucket: [W], ushanka: [W], beanie: [S], straw: [A], crown: [A], circlet: [A], kerchief: [A], turban: [A] },
  glasses: { safety: [S, W] },
  top: { tee: [S], tank: [S], shirt: [S], labcoat: [S], flannel: [W], hoodie: [W], parka: [W, S], tunic: [A], robe: [A] },
  bottom: { slacks: [S], overalls: [H, W], loincloth: [A], longskirt: [A] },
  boots: { workboots: [H, S, W], wellies: [W], sneakers: [S], sandals: [A], wrapped: [A] },
  gloves: { work: [H, S, W], latex: [S], bracers: [A] },
  neck: { lanyard: [S], gaiter: [S, W], scarf: [A], necklace: [A], amulet: [A], chain: [A], torc: [A] },
  back: { backpack: [S], duffel: [S, W], messenger: [S, W], quiver: [A], sword: [A], shield: [A], bedroll: [A], bow: [A], staff: [A], lute: [A] },
  belt: { toolbelt: [S, W], wrap: [A], heavy: [A], sash: [A], swordbelt: [A] },
  cape: { shawl: [M, W, A], classic: [A], capelet: [A], tattered: [A], hooded: [A], woolcloak: [A] },
  harness: { suspenders: [H, W], guard: [A], baldric: [A], apron: [A], waistapron: [A], smithapron: [A] },
  arms: { watch: [S, W], armband: [M, W], wraps: [A], bracer: [A], vambraces: [A] },
  shoulders: { rank: [M], pauldrons: [A], mantle: [A] },
  legs: { kneepads: [S], wraps: [A], greaves: [A] },
  mask: { surgical: [S], respirator: [S, W], gasmask: [W], veil: [A] },
  hip: { tools: [S, W], wrench: [S, W], flashlight: [S, W], radio: [S, W], canteen: [W], keys: [S, W], fannypack: [W], pouches: [W], lantern: [W, A], scabbard: [A], dagger: [A], horn: [A] },
  wear: { patched: [A], stitched: [A], battered: [A] },
  falseleg: { pegleg: [A] },
  falsehand: { hook: [A], woodhand: [A] },
  aid: { stick: [A], crook: [A], crutch: [A] },
};

for (const [slot, ids] of Object.entries(ALSO) as [SlotId, Record<string, Theme[]>][]) {
  for (const [id, more] of Object.entries(ids)) {
    const def = getPart(slot, id);
    if (def?.themes) def.themes = [...def.themes, ...more.filter((t) => !def.themes!.includes(t))];
  }
}

