// What a part is, and everything it is given while it draws itself (src/parts/types.ts).
#pragma once
#include "../core/bones.h"
#include "../core/builder.h"
#include "../core/math.h"
#include "../core/rig.h"
#include "../core/tube.h"
#include "../three/math.h"
#include "worlds.h"

namespace fx { struct Kept; struct Stump; }
namespace fx::body { class ShoulderSkin; class HipSkin; }
namespace fx::parts { struct Ctx; struct Cover; struct PartDef; }

// (these four do not include this one: a `Ctx` holds what is in them)
#include "floor.h"
#include "lie.h"
#include "skirt.h"
#include "tear.h"

namespace fx::parts {

using SlotId = Str;
inline constexpr std::array<std::string_view, 24> SLOTS = {"hair", "beard", "hat", "glasses", "top", "bottom", "boots", "gloves", "cape", "neck", "back", "belt", "harness", "arms", "legs", "mask", "shoulders", "hip", "wear", "falseleg", "falsehand", "aid", "ears", "marks"};
/** Where a slot stands in `SLOTS`, -1 for a word that is none. */
int slotIndex(std::string_view slot);

inline constexpr Words SLOT_LABELS({
  {"hair", "Hair"},
  {"beard", "Facial hair"},
  {"hat", "Hat"},
  {"glasses", "Glasses"},
  {"top", "Top"},
  {"bottom", "Bottom"},
  {"boots", "Boots"},
  {"gloves", "Gloves"},
  {"cape", "Cape"},
  {"neck", "Neckwear"},
  {"back", "Back"},
  {"belt", "Belt"},
  {"harness", "Harness"},
  {"arms", "Arm gear"},
  {"legs", "Leg gear"},
  {"mask", "Mask"},
  {"shoulders", "Shoulders"},
  {"hip", "Hip"},
  {"wear", "Wear & tear"},
  {"falseleg", "False leg"},
  {"falsehand", "False hand"},
  {"aid", "Walking aid"},
  {"ears", "Earrings"},
  {"marks", "Skin marks"},
});

/** What each slot is for, in a sentence. */
inline constexpr Words SLOT_ABOUT({
  {"hair", "The haircut. Its colour is colors.hair."},
  {"beard", "Facial hair, in the hair colour."},
  {"hat", "Anything worn on the head: hats, helmets, headsets."},
  {"glasses", "Eyewear."},
  {"top", "The garment on the upper body. Empty is a bare chest."},
  {"bottom", "The garment on the legs."},
  {"boots", "Footwear. Empty is bare feet."},
  {"gloves", "Handwear."},
  {"cape", "A cloak or cape hanging from the shoulders."},
  {"neck", "Something round the neck: a scarf, a tie, jewellery, a collar."},
  {"back", "One thing carried on the back: a bag, a weapon, an instrument, a pack."},
  {"belt", "A belt over the clothes at the waist."},
  {"harness", "Straps or a vest over the chest, on top of the top."},
  {"arms", "Gear on the arms, over the sleeves."},
  {"legs", "Gear on the legs, over the trousers."},
  {"mask", "Something over the face."},
  {"shoulders", "Something on the shoulders, over the top."},
  {"hip", "One thing hanging at the hip, from the belt or a strap of its own."},
  {"wear", "The mending a hard life leaves: patches, stitches, tape."},
  {"falseleg", "What stands in for a missing leg (`missing.leg`): a peg, a pylon, a blade, a machine. Drawn only where a leg is missing."},
  {"falsehand", "What stands in for a missing hand (`missing.hand`): a hook, a carved or an iron hand, a machine. Drawn only where a hand is missing."},
  {"aid", "Something to lean on, in one hand: a crutch, a cane. For anyone, with a leg missing or not."},
  {"ears", "Jewellery in the lobes of the ears: in both, or in one (a variant)."},
  {"marks", "What is on the skin itself, where it is bare: the seams of a made body, paint."},
});

/**
 * Walks of life: who would wear a part. A part lists the ones it suits; with no list it suits anyone,
 * and with an empty list nobody gets it by chance (underwear, costume pieces).
 */
using Walk = Str;
inline constexpr std::array<std::string_view, 8> WALKS = {"labourer", "townsfolk", "learned", "gentry", "guard", "rogue", "traveller", "performer"};
inline constexpr Words WALK_LABELS({{"labourer", "Labourer"}, {"townsfolk", "Townsfolk"}, {"learned", "Learned"}, {"gentry", "Gentry"}, {"guard", "Guard"}, {"rogue", "Rogue"}, {"traveller", "Traveller"}, {"performer", "Performer"}});
inline constexpr Words WALK_ABOUT({
  {"labourer", "Works with the hands: farmer, miller, smith, carter, builder, mechanic, hauler, deck or field hand."},
  {"townsfolk", "Ordinary people at home, in the shop and in the street: shopkeeper, innkeeper, clerk, driver, student."},
  {"learned", "Lives by knowledge: healer, medic, nurse, scholar, scribe, scientist, priest, wizard."},
  {"gentry", "The well-off and those who rule: noble, rich merchant, official, executive."},
  {"guard", "Carries arms for a living: watchman, soldier, knight, police, security, trooper."},
  {"rogue", "Outside the law or the walls: outlaw, raider, smuggler, street tough, scavenger."},
  {"traveller", "On the road: carter, courier, pilgrim, hunter, ranger, pilot, adventurer."},
  {"performer", "Dresses to be looked at: minstrel, jester, dancer, athlete, reveller, anyone in costume."},
});

/** How a colour channel is shaded: 'cloth' | 'camo' | 'stripe' | 'check' | 'braid' | 'denim' | 'knit' | 'felt' | 'straw' | 'leather' | 'rubber' | 'metal' | 'mail' | 'skin' | 'hair' | 'fur' | 'glass' | 'plastic' | 'eye' | 'glow'. */
using MatKind = Str;

struct ChannelDef {
  Str label;
  /** Hex colour, or "@skin" / "@hair" / "@eyes" to follow the character palette. */
  Str color;
  MatKind kind = "cloth";
  /** 0..1, only for glass. */
  double opacity = 1;
  /** `false` on a thing's channel (`props/`): no ink lines round it. For what is thin and light, chalk on a board or the strings of a racket, which the lines would cover. */
  bool ink = true;
  bool operator==(const ChannelDef&) const = default;
};

/** A stretch of a body tube (`TubeName`) that a part hides completely (saves triangles). */
struct Cover {
  Str tube;
  double from = 0;
  double to = 0;
};

/** Hats, and masks that cover the head: where it sits and how it treats hair. */
struct HatDef {
  Opt<double> line = {};
  /** 'keep', 'tuck' or 'hide'. */
  Str hair = "tuck";
  bool hidesEars = false;
  Opt<double> low = {};
  Opt<V2> band = {};
};

/** Another way a part is made (`PartDef::variants`). */
struct PartVariant {
  Str label;
  /** What other parts are answered with while it is worn so; not said: the part's own. */
  Said<Str> tags = std::nullopt;
  /** The wear level at which the part is made so of itself, asked or not. */
  Opt<double> from = {};
};

/** A slider a part offers. */
struct PartShape {
  Str label;
  double min = 0;
  double max = 0;
  double base = 0;
  /** What it does, in a few words. */
  Str about;
};

/**
 * A part. It says where it belongs with `.filed = filed("sail europe")` (see worlds.h); with none it goes anywhere. The
 * fields stand in the order the parts are written in.
 */
struct PartDef {
  Str id;
  SlotId slot;
  Filed filed = {};
  Str label;
  /** One plain sentence: what it looks like and who would wear it. Read by people and by language models choosing parts. */
  Str about = {};
  /** Who would wear it (see WALKS): `{"guard", "rogue"}`. Leave out for anyone; an empty list, `{}`, keeps it out of random characters. */
  Said<Walk> walks = std::nullopt;
  /** The frame that mostly wears it, where one does, 'masculine' or 'feminine': a dress, a kilt. People picked by chance seldom wear it on the other. */
  Str frame = {};
  /** The carry points it gives, and what kind of thing is kept at each (see carry.h): `{{"hipL", "sword"}}`. Its `build` places each with `c.keep`. */
  Named<Str> keeps = {};
  /** Tags other parts can react to (e.g. "hood", "longsleeve"). */
  List<Str> tags = {};
  /**
   * Other ways the same part is made, by name, each with a few words for a person choosing (`PartSelection::variant`):
   * `{{"rolled", {.label = "Sleeves rolled to the elbow"}}}`. `build` and `covers` read which with `c.variant`. A
   * variant keeps the part's channels; where other parts should treat it differently it says its own `tags` (a shirt
   * with its sleeves rolled is `halfsleeves`), and they are what `c.has` answers with while it is worn so. `from` is
   * the wear level at which the part is made so of itself, asked or not (a shirt worn `ragged` has its sleeves rolled).
   */
  Named<PartVariant> variants = {};
  /** Sliders of its own, by name (`PartSelection::shape`): how far each goes and where it stands when nothing is said. */
  Named<PartShape> shape = {};
  Named<ChannelDef> channels;
  Opt<HatDef> hat = {};
  Fn<void(Ctx& c)> build;
  Fn<List<Cover>(Ctx& c)> covers = {};
  /** The themes its eras come to, filled in when it is registered. A part written with themes and no eras gets the eras from them (`historic` is the five from `medieval` to `machine`). */
  Said<Theme> themes = std::nullopt;
  /** As it is worn, what its sliders were set to (`wornAs`); never on a definition. */
  Opt<Named<double>> shaped = {};

