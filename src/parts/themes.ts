import { getPart, SlotId, Theme } from './types';

const H: Theme = 'historic';
const M: Theme = 'modern';
const S: Theme = 'scifi';
const W: Theme = 'wasteland';

/** Where the core catalogue belongs. Hair, beards, underwear and mends go anywhere and are left out. */
const CORE: Partial<Record<SlotId, Record<string, Theme[]>>> = {
  hat: { cap: [M, W], beanie: [M, W], beret: [M], tophat: [H, M], cowboy: [H, M, W], wizard: [H], straw: [H, M], crown: [H], knight: [H], viking: [H], headband: [M, W], party: [M], catears: [M], goggles: [W, S] },
  glasses: { round: [H, M], square: [M], aviator: [M, W], shades: [M, S], visor: [M, S], monocle: [H], goggles: [W, S], eyepatch: [H, W] },
  top: { tee: [M, W], longsleeve: [M, W, S], tank: [M, W], crop: [M], hoodie: [M], jacket: [M, W], vest: [H, M, W], coat: [H, M, W], plate: [H], robe: [H], tunic: [H], dress: [H, M] },
  bottom: { shorts: [M, W], jeans: [M, W], cargo: [M, W, S], skirt: [M], longskirt: [H, M], plate: [H] },
  boots: { sneakers: [M], ankle: [H, M], tall: [H, M, W], combat: [M, W, S], cowboy: [H, M, W], sandals: [H, M], plate: [H], fur: [H], elf: [H] },
  gloves: { short: [H, M], long: [H, M], gauntlets: [H], fingerless: [M, W], mittens: [H, M], boxing: [M], bracers: [H, W] },
  cape: { classic: [H], capelet: [H], tattered: [H, W], royal: [H], hooded: [H, W] },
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
