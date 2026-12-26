#include "catalogue.h"

#include <span>

#include "carry.h"
#include "json.h"
#include "materials.h"
#include "parts/clash.h"
#include "person.h"
#include "presets.h"

// What the part files bring along.
namespace fx::parts { const Named<EverydayPreset>& EVERYDAY_PRESETS(); }

namespace fx {

using namespace parts;

// ---- the catalogue as plain data ----

namespace {

const List<Catalogue::MissingWord>& MISSING_ABOUT() {
  static const List<Catalogue::MissingWord> all = {
    {.key = "leg", .options = {"L", "R"}, .about = "The leg that is missing, the character's left or right. The trouser leg is closed over the stump and no boot is worn there. A falseleg stands where the foot was; without one, give an aid to lean on."},
    {.key = "legAt", .options = {"shin", "thigh"}, .def = "shin", .about = "Where the leg ends: below the knee, or above it (a false leg then has a hinge for a knee)."},
    {.key = "hand", .options = {"L", "R"}, .about = "The hand that is missing. No glove is worn there. A bare stump holds nothing; a hook holds a thing in its bend, a falsehand with fingers (tag grips) closes on it."},
    {.key = "handAt", .options = {"wrist", "forearm"}, .def = "wrist", .about = "Where the arm ends: at the wrist, or half way up the forearm (the sleeve is closed over it)."},
  };
  return all;
}

/** The words of a face, as `FACE_OPTIONS` has them. */
constexpr struct { std::string_view key; Str body::FaceOptions::*usual; Opt<Str> body::SomeFace::*said; std::string_view about; } FACE_ABOUT[] = {
  {"mouth", &body::FaceOptions::mouth, &body::SomeFace::mouth, "The set of the mouth."},
  {"brows", &body::FaceOptions::brows, &body::SomeFace::brows, "The shape of the eyebrows."},
  {"eyes", &body::FaceOptions::eyes, &body::SomeFace::eyes, "The shape of the eyes."},
  {"stubble", &body::FaceOptions::stubble, &body::SomeFace::stubble, "Beard shadow painted on the jaw."},
  {"lines", &body::FaceOptions::lines, &body::SomeFace::lines, "How much ink is drawn into the face: none for a child or a smooth young face, light for most adults, heavy for a hard or weathered one, aged for the crow's feet and furrows of an elder."},
  {"lashes", &body::FaceOptions::lashes, &body::SomeFace::lashes, "How the upper eyelid is drawn: plain is one thin line, full a heavy lash line that runs out into a wing, as a woman's eyes are drawn in comics. The feminine frame starts from full."},
};
constexpr struct { std::string_view key; Opt<Str> FlexoidConfig::*said; std::string_view about, def; std::span<const std::pair<std::string_view, std::string_view>> options; } PERSON[] = {
  {"age", &FlexoidConfig::age, "How old.", "adult", AGE_ABOUT},
  {"build", &FlexoidConfig::build, "How the body is built. Most people in a town are average, slight or heavy; athletic and heroic are for those who fight or train.", "heroic", BUILD_ABOUT},
  {"frame", &FlexoidConfig::frame, "The cut of the skeleton.", "masculine", FRAME_ABOUT},
  {"features", &FlexoidConfig::features, "The kind of face. People in one place differ: give each a face of their own.", "even", FEATURES_ABOUT},
};

List<Catalogue::Tone> tones(std::span<const std::string_view> colors, std::span<const std::string_view> names) {
  List<Catalogue::Tone> out;
  for (size_t i = 0; i < colors.size(); i++) out.push_back({Str(names[i]), Str(colors[i])});
  return out;
}
Str toneList(std::span<const std::string_view> colors, std::span<const std::string_view> names) {
  List<Str> out;
  for (const auto& [name, color] : tones(colors, names)) out.push_back(name + " " + color);
  return join(out, ", ");
}
const Named<Str>& COLOR_ABOUT() {
  static const Named<Str> all = [] {
    const std::span<const std::string_view> skin(SKIN_TONES), skins(SKIN_TONE_NAMES), hair(HAIR_TONES), hairs(HAIR_TONE_NAMES);
    return Named<Str>{
      {"skin", "Skin tone, from " + toneList(skin.first(8), skins) + "; for other folk " + toneList(skin.subspan(8), skins.subspan(8)) + ". People in one place differ: use the whole range, not the middle of it."},
      {"hair", "Hair colour, also used by beards and brows: " + toneList(hair.first(9), hairs) + "; or " + toneList(hair.subspan(9), hairs.subspan(9)) + ". Vary it from person to person; an elder left at the default is grey."},
      {"eyes", "Iris colour."},
      {"brows", "Eyebrow colour; leave out to follow the hair."},
      {"mouth", "Lip colour."},
      {"nails", "Fingernail colour, for painted nails; leave out for unpainted ones. `body.nails` is their length."},
    };
  }();
  return all;
}

/** A list of words that never changes, as one that can be kept. */
template <class All> List<Str> listed(const All& all) { return List<Str>(std::begin(all), std::end(all)); }

CataloguePart describePart(const PartDef& p) {
  Named<Str> variants;
  for (const auto& [name, v] : p.variants) variants[name] = v.label;
  return {
    .id = p.id,
    .label = p.label,
    .about = p.about.empty() ? p.label + "." : p.about,
    .eras = orElse(erasIn(p), listed(ERAS)),
    .cultures = orElse(culturesIn(p), List<Culture>()),
    .genres = orElse(genresIn(p), List<Genre>()),
    .themes = orElse(p.themes, listed(THEMES)),
    .walks = orElse(p.walks, listed(WALKS)),
    .frame = p.frame,
    .tags = p.tags,
    .keeps = p.keeps,
    .variants = variants,
    .shape = p.shape,
    .channels = p.channels,
  };
}

fx::ClashSide clashSide(const parts::ClashSide& side, const Opt<Asked>& among) {
  fx::ClashSide out{.slot = side.slot, .tag = side.tag};
  for (const PartDef* p : listParts(side.slot, among)) if (side.tag.empty() || p->tagged(side.tag)) out.ids.push_back(p->id);
  return out;
}

}  // namespace

WorldHolds worldHolds(const WorldId& id) {
  const World& w = worldNamed(id);
  const Opt<Asked> among = asked(Setting{.world = id});
  WorldHolds out;
  bool top = false, more = false;
  for (const std::string_view slot : SLOTS)
    for (const PartDef* p : listParts(slot, among)) {
      const Opt<List<Culture>> cultures = culturesIn(*p);
      const Opt<List<Genre>> genres = genresIn(*p);
      if (!erasIn(*p) && !cultures && !genres) continue;
      out.parts++;
      const auto shares = [](const List<Str>& named, const Opt<List<Str>>& has) { return has && std::any_of(has->begin(), has->end(), [&](const Str& x) { return includes(named, x); }); };
      if (!(w.cultures.empty() && w.genres.empty()) && !shares(w.cultures, cultures) && !shares(w.genres, genres)) continue;
      out.own++;
      if (slot == "top") top = true;
      if (slot == "bottom" || slot == "hat" || slot == "boots") more = true;
    }
  out.standing = out.own >= 12 && top && more;
  return out;
}

Catalogue describeCatalogue(const Among& theme) {
  const Opt<Asked> among = asked(theme);
  Catalogue cat;
  cat.theme = theme.theme;
  cat.among = labelOf(theme);
  cat.how = {
    "A character is a FlexoidConfig: { age, build, frame, body, colors, face, parts, condition }. Every section and every key in it is optional.",
    "age, build, frame and features say who it is in four words, and set the body, the shape and the lines of the face and (for an elder) grey hair to match. Left out, the body is the adult comic-book hero with even features: for ordinary people say build \"average\", \"slight\" or \"heavy\", and give each a kind of face of their own.",
    "parts maps a slot to a part id, or to { id, colors: { channel: \"#rrggbb\" } } to recolour it. null or \"none\" leaves the slot empty. Ids are unique within a slot only.",
    "A part that says a variant is also made that way: { id: \"shirt\", variant: \"rolled\" } has its sleeves rolled to the elbow. Colours and everything else stay as they are.",
    "A part that says a shape (the hairstyles do) has sliders of its own: { id: \"long\", shape: { length: 1.3, wave: 1.5 } }. One left out stays as the part is made.",
    "body holds sliders, for what the four words do not say: one left out keeps the value they give it.",
    "Colours are six-digit hex strings. A channel left out, or given as \"\", keeps the default listed here.",
    "condition is how used the whole outfit is.",
    "A part that keeps something (keeps, as { place: thing }) is worn with it in place: a sword in the scabbard. { id, filled: false } wears it empty; leftHanded: true puts what is kept on the other side and the weapon in the left hand.",
    "A place that keeps \"item\" is a pocket, a pouch or a bag: empty, for a small thing of the game's own (a phone, a purse, a tool) that the pocket clips take out and put back. Such a part stays as it is on a left-hander; { id, mirror: true } wears it the other way round.",
    "caricature: true lets the body sliders go further than a person's, as far as each one's \"wide\" says: for a comic figure, not for an ordinary one.",
    "style is how realistic or how drawn the character is, 0 to 1 or by name: \"realistic\" (0), \"semirealistic\" (0.35) or \"inked\" (0.7, the comic, and the default); or \"faceted\", a look beside those, of big flat triangles. Give everyone in a scene the same one.",
    "missing: { leg: \"L\" } or { hand: \"R\" } (or both) takes a leg or a hand away: the body and the clothes end at a closed stump. The slots falseleg and falsehand are what is worn there instead (empty: a bare stump), and aid is a crutch or a cane; nobody has any of this unless the config says so.",
    "validateConfig(config, theme) repairs a config and lists what it changed; configSchema(theme) is a JSON Schema for answers.",
    "Where a theme is taken, a world can be given instead ({ world: \"norse\" }), or an era, a culture and genres apart ({ era: \"sail\", culture: \"europe\" }). A part with no culture is worn by anyone; a part with a genre is offered only where that genre is asked for.",
  };
  for (const auto& [id, label] : THEME_LABELS) cat.themes.push_back({Str(id), Str(label)});
  const auto entries = [](const auto& ids, const auto& labels, const auto& about) {
    List<Catalogue::Entry> out;
    for (const std::string_view id : ids) out.push_back({Str(id), Str(labels[id]), Str(about[id])});
    return out;
  };
  cat.eras = entries(ERAS, ERA_LABELS, ERA_ABOUT);
  cat.cultures = entries(CULTURES, CULTURE_LABELS, CULTURE_ABOUT);
  cat.genres = entries(GENRES, GENRE_LABELS, GENRE_ABOUT);
  for (const WorldId& id : WORLD_IDS()) {
    const World& w = worldNamed(id);
    const auto [parts, own, standing] = worldHolds(id);
    cat.worlds.push_back({id, w.label, w.eras, w.cultures, w.genres, parts, own, standing});
  }
  cat.walks = entries(WALKS, WALK_LABELS, WALK_ABOUT);
  for (const auto& w : PERSON) {
    Catalogue::PersonWord word{.key = Str(w.key), .about = Str(w.about), .def = Str(w.def)};
    for (const auto& [id, about] : w.options) word.options.push_back({Str(id), Str(about)});
    cat.person.push_back(std::move(word));
  }
  for (const std::string_view id : SLOTS) {
    Catalogue::Slot slot{.id = Str(id), .label = Str(SLOT_LABELS[id]), .about = Str(SLOT_ABOUT[id])};
    for (const PartDef* p : listParts(id, among)) slot.parts.push_back(describePart(*p));
    cat.slots.push_back(std::move(slot));
  }
  for (const ParamSpec& p : BODY_PARAMS) cat.body.push_back({Str(p.key), Str(p.label), Str(p.group), p.min, p.max, p.wide, p.def, Str(p.about)});
  for (const auto& f : FACE_ABOUT) cat.face.push_back({Str(f.key), body::FACE_OPTIONS().at(f.key), body::DEFAULT_FACE().*f.usual, Str(f.about)});
  const Palette& palette = DEFAULT_PALETTE();
  const Named<Str>& colorAbout = COLOR_ABOUT();
  cat.colors = {
    {"skin", palette.skin, colorAbout.at("skin"), tones(SKIN_TONES, SKIN_TONE_NAMES)},
    {"hair", palette.hair, colorAbout.at("hair"), tones(HAIR_TONES, HAIR_TONE_NAMES)},
    {"eyes", palette.eyes, colorAbout.at("eyes"), {}},
    {"brows", palette.hair, colorAbout.at("brows"), {}},
    {"mouth", palette.mouth, colorAbout.at("mouth"), {}},
    {"nails", bareNails(palette.skin), colorAbout.at("nails"), {}},
  };
  for (const std::string_view c : CONDITIONS) cat.conditions.push_back({Str(c), Str(conditionAbout(c))});
  cat.missing = MISSING_ABOUT();
  for (const parts::Clash& c : CLASHES()) {
    Catalogue::Clash clash{.a = clashSide(c.a, among), .b = clashSide(c.b, among), .drops = (c.drop == 'a' ? c.a : c.b).slot, .why = c.why};
    if (!clash.a.ids.empty() && !clash.b.ids.empty()) cat.clashes.push_back(std::move(clash));
  }
  for (const PresetGroup& g : presetGroupsIn(theme))
    for (const Str& name : g.names) {
      const EverydayPreset* const e = EVERYDAY_PRESETS().find(name);
      cat.presets.push_back({name, g.world, g.theme, e ? e->walk : Str(), e ? e->about : Str()});
    }
  return cat;
}

// ---- the catalogue as JSON ----

/** What is not there where it is empty. */
static void some(Json& j, std::string_view name, const Str& word) { if (!word.empty()) j.field(name, word); }
template <class T> static void some(Json& j, std::string_view name, const Named<T>& all) { if (!all.empty()) j.field(name, all); }

static void writeJson(Json& j, const PartShape& s) { j.open().field("label", s.label).field("min", s.min).field("max", s.max).field("default", s.base).field("about", s.about).close(); }
static void writeJson(Json& j, const ChannelDef& c) { j.open().field("label", c.label).field("color", c.color).field("kind", c.kind).close(); }
static void writeJson(Json& j, const CataloguePart& p) {
  j.open().field("id", p.id).field("label", p.label).field("about", p.about);
  j.field("eras", p.eras).field("cultures", p.cultures).field("genres", p.genres).field("themes", p.themes).field("walks", p.walks);
  some(j, "frame", p.frame);
  j.field("tags", p.tags);
  some(j, "keeps", p.keeps);
  some(j, "variants", p.variants);
  some(j, "shape", p.shape);
  j.field("channels", p.channels).close();
}
static void writeJson(Json& j, const fx::ClashSide& s) {
  j.open().field("slot", s.slot);
  some(j, "tag", s.tag);
  j.field("ids", s.ids).close();
}
static void writeJson(Json& j, const Catalogue::Option& o) { j.open().field("id", o.id).field("about", o.about).close(); }
static void writeJson(Json& j, const Catalogue::Entry& e) { j.open().field("id", e.id).field("label", e.label).field("about", e.about).close(); }
static void writeJson(Json& j, const Catalogue::ThemeEntry& t) { j.open().field("id", t.id).field("label", t.label).close(); }
static void writeJson(Json& j, const Catalogue::WorldEntry& w) {
  j.open().field("id", w.id).field("label", w.label).field("eras", w.eras).field("cultures", w.cultures).field("genres", w.genres);
  j.field("parts", w.parts).field("own", w.own).field("standing", w.standing).close();
}
static void writeJson(Json& j, const Catalogue::PersonWord& w) { j.open().field("key", w.key).field("about", w.about).field("default", w.def).field("options", w.options).close(); }
static void writeJson(Json& j, const Catalogue::Slot& s) { j.open().field("id", s.id).field("label", s.label).field("about", s.about).field("parts", s.parts).close(); }
static void writeJson(Json& j, const Catalogue::Slider& s) {
  j.open().field("key", s.key).field("label", s.label).field("group", s.group).field("min", s.min).field("max", s.max);
  j.field("wide", s.wide).field("default", s.def).field("about", s.about).close();
}
static void writeJson(Json& j, const Catalogue::FaceWord& f) { j.open().field("key", f.key).field("options", f.options).field("default", f.def).field("about", f.about).close(); }
static void writeJson(Json& j, const Catalogue::Tone& t) { j.open().field("name", t.name).field("color", t.color).close(); }
static void writeJson(Json& j, const Catalogue::ColorWord& c) {
  j.open().field("key", c.key).field("default", c.def).field("about", c.about);
  if (!c.tones.empty()) j.field("tones", c.tones);
  j.close();
}
static void writeJson(Json& j, const Catalogue::MissingWord& m) {
  j.open().field("key", m.key).field("options", m.options);
  some(j, "default", m.def);
  j.field("about", m.about).close();
}
static void writeJson(Json& j, const Catalogue::Clash& c) { j.open().field("a", c.a).field("b", c.b).field("drops", c.drops).field("why", c.why).close(); }
static void writeJson(Json& j, const Catalogue::Preset& p) {
  j.open().field("name", p.name).field("world", p.world).field("theme", p.theme);
  some(j, "walk", p.walk);
  some(j, "about", p.about);
  j.close();
}
void writeJson(Json& j, const Catalogue& c) {
  j.open().key("theme").value(c.theme);
  j.field("among", c.among).field("how", c.how).field("themes", c.themes).field("eras", c.eras).field("cultures", c.cultures).field("genres", c.genres).field("worlds", c.worlds);
  j.field("walks", c.walks).field("person", c.person).field("slots", c.slots).field("body", c.body).field("face", c.face).field("colors", c.colors);
  j.field("conditions", c.conditions).field("missing", c.missing).field("clashes", c.clashes).field("presets", c.presets).close();
}
Str jsonOf(const Catalogue& catalogue) { return stringify(catalogue); }

static Str lower(Str s) {
  for (char& c : s) if (c >= 'A' && c <= 'Z') c += 'a' - 'A';
  return s;
}
/** The names of what is there, one after the other. */
template <class T> static Str namesOf(const Named<T>& all) {
  List<Str> out;
  for (const auto& [name, v] : all) out.push_back(name);
  return join(out, ", ");
}

Str catalogueText(const Among& theme) {
  const Catalogue cat = describeCatalogue(theme);
  Str out;
  const auto line = [&](const Str& text) { out += text + '\n'; };
  line("# Flexoid wardrobe" + (asked(theme) ? ": " + cat.among : Str()));
  line("");
  for (const Str& how : cat.how) line(how);
  line("");
  line("## Worlds");
  line("id: label (eras; cultures; genres). Starred: it dresses a whole person from a wardrobe of its own.");
  for (const auto& w : cat.worlds) {
    List<Str> of;
    for (const List<Str>& words : {w.eras, w.cultures, w.genres}) if (!words.empty()) of.push_back(join(words, ", "));
    line("- " + w.id + (w.standing ? "*" : "") + ": " + w.label + " (" + join(of, "; ") + ")");
  }
  line("");
  line("## Walks of life");
  line("In [brackets] after a part: who would wear it. No brackets: anyone.");
  for (const auto& w : cat.walks) line("- " + w.id + ": " + w.about);
  line("");
  line("## Who");
  for (const auto& w : cat.person) {
    line(w.key + " (default " + w.def + "): " + w.about);
    for (const auto& o : w.options) line("- " + o.id + ": " + o.about);
  }
  line("");
  line("## Parts");
  line("One per slot. In {braces}: the colours that can be set.");
  for (const auto& slot : cat.slots) {
    if (slot.parts.empty()) continue;
    line("");
    line("### " + slot.id + " (" + slot.label + "): " + slot.about);
    for (const CataloguePart& p : slot.parts) {
      Str text = "- " + p.id + ": " + p.about;
      if (p.walks.size() != WALKS.size()) text += " [" + (p.walks.empty() ? "nobody by chance" : join(p.walks, ", ")) + "]";
      List<Str> own, places, made, shape;
      for (const auto& [at, what] : p.keeps) {
        if (what == ITEM) places.push_back(at);
        else own.push_back(what + " at " + at);
      }
      for (const auto& [name, what] : p.variants) made.push_back('"' + name + "\": " + lower(what));
      for (const auto& [name, s] : p.shape) shape.push_back(name + " " + fx::text(s.min) + " to " + fx::text(s.max) + ", " + fx::text(s.base));
      if (!own.empty()) text += " (keeps " + join(own, ", ") + ")";
      if (!places.empty()) text += " (a place for a small thing at " + join(places, ", ") + ")";
      if (!made.empty()) text += " (variant " + join(made, "; ") + ")";
      if (!shape.empty()) text += " (shape " + join(shape, "; ") + ")";
      line(text + " {" + namesOf(p.channels) + "}");
    }
  }
  line("");
  line("## Body sliders");
  line("key: lowest to highest (default without age, build, frame or features). What it does.");
  for (const auto& b : cat.body) line("- " + b.key + ": " + text(b.min) + " to " + text(b.max) + " (" + text(b.def) + "). " + b.about);
  line("");
  line("## Face");
  for (const auto& f : cat.face) line("- " + f.key + ": " + join(f.options, ", ") + " (default " + f.def + "). " + f.about);
  line("");
  line("## Colours of the person");
  for (const auto& c : cat.colors) line("- " + c.key + " (default " + c.def + "): " + c.about);
  line("");
  line("## Condition");
  for (const auto& c : cat.conditions) line("- " + c.id + ": " + c.about);
  line("");
  line("## Missing limbs");
  line("missing: { key: value }. Left out: nothing is missing.");
  for (const auto& m : cat.missing) line("- " + m.key + ": " + join(m.options, ", ") + (m.def.empty() ? "" : " (default " + m.def + ")") + ". " + m.about);
  if (!cat.clashes.empty()) {
    const auto ids = [](const fx::ClashSide& x) { return x.slot + " " + (x.tag.empty() ? "(any)" : join(x.ids, ", ")); };
    line("");
    line("## Not together");
    for (const auto& c : cat.clashes) line("- " + ids(c.a) + " with " + ids(c.b) + ": " + c.why + ". The " + c.drops + " comes off.");
  }
  return out;
}

// ---- a JSON Schema for configs ----

namespace {

/** A schema, as the JSON it is. */
using Schema = Str;

/** Every key required, nothing else allowed: what a strict response format wants of an object. */
Schema obj(const Named<Schema>& properties, std::string_view description = {}) {
  Json j;
  List<Str> names;
  j.open().field("type", "object");
  if (!description.empty()) j.field("description", description);
  j.key("properties").open();
  for (const auto& [name, schema] : properties) j.key(name).raw(schema), names.push_back(name);
  j.close();
  return j.field("required", names).field("additionalProperties", false).close().out;
}
Schema hex(const Str& what) {
  Json j;
  return j.open().field("type", "string").field("description", what + " \"#rrggbb\", or \"\" for the default.").close().out;
}
Schema choice(const List<Str>& options, std::string_view description) {
  Json j;
  return j.open().field("type", "string").field("enum", options).field("description", description).close().out;
}
/** Those of a list that are not in it before. */
void addNew(List<Str>& to, const Str& one) { if (!includes(to, one)) to.push_back(one); }

}  // namespace

Str configSchema(const Among& theme, const SchemaOptions& opts) {
  using Colors = SchemaOptions::Colors;
  using Parts = SchemaOptions::Parts;
  const Opt<Asked> among = asked(theme);
  /** What an answer says of the colours of one of these parts. */
  const auto colorsOf = [&](const List<const PartDef*>& parts) {
    List<Str> channels;
    if (opts.colors == Colors::main) channels = {"main"};
    else for (const PartDef* p : parts) for (const auto& [ch, def] : p->channels) addNew(channels, ch);
    Named<Schema> each;
    for (const Str& ch : channels) each[ch] = hex(opts.colors == Colors::main ? "The main colour of the piece." : "The " + ch + " colour, where the chosen part has one.");
    return obj(each);
  };
  const auto aboutSlot = [](std::string_view slot) { return Str(SLOT_LABELS[slot]) + ". " + Str(SLOT_ABOUT[slot]); };
  const auto slotSchema = [&](std::string_view id) {
    const List<const PartDef*> parts = listParts(id, among);
    List<Str> ids;
    for (const PartDef* p : parts) ids.push_back(p->id);
    // everyone wears something on the legs: the one slot that cannot be empty
    if (id != "bottom") ids.push_back("none");
    const Str about = aboutSlot(id);
    if (opts.colors == Colors::none) return choice(ids, about);
    Json pick;
    pick.open().field("type", "string").field("enum", ids).close();
    return obj({{"id", pick.out}, {"colors", colorsOf(parts)}}, about);
  };
  // a slot the theme has nothing for is left out
  List<std::string_view> slots;
  for (const std::string_view s : SLOTS) if (!listParts(s, among).empty() && (opts.limbs || !includes(LIMB_SLOTS, s))) slots.push_back(s);
  /** One piece of a list: its slot, its id and its colours, for the slots given (all of them, or the one of a union's branch). */
  const auto piece = [&](const List<std::string_view>& of) {
    const bool several = of.size() > 1;
    List<const PartDef*> parts;
    List<Str> ids, where;
    for (const std::string_view s : of) {
      List<Str> own;
      for (const PartDef* p : listParts(s, among)) parts.push_back(p), own.push_back(p->id), addNew(ids, p->id);
      where.push_back(several ? Str(s) + " (" + aboutSlot(s) + "): " + join(own, ", ") + "." : aboutSlot(s));
    }
    Named<Schema> all = {
      {"slot", choice(listed(of), (several ? "Where the piece is worn. " : "") + join(where, " "))},
      {"id", choice(ids, several ? "The piece: one of the parts of its slot." : "The piece.")},
    };
    if (opts.colors != Colors::none) all["colors"] = colorsOf(parts);
    return obj(all);
  };

  Named<Schema> all;
  for (const auto& w : PERSON) {
    List<Str> ids, each;
    for (const auto& [id, about] : w.options) ids.push_back(Str(id)), each.push_back(Str(id) + ": " + Str(about));
    all[w.key] = choice(ids, Str(w.about) + " " + join(each, " "));
  }
  Named<Schema> sliders;
  for (const ParamSpec& p : BODY_PARAMS) {
    if (!includes(opts.sliders, p.key)) continue;
    Json j;
    sliders[p.key] = j.open().field("type", "number").field("description", Str(p.about) + " " + text(p.min) + " to " + text(p.max) + ", or -1 for the usual value of the age, build, frame and features.").close().out;
  }
  if (!sliders.empty()) all["body"] = obj(sliders, "Body sliders, on top of age, build, frame and features.");
  Named<Schema> colors;
  for (const char* k : {"skin", "hair", "eyes", "mouth", "nails"}) colors[k] = hex(COLOR_ABOUT().at(k));
  all["colors"] = obj(colors, "The colours of the person.");
  Named<Schema> face;
  for (const auto& f : FACE_ABOUT) face[f.key] = choice(body::FACE_OPTIONS().at(f.key), Str(f.about) + " Default " + body::DEFAULT_FACE().*f.usual + ".");
  all["face"] = obj(face);
  if (opts.parts == Parts::slots) {
    Named<Schema> each;
    for (const std::string_view s : slots) each[s] = slotSchema(s);
    all["parts"] = obj(each, "What is worn, one part per slot; \"none\" leaves a slot empty.");
  } else {
    Json j;
    j.open().field("type", "array");
    j.field("description",
      "What the person has on: one entry for each piece, and none for a slot that stays empty. No slot twice, and always one for \"bottom\". "
      "List what such a person would wear and no more: hair, a top, a bottom and footwear, and for most people two to four things besides.");
    j.key("items");
    if (opts.parts == Parts::list) j.raw(piece(slots));
    else {
      j.open().key("anyOf").openList();
      for (const std::string_view s : slots) j.raw(piece({s}));
      j.closeList().close();
    }
    all["parts"] = j.close().out;
  }
  if (opts.limbs) {
    Named<Schema> limbs;
    for (const auto& m : MISSING_ABOUT()) {
      List<Str> options = m.options;
      if (m.def.empty()) options.insert(options.begin(), "none");
      limbs[m.key] = choice(options, m.about);
    }
    all["missing"] = obj(limbs, "A limb that is not there; \"none\" for a leg or a hand that is.");
  }
  List<Str> conditions;
  for (const std::string_view c : CONDITIONS) conditions.push_back(Str(c) + ": " + Str(conditionAbout(c)));
  all["condition"] = choice(listed(CONDITIONS), "How used the whole outfit is. " + join(conditions, " "));
  return obj(all, "A Flexoid character" + (among ? " for a " + lower(labelOf(theme)) + " world" : Str()) + ".");
}

// ---- repairing a config ----

namespace {

using Kind = JsonValue::Kind;

JsonValue jsonNull() { return {}; }
JsonValue jsonText(Str s) { return {.kind = Kind::string, .string = std::move(s)}; }
JsonValue jsonNumber(double x) { return {.kind = Kind::number, .number = x}; }

/** What stands under a name; nothing where it is null, or not there. */
const JsonValue* under(const JsonValue& v, std::string_view name) {
  const JsonValue* const x = v.find(name);
  return x && !x->isNull() ? x : nullptr;
}
Opt<JsonValue> copyOf(const JsonValue* v) { return v ? Opt<JsonValue>(*v) : std::nullopt; }

std::string_view trimmed(std::string_view s) {
  const size_t from = s.find_first_not_of(" \t\n\r\v\f"), to = s.find_last_not_of(" \t\n\r\v\f");
  return from == s.npos ? std::string_view() : s.substr(from, to - from + 1);
}
/** The letters and digits alone, in lower case. */
Str plain(std::string_view s) {
  Str out;
  for (const char c : lower(Str(s))) if (c >= 'a' && c <= 'z' || c >= '0' && c <= '9') out += c;
  return out;
}
/** Null and "" both mean "the default". */
bool unset(const JsonValue& v) { return v.isNull() || v.kind == Kind::string && trimmed(v.string).empty(); }
/** "#abc", "ABCDEF", "#AbCdEf" → "#aabbcc" form, or none. */
Opt<Str> hexOf(const JsonValue& v) {
  if (v.kind != Kind::string) return {};
  Str s = lower(Str(trimmed(v.string)));
  if (startsWith(s, "#")) s.erase(0, 1);
  if ((s.size() != 3 && s.size() != 6) || s.find_first_not_of("0123456789abcdef") != s.npos) return {};
  if (s.size() == 6) return "#" + s;
  Str out = "#";
  for (const char c : s) out += c, out += c;
  return out;
}
/** The part of a slot by its id as given, by one that only differs in spelling, or by its label. */
const PartDef* partOf(std::string_view slot, const Str& want) {
  if (const PartDef* p = getPart(slot, want)) return p;
  const List<const PartDef*> all = listParts(slot);
  for (const PartDef* p : all) if (plain(p->id) == plain(want)) return p;
  for (const PartDef* p : all) if (plain(p->label) == plain(want)) return p;
  return nullptr;
}

/** A config on its way through the repair, section by section. */
struct Repair {
  const JsonValue& input;
  const Among& theme;
  Opt<Asked> among;
  FlexoidConfig config = {};
  List<ConfigChange> changes = {};

