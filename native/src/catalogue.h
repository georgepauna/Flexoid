// Everything a character can be made of, said in words, and configs repaired: what a language model or a tool needs that
// picks clothes without seeing them (src/catalogue.ts).
#pragma once
#include "config.h"
#include "parts/types.h"
#include "parts/worlds.h"

namespace fx {

class Json;

// ---- the catalogue as plain data ----

struct CataloguePart {
  Str id;
  Str label;
  /** What it looks like and who would wear it. */
  Str about;
  /** When it belongs (every era, for a part that goes anywhere), whose dress it is (none: anyone's) and the kind of story it is only found in (none: any). */
  List<parts::Era> eras;
  List<parts::Culture> cultures;
  List<parts::Genre> genres;
  /** The six themes its eras come to. */
  List<parts::Theme> themes;
  /** The walks of life it suits; empty: nobody wears it by chance. */
  List<parts::Walk> walks;
  /** The frame that mostly wears it, 'masculine' or 'feminine', where one does. */
  Str frame;
  List<Str> tags;
  /** The carry points it gives, and what kind of thing it keeps at each: `{{"hipL", "sword"}}`; 'item' is a pocket, a pouch or a bag, a place for a small thing with nothing of its own in it. */
  Named<Str> keeps;
  /** Other ways it is made, by the name to ask for (`PartSelection::variant`), each in a few words: `{{"rolled", "Sleeves rolled to the elbow"}}`. */
  Named<Str> variants;
  /** Sliders of its own, by the name to ask for (`PartSelection::shape`). */
  Named<parts::PartShape> shape;
  /** The colours that can be set, with their defaults ("@skin", "@hair": follows the character). */
  Named<parts::ChannelDef> channels;
};

struct ClashSide {
  parts::SlotId slot;
  /** The tag that marks the parts concerned; without one, every part of the slot. */
  Str tag;
  List<Str> ids;
};

struct Catalogue {
  /** A word somebody can say, and what it stands for. */
  struct Option { Str id, about; };
  struct Entry { Str id, label, about; };
  struct ThemeEntry { parts::Theme id; Str label; };
  struct WorldEntry {
    parts::WorldId id;
    Str label;
    List<parts::Era> eras;
    List<parts::Culture> cultures;
    List<parts::Genre> genres;
    int parts = 0;
    int own = 0;
    bool standing = false;
  };
  struct PersonWord { Str key, about, def; List<Option> options; };
  struct Slot { parts::SlotId id; Str label, about; List<CataloguePart> parts; };
  struct Slider {
    Str key, label, group;
    double min = 0, max = 0;
    /** How far it goes with `caricature = true`, where that is further. */
    Opt<V2> wide;
    double def = 0;
    Str about;
  };
  struct FaceWord { Str key; List<Str> options; Str def, about; };
  struct Tone { Str name, color; };
  struct ColorWord { Str key, def, about; List<Tone> tones; };
  struct MissingWord { Str key; List<Str> options; Str def, about; };
  struct Clash { ClashSide a, b; parts::SlotId drops; Str why; };
  struct Preset { Str name; parts::WorldId world; parts::Theme theme; Str walk, about; };

