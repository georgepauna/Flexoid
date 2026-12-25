#include "random.h"

#include <iterator>
#include <span>

#include "core/math.h"
#include "host.h"
#include "parts/clash.h"
#include "parts/types.h"

namespace fx {

using namespace parts;

double Rng::operator()() {
  a += 0x6d2b79f5;
  uint32_t t = a;
  t = (t ^ (t >> 15)) * (t | 1);
  t ^= t + (t ^ (t >> 7)) * (t | 61);
  return (t ^ (t >> 14)) / 4294967296.0;
}

namespace {

/** Draws of their own beside those a seed always gave, for what came later. */
Rng stream(double seed, int32_t plus, uint32_t times, uint32_t with) { return rng(static_cast<uint32_t>(toInt(seed + plus)) * times ^ with); }

/** One of them, each as likely as the next. */
template <class All> auto pick(Rng& r, const All& all) { return std::begin(all)[static_cast<size_t>(floor(r() * static_cast<double>(std::size(all))))]; }
/** From -1 to 1, seldom near the ends. */
double stray(Rng& r) {
  const double a = r();
  const double b = r();
  return a + b - 1;
}

Str hsl(double h, double s, double l) {
  const double a = s * min(l, 1 - l);
  Str out = "#";
  for (const double n : {0.0, 8.0, 4.0}) {
    const double k = mod(n + h * 12, 12);
    const double c = l - a * max(-1, min(k - 3, 9 - k, 1));
    char two[12];
    std::snprintf(two, sizeof two, "%02x", static_cast<int>(round(c * 255)));
    out += two;
  }
  return out;
}

/** How often each of a few things turns up, by its name. */
using Odds = Named<double>;

/** One of what stands there, by its odds. */
template <class T> T weigh(Rng& r, const std::vector<std::pair<T, double>>& odds) {
  double sum = 0;
  for (const auto& [k, o] : odds) if (o > 0) sum += o;
  double x = r() * sum;
  T last{};
  for (const auto& [k, o] : odds) {
    if (!(o > 0)) continue;
    if ((x -= o) < 0) return k;
    last = k;
  }
  return last;
}

const ParamSpec& slider(std::string_view key) { return *std::find_if(std::begin(BODY_PARAMS), std::end(BODY_PARAMS), [&](const ParamSpec& p) { return p.key == key; }); }
/** Within the ends of a slider, and to two places. */
double settled(const ParamSpec& p, double v) { return round(min(p.max, max(p.min, v)) * 100) / 100; }

/** A part in these colours, or by its id alone where none is its own. */
PartChoice inColors(const PartDef& def, Named<Str> colors) {
  if (colors.empty()) return def.id;
  return PartSelection{.id = def.id, .colors = std::move(colors)};
}

/** How often each slot is left empty in a random character. */
const Odds& EMPTY_CHANCE() {
  static const Odds all = {
  {"hair", 0.06}, {"beard", 0.72}, {"hat", 0.5}, {"glasses", 0.68}, {"top", 0.03}, {"bottom", 0}, {"boots", 0.08}, {"gloves", 0.6}, {"cape", 0.72}, {"neck", 0.72}, {"back", 0.75}, {"belt", 0.45}, {"harness", 0.7}, {"arms", 0.6}, {"legs", 0.6}, {"mask", 0.85}, {"shoulders", 0.8}, {"hip", 0.6}, {"wear", 0.65}, {"falseleg", 1}, {"falsehand", 1}, {"aid", 1}, {"ears", 0.8}, {"marks", 1},
  };
  return all;
}

/** The dress of a culture alone: what makes somebody one of its people. */
constexpr std::string_view DRESS[] = {"top", "bottom"};

/** Whether a part is ever worn by chance. */
bool anybodys(const PartDef* p) { return !p->walks || !p->walks->empty(); }

}  // namespace

Opt<Asked> randomWardrobe(double seed, const RandomOptions& opts) {
  Opt<Asked> where = asked(Setting{.world = opts.world, .era = opts.era, .culture = opts.culture, .genres = opts.genres});
  if (!where) return asked(opts.theme);
  if (!where->cultures.empty()) return where;
  const auto among = [&](const Opt<Culture>& own) {
    Opt<Asked> one = where;
    one->own.emplace(own);
    return one;
  };
  const auto dressed = [&](const Opt<Asked>& one) {
    for (const std::string_view s : {"top", "bottom", "boots"}) {
      const List<const PartDef*> parts = listParts(s, one);
      if (std::none_of(parts.begin(), parts.end(), anybodys)) return false;
    }
    return true;
  };
  const auto dress = [&](const Opt<Asked>& one) {
    List<const PartDef*> all;
    for (const std::string_view s : DRESS) for (const PartDef* p : listParts(s, one)) all.push_back(p);
    return all;
  };
  const Opt<Asked> anyones = among(std::nullopt);
  const List<const PartDef*> plain = dress(anyones);
  Doubles odds = {dressed(anyones) ? double(plain.size()) : 0};
  for (const std::string_view culture : CULTURES) {
    const Opt<Asked> one = among(Str(culture));
    int own = 0;
    if (dressed(one)) for (const PartDef* p : dress(one)) if (!includes(plain, p)) own++;
    odds.push_back(own);
  }
  Rng r = stream(seed, 1, 0x9e3779b1, 0x51ed270b);
  double x = r() * std::accumulate(odds.begin(), odds.end(), 0.0);
  size_t i = 0;
  while (i < odds.size() && !((x -= odds[i]) < 0)) i++;
  return among(i > 0 && i < odds.size() ? Opt<Culture>(CULTURES[i - 1]) : std::nullopt);
}

static bool isLimbSlot(std::string_view slot) { return includes(LIMB_SLOTS, slot); }

Opt<MissingDrawn> randomMissing(double seed, const RandomOptions& opts, const Opt<Asked>& among) {
  if (!opts.missing.any) return {};
  Rng r = stream(seed, 11, 0x27d4eb2f, 0x165667b1);
  const auto side = [&] { return r() < 0.5 ? Hand::L : Hand::R; };
  const double which = r();
  const double high = r();
  const double up = r();
  Missing drawn;
  if (which < 0.45 || which >= 0.9) drawn.leg = side();
  if (which >= 0.45) drawn.hand = side();
  if (drawn.leg && high < 0.25) drawn.legAt = "thigh";
  if (drawn.hand && up < 0.25) drawn.handAt = "forearm";
  const Opt<Missing> missing = cleanMissing(opts.missing.limbs ? opts.missing.limbs : drawn);
  if (!missing) return {};
  const auto of = [&](std::string_view slot, double bare) -> PartChoice {
    const List<const PartDef*> options = listParts(slot, among);
    const bool none = r() < bare;
    const PartDef* const one = options.empty() ? nullptr : pick(r, options);
    if (none || !one) return nullptr;
    return one->id;
  };
  const PartChoice leg = of("falseleg", 0.2);
  const PartChoice hand = of("falsehand", 0.3);
  PartChoice aid = of("aid", 0.45);
  // nobody stands on one leg for long with nothing to lean on
  if (!leg) for (const PartDef* p : listParts("aid", among)) if (p->tagged("crutch")) { aid = p->id; break; }
  return MissingDrawn{*missing, {{"falseleg", missing->leg ? leg : nullptr}, {"falsehand", missing->hand ? hand : nullptr}, {"aid", missing->leg ? aid : nullptr}}};
}
Opt<MissingDrawn> randomMissing(double seed, const RandomOptions& opts) { return randomMissing(seed, opts, randomWardrobe(seed, opts)); }

namespace {

/** Stones as they are set in an ear: pearl, garnet, jade, sapphire, amber, jet, turquoise. */
constexpr std::string_view STONES[] = {"#e9e4d6", "#8a1c2a", "#2f8a7a", "#2c5fa8", "#c8862a", "#1c1c22", "#3fb0b8"};

/**
 * What a character drawn by chance wears in its ears, where `often` of them wear anything there. Earrings came after
 * the rest and are drawn from a stream of their own, as what is for a missing limb is, so that a seed gives the
 * character it always gave. `single` is how many of the wearers have one ear done and not both.
 */
PartChoice randomEars(double seed, const Opt<Asked>& among, double often, double single = 0.1, const Fn<bool(const PartDef& p)>& suits = {}) {
  Rng r = stream(seed, 17, 0x2c1b3c6d, 0x297a2d39);
  const double any = r();
  const double which = r();
  const double one = r();
  const double side = r();
  const double set = r();
  const double stone = r();
  const double silver = r();
  // (the jewels that hang in a lobe: what else is worn in an ear is not put there by chance)
  List<const PartDef*> options;
  for (const PartDef* p : listParts("ears", among)) if (p->tagged("jewel") && (!suits || suits(*p))) options.push_back(p);
  if (options.empty() || any >= often) return nullptr;
  const PartDef& def = *options[static_cast<size_t>(floor(which * double(options.size())))];
  PartSelection sel{.id = def.id};
  if (one < single) sel.variant = side < 0.5 ? "left" : "right";
  if (def.channels.has("stone") && set < 0.6) sel.colors["stone"] = STONES[static_cast<size_t>(floor(stone * double(std::size(STONES))))];
  if (silver < 0.35) sel.colors["main"] = "#c4c8ce";
  if (sel.variant.empty() && sel.colors.empty()) return def.id;
  return sel;
}

/** Nobody's hair is quite the cut in the book: some of its sliders strayed a little, drawn from a stream of its own as the earrings are. */
PartChoice ownHair(double seed, const PartChoice& hair) {
  if (!hair.plain) return hair;
  const PartDef* const def = getPart("hair", hair->id);
  if (!def) return hair;
  Rng r = stream(seed, 23, 0x165667b1, 0x5bd1e995);
  Named<double> shape;
  for (const auto& [k, s] : def->shape) {
    const double any = r();
    const double far = stray(r) * 0.55;
    if (any < 0.6) shape[k] = s.base + far * (far < 0 ? s.base - s.min : s.max - s.base);
  }
  const Opt<Named<double>> own = shapeOf(*def, shape);
  if (!own) return hair;
  return PartSelection{.id = hair->id, .shape = own};
}

/** A character as drawn, with the limbs asked for missing. */
FlexoidConfig less(FlexoidConfig config, double seed, const RandomOptions& opts) {
  if (const Opt<MissingDrawn> m = randomMissing(seed, opts)) config.parts.take(m->parts), config.missing = m->missing;
  return config;
}

FlexoidConfig drawConfig(double seed, const RandomOptions& opts) {
  Rng r = rng(seed);
  const Opt<Asked> among = randomWardrobe(seed, opts);
  // a small palette of related hues keeps the outfit from looking like confetti
  const double base = r();
  const double near = mod(base + 0.08 + r() * 0.1, 1);
  const double across = mod(base + 0.45 + r() * 0.15, 1);
  const V3 hues{base, near, across};
  // worn, everyday colours: mostly muted, the odd saturated accent
  const auto cloth = [&] {
    if (r() < 0.35) return hsl(0.08, 0.06, 0.1 + r() * 0.7);
    const double h = pick(r, hues);
    const double strong = r();
    const double s = 0.14 + strong * (r() < 0.2 ? 0.5 : 0.28);
    return hsl(h, s, 0.2 + r() * 0.36);
  };

  SomeBody body;
  for (ParamSpec p : BODY_PARAMS) {
    if (includes(LATER_PARAMS, p.key)) continue;
    // cluster around the default with the occasional outlier
    const double spread = r() < 0.2 ? 1 : 0.45;
    // (the top of the bust slider is for whoever asks for it: a figure drawn at random has the bust it had when the slider ended at 1)
    if (p.key == "bust") p.max = min(1, p.max);
    const double far = stray(r) * spread;
    body[p.key] = settled(p, p.def + far * (r() < 0.5 ? p.def - p.min : p.max - p.def));
  }
  if (r() < 0.5) body["bust"] = 0;
  if (r() < 0.7) body["belly"] = 0;
  if (r() < 0.85) body["earPoint"] = 0;
  const bool bust = body["bust"] != 0;
  // the shape of the face came later: it is drawn from streams of its own, so a seed still gives the character it always gave, with a face of its own
  const Str features = randomFeatures(seed, bust ? "feminine" : "masculine");
  const BodyParams typed = personBody({.features = features});
  for (const std::string_view k : {"jaw", "eyeSize", "eyeSpacing", "noseSize", "earSize"}) body[k] = settled(slider(k), body[k] * typed[k] / DEFAULT_BODY[k]);
  body.take(randomFace(seed, typed));

  body::SomeFace face;
  const Named<List<Str>>& words = body::FACE_OPTIONS();
  face.mouth = pick(r, words.at("mouth"));
  face.brows = pick(r, words.at("brows"));
  face.eyes = pick(r, words.at("eyes"));
  face.stubble = pick(r, words.at("stubble"));
  face.lines = pick(r, std::span(words.at("lines")).first(3));
  // the lashes go with the body and take no draw of their own, so a seed gives the character it always gave
  face.lashes = bust ? "full" : "plain";
  if (r() < 0.6) face.mouth = "neutral";
  if (r() < 0.55) face.stubble = "none";

  Named<PartChoice> parts;
  for (const std::string_view slot : SLOTS) {
    // what is for a missing limb takes no draw, nor do earrings, which have a stream of their own: a seed gives the character it always gave
    if (isLimbSlot(slot) || slot == "ears" || slot == "marks") continue;
    const List<const PartDef*> options = listParts(slot, among);
    if (options.empty() || r() < EMPTY_CHANCE().at(slot)) {
      parts[slot] = nullptr;
      continue;
    }
    const PartDef& def = *pick(r, options);
    Named<Str> colors;
    // recolour cloth-like main channels; leave skin/hair/metal/glass defaults alone
    const ChannelDef* const main = def.channels.find("main");
    if (main && !startsWith(main->color, "@") && includes(std::array{"cloth", "denim", "knit", "felt", "leather"}, main->kind) && r() < 0.85) colors["main"] = cloth();
    parts[slot] = inColors(def, std::move(colors));
  }
  parts["ears"] = randomEars(seed, among, 1 - EMPTY_CHANCE().at("ears"));
  parts["hair"] = ownHair(seed, parts["hair"]);
  // most people look after their clothes; a few have been through something
  const double w = r();
  FlexoidConfig config;
  config.features = features;
  config.condition = w < 0.4 ? "pristine" : w < 0.75 ? "worn" : w < 0.92 ? "ragged" : "torn";
  config.body = std::move(body);
  config.face = std::move(face);
  config.parts = std::move(parts);
  const bool folk = r() < 0.96;
  config.colors["skin"] = pick(r, std::span(SKIN_TONES).first(folk ? 8 : SKIN_TONES.size()));
  const bool natural = r() < 0.92;
  config.colors["hair"] = pick(r, std::span(HAIR_TONES).first(natural ? 9 : HAIR_TONES.size()));
  config.colors["eyes"] = pick(r, std::array{"#4a3222", "#5a3d25", "#3a2618", "#6b5a3a", "#56708c", "#4a78a8", "#4d7a4a", "#6f7a80"});
  config.order = {"features", "condition", "body", "face", "parts", "colors"};
  return config;
}

bool given(const Opt<Str>& word) { return word && !word->empty(); }

}  // namespace

FlexoidConfig randomConfig(double seed, const RandomOptions& opts) {
  if (given(opts.walk) || given(opts.age) || given(opts.build) || given(opts.frame) || given(opts.features)) return randomPerson(seed, opts);
  return less(drawConfig(seed, opts), seed, opts);
}
FlexoidConfig randomConfig() { return randomConfig(anySeed()); }

/** How far each slider of the face's shape strays from where it starts: as a share of the start, or (either side of 0) as such. */
static constexpr std::pair<std::string_view, double> FACE_SPREAD[] = {
  {"faceWidth", 0.1}, {"cheeks", 0.24}, {"chin", 0.26}, {"noseWidth", 0.26}, {"noseBridge", 0.85}, {"lips", 0.3}, {"mouthWidth", 0.15}, {"eyeTilt", 0.8},
};

SomeBody randomFace(double seed, const BodyParams& base, double spread) {
  Rng r = stream(seed, 7, 0x85ebca6b, 0x1b873593);
  SomeBody out;
  for (const auto& [key, far] : FACE_SPREAD) {
    const ParamSpec& p = slider(key);
    const double d = stray(r) * far * spread;
    out[key] = settled(p, p.min < 0 ? base[key] + d : base[key] * (1 + d));
  }
  return out;
}

/** How often each kind of face turns up: any of them on anybody, some more on one frame than the other. */
static const Named<Odds>& FEATURE_ODDS() {
  static const Named<Odds> all = {
    {"masculine", {{"even", 2}, {"square", 2}, {"long", 1.4}, {"round", 1.2}, {"heart", 0.5}, {"hawk", 1.2}, {"broad", 1.4}, {"fine", 0.6}, {"heavy", 1.2}, {"lean", 1.4}}},
    {"feminine", {{"even", 2}, {"square", 0.7}, {"long", 1.2}, {"round", 1.4}, {"heart", 2}, {"hawk", 0.8}, {"broad", 1.4}, {"fine", 2}, {"heavy", 0.6}, {"lean", 1}}},
  };
  return all;
}

Str randomFeatures(double seed, std::string_view frame) {
  Rng r = stream(seed, 13, 0xc2b2ae35, 0x27d4eb2f);
  const Odds& odds = FEATURE_ODDS().at(frame);
  double sum = 0;
  for (const std::string_view k : FEATURES) sum += odds.at(k);
  double x = r() * sum;
  for (const std::string_view k : FEATURES) if ((x -= odds.at(k)) < 0) return Str(k);
  return "even";
}

namespace {

/** Who does the work of a town: the builds of each walk of life, by how common they are. */
const Named<Odds>& BUILD_ODDS() {
  static const Named<Odds> all = {
    {"labourer", {{"average", 4}, {"heavy", 2.5}, {"athletic", 2.5}, {"slight", 1}}},
    {"townsfolk", {{"average", 5}, {"slight", 2}, {"heavy", 2.5}, {"athletic", 0.5}}},
    {"learned", {{"average", 4}, {"slight", 3.5}, {"heavy", 2.5}}},
    {"gentry", {{"average", 4}, {"slight", 2.5}, {"heavy", 3}, {"athletic", 0.5}}},
    {"guard", {{"athletic", 5}, {"heroic", 2.5}, {"average", 1.5}, {"heavy", 1}}},
    {"rogue", {{"athletic", 4}, {"slight", 3}, {"average", 2.5}, {"heroic", 0.5}}},
    {"traveller", {{"average", 4}, {"athletic", 3}, {"slight", 2}, {"heavy", 1}}},
    {"performer", {{"average", 4}, {"slight", 3}, {"athletic", 2.5}, {"heavy", 0.5}}},
  };
  return all;
}
/** Children and elders among them. Nobody sends a child to stand guard. */
const Named<Odds>& AGE_ODDS() {
  static const Named<Odds> all = {
    {"labourer", {{"adult", 0.77}, {"elder", 0.17}, {"child", 0.06}}},
    {"townsfolk", {{"adult", 0.68}, {"elder", 0.2}, {"child", 0.12}}},
    {"learned", {{"adult", 0.7}, {"elder", 0.3}}},
    {"gentry", {{"adult", 0.7}, {"elder", 0.24}, {"child", 0.06}}},
    {"guard", {{"adult", 0.94}, {"elder", 0.06}}},
    {"rogue", {{"adult", 0.92}, {"elder", 0.08}}},
    {"traveller", {{"adult", 0.74}, {"elder", 0.2}, {"child", 0.06}}},
    {"performer", {{"adult", 0.8}, {"elder", 0.1}, {"child", 0.1}}},
  };
  return all;
}
/** How often an ordinary person wears something in a slot, and what each walk of life changes about that. */
const Odds& WORN() {
  static const Odds all = {
  {"hair", 0.96}, {"beard", 0.35}, {"hat", 0.3}, {"glasses", 0.12}, {"top", 1}, {"bottom", 1}, {"boots", 1}, {"gloves", 0.1}, {"cape", 0.04}, {"neck", 0.25}, {"back", 0.1}, {"belt", 0.45}, {"harness", 0.12}, {"arms", 0.15}, {"legs", 0.05}, {"mask", 0.02}, {"shoulders", 0.02}, {"hip", 0.3}, {"wear", 0.1}, {"falseleg", 0}, {"falsehand", 0}, {"aid", 0}, {"ears", 0.35}, {"marks", 0},
  };
  return all;
}
const Named<Odds>& WORN_BY() {
  static const Named<Odds> all = {
    {"labourer", {{"hat", 0.45}, {"gloves", 0.3}, {"harness", 0.4}, {"belt", 0.5}, {"hip", 0.4}, {"wear", 0.25}, {"ears", 0.2}}},
    {"townsfolk", {{"neck", 0.3}}},
    {"learned", {{"glasses", 0.4}, {"neck", 0.35}, {"hip", 0.35}}},
    {"gentry", {{"hat", 0.45}, {"gloves", 0.3}, {"cape", 0.2}, {"neck", 0.5}, {"arms", 0.3}, {"ears", 0.6}}},
    {"guard", {{"ears", 0.15}, {"hat", 0.6}, {"gloves", 0.6}, {"cape", 0.15}, {"back", 0.35}, {"belt", 0.8}, {"harness", 0.5}, {"legs", 0.4}, {"shoulders", 0.45}, {"hip", 0.5}}},
    {"rogue", {{"hat", 0.4}, {"gloves", 0.4}, {"cape", 0.15}, {"back", 0.3}, {"mask", 0.25}, {"hip", 0.5}, {"wear", 0.25}, {"ears", 0.5}}},
    {"traveller", {{"hat", 0.5}, {"cape", 0.2}, {"neck", 0.4}, {"back", 0.65}, {"hip", 0.45}, {"wear", 0.2}}},
    {"performer", {{"hat", 0.35}, {"neck", 0.4}, {"arms", 0.3}, {"cape", 0.12}, {"ears", 0.55}}},
  };
  return all;
}
/** Who goes armed. A part tagged `weapon` is left to them. */
constexpr std::string_view ARMED[] = {"guard", "rogue", "traveller", "gentry"};
/** Hair by who wears it; a cut not named here is picked like any other part. */
const Named<Odds>& HAIR_ODDS() {
  static const Named<Odds> all = {
    {"man", {{"short", 4}, {"buzz", 2}, {"quiff", 2}, {"balding", 1}, {"spiky", 1}, {"afro", 1}, {"ponytail", 0.6}, {"long", 0.6}, {"bun", 0.3}, {"bob", 0.2}, {"pigtails", 0}, {"braid", 0.2}, {"plaits", 0},
      {"undercut", 1.6}, {"sidepart", 2.5}, {"flattop", 0.5}, {"bowl", 0.4}, {"pixie", 0}, {"mullet", 0.4}, {"curls", 1.6}, {"ringlets", 0.1}, {"locs", 0.5}, {"cornrows", 0.4}, {"puffs", 0}, {"topknot", 0.4}, {"sideknot", 0.8}, {"halfup", 0.1}, {"crownbraid", 0}, {"chignon", 0}, {"sidebraid", 0}, {"tonsure", 1.5}, {"sidecut", 0.2}, {"beehive", 0}, {"spacebuns", 0}}},
    {"woman", {{"ponytail", 3}, {"bob", 3}, {"long", 3}, {"bun", 2.5}, {"short", 1}, {"afro", 1}, {"pigtails", 0.5}, {"quiff", 0.3}, {"buzz", 0.2}, {"spiky", 0.2}, {"balding", 0}, {"braid", 2}, {"plaits", 1},
      {"undercut", 0.2}, {"sidepart", 0.2}, {"flattop", 0}, {"bowl", 0.1}, {"pixie", 1.4}, {"mullet", 0.1}, {"curls", 0.8}, {"ringlets", 1.6}, {"locs", 0.6}, {"cornrows", 0.4}, {"puffs", 0.3}, {"topknot", 0.2}, {"sideknot", 0}, {"halfup", 1.8}, {"crownbraid", 1}, {"chignon", 1.8}, {"sidebraid", 1.4}, {"tonsure", 0}, {"sidecut", 0.5}, {"beehive", 0.4}, {"spacebuns", 0.3}}},
    {"boy", {{"short", 4}, {"spiky", 2}, {"quiff", 1}, {"afro", 1}, {"buzz", 1}, {"bob", 0.6}, {"ponytail", 0.2}, {"long", 0.2}, {"bun", 0}, {"pigtails", 0}, {"balding", 0}, {"mohawk", 0}, {"braid", 0}, {"plaits", 0},
      {"undercut", 0.6}, {"sidepart", 1}, {"flattop", 0.2}, {"bowl", 1.5}, {"pixie", 0}, {"mullet", 0.1}, {"curls", 1.6}, {"ringlets", 0}, {"locs", 0.2}, {"cornrows", 0.4}, {"puffs", 0}, {"topknot", 0}, {"sideknot", 0}, {"halfup", 0}, {"crownbraid", 0}, {"chignon", 0}, {"sidebraid", 0}, {"tonsure", 0}, {"sidecut", 0}, {"beehive", 0}, {"spacebuns", 0}}},
    {"girl", {{"pigtails", 3}, {"ponytail", 3}, {"bob", 2.5}, {"long", 2}, {"short", 1}, {"afro", 1}, {"bun", 0.6}, {"spiky", 0.2}, {"quiff", 0.1}, {"buzz", 0}, {"balding", 0}, {"mohawk", 0}, {"braid", 2}, {"plaits", 2.5},
      {"undercut", 0}, {"sidepart", 0}, {"flattop", 0}, {"bowl", 0.5}, {"pixie", 0.5}, {"mullet", 0}, {"curls", 0.8}, {"ringlets", 1.5}, {"locs", 0.3}, {"cornrows", 0.6}, {"puffs", 1.2}, {"topknot", 0}, {"sideknot", 0}, {"halfup", 1.2}, {"crownbraid", 0.5}, {"chignon", 0}, {"sidebraid", 1}, {"tonsure", 0}, {"sidecut", 0}, {"beehive", 0}, {"spacebuns", 1}}},
    {"oldman", {{"balding", 4}, {"short", 3}, {"buzz", 1.5}, {"long", 0.4}, {"ponytail", 0.3}, {"quiff", 0.3}, {"afro", 0.3}, {"spiky", 0}, {"bun", 0}, {"bob", 0}, {"pigtails", 0}, {"mohawk", 0}, {"braid", 0}, {"plaits", 0},
      {"undercut", 0}, {"sidepart", 2}, {"flattop", 0.1}, {"bowl", 0.2}, {"pixie", 0}, {"mullet", 0.1}, {"curls", 0.6}, {"ringlets", 0}, {"locs", 0.2}, {"cornrows", 0}, {"puffs", 0}, {"topknot", 0.1}, {"sideknot", 0.2}, {"halfup", 0}, {"crownbraid", 0}, {"chignon", 0}, {"sidebraid", 0}, {"tonsure", 1.5}, {"sidecut", 0}, {"beehive", 0}, {"spacebuns", 0}}},
    {"oldwoman", {{"bun", 4}, {"bob", 3}, {"short", 2}, {"long", 1}, {"ponytail", 0.6}, {"afro", 0.5}, {"pigtails", 0}, {"quiff", 0}, {"buzz", 0}, {"spiky", 0}, {"balding", 0}, {"mohawk", 0}, {"braid", 1.5}, {"plaits", 0.3},
      {"undercut", 0}, {"sidepart", 0.1}, {"flattop", 0}, {"bowl", 0.2}, {"pixie", 1.2}, {"mullet", 0}, {"curls", 2}, {"ringlets", 0.2}, {"locs", 0.2}, {"cornrows", 0}, {"puffs", 0}, {"topknot", 0}, {"sideknot", 0}, {"halfup", 0.2}, {"crownbraid", 0.8}, {"chignon", 2.5}, {"sidebraid", 0.2}, {"tonsure", 0}, {"sidecut", 0}, {"beehive", 0.5}, {"spacebuns", 0}}},
  };
  return all;
}
/** How the clothes of each walk of life have been kept: pristine, worn, ragged, torn. */
constexpr std::pair<std::string_view, V4> KEPT[] = {
  {"labourer", {0.2, 0.55, 0.22, 0.03}},
  {"townsfolk", {0.45, 0.45, 0.1, 0}},
  {"learned", {0.7, 0.28, 0.02, 0}},
  {"gentry", {0.78, 0.22, 0, 0}},
  {"guard", {0.3, 0.55, 0.13, 0.02}},
  {"rogue", {0.15, 0.45, 0.3, 0.1}},
  {"traveller", {0.2, 0.5, 0.26, 0.04}},
  {"performer", {0.5, 0.4, 0.1, 0}},
};
/** Hues of everyday cloth by how common they are: blue, brown, olive, ochre, dull red, teal, and now and then purple or pink. */
const List<std::pair<double, double>>& DYES() {
  static const List<std::pair<double, double>> all = {{0.6, 3}, {0.07, 3}, {0.21, 2}, {0.12, 1.5}, {0.01, 1.5}, {0.5, 1}, {0.78, 0.4}, {0.92, 0.3}};
  return all;
}
constexpr std::string_view BROWN_EYES[] = {"#4a3222", "#5a3d25", "#3a2618", "#6b5a3a"};
constexpr std::string_view LIGHT_EYES[] = {"#56708c", "#4a78a8", "#4d7a4a", "#6f7a80"};

}  // namespace

FlexoidConfig randomPerson(double seed, const RandomOptions& opts) {
  // a stream of its own, so a seed gives unrelated people with and without a walk of life
  Rng r = stream(seed, 1, 0x9e3779b1, 0x27d4eb2f);
  const Opt<Asked> among = randomWardrobe(seed, opts);
  // (what is asked for one era alone, and whether hair comes out of a bottle there)
  const Str only = among && among->eras.size() == 1 ? among->eras[0] : Str();
  const bool bottled = !among || among->eras.empty() || includes(among->eras, "modern") || includes(among->eras, "scifi") || includes(among->eras, "wasteland");
  const Str walk = orElse(opts.walk, "townsfolk");
  // all are drawn even when an option overrides one, so giving one of them does not change the others
  const Str drawnAge = weigh(r, AGE_ODDS().at(walk));
  const std::string_view drawnFrame = pick(r, FRAMES);
  const Str drawnBuild = weigh(r, BUILD_ODDS().at(walk));
  const Str youngBuild = weigh(r, Odds{{"average", 3}, {"slight", 1.5}, {"heavy", 1}});
  const auto oneOf = [](const auto& all, const Opt<Str>& word) { return word && includes(all, *word); };
  const Str age = oneOf(AGES, opts.age) ? *opts.age : drawnAge;
  const Str frame = oneOf(FRAMES, opts.frame) ? *opts.frame : Str(drawnFrame);
  // the very young and the very old are not built like people who lift for a living
  const Str build = oneOf(BUILDS, opts.build) ? *opts.build : age == "adult" ? drawnBuild : youngBuild;
  const bool man = frame == "masculine", child = age == "child", elder = age == "elder", adult = age == "adult";

  // people of one build are not copies of each other
  const Str features = oneOf(FEATURES, opts.features) ? *opts.features : randomFeatures(seed, frame);
  const BodyParams base = personBody({.age = age, .build = build, .frame = frame, .features = features});
  SomeBody body;
  const auto vary = [&](std::string_view key, double by) { body[key] = settled(slider(key), base[key] * (1 + stray(r) * by)); };
  vary("height", 0.05);
  vary("shoulders", 0.05);
  vary("waist", 0.05);
  vary("jaw", 0.15);
  vary("eyeSize", 0.14);
  vary("eyeSpacing", 0.1);
  vary("noseSize", 0.3);
  vary("earSize", 0.16);
  // (the rest of the face's shape from a stream of its own, as in `randomConfig`; a child's face strays less from a child's)
  body.take(randomFace(seed, base, child ? 0.5 : 0.7));

  const bool hard = walk == "labourer" || walk == "guard" || walk == "rogue" || walk == "traveller";
  body::SomeFace face;
  face.mouth = r() < 0.55 ? Str("neutral") : weigh(r, Odds{{"smile", 3}, {"frown", hard ? 2 : 1}, {"neutral", 1}});
  face.brows = child ? weigh(r, Odds{{"thin", 3}, {"soft", 2}, {"worried", 0.4}})
             : man   ? weigh(r, Odds{{"soft", 3}, {"thick", 3}, {"thin", 1}, {"angry", walk == "guard" || walk == "rogue" ? 2 : 0.6}, {"worried", 0.6}})
                     : weigh(r, Odds{{"soft", 4}, {"thin", 3}, {"thick", 0.8}, {"angry", 0.3}, {"worried", 0.5}});
  face.eyes = weigh(r, Odds{{"round", 4}, {"tall", 2}, {"sleepy", 1.2}, {"narrow", 1.5}});
  const double shadow = r();
  const double lined = r();
  // the lines of the face follow the age; hard living and youth show on some adults
  if (adult) face.lines = lined < (hard ? 0.3 : 0.12) ? "heavy" : lined > 0.82 ? "none" : "light";

  using Tones = List<std::pair<int, double>>;
  const int tone = static_cast<int>(floor(r() * 8));
  const Tones natural = tone >= 5 ? Tones{{0, 6}, {1, 3}, {2, 1}} : tone >= 3 ? Tones{{0, 4}, {1, 4}, {2, 3}, {3, 1.5}, {5, 0.3}} : Tones{{0, 1.5}, {1, 3}, {2, 3}, {3, 2.5}, {4, 1.5}, {5, 2.5}, {6, 2}};
  const double greying = r();
  const double dyed = r();
  const std::string_view bottle = pick(r, std::span(HAIR_TONES).subspan(9));
  std::string_view hair = HAIR_TONES[weigh(r, natural)];
  if (elder ? greying < 0.9 : adult && greying < 0.07) hair = greying < (elder ? 0.3 : 0.02) ? HAIR_TONES[7] : HAIR_TONES[8];
  else if (adult && bottled && dyed < (walk == "performer" || walk == "rogue" ? 0.15 : 0.02)) hair = bottle;
  const bool brown = r() < (tone >= 4 ? 0.92 : 0.5);
  const std::string_view eyes = pick(r, brown ? BROWN_EYES : LIGHT_EYES);

  // a small palette, as in `randomConfig`, in the dyes working clothes come in; those who dress to be seen use the whole wheel
  const bool showy = walk == "performer" || walk == "gentry";
  const auto dye = [&] {
    const double wheel = r();
    const double dip = weigh(r, DYES());
    const double common = dip + (r() - 0.5) * 0.06;
    return showy ? wheel : mod(common + 1, 1);
  };
  const double hue = dye();
  const double near = mod(hue + 0.04 + r() * 0.06, 1);
  const V3 hues{hue, near, dye()};
  const double loud = showy ? 0.25 : 0.04;
  const auto cloth = [&] {
    if (r() < 0.4) return hsl(0.08, 0.06, 0.12 + r() * 0.66);
    const double h = pick(r, hues);
    const double strong = r();
    const double s = 0.1 + strong * (r() < loud ? 0.45 : 0.2);
    return hsl(h, s, 0.2 + r() * 0.32);
  };

  const Odds& hairOdds = HAIR_ODDS().at(child ? (man ? "boy" : "girl") : elder ? (man ? "oldman" : "oldwoman") : man ? "man" : "woman");
  const bool armed = includes(ARMED, walk) && !child;
  const auto suits = [&](const PartDef& p) { return !p.walks || includes(*p.walks, walk); };
  const Odds& habits = WORN_BY().at(walk);
  const auto chance = [&](std::string_view slot) {
    if (slot == "beard") return !man || child ? 0 : elder ? 0.5 : 0.35;
    if (slot == "hair") return elder && man ? 0.82 : man ? 0.94 : 1;
    if (child && (slot == "mask" || slot == "shoulders" || slot == "cape")) return 0.0;
    const double* const habit = habits.find(slot);
    const double p = habit ? *habit : WORN().at(slot);
    return slot == "glasses" && elder ? p + 0.25 : slot == "wear" && only == "wasteland" ? p + 0.25 : p;
  };
  Named<const PartDef*> worn;
  const auto wears = [&](std::string_view slot) { const PartDef* const* def = worn.find(slot); return def ? *def : nullptr; };
  Named<PartChoice> parts;
  for (const std::string_view slot : SLOTS) {
    if (isLimbSlot(slot) || slot == "ears" || slot == "marks") continue;
    const bool wear = r() < chance(slot);
    List<const PartDef*> all;
    for (const PartDef* p : listParts(slot, among)) if ((armed || !p->tagged("weapon")) && (slot != "bottom" || !p->tagged("onepiece"))) all.push_back(p);
    // everyone is dressed: where a walk of life has nothing of its own in this world, anything that anyone wears will do
    const bool dress = slot == "top" || slot == "bottom" || slot == "boots";
    const auto fits = [&](const PartDef* p) { return p->frame.empty() || p->frame == frame; };
    List<const PartDef*> options;
    std::copy_if(all.begin(), all.end(), std::back_inserter(options), [&](const PartDef* p) { return suits(*p); });
    if (dress && std::none_of(options.begin(), options.end(), fits)) {
      options.clear();
      std::copy_if(all.begin(), all.end(), std::back_inserter(options), anybodys);
    }
    List<std::pair<const PartDef*, double>> odds;
    for (const PartDef* p : options) {
      const double* const cut = slot == "hair" ? hairOdds.find(p->id) : nullptr;
      odds.push_back({p, (slot == "hair" ? (cut ? *cut : 1) : p->walks ? 2.5 : 1) * (fits(p) ? 1 : 0.1)});
    }
    const bool any = std::any_of(odds.begin(), odds.end(), [](const auto& o) { return o.second > 0; });
    const PartDef* const one = any ? weigh(r, odds) : nullptr;
    const double paint = r();
    const Str colour = cloth();
    // a one-piece suit brings its own legs, in its own colours
    const PartDef* const top = wears("top");
    const PartDef* const suit = slot == "bottom" && top && top->tagged("onepiece") ? getPart("bottom", top->id) : nullptr;
    const PartDef* const def = suit ? suit : wear ? one : nullptr;
    if (!def) {
      parts[slot] = nullptr;
      continue;
    }
    worn[slot] = def;
    Named<Str> colors;
    const ChannelDef* const main = def->channels.find("main");
    if (suit) {
      if (const PartChoice& same = parts["top"]) for (const auto& [ch, c] : same->colors) if (def->channels.has(ch)) colors[ch] = c;
    } else if (main && !startsWith(main->color, "@") && includes(std::array{"cloth", "denim", "knit", "felt"}, main->kind) && paint < 0.7) colors["main"] = colour;
    parts[slot] = inColors(*def, std::move(colors));
  }
  for (const FoundClash& clash : findClashes(worn)) parts[clash.drop] = nullptr;
  // women's ears mostly, a few men's (one ear as often as two) and fewer children's, and none under what covers the ears
  const PartDef* const hat = wears("hat");
  if (hat && hat->hat && hat->hat->hidesEars) parts["ears"] = nullptr;
  else parts["ears"] = randomEars(seed, among, chance("ears") * (man ? 0.2 : 1) * (child ? 0.35 : 1), man ? 0.5 : 0.06, suits);
  parts["hair"] = ownHair(seed, parts["hair"]);
  const PartChoice& beard = parts["beard"];
  const PartDef* const grown = beard.plain ? getPart("beard", beard->id) : nullptr;
  const bool jaw = grown && grown->tagged("jaw");
  face.stubble = man && !child && !jaw && shadow < 0.3 ? (shadow < 0.18 ? "light" : "heavy") : "none";

  const double kept = r();
  const double slip = r();
  const V4& levels = std::find_if(std::begin(KEPT), std::end(KEPT), [&](const auto& k) { return k.first == walk; })->second;
  int level = 1;
  double sum = 0;
  for (int i = 0; i < 4; i++) if (kept < (sum += levels[i])) { level = i; break; }
  // nothing stays new for long out there
  if (only == "wasteland" && slip < 0.6) level = min(3, level + 1);
  FlexoidConfig config;
  config.age = age;
  config.build = build;
  config.frame = frame;
  config.features = features;
  config.condition = CONDITIONS[level];
  config.body = std::move(body);
  config.face = std::move(face);
  config.parts = std::move(parts);
  config.colors = {{"skin", Str(SKIN_TONES[tone])}, {"hair", Str(hair)}, {"eyes", Str(eyes)}};
  config.order = {"age", "build", "frame", "features", "condition", "body", "face", "face.mouth", "face.brows", "face.eyes", "face.lines", "face.stubble", "parts", "colors"};
  return less(std::move(config), seed, opts);
}

namespace {

/** Whether it is a colour in six digits: "#c98f68". */
bool isHex(std::string_view c) { return c.size() == 7 && c[0] == '#' && c.find_first_not_of("0123456789abcdefABCDEF", 1) == c.npos; }

V3 toHsl(const Str& hex) {
  const int n = std::stoi(hex.substr(1), nullptr, 16);
  const double r = ((n >> 16) & 255) / 255.0, g = ((n >> 8) & 255) / 255.0, b = (n & 255) / 255.0;
  const double most = max(r, g, b), least = min(r, g, b);
  const double l = (most + least) / 2;
  const double d = most - least;
  if (d < 1e-6) return {0, 0, l};
  const double s = d / (1 - abs(2 * l - 1));
  const double h = most == r ? mod((g - b) / d + 6, 6) : most == g ? (b - r) / d + 2 : (r - g) / d + 4;
  return {h / 6, min(1, s), l};
}

constexpr std::string_view DYED[] = {"cloth", "denim", "knit", "felt", "straw", "plastic", "fur"};

}  // namespace

FlexoidConfig recolor(const FlexoidConfig& config, double seed) {
  Rng r = stream(seed, 1, 0x9e3779b1, 0x85ebca6b);
  const double turn = r();
  const double rich = 0.7 + r() * 0.6;
  const double light = (r() - 0.5) * 0.12;
  const double glow = r();
  Named<PartChoice> parts;
  for (const std::string_view slot : SLOTS) {
    const PartChoice* const sel = config.parts.find(slot);
    if (!sel) continue;
    const PartDef* const def = *sel ? getPart(slot, (*sel)->id) : nullptr;
    if (!def) {
      parts[slot] = *sel;
      continue;
    }
    // all else the piece was asked with stays: its condition, how it is made, the hand it is on
    PartSelection out = **sel;
    for (const auto& [ch, cd] : def->channels) {
      const Str* const own = (*sel)->colors.find(ch);
      const Str from = own ? *own : cd.color;
      if (!isHex(from) || ch == "ink") continue;
      const auto [h, s, l] = toHsl(from);
      const double wobble = (r() - 0.5) * 0.1;
      if (cd.kind == "glow") out.colors[ch] = hsl(mod(h + glow, 1), s, l);
      else if (cd.kind == "leather") {
        const double brown = clamp(h + (r() - 0.5) * 0.05, 0, 0.12);
        out.colors[ch] = hsl(brown, s * (0.8 + 0.4 * r()), clamp(l + wobble, 0.06, 0.6));
      } else if (!includes(DYED, cd.kind)) continue;
      else if (s < 0.1) out.colors[ch] = hsl(h, s, clamp(l + wobble + light, 0.05, 0.92));
      else out.colors[ch] = hsl(mod(h + turn + (r() - 0.5) * 0.04, 1), clamp(s * rich, 0.05, 0.85), clamp(l + wobble * 0.6 + light, 0.1, 0.8));
    }
    parts[slot] = std::move(out);
  }
  FlexoidConfig again = config;
  again.parts = std::move(parts);
  return again;
}
FlexoidConfig recolor(const FlexoidConfig& config) { return recolor(config, anySeed()); }

}  // namespace fx