  void note(Str path, Str problem, Opt<JsonValue> was, Opt<JsonValue> now = {}) { changes.push_back({std::move(path), std::move(problem), std::move(was), std::move(now)}); }
  /** Go through one section; null means "the default" and passes silently. Tells whether the section is there. */
  template <class Each> bool section(const Str& name, Each&& each) {
    const JsonValue* const v = under(input, name);
    if (!v) return false;
    if (!v->isObject()) return note(name, "not an object", *v), false;
    for (const auto& [k, x] : v->fields) if (!unset(x)) each(k, x, name + "." + k);
    return true;
  }

  void person() {
    for (const auto& w : PERSON) {
      const JsonValue* const v = under(input, w.key);
      if (!v || unset(*v)) continue;
      List<Str> ids;
      for (const auto& [id, about] : w.options) ids.push_back(Str(id));
      const Str word = v->kind == Kind::string ? plain(v->string) : Str();
      if (!includes(ids, word)) {
        note(Str(w.key), "not one of " + join(ids, ", "), *v);
        continue;
      }
      if (word != v->string) note(Str(w.key), "spelling repaired", *v, jsonText(word));
      config.*w.said = word;
    }
  }

  void body() {
    const JsonValue* const wide = input.find("caricature");
    const bool caricature = wide && wide->kind == Kind::boolean && wide->boolean;
    section("body", [&](const Str& k, const JsonValue& v, const Str& path) {
      const auto spec = std::find_if(std::begin(BODY_PARAMS), std::end(BODY_PARAMS), [&](const ParamSpec& p) { return p.key == k; });
      if (spec == std::end(BODY_PARAMS)) return note(path, "unknown slider", v);
      if (v.kind != Kind::number || !std::isfinite(v.number)) return note(path, "not a number", v);
      // -1: the usual value for the age, build, frame and features
      if (v.number == -1) return;
      const auto [least, most] = sliderRange(*spec, caricature);
      const double c = min(most, max(least, v.number));
      if (c != v.number) note(path, "out of range " + text(least) + " to " + text(most), v, jsonNumber(c));
      config.body[k] = c;
    });
  }