  /** The theme this catalogue is narrowed to, or none: for everything, or for a world or an era asked by name (`among` says which). */
  Opt<parts::Theme> theme;
  /** What it is narrowed to, in words: 'Everything', a theme's or a world's label, or the eras and cultures asked. */
  Str among;
  /** How to write a config, in a few sentences. */
  List<Str> how;
  List<ThemeEntry> themes;
  /** When, where and in what kind of story a part belongs, and the worlds that name a few of them together. `standing` worlds dress a whole person from their own wardrobe; the others borrow most of it from what anyone wears. */
  List<Entry> eras;
  List<Entry> cultures;
  List<Entry> genres;
  List<WorldEntry> worlds;
  List<Entry> walks;
  /** Who the character is, in four words: each sets where the body sliders (and for age, face lines and hair) start. */
  List<PersonWord> person;
  List<Slot> slots;
  List<Slider> body;
  List<FaceWord> face;
  /** The colours of the person. `tones` are the ready-made ones, named; any hex colour is allowed. */
  List<ColorWord> colors;
  List<Option> conditions;
  /** A limb that is not there (`FlexoidConfig::missing`): its keys, what each can be, and what it does. */
  List<MissingWord> missing;
  /** Parts that cannot be worn together: any id of `a` with any id of `b`; `drops` names the slot that gives way. */
  List<Clash> clashes;
  /** Ready-made characters, as worked examples: `PRESETS().at(name)` is the config. */
  List<Preset> presets;
};

struct WorldHolds { int parts = 0; int own = 0; bool standing = false; };
/**
 * What a world holds: the parts filed in it (those that go anywhere are not counted), how many of them are its own
 * (they name one of its cultures or genres; for a world of an era alone, all of them), and whether it stands: its own
 * wardrobe has something for the body and for the legs, the head or the feet, a dozen pieces in all, so its people do
 * not look like the people of the world next door.
 */
WorldHolds worldHolds(const parts::WorldId& id);

/**
 * Everything a character can be made of, as plain data: the slots and their parts (with a sentence each on
 * what the part looks like and who would wear it), the body sliders, face options, palette and wear levels.
 * Pass a theme for one kind of world, or a world, an era, a culture (`Setting{.world = "norse"}`, `Setting{.era = "sail", .culture = "europe"}`).
 * Made to be handed to a language model, as JSON (`jsonOf`), or to any tool that picks parts without seeing them.
 */
Catalogue describeCatalogue(const parts::Among& theme = {});
void writeJson(Json& j, const Catalogue& catalogue);
Str jsonOf(const Catalogue& catalogue);

/**
 * The same catalogue as a block of plain text, for a prompt: about a quarter of the JSON's size. One line per
 * part ("id: what it is. [who wears it] {colour channels}"), then the sliders, the face, the palette, wear
 * and what cannot be worn together.
 */
Str catalogueText(const parts::Among& theme = {});

// ---- a JSON Schema for configs ----

struct SchemaOptions {
  /** Ids only, the shortest answers; the main colour of each piece; or every channel any part of the slot has: complete, and long. */
  enum class Colors : uint8_t { none, main, all };
  /**
   * How an answer says what is worn. `slots`: every slot by name, with "none" for an empty one. `list`: a list of the
   * pieces worn, each with its slot, and nothing said about the slots left empty: for a model that puts something in
   * every slot it is asked about. In it any id may be named with any slot (a strict format has no unions to tie them),
   * and `validateConfig` puts a part in the slot it belongs to. `unions`: the same list with each entry tied to its
   * own slot's parts and colours by `anyOf`, for a format that takes unions.
   */
  enum class Parts : uint8_t { slots, list, unions };
  /** Which colours an answer sets on a part. */
  Colors colors = Colors::main;
  /**
   * The body sliders an answer sets on top of age, build, frame and features, which are always asked for. Default: none.
   * An answer may give -1 for "the usual value for such a person".
   */
  List<Str> sliders = {};
  /** True: an answer also says which limbs are missing (`missing`, with "none" for none) and fills the slots falseleg, falsehand and aid. Default false: nobody is missing anything. */
  bool limbs = false;
  Parts parts = Parts::slots;
};

/**
 * A JSON Schema (the text of it) for a config limited to one theme's parts (or to the whole catalogue), made to be
 * used as a strict response format: it has no optional keys, no unions and no numeric bounds, which is what
 * such formats cap or refuse. Every key is therefore required; "none" is the part id for an empty slot, ""
 * the colour for "keep the default" and -1 the slider for "the usual value". Slider ranges are in the
 * descriptions. The body comes from age, build, frame and features; name the sliders an answer should set as well.
 * With `Parts::list` what is worn is a list of pieces and an empty slot is one that is not named.
 * Pass whatever comes back through `validateConfig`, which clamps, clears the "none" and "", takes either form and reports.
 */
Str configSchema(const parts::Among& theme = {}, const SchemaOptions& opts = {});

// ---- repairing a config ----

struct ConfigChange {
  /** Where in the config, e.g. "parts.hat" or "body.height". */
  Str path;
  Str problem;
  /** What stood there; none where nothing did. */
  Opt<JsonValue> was;
  /** What is there now; none when the entry was taken out. */
  Opt<JsonValue> now;
};
void writeJson(Json& j, const ConfigChange& change);
struct ValidConfig {
  FlexoidConfig config;
  List<ConfigChange> changes;
};

/**
 * Make any JSON that was read (`readJson`) into a config that builds what it says. Returns the corrected config and a
 * list of what was changed: an age, build, frame or features that is none of the choices, unknown keys, slots and part
 * ids (an id that only differs in spelling, or that is the part's label, is repaired), parts from outside the theme,
 * sliders out of range, colours that are not colours, and parts that cannot be worn together. A config that needs no
 * change comes back equal, with no changes. `parts` may be a list of `{ slot, id, … }` as well (`configSchema`'s list
 * form): what comes back has it by slot, and an entry whose id is no part of the slot it names goes to the one slot
 * that has such a part.
 */
ValidConfig validateConfig(const JsonValue& input, const parts::Among& theme = {});
ValidConfig validateConfig(const FlexoidConfig& config, const parts::Among& theme = {});

/** A piece of an outfit and the slot it is worn in. */
struct WornPart { parts::SlotId slot; PartSelection piece; };
void writeJson(Json& j, const WornPart& worn);
/**
 * What a config has on as a list, slot by slot in the usual order (`configSchema`'s list form): for showing a model
 * people dressed the way its answer is wanted.
 */
List<WornPart> wornParts(const FlexoidConfig& config);

}  // namespace fx
