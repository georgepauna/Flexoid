#include "presets.h"

// What the part files bring along.
namespace fx::parts {
const Named<FlexoidConfig>& HISTORIC_PRESETS();
const Named<FlexoidConfig>& MEDIEVAL_PRESETS();
const Named<FlexoidConfig>& NATIONS_PRESETS();
const Named<FlexoidConfig>& EMPIRE_PRESETS();
const Named<FlexoidConfig>& ANCIENT_PRESETS();
const Named<FlexoidConfig>& IRONAGE_PRESETS();
const Named<FlexoidConfig>& WAYFARER_PRESETS();
const Named<FlexoidConfig>& NORSE_PRESETS();
const Named<FlexoidConfig>& ANTIQUITY_PRESETS();
const Named<FlexoidConfig>& ESTATES_PRESETS();
const Named<FlexoidConfig>& FIRSTCITIES_PRESETS();
const Named<FlexoidConfig>& HOMELAND_PRESETS();
const Named<FlexoidConfig>& SALON_PRESETS();
const Named<FlexoidConfig>& CALLINGS_PRESETS();
const Named<FlexoidConfig>& FIXTURE_PRESETS();
const Named<FlexoidConfig>& PAGEANT_PRESETS();
const Named<FlexoidConfig>& BEYOND_PRESETS();
const Named<FlexoidConfig>& HEYDAY_PRESETS();
const Named<FlexoidConfig>& KINDRED_PRESETS();
const Named<FlexoidConfig>& HUNTER_PRESETS();
const Named<FlexoidConfig>& NILE_PRESETS();
const Named<FlexoidConfig>& SOUTHSEAS_PRESETS();
const Named<FlexoidConfig>& AFRICA_PRESETS();
const Named<FlexoidConfig>& SOUTHASIA_PRESETS();
const Named<FlexoidConfig>& STEPPE_PRESETS();
const Named<FlexoidConfig>& AMERICAS_PRESETS();
const Named<FlexoidConfig>& CARAVAN_PRESETS();
const Named<FlexoidConfig>& PREHISTORIC_PRESETS();
const Named<FlexoidConfig>& MODERN_PRESETS();
const Named<FlexoidConfig>& SCIFI_PRESETS();
const Named<FlexoidConfig>& FUTURE_PRESETS();
const Named<FlexoidConfig>& OTHERFOLK_PRESETS();
const Named<EverydayPreset>& EVERYDAY_PRESETS();
}  // namespace fx::parts