  /** Where it is filed: `belongs(p, among)`, `erasIn(p)`. */
  operator const Filed&() const { return filed; }
  bool tagged(std::string_view tag) const { return includes(tags, tag); }
};
using PartPtr = std::shared_ptr<const PartDef>;

/** What of `asked` a part takes: the sliders it has, within their ends and to two places, and only those moved off their base. */
Opt<Named<double>> shapeOf(const PartDef& def, const Opt<Named<double>>& asked);

/** The way a part is made: the variant asked for where it offers it, else the one it takes of itself at this wear level (0 pristine to 3 torn), else empty. */
Str madeAs(const PartDef& def, std::string_view asked, double level);

/** A part as it is worn in a variant or shaped by its sliders, for the other parts to ask about: itself, or the same with the variant's tags and what the sliders say. One object a part and a variant, so that a build knows when what it asked about has changed. */
PartPtr wornAs(const PartDef* def, std::string_view variant, const Opt<Named<double>>& shaped = {});

/** A skirt of the top or the bottom, with the rows and columns it was drawn in and how near the leg its cloth comes. */
struct Hung { SlotId slot; SkirtOpts shape; Lines lines; double keep = 0; };
/** A skirt the part being built has drawn itself. */
struct Cut { SkirtOpts shape; Lines lines; double keep = 0; };

/** Where a thing is kept (`Ctx::keep`). */
struct KeepOpts {
  Bone bone;
  Vec3 at, y, z;
  V3 pull{0, 0, 0};
  bool inside = false;
};

/** What a part was told when it asked about the rest of the outfit: a part, a height, a yes or a no, a trunk, a text; nothing. */
using Answer = std::variant<std::monostate, PartPtr, double, bool, std::shared_ptr<const Trunk>, Str>;
using Reads = Named<Answer>;

/** The bones of one side by what they are called on both: `bone("Hand")`. */
struct SideBone {
  const char* side;
  Bone operator()(std::string_view n) const { return boneOf(side + Str(n)); }
};

/** Everything a part needs while it draws itself. All lengths are reference metres. */
struct Ctx {
  const Rig& rig;
  const Dims& d;
  const Tubes& t;
  /** Mesh density multiplier. */
  double detail = 1;
  /** A build that is thinned afterwards (a game build with a budget) has its head as fine as the full build's, and thins it from there: the face is painted along the head's own rows. */
  Opt<double> headDetail;
  /** Folds are modelled in the cloth instead of drawn on it with the pen (`Style.lines`): `strokes` sees to it. */
  bool modelled = false;
  /** Hair in fine strands instead of chunky locks: a surface that is real (`Style.surface`), in a build that is not thinned. */
  bool combed = false;
  /** How natural its proportions are, 0 to 1 (`Style.shape`). */
  double natural = 0;
  /** How far its face and its hair are a cartoon's, 0 to 1: half in a storybook (`toonOf`). */
  double toon = 0;
  /** Drawn with a cartoon's few clean lines (`Style.lines`). */
  bool flat = false;
  /** Drawn in big flat triangles (`Style.surface`, `facet/`): what is made of hairs or of lines elsewhere is a few shards. */
  bool facet = false;
  /** The part being built, and how worn it is: 0 pristine, 1 worn, 2 ragged, 3 torn. */
  const PartDef* part = nullptr;
  int condition = 0;
  /** The tears of the part being built. */
  Tears tears;
  /** Start a part: `keepHem` builds it again with the body hem left whole, `hemAt` with only the hem at that height torn. */
  void begin(const PartDef* part, int condition, bool keepHem = false, Opt<double> hemAt = {});
  /** Leave the hems on this limb whole whatever the condition: a bodice that ends in a waist seam, a sleeve sewn to a glove. */
  void keepHem(Limb limb);
  /** Nothing of this part tears, however worn: it only fades, stains and scratches. */
  void whole();
  /** Hems fray and trims come off from here on. */
  bool ragged() const { return condition >= 2; }
  bool torn() const { return condition >= 3; }
  /** A number in 0..1 that stays the same for this part and this n: which button is missing, which plate is dented. */
  double rand(double n = 0) const;
  /** What is being drawn into: `c.b->sink("main")`. */
  MeshBuilder* b = nullptr;
  /** Where limbs end that are missing (`config.missing`); none, usually. Set before anything is built. */
  List<Stump> stumps;
  /** The stump of the missing 'leg' or 'hand', if one is missing: what a false leg or hand is built on. */
  const Stump* stump(std::string_view limb) const;
  /** The part being built is worn the other way round (`mirror` on its selection): the hand a walking aid is in. */
  bool mirrored = false;
  /** The closed ends drawn over stumps by the part being built, as vertex ranges per sink: `amputate` leaves them be. */
  std::unordered_map<const Sink*, List<int>> capped;
  /** The carry points the part being built has placed so far (`keep`). */
  List<Kept> kept;
  /** False: the part is built without the things it keeps. They are out, in a hand or as objects of their own. */
  bool filled = true;
  /** The way the part being built is made: a variant it offers (`PartDef::variants`), asked for or taken of itself at its wear level (`madeAs`); empty as it usually is. */
  Str variant;
  /** The points whose thing is out as an object of its own (`Flexoid::thing`), so not drawn with the part either. */
  List<Str> out;
  /** One kept thing is built by itself, into `solo` (`Flexoid::thing`): the rest of the part is drawn as ever, to be thrown away. Empty: none. */
  Str alone;
  MeshBuilder* solo = nullptr;
  /** Set: a thing at home is drawn into a builder of its own, by its point, and not with the part (a game build thins it by itself). */
  Opt<Named<std::shared_ptr<MeshBuilder>>> apart;
  /**
   * A place this part keeps a thing, and the thing in it. `at` is where the hand takes the thing, `y` the way its
   * handle runs out of the fist past the thumb (down a blade, to an axe's head, up a pistol's grip to the slide)
   * and `z` the way the knuckles face when it is held (a barrel, the edge that cuts), in the rest pose; `pull` the
   * way out, in those axes (`CarryInfo::pull`). `draw` draws the thing where it is kept, stiff on `bone`, with `c.m`
   * as ever, and is handed the matrix that puts the thing's own frame there; leave it out where the thing is lost.
   * It is not called when the part is worn `filled: false`. Returns that matrix, for what is drawn round the thing.
   * `inside`: the place is a pocket or a bag, and what is kept there is out of sight (`keepIn` in pockets.h places those).
   */
  Mat4 keep(std::string_view id, const KeepOpts& o, const Fn<void(const Mat4& m)>& draw = {});
  /** The thing kept at a point is in its place, drawn with the part. False: draw what keeps it empty, with its mouth open. */
  bool home(std::string_view id) const { return filled && !includes(out, id); }
  /**
   * What the part being built has asked about the rest of the outfit, and the answers: which part
   * is in a slot, where the hat sits. `Flexoid` keeps a part's meshes for as long as every answer
   * stays the same, so whatever a part's shape depends on has to be asked through this context.
   */
  Reads reads;
  /** The part worn in a slot, or none. */
  const PartDef* wears(std::string_view slot);
  /** Put a part into a slot. */
  void wear(std::string_view slot, PartPtr def);
  /** The skirts of the top and bottom built so far, in order (`skirt` adds its own), each with the rows and columns it was drawn in. */
  List<Hung> hung;
  /** The skirts the part being built has drawn so far, each with its rows and columns: at low detail its trims lie on those (`skirt`). */
  List<Cut> cut;
  /** Those skirts, for what hangs over them: an apron is cut to the same shape, so it depends on both parts and on how they hang. */
  const List<Hung>& skirts();
  /** Set while a hat that tucks hair is worn. */
  Opt<double> hatLine();
  void hatLine(Opt<double> v) { head.hatLine = v; }
  bool hideHair();
  void hideHair(bool v) { head.hideHair = v; }
  bool hideEars();
  void hideEars(bool v) { head.hideEars = v; }
  /** A hood is up: hair should stay flat and close to the head. */
  bool hoodUp();
  void hoodUp(bool v) { head.hoodUp = v; }
  /** How far out the top stands round the trunk, as it was drawn: what is hung over it lies on that (`dressed` in lie.h). */
  std::shared_ptr<const Trunk> cloth();
  void cloth(std::shared_ptr<const Trunk> v) { head.cloth = std::move(v); }
  /** Something is wound round the neck, or comes down round it from a hood: a collar lies under that. Only the answer counts, not which part gives it. */
  bool wound();
  /** What of the body the parts built so far cover (`Flexoid` builds the slots in their order, and `marks` is the last). */
  List<Cover> covered;
  /** The same, for a part that draws on the skin and stops where the clothes begin: it is drawn again when what is covered changes. */
  const List<Cover>& under();
  /** Whether every answer in `reads` (those of an earlier build) would be the same now. */
  bool same(const Reads& reads) const;
  /**
   * A value worked out once per build and shared between parts (the scalp, the ease of the top).
   * Every part that asks for it depends on what it was worked out from, not only the first.
   */
  template <class F> const std::decay_t<std::invoke_result_t<F&>>& memo(const Str& key, F&& make) {
    using T = std::decay_t<std::invoke_result_t<F&>>;
    return *static_cast<const T*>(recall(key, [&]() -> std::shared_ptr<const void> { return std::make_shared<const T>(make()); }));
  }