  void colors() {
    section("colors", [&](const Str& k, const JsonValue& v, const Str& path) {
      if (!COLOR_ABOUT().has(k)) return note(path, "unknown colour", v);
      const Opt<Str> h = hexOf(v);
      if (!h) return note(path, "not a hex colour", v);
      if (*h != v.string) note(path, "colour rewritten as #rrggbb", v, jsonText(*h));
      config.colors[k] = *h;
    });
  }

  void face() {
    section("face", [&](const Str& k, const JsonValue& v, const Str& path) {
      const List<Str>* const options = body::FACE_OPTIONS().find(k);
      if (!options) return note(path, "unknown face option", v);
      if (v.kind != Kind::string || !includes(*options, v.string)) return note(path, "not one of " + join(*options, ", "), v);
      for (const auto& f : FACE_ABOUT) if (f.key == k) config.face.*f.said = v.string;
      config.order.push_back("face." + k);
    });
  }

  /** What is true or left out. */
  void yes(const Str& name, bool FlexoidConfig::*said) {
    const JsonValue* const v = under(input, name);
    if (!v) return;
    if (v->kind != Kind::boolean) note(name, "not true or false", *v);
    else if (v->boolean) config.*said = true;
  }

  void style() {
    const JsonValue* const s = under(input, "style");
    if (!s || unset(*s)) return;
    const auto range = [&](const JsonValue& v, const Str& path) -> Opt<double> {
      if (v.kind != Kind::number || !std::isfinite(v.number)) return note(path, "not a number", v), std::nullopt;
      // (2 is the faceted look, which is no place on the dial)
      const double c = v.number == FACETED ? v.number : min(1, max(0, v.number));
      if (c != v.number) note(path, "outside 0 to 1", v, jsonNumber(c));
      return c;
    };
    if (s->kind == Kind::string) {
      if (STYLES[s->string]) config.style = s->string;
      else note("style", "not one of " + join(STYLE_NAMES, ", "), *s);
    } else if (s->kind == Kind::number) {
      if (const Opt<double> place = range(*s, "style")) config.style = *place;
    } else if (s->isObject()) {
      SomeStyle out;
      for (const auto& [k, v] : s->fields) {
        Opt<double>* const part = k == "shape" ? &out.shape : k == "surface" ? &out.surface : k == "lines" ? &out.lines : k == "motion" ? &out.motion : nullptr;
        if (part) *part = range(v, "style." + k);
        else note("style." + k, "unknown key", v);
      }
      if (out != SomeStyle{}) config.style = out;
    } else note("style", "not a name, a number or an object", *s);
  }

