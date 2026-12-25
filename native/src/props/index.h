#pragma once
#include "../materials.h"
#include "../three/scene.h"
#include "arms.h"
#include "base.h"
#include "cords.h"
#include "craft.h"
#include "desk.h"
#include "field.h"
#include "food.h"
#include "gundata.h"
#include "house.h"
#include "loads.h"
#include "quest.h"
#include "ranged.h"
#include "road.h"
#include "study.h"
#include "tech.h"

// The named measures and helpers of the things (CHISEL, OAR, LUTE, haft …) come with this file.
// (the files that bring the things, and in which order, which is that of the catalogue: native/src/leaves.txt)

namespace fx {
struct Handling;
struct Strung;  // userdata.h
}

namespace fx::props {

/** Every prop, in the order of the catalogue. */
const List<PropId>& PROP_IDS();

/** The props as plain data, for a tool or a model that picks one without seeing it: what each is, how a hand has it, and its colours. `clipsOf(id)` says which clips were drawn with it. */
struct PropAbout {
  PropId id;
  Str label, about;
  PropKind kind;
  Opt<List<Theme>> ages;
  Opt<List<parts::Era>> eras;
  Opt<List<parts::Culture>> cultures;
  Opt<List<parts::Genre>> genres;
  Str grip;
  Fingers fingers = Fingers::closed;
  bool hangs = false;
  struct Channel { Str label, color, kind; };
  Named<Channel> channels;
};
List<PropAbout> describeProps();

/** `without`: a part of it that is left out (the bolt of a crossbow). */
struct KeptProp { Opt<double> hand; Opt<int> worn; Str without{}; };
/**
 * Draw a prop where a part keeps it (the wrench in its loop, the keys on their hook): its pieces put through `at`,
 * the matrix `c.keep` hands the drawer, stiff on `sk`, each channel into the sink `to` gives for it. What is taken
 * out of the part is then the same thing a hand gets from `makeProp`.
 */
void drawProp(const PropId& id, const Mat4& at, const Skin& sk, const ToSink& to, const KeptProp& o = {});

struct PropPiece {
  Str channel;
  /** Of a part that moves, or of a cord: which. */
  Str part;
  Geometry geometry;
  std::shared_ptr<Material> material;
  std::shared_ptr<Sink> sink;
};
/**
 * A prop as the builder leaves it: one piece a colour channel, each with its material, unmirrored, with the skin of a
 * thing stiff on the right hand still on it. What `makeProp` makes its meshes of, and what a pack of props is baked
 * from (`game/props.h`).
 */
List<PropPiece> propPieces(const PropId& id, const PropOptions& o = {});

/**
 * The named points of a prop of the library's (`PropDef.spots`) in its own frame, for the body it is made for and the
 * other way round with `mirror`: `foot` is what it stands on and `up` the way that is up then (a direction). None for
 * a prop that says none.
 */
Opt<Spots> propSpots(const PropId& id, const PropOptions& o = {});

/**
 * How a prop of the library's is handled as a thing of the world, where it is one (`handling.h`): a sack that stands
 * on a floor before it is on a shoulder. `handled(sack, *propHandling("sack", {.body = body}))` and it is put down on its
 * foot the right way up, hangs by its weight, and has its points by name (`spot(sack, "crest")`: for a second hand,
 * or the eyes). It says no grasps: a hand that takes it has it in the fist by its origin, as `hold` does and as the
 * clips are drawn. None for a prop that says no points.
 */
Opt<Handling> propHandling(const PropId& id, const PropOptions& o = {});

/**
 * Make a prop: a group named for it, a mesh a colour channel (`<id>_<channel>`, `userData->channel`), ready for
 * `Flexoid::hold`. A small one says so itself (`userData->pinch`).
 */
std::shared_ptr<Group> makeProp(const PropId& id, const PropOptions& o = {});

/** The second shape of a piece of a thing that is drawn (`PropDef.draws`) or bent (`PropMove.shift`): where each of its points is at the end of that, as a morph target. */
void drawn(Geometry& g, const Str& channel, const Fn<void(const Str&, const Vec3&, Vec3&)>& shift, bool mirror, const Str& name = {});
/** What a thing that is drawn by the other hand says of it (`UserData::strung`). */
Strung strungAs(const PropDraws& d, bool mirror);

/** Make the cords of a prop out of the meshes they are drawn as (each gets a geometry of its own). */
void hangCords(const PropId& id, Object3D* g, const Named<List<Mesh*>>& meshes, bool mirror = false);

/** The nodes of a prop's moving parts, put into its group: each at its place, knowing its way (`userData->moves`). */
Named<Object3D*> partNodes(const PropId& id, Object3D* g, bool mirror = false, Opt<double> tall = {});

/**
 * A moving part of a prop, `k` of its way from where it lies at rest (0) to the end (1): the bolt back, the trigger
 * pulled, the magazine down out of its well. Returns its node (a part that hangs somewhere else by now, a magazine in
 * a hand, is found by `propParts` before it goes), the thing itself for a part that bends it (`PropMove.shift`), or
 * null where the prop has no such part.
 */
Object3D* propPart(Object3D* prop, std::string_view name, double k);
/** The moving parts of a prop that are on it now, by name. */
Named<Object3D*> propParts(const Object3D* prop);

}  // namespace fx::props
