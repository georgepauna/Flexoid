// A complete description of a character, as a game writes it, keeps it and hands it over (src/config.ts).
#pragma once
#include "body/body.h"
#include "core/params.h"
#include "limbs.h"
#include "style.h"

namespace fx {

/** How used a piece is: fresh from the shop, lived in, frayed and stained, or falling apart. */
using Condition = Str;
inline constexpr std::array<std::string_view, 4> CONDITIONS = {"pristine", "worn", "ragged", "torn"};
/** 0 pristine to 3 torn; -1 for a word that is none of them. */
inline int conditionLevel(std::string_view c) { for (int i = 0; i < 4; i++) if (CONDITIONS[i] == c) return i; return -1; }
std::string_view conditionAbout(std::string_view condition);

struct PartSelection {
  Str id;
  /**
   * The part made another way, by a name the part itself offers (`PartDef::variants`): `{.id = "shirt",
   * .variant = "rolled"}` has its sleeves rolled to the elbow. Same colours, same tags. A name the part does not offer
   * is dropped. Empty: as it usually is.
   */
  Str variant = {};
  /**
   * Sliders of the part's own, by the names it offers (`PartDef::shape`): `{.id = "long", .shape = Named<double>{{"length", 1.3},
   * {"wave", 1.5}}}` is hair that falls further and waves more. One left out stays as the part is made; one the part does
   * not offer is dropped, and a value past its ends is brought back to them.
   */
  Opt<Named<double>> shape = {};
  /** Per-channel colour overrides (hex). */
  Named<Str> colors = {};
  /** Overrides the character's overall condition for this one piece. */
  Opt<Condition> condition = {};
  /**
   * False: worn without the things it keeps: an empty scabbard, an empty holster. The carry points are there all the
   * same (`Flexoid::carry`), for a sword or a pistol of your own.
   */
  bool filled = true;
  /**
   * A part that keeps a thing, worn the other way round: the scabbard on the right hip, the holster on the left, for a
   * hand on the other side. Default: as the character is (`leftHanded`). Other parts are worn one way only.
   */
  Opt<bool> mirror = {};
  bool operator==(const PartSelection&) const = default;
};

/** What is asked for in a slot: a part with what is said of it, a part by its id alone, or nothing worn there (`nullptr`). */
struct PartChoice {
  Opt<PartSelection> sel;
  /** Said by its id alone, and written so. */
  bool plain = false;
  PartChoice() = default;
  PartChoice(std::nullptr_t) {}
  PartChoice(std::nullopt_t) {}
  PartChoice(const char* id) : PartChoice(Str(id)) {}
  PartChoice(Str id) : plain(true) { sel.emplace(); sel->id = std::move(id); }
  PartChoice(PartSelection s) : sel(std::move(s)) {}
  explicit operator bool() const { return sel.has_value(); }
  const PartSelection& operator*() const { return *sel; }
  const PartSelection* operator->() const { return &*sel; }
  bool operator==(const PartChoice&) const = default;
};

struct Palette {
  Str skin;
  Str hair;
  Str eyes;
  /** Defaults to the hair colour. */
  Opt<Str> brows = {};
  Str mouth;
  /** Painted fingernails. Left out: unpainted, a paler tone of the skin. */
  Opt<Str> nails = {};
  bool operator==(const Palette&) const = default;
};
/** Some of the colours of a palette, by name (`Partial<Palette>`): `{{"skin", "#c98f68"}, {"eyes", "#6f8a94"}}`. */
using SomeColors = Named<Str>;
/** `{ ...palette, ...some }` */
Palette withColors(Palette palette, const SomeColors& some);

/** A complete character description, which can be written as JSON (`jsonOf`) and read again (`configOf`). What is left out is left out there too. */
struct FlexoidConfig {
  /**
   * Who this is: `age` ('child', 'adult', 'elder'), `build` ('slight', 'average', 'athletic', 'heavy', 'heroic'),
   * `frame` ('masculine', 'feminine') and `features` (the kind of face: 'even', 'square', 'long', 'round', 'heart',
   * 'hawk', 'broad', 'fine', 'heavy', 'lean') set what the sliders, the face lines and the hair colour start from.
   * Anything in `body`, `face` and `colors` still wins. Default: an adult of heroic build with even features.
   */
  Opt<Str> age = {};
  Opt<Str> build = {};
  Opt<Str> frame = {};
  Opt<Str> features = {};
  SomeBody body = {};
  /**
   * The sliders in `body` may go further than a person's: a nose like a cucumber, ears like a bat's, forearms like
   * hams (`BODY_PARAMS`: `wide`). What is worn is made to fit, as ever; at the far ends expect a layer to look
   * through another now and then. Default: a slider past its ends is brought back to them.
   */
  bool caricature = false;
  /**
   * How realistic or how drawn the character is: 'realistic' (0), 'semirealistic' (0.35), 'inked' (0.7, the house
   * style and the default) or a number between them; or its parts one by one, `SomeStyle{.shape = 0.7, .surface = 0, .lines = 0}`
   * (`Style`). `styleScene` says how a scene is lit and inked to go with it.
   */
  Opt<StyleOption> style = {};
  SomeColors colors = {};
  body::SomeFace face = {};
  /** By slot: `{{"top", "shirt"}, {"hat", nullptr}, {"boots", PartSelection{.id = "combat", .colors = {{"main", "#2b2420"}}}}}`. */
  Named<PartChoice> parts = {};
  /** How used everything worn is. Single pieces can override it. Default 'pristine'. */
  Opt<Condition> condition = {};
  /** Mesh density: 0.6 (low-poly) … 1 (default) … 1.6 (smooth close-ups). */
  Opt<double> detail = {};
  /**
   * Left-handed: the clips with something in a hand or taken from the body, and the fight, are played the other way
   * round (`isHanded` says which), and what the outfit keeps is worn on the other side: the sword on the right hip.
   */
  bool leftHanded = false;
  /**
   * A limb that is not there: a `leg` (`legAt`: 'shin', the default, or 'thigh'), a `hand` (`handAt`:
   * 'wrist' or 'forearm'), or both. The body and what is worn end at the stump, closed. The slots `falseleg` and
   * `falsehand` are what is worn there instead, and `aid` is a crutch or a cane.
   */
  Opt<Missing> missing = {};
  /**
   * The order its fields are written in as JSON, where that is not the usual one ("body"; "face.lines" for a word of
   * the face): a config that was read is written again as it stood.
   */
  List<Str> order = {};
};

/** JSON that was read: what of it makes sense is up to whoever asked. */
struct JsonValue {
  enum class Kind : uint8_t { null, boolean, number, string, list, object };
  Kind kind = Kind::null;
  bool boolean = false;
  double number = 0;
  Str string;
  List<JsonValue> list;
  /** In the order they stand; of two by one name the last counts, in the place of the first. */
  Named<JsonValue> fields;
  bool isObject() const { return kind == Kind::object; }
  /** Null and nothing at all are both nothing. */
  bool isNull() const { return kind == Kind::null; }
  const JsonValue* find(std::string_view name) const { return fields.find(name); }
  Opt<Str> asString() const { return kind == Kind::string ? Opt<Str>(string) : std::nullopt; }
  Opt<double> asNumber() const { return kind == Kind::number ? Opt<double>(number) : std::nullopt; }
  Opt<bool> asBool() const { return kind == Kind::boolean ? Opt<bool>(boolean) : std::nullopt; }
};
/** `JSON.parse`: `Refused` where the text is no JSON. */
JsonValue readJson(std::string_view text);

/** The config as JSON, letter for letter as `JSON.stringify` writes it. */
Str jsonOf(const FlexoidConfig& config);
Str jsonOf(const PartSelection& selection);
class Json;
void writeJson(Json& j, const SomeStyle& s);
/** A config a game hands over as JSON. A field whose value makes no sense is left out; `Refused` where the text is no JSON, or no object. */
FlexoidConfig configOf(std::string_view json);
FlexoidConfig configOf(const JsonValue& json);

/** #e8b592, #4a3222, #3d6b8c, #8a3b3b */
const Palette& DEFAULT_PALETTE();

inline constexpr std::array<std::string_view, 12> SKIN_TONES = {"#f6d7c0", "#eec1a0", "#e8b592", "#d39c75", "#b97d56", "#96603f", "#70442b", "#4c2d1c", "#8fbf6a", "#7fa8d9", "#c9a3e0", "#b9bec7"};
inline constexpr std::array<std::string_view, 14> HAIR_TONES = {"#16110e", "#3a2618", "#4a3222", "#7a4a26", "#b0733a", "#d9a760", "#f0d79a", "#f3efe6", "#9a9a9a", "#b83a2a", "#e06a9c", "#4a78d0", "#3fae7a", "#7d4fc0"};
/** What the tones are called, in the same order: the first eight skins are human, the first nine hair colours natural. */
inline constexpr std::array<std::string_view, 12> SKIN_TONE_NAMES = {"pale", "fair", "light", "tan", "light brown", "brown", "dark brown", "very dark", "green", "blue", "violet", "grey"};
inline constexpr std::array<std::string_view, 14> HAIR_TONE_NAMES = {"black", "dark brown", "brown", "chestnut", "ginger", "dark blond", "blond", "white", "grey", "dyed red", "dyed pink", "dyed blue", "dyed green", "dyed purple"};

}  // namespace fx