  void missing() {
    const JsonValue* const given = under(input, "missing");
    if (!given) return;
    if (!given->isObject()) return note("missing", "not an object", *given);
    Named<Str> m;
    for (const auto& [k, v] : given->fields) {
      const List<Catalogue::MissingWord>& words = MISSING_ABOUT();
      const auto about = std::find_if(words.begin(), words.end(), [&, &k = k](const auto& w) { return w.key == k; });
      if (about == words.end()) {
        note("missing." + k, "unknown key", v);
        continue;
      }
      if (unset(v) || v.kind == Kind::string && v.string == "none") continue;
      const Str word = v.kind == Kind::string ? plain(v.string) : Str();
      Str id;
      for (const Str& o : about->options) if (id.empty() && plain(o) == word) id = o;
      if (id.empty() && about->def.empty()) id = word == "left" ? "L" : word == "right" ? "R" : "";
      if (id.empty()) {
        note("missing." + k, "not one of " + join(about->options, ", "), v);
        continue;
      }
      if (id != v.string) note("missing." + k, "spelling repaired", v, jsonText(id));
      m[k] = id;
    }
    const auto limb = [&](std::string_view name) { const Str* s = m.find(name); return s ? Opt<Hand>(*s == "L" ? Hand::L : Hand::R) : std::nullopt; };
    const auto cut = [&](const Str& at, const Str& name) {
      const Str* const s = m.find(at);
      if (!s) return Str();
      if (m.has(name)) return *s;
      note("missing." + at, "no " + name + " is missing", jsonText(*s));
      return Str();
    };
    Missing out;
    out.leg = limb("leg");
    out.legAt = cut("legAt", "leg");
    out.hand = limb("hand");
    out.handAt = cut("handAt", "hand");
    if (out.leg || out.hand) config.missing = out;
  }