  explicit Ctx(const Rig& rig);
  ~Ctx();
  Ctx(const Ctx&) = delete;
  Ctx& operator=(const Ctx&) = delete;

  Sink& m(std::string_view channel);
  int n(double cols) const { return static_cast<int>(max(6.0, round(cols * detail))); }
  const Vec3& J(Bone bone) const { return rig.joints[bone]; }
  const Skin& rigid(Bone bone) const { return fx::rigid(bone); }
  bool has(std::string_view slot, std::string_view tag = {}) { const PartDef* p = wears(slot); return p && (tag.empty() || p->tagged(tag)); }
  /** Run once per side: sgn is +1 for the character's left, -1 for the right. `c.sides([&](Side side, double s, SideBone bone) { … bone("Hand") … })` */
  template <class F> void sides(F&& fn) { fn(Side::L, 1.0, SideBone{"Left"}), fn(Side::R, -1.0, SideBone{"Right"}); }
  /** The tube of an 'arm', a 'hand', a 'leg' or a 'foot'. */
  const Tube& tube(std::string_view name, Side side) const { return t[Str(name) + letter(side)]; }
  /** Draw a piece on a tube of the body, torn and laid on what it is sewn to; tells where its points are (none where a limb is missing). */
  Opt<LoftGrid> loft(std::string_view channel, const Tube& tube, const LoftOpts& o);
  Opt<LoftGrid> loft(std::string_view channel, std::string_view tube, const LoftOpts& o) { return loft(channel, t[tube], o); }
  Opt<LoftGrid> loft(std::string_view channel, const char* tube, const LoftOpts& o) { return loft(channel, t[std::string_view(tube)], o); }
  /**
   * Whatever is worn over the shoulder or the hip moves with it the way the skin does: the weights of a piece on
   * `tb` that brings none of its own, for a loft made past `Ctx::loft` (a seam on a trouser leg).
   */
  decltype(LoftOpts::skin) held(const Tube& tb);
  /** The cloth drawn so far in this part, for what is sewn to it to lie on (parts/floor.h). */
  List<Floor> floors;
  /** The columns of the last long piece lofted on the torso: where its flat faces begin, and how wide they are (see piping). */
  Opt<Facets> facets;
  /** The last long piece lofted on the torso in each channel, its gap and its points: the body of a garment, which its shoulders run on from (`shoulderCaps`). */
  struct Body { Fn<double(double theta, double t)> off; Sink* sink = nullptr; int from = 0, to = 0; };
  Named<Body> bodies;
  /** The cloth over the shoulder of the garment being built (`shoulderCaps` leaves it for its sleeves). */
  Fn<double(double x, double theta)> shoulderCloth;
  /** How the skin by the shoulder is shared between the trunk, the collar bone and the arm: the one field the skin and whatever is worn there share. */
  const body::ShoulderSkin& shoulders();
  /** How much of what lies at the hip goes with the thigh: the one field the skin and whatever is worn there share. */
  const body::HipSkin& hip();