namespace fx {

using namespace parts;

namespace {

/** The presets of a part file. */
using Shelf = const Named<FlexoidConfig>& (*)();

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

Named<FlexoidConfig> regulars() {
  return {
    // ---- wasteland regulars: layered, mismatched, strapped together ----
    {"Outlaw", {
      .features = "lean",
      .body = {{"height", 1.86}, {"shoulders", 1.08}, {"chest", 1.05}, {"waist", 0.96}, {"arms", 1.12}, {"jaw", 1.06}, {"legLength", 1.03}},
      .colors = {{"skin", "#c98f68"}, {"hair", "#2a1d16"}, {"eyes", "#6f8a94"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .stubble = "heavy", .lines = "heavy"},
      .parts = {
        {"hair", "quiff"},
        {"beard", "chops"},
        {"glasses", dyed("goggles", {{"lens", "#c9772a"}, {"strap", "#3b2b1f"}})},
        {"top", dyed("vest", {{"main", "#5a3a24"}, {"shirt", "#b9ad92"}})},
        {"bottom", dyed("cargo", {{"main", "#59603f"}, {"pocket", "#4d5437"}})},
        {"boots", dyed("combat", {{"main", "#2b2420"}, {"cap", "#57483a"}})},
        {"gloves", dyed("fingerless", {{"main", "#2b2420"}})},
        {"neck", dyed("bandana", {{"main", "#a3271f"}})},
        {"belt", "gunbelt"},
        {"harness", "bandolier"},
        {"arms", "bracer"},
        {"legs", dyed("kneepads", {{"cap", "#b06a2c"}})},
        {"wear", "stitched"},
      },
      .condition = "worn",
    }},
    {"Scrapper", {
      .features = "fine",
      .body = {{"height", 1.7}, {"bust", 0.42}, {"waist", 0.86}, {"hips", 1.06}, {"shoulders", 0.9}, {"arms", 1.04}, {"legs", 1.08}, {"legLength", 1.04}, {"jaw", 0.82}, {"eyeSize", 1.12}, {"noseSize", 0.78}},
      .colors = {{"skin", "#e6b594"}, {"hair", "#b3262a"}, {"eyes", "#3f8a8a"}, {"mouth", "#a8424a"}},
      .face = {.mouth = "smile", .brows = "thin", .eyes = "tall", .lines = "light", .lashes = "full"},
      .parts = {
        {"hair", "pigtails"},
        {"hat", dyed("goggles", {{"lens", "#4d9a8c"}})},
        {"top", dyed("crop", {{"main", "#d98a2b"}, {"trim", "#2f3440"}})},
        {"bottom", dyed("cargo", {{"main", "#3d5a5e"}, {"pocket", "#34494d"}})},
        {"boots", dyed("combat", {{"main", "#3a2c24"}, {"cap", "#8a8d93"}})},
        {"gloves", dyed("short", {{"main", "#6b4a2e"}})},
        {"neck", "choker"},
        {"belt", dyed("utility", {{"pouch", "#7a6a45"}})},
        {"harness", dyed("straps", {{"pouch", "#b06a2c"}})},
        {"arms", dyed("rig", {{"main", "#9aa0a6"}})},
        {"legs", "scavenger"},
        {"wear", "patched"},
      },
      .condition = "ragged",
    }},
    {"Bruiser", {
      .features = "heavy",
      .body = {{"height", 1.98}, {"shoulders", 1.3}, {"chest", 1.3}, {"waist", 1.14}, {"belly", 0.12}, {"arms", 1.5}, {"legs", 1.24}, {"jaw", 1.22}, {"hands", 1.15}, {"headSize", 0.97}, {"noseSize", 1.25}},
      .colors = {{"skin", "#b9825c"}, {"hair", "#c9c2b0"}, {"eyes", "#7a8a5a"}},
      .face = {.mouth = "frown", .brows = "angry", .eyes = "narrow", .stubble = "heavy", .lines = "heavy"},
      .parts = {
        {"hair", "mohawk"},
        {"beard", "goatee"},
        {"top", dyed("tank", {{"main", "#c9c2ac"}, {"trim", "#8f2a22"}})},
        {"bottom", dyed("cargo", {{"main", "#4a4038"}, {"pocket", "#3f3630"}})},
        {"boots", dyed("combat", {{"main", "#211c1a"}, {"cap", "#8a8d93"}})},
        {"gloves", dyed("fingerless", {{"main", "#211c1a"}})},
        {"belt", "heavy"},
        {"harness", dyed("guard", {{"main", "#8a4a26"}})},
        {"arms", "spiked"},
        {"legs", dyed("shinguards", {{"main", "#8a4a26"}, {"cap", "#8a4a26"}})},
      },
      .condition = "worn",
    }},
    {"Gunslinger", {
      .features = "heart",
      .body = {{"height", 1.76}, {"bust", 0.38}, {"waist", 0.84}, {"hips", 1.04}, {"shoulders", 0.9}, {"legLength", 1.07}, {"jaw", 0.84}, {"eyeSize", 1.08}, {"noseSize", 0.8}},
      .colors = {{"skin", "#a8714c"}, {"hair", "#1a1412"}, {"eyes", "#b5873a"}, {"mouth", "#8c3038"}},
      .face = {.mouth = "neutral", .brows = "thin", .eyes = "narrow", .lines = "light", .lashes = "full"},
      .parts = {
        {"hair", "long"},
        {"hat", dyed("cowboy", {{"main", "#3a2c24"}, {"band", "#a3271f"}})},
        {"top", dyed("coat", {{"main", "#7a3a2a"}, {"shirt", "#d8cdb4"}, {"trim", "#2b2420"}})},
        {"bottom", dyed("jeans", {{"main", "#2e3a4a"}})},
        {"boots", dyed("cowboy", {{"main", "#4a2e1c"}})},
        {"gloves", dyed("short", {{"main", "#2b2420"}})},
        {"neck", dyed("scarf", {{"main", "#c9a34a"}})},
        {"belt", dyed("gunbelt", {{"main", "#2b2420"}, {"holster", "#1d1816"}})},
        {"legs", "thighrig"},
      },
    }},
    {"Mechanic", {
      .features = "broad",
      .body = {{"height", 1.78}, {"shoulders", 1.04}, {"waist", 1.06}, {"belly", 0.1}, {"arms", 1.15}},
      .colors = {{"skin", "#7a4f33"}, {"hair", "#16110e"}, {"eyes", "#4a3222"}},
      .face = {.mouth = "smile", .brows = "thick", .stubble = "light", .lines = "light"},
      .parts = {
        {"hair", "afro"},
        {"beard", "moustache"},
        {"glasses", dyed("goggles", {{"lens", "#4d7a8c"}})},
        {"top", dyed("tee", {{"main", "#c9772a"}, {"trim", "#2f3440"}})},
        {"bottom", dyed("cargo", {{"main", "#3d4a5e"}, {"pocket", "#34404f"}})},
        {"boots", dyed("ankle", {{"main", "#3a2c24"}})},
        {"gloves", dyed("short", {{"main", "#b9ad92"}})},
        {"back", dyed("backpack", {{"main", "#59603f"}})},
        {"wear", "battered"},
        {"belt", "utility"},
        {"arms", dyed("pads", {{"cap", "#c9c2ac"}})},
        {"legs", dyed("kneepads", {{"cap", "#c9c2ac"}})},
      },
      .condition = "worn",
    }},
    {"Nomad", {
      .features = "long",
      .body = {{"height", 1.74}, {"shoulders", 0.96}, {"waist", 0.92}, {"legLength", 1.04}, {"jaw", 0.94}},
      .colors = {{"skin", "#8f5c3c"}, {"hair", "#16110e"}, {"eyes", "#7d9c8a"}},
      .face = {.mouth = "neutral", .eyes = "narrow", .lines = "heavy"},
      .parts = {
        {"hair", "short"},
        {"glasses", dyed("goggles", {{"lens", "#3d5a5e"}, {"main", "#b08d57"}})},
        {"top", dyed("longsleeve", {{"main", "#b9a987"}})},
        {"bottom", dyed("jeans", {{"main", "#5a4a38"}})},
        {"boots", dyed("tall", {{"main", "#4a3524"}})},
        {"gloves", dyed("fingerless", {{"main", "#4a3524"}})},
        {"cape", dyed("hooded", {{"main", "#8a6a3c"}})},
        {"neck", dyed("scarf", {{"main", "#7a2a22"}})},
        {"belt", dyed("wrap", {{"cloth", "#3d5a5e"}})},
        {"harness", "bandolier"},
        {"arms", "wraps"},
        {"legs", "wraps"},
        {"wear", "stitched"},
      },
      .condition = "ragged",
    }},
    // ---- everyday and fantasy ----
    {"Street", {
      .colors = {{"skin", "#96603f"}, {"hair", "#16110e"}, {"eyes", "#4a3222"}},
      .face = {.stubble = "light"},
      .parts = {
        {"hair", "buzz"},
        {"hat", dyed("cap", {{"main", "#2c3440"}})},
        {"glasses", "shades"},
        {"top", dyed("hoodie", {{"main", "#8d9096"}, {"pocket", "#84878d"}})},
        {"bottom", dyed("jeans", {{"main", "#3b5578"}})},
        {"boots", dyed("sneakers", {{"main", "#e9e6df"}, {"accent", "#b3402e"}})},
        {"back", "backpack"},
        {"legs", "thighrig"},
        {"wear", "patched"},
      },
      .condition = "worn",
    }},
    {"Biker", {
      .features = "square",
      .body = {{"height", 1.84}, {"shoulders", 1.12}, {"chest", 1.12}, {"arms", 1.15}, {"jaw", 1.1}},
      .colors = {{"skin", "#d7a27e"}, {"hair", "#3a2618"}, {"eyes", "#5d6f78"}},
      .face = {.mouth = "neutral", .brows = "thick", .stubble = "heavy", .lines = "heavy"},
      .parts = {
        {"hair", "short"},
        {"glasses", "aviator"},
        {"top", dyed("jacket", {{"main", "#26211e"}, {"panel", "#3a3431"}, {"shirt", "#b9b4a8"}})},
        {"bottom", dyed("jeans", {{"main", "#2e3a4d"}})},
        {"boots", dyed("combat", {{"main", "#221d1a"}})},
        {"gloves", dyed("fingerless", {{"main", "#221d1a"}})},
        {"neck", dyed("bandana", {{"main", "#7a2420"}})},
        {"belt", "heavy"},
        {"arms", "spiked"},
        {"legs", "kneepads"},
      },
      .condition = "worn",
    }},
    {"Detective", {
      .features = "long",
      .body = {{"height", 1.8}, {"waist", 1.08}, {"belly", 0.15}},
      .colors = {{"skin", "#e2b08e"}, {"hair", "#4a3222"}, {"eyes", "#56708c"}},
      .face = {.mouth = "neutral", .eyes = "sleepy", .stubble = "light", .lines = "heavy"},
      .parts = {
        {"hair", "quiff"},
        {"top", dyed("coat", {{"main", "#6e5e48"}, {"shirt", "#dcd8cc"}})},
        {"bottom", dyed("cargo", {{"main", "#3a3a3c"}, {"pocket", "#3a3a3c"}})},
        {"boots", dyed("ankle", {{"main", "#3a2416"}})},
        {"neck", dyed("tie", {{"main", "#5b2026"}})},
      },
    }},
    {"Athlete", {
      .features = "heart",
      .body = {{"height", 1.72}, {"bust", 0.45}, {"waist", 0.9}, {"shoulders", 0.92}, {"legs", 1.06}, {"jaw", 0.86}, {"eyeSize", 1.1}, {"noseSize", 0.85}},
      .colors = {{"skin", "#b97d56"}, {"hair", "#16110e"}, {"eyes", "#4a3222"}, {"mouth", "#a04a4c"}},
      .face = {.mouth = "neutral", .eyes = "tall", .lines = "none", .lashes = "full"},
      .parts = {
        {"hair", "ponytail"},
        {"hat", dyed("headband", {{"main", "#c9c5bb"}})},
        {"top", dyed("tank", {{"main", "#27727a"}})},
        {"bottom", dyed("shorts", {{"main", "#22252e"}})},
        {"boots", dyed("sneakers", {{"main", "#d8d5cf"}, {"accent", "#27727a"}})},
      },
    }},
    {"Hiker", {
      .features = "round",
      .body = {{"height", 1.68}, {"bust", 0.35}, {"waist", 0.92}, {"shoulders", 0.9}, {"jaw", 0.84}, {"eyeSize", 1.12}, {"noseSize", 0.8}},
      .colors = {{"skin", "#f0cdb2"}, {"hair", "#b0733a"}, {"eyes", "#4d7a4a"}, {"mouth", "#a84e52"}},
      .face = {.mouth = "smile", .eyes = "tall", .lines = "none", .lashes = "full"},
      .parts = {
        {"hair", "bob"},
        {"hat", dyed("beanie", {{"main", "#7d3b2c"}})},
        {"top", dyed("longsleeve", {{"main", "#b9a987"}})},
        {"bottom", dyed("cargo", {{"main", "#55604a"}, {"pocket", "#55604a"}})},
        {"boots", dyed("combat", {{"main", "#5a3f2b"}})},
        {"neck", dyed("scarf", {{"main", "#39566e"}})},
        {"back", dyed("backpack", {{"main", "#7a4a2c"}})},
        {"belt", "utility"},
        {"legs", "kneepads"},
      },
      .condition = "worn",
    }},
    {"Boxer", {
      .features = "broad",
      .body = {{"height", 1.83}, {"shoulders", 1.22}, {"chest", 1.22}, {"arms", 1.35}, {"legs", 1.12}, {"jaw", 1.12}},
      .colors = {{"skin", "#70442b"}, {"hair", "#16110e"}, {"eyes", "#3a2618"}},
      .face = {.mouth = "neutral", .brows = "angry", .stubble = "light", .lines = "heavy"},
      .parts = {
        {"hair", "buzz"},
        {"bottom", dyed("shorts", {{"main", "#8f1f1f"}})},
        {"boots", dyed("sneakers", {{"main", "#1c1c1e"}, {"accent", "#8f1f1f"}})},
        {"gloves", dyed("boxing", {{"main", "#8f1f1f"}})},
      },
    }},
    {"Cowboy", {
      .features = "lean",
      .body = {{"height", 1.84}, {"legLength", 1.05}},
      .colors = {{"skin", "#d39c75"}, {"hair", "#7a4a26"}, {"eyes", "#56708c"}},
      .face = {.mouth = "neutral", .stubble = "light", .lines = "heavy"},
      .parts = {
        {"hair", "short"},
        {"beard", "moustache"},
        {"hat", dyed("cowboy", {{"main", "#6d5338"}})},
        {"top", dyed("vest", {{"main", "#4a3221"}, {"shirt", "#cfc7b4"}})},
        {"bottom", dyed("jeans", {{"main", "#3f5878"}})},
        {"boots", dyed("cowboy", {{"main", "#6b4426"}})},
        {"neck", dyed("bandana", {{"main", "#8c2a22"}})},
        {"belt", "gunbelt"},
      },
      .condition = "worn",
    }},
    {"Adventurer", {
      .colors = {{"skin", "#e2ac84"}, {"hair", "#6b3f22"}, {"eyes", "#4d7a4a"}},
      .face = {.mouth = "smile"},
      .parts = {
        {"hair", "short"},
        {"top", dyed("tunic", {{"main", "#4b6644"}})},
        {"bottom", dyed("cargo", {{"main", "#6e6048"}, {"pocket", "#6e6048"}})},
        {"boots", dyed("tall", {{"main", "#4d3220"}})},
        {"gloves", "bracers"},
        {"cape", dyed("capelet", {{"main", "#6b2a28"}})},
        {"back", "backpack"},
      },
      .condition = "worn",
    }},
    {"Wizard", {
      .features = "hawk",
      .body = {{"height", 1.72}, {"waist", 1.08}, {"noseSize", 1.5}, {"shoulders", 0.92}},
      .colors = {{"skin", "#e9c1a4"}, {"hair", "#d9d6cf"}, {"eyes", "#5b6fb0"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "sleepy", .lines = "heavy"},
      .parts = {
        {"hair", "long"},
        {"beard", "long"},
        {"hat", dyed("wizard", {{"main", "#2f3566"}})},
        {"glasses", "round"},
        {"top", dyed("robe", {{"main", "#2f3566"}})},
        {"bottom", "briefs"},
        {"boots", "elf"},
        {"cape", dyed("classic", {{"main", "#22264d"}})},
      },
    }},
    {"Knight", {
      .features = "square",
      .body = {{"height", 1.88}, {"shoulders", 1.18}, {"chest", 1.18}, {"arms", 1.22}, {"legs", 1.12}},
      .colors = {{"skin", "#d39c75"}, {"hair", "#3a2618"}, {"eyes", "#3d6b8c"}},
      .face = {.mouth = "neutral", .brows = "angry", .stubble = "light", .lines = "heavy"},
      .parts = {
        {"hair", "short"},
        {"hat", "knight"},
        {"top", "plate"},
        {"bottom", "plate"},
        {"boots", "plate"},
        {"gloves", "gauntlets"},
        {"cape", dyed("classic", {{"main", "#7d2023"}})},
        {"back", "shield"},
      },
    }},
    {"Royal", {
      .features = "fine",
      .body = {{"height", 1.7}, {"bust", 0.6}, {"waist", 0.86}, {"hips", 1.08}, {"shoulders", 0.88}, {"jaw", 0.84}, {"eyeSize", 1.1}, {"noseSize", 0.85}},
      .colors = {{"skin", "#f0cdb2"}, {"hair", "#b0733a"}, {"eyes", "#3f8a6a"}, {"mouth", "#b0404a"}},
      .face = {.mouth = "smile", .eyes = "tall", .lines = "none", .lashes = "full"},
      .parts = {
        {"hair", "bun"},
        {"hat", "crown"},
        {"top", dyed("dress", {{"main", "#55357a"}})},
        {"bottom", "briefs"},
        {"boots", dyed("heels", {{"main", "#55357a"}, {"strap", "#d8b04a"}})},
        {"gloves", "long"},
        {"cape", "royal"},
        {"neck", "necklace"},
      },
    }},
    {"Viking", {
      .features = "heavy",
      .body = {{"height", 1.92}, {"shoulders", 1.25}, {"chest", 1.2}, {"waist", 1.2}, {"belly", 0.3}, {"arms", 1.4}, {"legs", 1.22}, {"jaw", 1.15}},
      .colors = {{"skin", "#e3b08e"}, {"hair", "#a8482c"}, {"eyes", "#4a78a8"}},
      .face = {.mouth = "neutral", .brows = "thick", .lines = "heavy"},
      .parts = {
        {"hair", "long"},
        {"beard", "full"},
        {"hat", "viking"},
        {"top", dyed("vest", {{"main", "#5b4029"}, {"shirt", "#b8ae98"}})},
        {"bottom", dyed("cargo", {{"main", "#44483f"}, {"pocket", "#44483f"}})},
        {"boots", "fur"},
        {"gloves", "bracers"},
        {"back", "shield"},
        {"belt", "heavy"},
        {"legs", "wraps"},
      },
      .condition = "worn",
    }},
    {"Ranger", {
      .features = "lean",
      .body = {{"height", 1.8}, {"shoulders", 0.94}, {"waist", 0.9}, {"earPoint", 1}, {"earSize", 1.15}, {"jaw", 0.86}, {"legLength", 1.06}},
      .colors = {{"skin", "#efd3ba"}, {"hair", "#e2cf9a"}, {"eyes", "#3f8a6a"}},
      .face = {.mouth = "neutral", .lines = "none"},
      .parts = {
        {"hair", "long"},
        {"top", dyed("tunic", {{"main", "#34503a"}})},
        {"bottom", dyed("jeans", {{"main", "#4d3d2e"}})},
        {"boots", dyed("tall", {{"main", "#3d2a1c"}})},
        {"gloves", "fingerless"},
        {"cape", dyed("hooded", {{"main", "#3a4431"}})},
        {"back", "quiver"},
        {"legs", "thighrig"},
      },
      .condition = "worn",
    }},
    {"Orc", {
      .features = "broad",
      .body = {{"height", 2.05}, {"shoulders", 1.35}, {"chest", 1.3}, {"waist", 1.25}, {"arms", 1.55}, {"legs", 1.3}, {"jaw", 1.25}, {"headSize", 0.95}, {"earPoint", 0.7}, {"noseSize", 1.6}, {"hands", 1.25}},
      .colors = {{"skin", "#7d9c5f"}, {"hair", "#16110e"}, {"eyes", "#9c3a2a"}, {"mouth", "#5b3a35"}},
      .face = {.mouth = "frown", .brows = "angry", .eyes = "sleepy", .lines = "heavy"},
      .parts = {
        {"hair", "mohawk"},
        {"top", nullptr},
        {"bottom", dyed("cargo", {{"main", "#43362a"}, {"pocket", "#43362a"}})},
        {"boots", "combat"},
        {"gloves", "bracers"},
        {"back", "sword"},
        {"belt", "heavy"},
        {"harness", dyed("guard", {{"main", "#5a5650"}})},
        {"legs", dyed("shinguards", {{"main", "#5a5650"}, {"cap", "#5a5650"}})},
      },
      .condition = "torn",
    }},
    // walks the old road machines for plate, and wears the best of it
    {"Scavenger", {
      .build = "athletic",
      .features = "square",
      .colors = {{"skin", "#a8714a"}, {"hair", "#1c1512"}, {"eyes", "#3a2618"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .stubble = "light"},
      .parts = {{"hair", "buzz"}, {"hat", "goggles"}, {"top", "scrapcuirass"}, {"bottom", "cargo"}, {"boots", "combat"}, {"gloves", "fingerless"}, {"neck", dyed("bandana", {{"main", "#6a5a3a"}})}, {"belt", "heavy"}},
      .condition = "worn",
    }},
    // goes into the hot zone for what was left there, in a suit that was yellow once and is mostly tape now
    {"Liquidator", {
      .build = "slight",
      .features = "long",
      .colors = {{"skin", "#d9b08c"}, {"hair", "#4a4038"}, {"eyes", "#5a6a5a"}},
      .face = {.mouth = "neutral", .brows = "thin", .stubble = "heavy", .lines = "light"},
      .parts = {{"hair", "buzz"}, {"mask", "gasmask"}, {"top", dyed("hazmat", {{"main", "#b8a23a"}, {"tape", "#6a6d72"}})}, {"bottom", dyed("hazmat", {{"main", "#b8a23a"}, {"tape", "#6a6d72"}})}, {"boots", dyed("wellies", {{"main", "#2a2c30"}})}, {"gloves", "work"}, {"belt", "heavy"}, {"back", "backpack"}},
      .condition = "ragged",
    }},
  };
}

template <class T> List<Str> namesOf(const Named<T>& all) { List<Str> out; for (const auto& [name, _] : all) out.push_back(name); return out; }

}  // namespace

const Named<FlexoidConfig>& PRESETS() {
  static const Named<FlexoidConfig> all = [] {
    Named<FlexoidConfig> out = regulars();
    for (const Shelf more : {
      &MODERN_PRESETS, &HISTORIC_PRESETS, &MEDIEVAL_PRESETS, &NORSE_PRESETS, &HUNTER_PRESETS, &ANTIQUITY_PRESETS, &ESTATES_PRESETS, &HOMELAND_PRESETS,
      &SALON_PRESETS, &CALLINGS_PRESETS, &FIXTURE_PRESETS, &PAGEANT_PRESETS, &BEYOND_PRESETS, &HEYDAY_PRESETS, &KINDRED_PRESETS, &FIRSTCITIES_PRESETS,
      &NILE_PRESETS, &SOUTHSEAS_PRESETS, &AFRICA_PRESETS, &SOUTHASIA_PRESETS, &STEPPE_PRESETS, &AMERICAS_PRESETS, &CARAVAN_PRESETS, &NATIONS_PRESETS,
      &EMPIRE_PRESETS, &WAYFARER_PRESETS, &ANCIENT_PRESETS, &IRONAGE_PRESETS, &PREHISTORIC_PRESETS, &SCIFI_PRESETS, &FUTURE_PRESETS, &OTHERFOLK_PRESETS,
    }) out.take(more());
    for (const auto& [name, p] : EVERYDAY_PRESETS()) out[name] = p.config;
    return out;
  }();
  return all;
}

const List<Str>& PRESET_NAMES() {
  static const List<Str> names = namesOf(PRESETS());
  return names;
}

namespace {

/** The worlds of the presets that are not of the first world of their theme (the stone age, classical antiquity, medieval Europe, the present day, sci-fi, the wasteland). A new preset of the Nile, of iron-age Europe or of anything `historic` but medieval Europe gets its name here. */
constexpr std::pair<std::string_view, std::string_view> AT[] = {
  {"nile", "Scribe Dancer Weaver Pharaoh Rivermonarch Chariotrunner Embalmer Sunsinger Reedcutter Beerbrewer Tombrobber Bargepilot Templechild"},
  {"firstcities", "Cornerking Wallbreaker Moonpriest Bullharper Tabletscribe Brickcarrier Donkeydriver Sealthief Satrapsrider"},
  {"ironage", "Northman Chieftain ClanMother Shieldman Seer Bard Crofter Spinner Cattlethief Salttrader Forestspear"},
  {"norse", "Viking Reaver Huscarl Jarl Stemsman Seeress Wolfshead Skald Netmender Keykeeper Exile Furtrader"},
  {"fantasy", "Wizard Orc Witch Adventurer Ranger Tuskdoorman Hornedseer Nativityangel"},
  {"caravan", "Caravaneer Wayfinder Coffeeseller Porter Spicer Saltguard Gatecaptain Sanddancer Storyteller Roadmaster Rugseller Wellwoman Muleteer"},
  {"steppe", "Herder Lancer Hundredcaptain Eaglehunter Horsefiddler Tentmistress Winterfarmer Gatewarden Passrider"},
  {"eastasia", "Samurai Ronin Shinobi Teamaster Scholar Official Tailor Planter Mountainporter Clogwalker Hatscholar Belllady Teaporter"},
  {"southasia", "Cowherd Dyer Clothseller Princeling Fortguard Templedancer Wanderingteacher"},
  {"southseas", "Boatman Reefchief Clubbearer Shipmistress Starpilot Netfisher Barkbeater Wreckpicker Drumdancer"},
  {"africa", "Marketwoman Marketqueen Elder Quiltrider Lionhunter Harpkeeper Veiledking Cattleherd Indigodyer Nightpoacher Masquedancer Tailkilt"},
  {"americas", "Plainsrider Councillor Lookout Rounddancer Relayrunner Loomwoman Maizegrower Canoeman Marketweaver Knottedlord Cottonguard Icereader Jaguarwarrior Eaglewarrior"},
  {"renaissance", "Duelist PlagueDoctor Pikeman Cavalier Courtier Dragoon Doublepay Hoopmistress Plainpreacher Horseguard"},
  {"sail", "Corsair Commodore Fusilier Magistrate Debutante Governess Reveller Dairymaid Miller Farmer Haymaker Hillpiper Silkcountess Grenadier Hussar Nightcoachman"},
  {"frontier", "Sheriff Gambler Homesteader Bluecoat Vaquero Plainsdrover Saloonsinger"},
  {"gaslight", "Belle Housemaid Banker Pitman Innkeeper Wayfarer Smockfisher Promenader Nightbeat"},
  {"gothic", "Mummy Vampire"},
  {"interwar", "Colonel Gendarme Correspondent Skipper Deckhand Flapper Wardsister Fairwayman Trainguard Jiveking"},
  {"modern", "Surveyor Trawlerman"},
  {"wasteland", "Bonecollector"},
};
constexpr std::pair<std::string_view, std::string_view> FIRST[] = {{"prehistoric", "stoneage"}, {"ancient", "classical"}, {"historic", "medieval"}, {"modern", "modern"}, {"scifi", "scifi"}, {"wasteland", "wasteland"}};

/** One of the words of a text of words. */
bool holds(std::string_view words, std::string_view word) {
  for (size_t at = words.find(word); at != std::string_view::npos; at = words.find(word, at + 1))
    if ((at == 0 || words[at - 1] == ' ') && (at + word.size() == words.size() || words[at + word.size()] == ' ')) return true;
  return false;
}
std::string_view worldOf(std::string_view name, std::string_view theme) {
  for (const auto& [world, names] : AT) if (holds(names, name)) return world;
  for (const auto& [of, world] : FIRST) if (of == theme) return world;
  return {};
}

/** The names of a theme: some by themselves, then whole files of them. */
List<Str> gathered(List<Str> names, std::initializer_list<Shelf> files, std::initializer_list<const char*> last = {}) {
  for (const Shelf file : files) for (const auto& [name, _] : file()) names.push_back(name);
  names.insert(names.end(), last.begin(), last.end());
  return names;
}

Named<List<Str>> byTheme() {
  Named<List<Str>> all = {
    {"wasteland", {"Outlaw", "Scrapper", "Bruiser", "Gunslinger", "Mechanic", "Nomad", "Scavenger", "Liquidator", "Rainchild"}},
    {"modern", gathered({"Street", "Biker", "Detective", "Athlete", "Hiker", "Boxer", "Cowboy"}, {&MODERN_PRESETS, &CALLINGS_PRESETS, &FIXTURE_PRESETS, &PAGEANT_PRESETS, &HEYDAY_PRESETS})},
    {"historic", gathered(
      {"Jaguarwarrior", "Eaglewarrior", "Yardmaid", "Teaporter", "Adventurer", "Wizard", "Knight", "Royal", "Viking", "Ranger", "Orc"},
      {&OTHERFOLK_PRESETS, &HISTORIC_PRESETS, &MEDIEVAL_PRESETS, &ESTATES_PRESETS, &HOMELAND_PRESETS, &SALON_PRESETS, &NORSE_PRESETS, &SOUTHSEAS_PRESETS, &AFRICA_PRESETS, &SOUTHASIA_PRESETS, &STEPPE_PRESETS, &AMERICAS_PRESETS, &CARAVAN_PRESETS, &NATIONS_PRESETS, &EMPIRE_PRESETS, &WAYFARER_PRESETS}
    )},
    {"scifi", gathered({}, {&SCIFI_PRESETS, &FUTURE_PRESETS, &BEYOND_PRESETS}, {"Eightcounter", "Toewalker"})},
    {"ancient", gathered({}, {&ANCIENT_PRESETS, &ANTIQUITY_PRESETS, &IRONAGE_PRESETS, &FIRSTCITIES_PRESETS, &NILE_PRESETS}, {"Templechild"})},
    {"prehistoric", gathered({}, {&PREHISTORIC_PRESETS, &HUNTER_PRESETS})},
  };
  for (auto& [theme, names] : all) {
    List<Str> more;
    for (const auto& [name, p] : EVERYDAY_PRESETS()) if (p.theme == theme && !includes(names, name)) more.push_back(name);
    names.insert(names.end(), more.begin(), more.end());
  }
  return all;
}

}  // namespace

const List<PresetGroup>& PRESET_GROUPS() {
  static const List<PresetGroup> groups = [] {
    const Named<List<Str>> themes = byTheme();
    List<PresetGroup> out;
    for (const WorldId& world : WORLD_IDS()) {
      const World& w = WORLDS().at(world);
      PresetGroup g{.world = world, .theme = themesOf(w.eras)->front(), .label = w.label};
      for (const auto& [theme, all] : themes) for (const Str& n : all) if (worldOf(n, theme) == world) g.names.push_back(n);
      for (const Str& n : g.names) if (EVERYDAY_PRESETS().has(n)) g.everyday.push_back(n);
      if (!g.names.empty()) out.push_back(std::move(g));
    }
    return out;
  }();
  return groups;
}

List<PresetGroup> presetGroupsIn(const Among& among) {
  Opt<Asked> a = asked(among);
  if (!a) return PRESET_GROUPS();
  a->allGenres = true;
  List<PresetGroup> out;
  for (const PresetGroup& g : PRESET_GROUPS()) {
    const World& w = WORLDS().at(g.world);
    if (among.theme ? g.theme == *among.theme
      : among.setting && among.setting->world && !among.setting->era && !among.setting->culture ? g.world == *among.setting->world
      : belongs(w.cultures.empty() ? Filed{.eras = w.eras} : Filed{.eras = w.eras, .cultures = w.cultures}, a)) out.push_back(g);
  }
  return out;
}

}  // namespace fx