  void detail() {
    const JsonValue* const v = under(input, "detail");
    if (!v) return;
    if (v->kind != Kind::number || !std::isfinite(v->number)) return note("detail", "not a number", *v);
    config.detail = min(2, max(0.4, v->number));
    if (*config.detail != v->number) note("detail", "out of range 0.4 to 2", *v, jsonNumber(*config.detail));
  }

  /** A list of what is worn, by slot: the first entry of a slot stays. */
  Named<JsonValue> bySlot(const List<JsonValue>& list) {
    Named<JsonValue> out;
    for (size_t i = 0; i < list.size(); i++) {
      const JsonValue& e = list[i];
      const Str path = "parts[" + std::to_string(i) + "]";
      const JsonValue* const asked = e.isObject() ? e.find("id") : nullptr;
      if (!asked || asked->kind != Kind::string) {
        note(path, "not { slot, id }", e);
        continue;
      }
      const Str& id = asked->string;
      if (unset(*asked) || plain(id) == "none") continue;
      const JsonValue* const said = e.find("slot");
      std::string_view named;
      if (said && said->kind == Kind::string) for (const std::string_view s : SLOTS) if (named.empty() && plain(s) == plain(said->string)) named = s;
      // an id that is no part of the slot named, or none of this world, and a part of one other only, is worn there
      const PartDef* const own = named.empty() ? nullptr : partOf(named, id);
      List<std::string_view> home;
      if (!own || !belongs(*own, among)) for (const std::string_view s : SLOTS) if (const PartDef* p = partOf(s, id); p && belongs(*p, among)) home.push_back(s);
      const std::string_view slot = home.size() == 1 ? home[0] : named;
      if (slot.empty()) {
        note(path + ".slot", "unknown slot", copyOf(said));
        continue;
      }
      if (!said || said->kind != Kind::string || slot != said->string)
        note(path + ".slot", !named.empty() && slot != named ? id + " is worn in the slot " + Str(slot) : "spelling repaired", copyOf(said), jsonText(Str(slot)));
      if (out.has(slot)) {
        note(path, "a second piece for the slot " + Str(slot), e);
        continue;
      }
      JsonValue rest = e;
      std::erase_if(rest.fields, [](const auto& f) { return f.first == "slot"; });
      out[slot] = std::move(rest);
    }
    return out;
  }