 private:
  std::array<PartPtr, SLOTS.size()> outfit;
  struct {
    Opt<double> hatLine;
    bool hideHair = false, hideEars = false, hoodUp = false;
    std::shared_ptr<const Trunk> cloth;
  } head;
  struct Memo { std::shared_ptr<const void> value; Reads reads; };
  std::unordered_map<Str, Memo> memos;
  std::shared_ptr<const body::ShoulderSkin> shoulder;
  std::shared_ptr<const body::HipSkin> hips;
  bool bound() const;
  Answer now(std::string_view name) const;
  const void* recall(const Str& key, const std::function<std::shared_ptr<const void>()>& make);
};

/** Add a part to the catalogue. Your own parts register the same way. */
PartDef& registerPart(PartDef def);
/** The part of that name in a slot, or none. */
PartDef* getPart(std::string_view slot, std::string_view id);
/** A `registerPart` that files everything under one theme unless the part names its own: `const auto part = themed({"modern"});`. */
struct Themed {
  List<Theme> themes;
  PartDef& operator()(PartDef def) const;
};
inline Themed themed(std::initializer_list<Theme> themes) { return {themes}; }
/** The parts of a slot, in the order they were registered; with a theme, a world or an era, culture and genres (`Setting{.world = "norse"}`), only those that belong there. */
List<const PartDef*> listParts(std::string_view slot);
List<const PartDef*> listParts(std::string_view slot, const Opt<Asked>& among);
inline List<const PartDef*> listParts(std::string_view slot, const Among& among) { return listParts(slot, asked(among)); }

}  // namespace fx::parts
