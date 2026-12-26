#pragma once
#include "../props/index.h"
#include "bake.h"
#include "lend.h"
#include "pack.h"

namespace fx::game {

using props::PropId;

/**
 * A pack of props for a game: the things clips are drawn with (`props/index.h`), baked once for every figure there is. One
 * atlas and one material for the whole pack, each prop one mesh in the frame a held thing has, its colours in
 * its vertices. A prop of `makeProp` is a mesh and a material a colour channel, made when it is asked for; out of a
 * pack it is one mesh that is already there, drawn with the material every other prop of the pack is drawn with.
 *
 *     // in a build step, or on another thread: the props of the clips a game plays, in the colours it wants
 *     List<PropAsk> asks = asked(clipProps({"Sweep", "TakeNotes", "Stir"}));
 *     asks.push_back({.id = "book", .key = "ledger", .colors = {{"main", "#5a2f2a"}}});
 *     const auto bytes = packProps(propPackData(asks));
 *     // at load time: everything is made here, nothing in the frame an act starts
 *     PropPack pack(unpackProps(bytes));
 *     // as an act starts
 *     for (const ClipProp& p : flexoid.propsFor("TakeNotes", {.prefer = {"slate"}, .pack = &pack})) flexoid.hold(p.object, p.hand, p.hold);
 *
 * A pack is baked as a game build is (`bake.h`), with no figure in it: `options` are a build's (`lod` and with it the
 * triangles a prop is thinned to, `thing`, and the side of the atlas). A prop of glass (none yet) would be drawn solid.
 */
struct PropAsk {
  PropId id;
  /** What it goes by in the pack (default: its id). A prop can be there more than once: a red book and a green one, a pail for a child's hand. */
  Str key;
  /** A colour a channel, over the prop's own: baked in. */
  Named<Str> colors;
  Opt<Condition> condition;
  /** The size of the hand, and of the body, it is made for, against those of an adult of 1.75 m (default 1, as `makeProp`). */
  Opt<double> hand;
  Opt<double> body;
  /** A prop with moving parts (`PropDef.moves`) as one stiff mesh, its parts where they lie at rest: one draw call, for a gun in somebody else's hands. What is only shown when it is used (`PropMove.loose`, the arrow of a bow) is left out. */
  bool whole = false;
  /** Without its smallest pieces (`PropOptions.plain`): what goes with `whole`, and its default there. */
  Opt<bool> plain;
  /** For a thing that is made to measure (`PropOptions`): how high it stands (default: as the clip that is done at it has it, for this `body`) and how wide what stands on it is, metres. */
  Opt<double> tall;
  Opt<double> across;
};
/** The shape a bow has at full draw (`PropDef.draws`), by its name among those of its mesh. What bends another prop is named for the part (`PropMove.shift`). */
inline constexpr const char* DRAW = "draw";
/** Props by their ids alone. */
List<PropAsk> asked(const List<PropId>& ids);

/** A pack of props as plain arrays (`packProps` makes one block of bytes of it). */
struct PropPackData {
  /** The bake: no figure in it, every prop a thing of its own (`GameData.things`, by its key). */
  GameData game;
  struct Entry { Str key; PropId id; double hand = 1, body = 1; bool whole = false; Opt<std::array<double, 4>> girth; };
  /** What is in it: by key, which prop of the library's, the hand and body it was made for, and what the fist closes on, where one does. */
  List<Entry> props;
};

/**
 * The props that clips are drawn with: what `Flexoid::propsFor` would make for them, each once. With `also`, those a
 * hand has the same way as well (what `prefer` can ask for: a slate for the clipboard, a mallet for the hammer).
 */
List<PropId> clipProps(const List<Str>& clips, bool also = false);

/** The hand the library's clips have a prop in, where that is always the same one: the hand it was made for (a clipboard's left). In the other it is to be the other way round (`PropPack::make`). */
Opt<Hand> propHand(const PropId& id);

/** Bakes a pack of props. The work of a build: for a build step or another thread, not for the frame a game is in. `surface`: what all of them are drawn as (`PropOptions.surface`), as those have it who take them in their hands. */
PropPackData propPackData(const List<PropAsk>& asks, const GameOptions& options = {}, Opt<double> surface = {});

/** A pack of props as one block of bytes, as `packGame` lays a build out: to keep in a file or send to a client. */
std::vector<uint8_t> packProps(const PropPackData& d);
/** The pack of such a block. Its arrays are copies: the block may go. */
PropPackData unpackProps(const uint8_t* bytes, size_t length);
inline PropPackData unpackProps(const std::vector<uint8_t>& bytes) { return unpackProps(bytes.data(), bytes.size()); }

/**
 * A pack of props opened: its atlas, its one material and the mesh of every prop are made here, once. `make` then
 * gives a prop as a new group with one mesh in it (and one more for each part that moves, `propPart`, or is a cord,
 * `cord.h`), which shares the pack's geometry and material: nothing is built.
 */
class PropPack {
 public:
  std::shared_ptr<Material> material;
  const PropPackData data;

  explicit PropPack(PropPackData data);

  /** What is in the pack, by key. */
  List<Str> keys() const;
  /** The key of a prop of the library's in this pack: the one made for the hand nearest in size, where it is there more than once; `key` itself where the pack has that and it is this prop. */
  Opt<Str> keyFor(const PropId& id, double hand = 1, const Opt<Str>& key = {}) const;
  struct Way { bool mirror = false; };
  /**
   * A prop of the pack, by its key, in the frame a held thing has: for `Flexoid::hold`, as one of `makeProp` is. `mirror`:
   * the other way round, for the other hand. Null where the pack has no such prop.
   */
  std::shared_ptr<Group> make(std::string_view key, const Way& way) const;
  std::shared_ptr<Group> make(std::string_view key) const { return make(key, Way{}); }

 private:
  struct Made {
    PropId id;
    double hand = 1, body = 1;
    Opt<std::array<double, 4>> girth;
    /** None where it is nothing but its cords. */
    std::shared_ptr<Geometry> geometry;
    /** Its parts that move and its cords; none where it is one mesh with them. */
    Opt<Named<std::shared_ptr<Geometry>>> parts;
  };
  Named<Made> made;
};

}  // namespace fx::game