  /** What else is said of a piece: colours, wear, how it is made. */
  PartSelection selection(const Str& slot, const PartDef& def, const JsonValue& v, const Str& path) {
    PartSelection sel{.id = def.id};
    for (const auto& [key, x] : v.fields) if (!includes(std::array{"id", "colors", "condition", "variant", "shape", "filled", "mirror"}, key)) note(path + "." + key, "unknown key", x);
    if (const JsonValue* const colors = under(v, "colors")) {
      if (!colors->isObject()) note(path + ".colors", "not an object", *colors);
      for (const auto& [ch, col] : colors->fields) {
        if (unset(col)) continue;
        const Str at = path + ".colors." + ch;
        const Opt<Str> h = hexOf(col);
        if (!def.channels.has(ch)) note(at, "no such colour on " + def.id + ": it has " + namesOf(def.channels), col);
        else if (!h) note(at, "not a hex colour", col);
        else {
          if (*h != col.string) note(at, "colour rewritten as #rrggbb", col, jsonText(*h));
          sel.colors[ch] = *h;
        }
      }
    }
    if (const JsonValue* const c = under(v, "condition"); c && !unset(*c)) {
      if (c->kind == Kind::string && conditionLevel(c->string) >= 0) sel.condition = c->string;
      else note(path + ".condition", "not one of " + join(CONDITIONS, ", "), *c);
    }
    if (const JsonValue* const made = under(v, "variant"); made && !unset(*made)) {
      if (made->kind == Kind::string && def.variants.has(made->string)) sel.variant = made->string;
      else note(path + ".variant", def.variants.empty() ? def.id + " is made one way" : def.id + " is made as " + namesOf(def.variants) + ", or as it is", *made);
    }
    if (const JsonValue* const shape = under(v, "shape"); shape && !unset(*shape)) {
      if (!shape->isObject()) note(path + ".shape", "not an object", *shape);
      else {
        Named<double> asked;
        for (const auto& [k, n] : shape->fields) {
          const Str at = path + ".shape." + k;
          const PartShape* const s = def.shape.find(k);
          const bool number = n.kind == Kind::number && std::isfinite(n.number);
          if (!s) note(at, def.shape.empty() ? def.id + " has no sliders" : def.id + " has the sliders " + namesOf(def.shape), n);
          else if (!number) note(at, "not a number", n);
          else if (n.number < s->min || n.number > s->max) note(at, "outside " + text(s->min) + " to " + text(s->max), n, jsonNumber(min(s->max, max(s->min, n.number))));
          if (number) asked[k] = n.number;
        }
        sel.shape = shapeOf(def, asked);
      }
    }
    // only a part that keeps something can be worn the other way round, and only one with a thing of its own empty
    for (const char* key : {"filled", "mirror"}) {
      const JsonValue* const x = under(v, key);
      if (!x) continue;
      const Str at = path + "." + key;
      const bool filled = key == std::string_view("filled");
      if (x->kind != Kind::boolean) note(at, "not true or false", *x);
      else if (!filled && slot == "aid") sel.mirror = x->boolean;
      else if (def.keeps.empty()) note(at, def.id + " keeps nothing", *x);
      else if (filled && std::all_of(def.keeps.begin(), def.keeps.end(), [](const auto& k) { return k.second == ITEM; })) note(at, def.id + " keeps nothing of its own", *x);
      else if (!filled) sel.mirror = x->boolean;
      else if (!x->boolean) sel.filled = false;
    }
    return sel;
  }

  void parts() {
    const JsonValue* const said = under(input, "parts");
    Named<JsonValue> given;
    if (said && said->kind == Kind::list) given = bySlot(said->list);
    else if (said && said->isObject()) given = said->fields;
    else if (said) note("parts", "not an object or a list", *said);
    Named<PartChoice>& parts = config.parts;
    Named<const PartDef*> worn;
    const auto wears = [&](std::string_view slot) { const PartDef* const* def = worn.find(slot); return def ? *def : nullptr; };
    for (const auto& [slot, v] : given) {
      const Str path = "parts." + slot;
      if (slotIndex(slot) < 0) {
        note(path, "unknown slot", v);
        continue;
      }
      parts[slot] = nullptr;
      if (v.isNull()) continue;
      const JsonValue* const id = v.isObject() ? v.find("id") : &v;
      if (!id || id->kind != Kind::string) {
        note(path, "not a part id or { id }", v, jsonNull());
        continue;
      }
      const Str& want = id->string;
      if (unset(*id) || plain(want) == "none") continue;
      const PartDef* const def = partOf(slot, want);
      if (!def) {
        note(path, "no such part", *id, jsonNull());
        continue;
      }
      if (def->id != want) note(path, "id repaired", *id, jsonText(def->id));
      if (!belongs(*def, among)) {
        const Str world = lower(labelOf(theme));
        const bool vowel = Str("aeiou").find(world[0]) != Str::npos;
        note(path, Str("not ") + (vowel ? "an " : "a ") + world + " part", jsonText(def->id), jsonNull());
        continue;
      }
      PartSelection sel = selection(slot, *def, v, path);
      parts[slot] = sel == PartSelection{.id = def->id} ? PartChoice(def->id) : PartChoice(std::move(sel));
      worn[slot] = def;
    }
    const auto takeOff = [&](const Str& slot) { parts[slot] = nullptr, worn[slot] = nullptr; };
    for (const auto& [clash, drop, keep] : findClashes(worn)) {
      note("parts." + drop, "cannot be worn with " + keep + " " + wears(keep)->id + ": " + clash->why, jsonText(wears(drop)->id), jsonNull());
      takeOff(drop);
    }
    // a false limb is worn where one is missing
    const Opt<Missing> gone = cleanMissing(config.missing);
    const auto needs = [&](const Str& slot, const Str& limb, bool lost) {
      if (!wears(slot) || lost) return;
      note("parts." + slot, "no " + limb + " is missing (missing." + limb + ")", jsonText(wears(slot)->id), jsonNull());
      takeOff(slot);
    };
    needs("falseleg", "leg", gone && gone->leg);
    needs("falsehand", "hand", gone && gone->hand);
    // (a top that clothes the hips itself, a swimsuit, is enough below the waist)
    const PartDef* const top = wears("top");
    if (!wears("bottom") && !(top && top->tagged("hips"))) {
      const JsonValue* const was = given.find("bottom");
      note("parts.bottom", "nothing worn below the waist", was ? *was : jsonNull(), jsonText("briefs"));
      parts["bottom"] = "briefs";
    }
  }
};

}  // namespace

ValidConfig validateConfig(const JsonValue& input, const Among& theme) {
  // (a world that is not there is refused, also where nothing is worn that would ask for it)
  Repair all{.input = input, .theme = theme, .among = asked(theme)};
  FlexoidConfig& config = all.config;
  if (!input.isObject()) {
    all.note("", "not a config object", input, JsonValue{.kind = Kind::object});
    config.parts["bottom"] = "briefs";
    return {std::move(config), std::move(all.changes)};
  }
  constexpr std::string_view KEYS[] = {"age", "build", "frame", "features", "body", "caricature", "style", "colors", "face", "parts", "condition", "detail", "leftHanded", "missing"};
  for (const auto& [k, v] : input.fields) if (!includes(KEYS, k)) all.note(k, "unknown key", v);
  config.order = {"age", "build", "frame", "features", "body", "colors", "face", "condition", "caricature", "style", "leftHanded", "missing", "detail", "parts"};
  all.person();
  all.body();
  all.colors();
  all.face();
  if (const JsonValue* const c = under(input, "condition"); c && !unset(*c)) {
    if (c->kind == Kind::string && conditionLevel(c->string) >= 0) config.condition = c->string;
    else all.note("condition", "not one of " + join(CONDITIONS, ", "), *c);
  }
  all.yes("caricature", &FlexoidConfig::caricature);
  all.style();
  all.yes("leftHanded", &FlexoidConfig::leftHanded);
  all.missing();
  all.detail();
  all.parts();
  return {std::move(config), std::move(all.changes)};
}
ValidConfig validateConfig(const FlexoidConfig& config, const Among& theme) { return validateConfig(readJson(jsonOf(config)), theme); }

/** What was read, written again. */
static void writeJson(Json& j, const JsonValue& v) {
  switch (v.kind) {
    case Kind::null: j.null(); break;
    case Kind::boolean: j.value(v.boolean); break;
    case Kind::number: j.value(v.number); break;
    case Kind::string: j.value(v.string); break;
    case Kind::list: j.value(v.list); break;
    case Kind::object: j.value(v.fields); break;
  }
}
void writeJson(Json& j, const ConfigChange& c) { j.open().field("path", c.path).field("problem", c.problem).field("was", c.was).field("now", c.now).close(); }

void writeJson(Json& j, const WornPart& worn) {
  // (the slot first, and what is said of the piece after it)
  j.raw("{\"slot\":" + stringify(worn.slot) + "," + jsonOf(worn.piece).substr(1));
}
List<WornPart> wornParts(const FlexoidConfig& config) {
  List<WornPart> out;
  for (const std::string_view slot : SLOTS) if (const PartChoice* const sel = config.parts.find(slot); sel && *sel) out.push_back({Str(slot), **sel});
  return out;
}

}  // namespace fx
