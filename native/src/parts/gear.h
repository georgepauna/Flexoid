// Gear: everything strapped on over the clothes (src/parts/gear.ts), as other files use it.
//
// `gear::Y`, `gear::on`, `gear::strap` and `gear::Gap` share their names with those of other files and are in `gear`; the rest is
// in `parts` itself, and can be said either way.
#pragma once
#include "../core/bones.h"
#include "../core/builder.h"
#include "../core/math.h"
#include "../core/prims.h"
#include "../core/tube.h"
#include "types.h"
#include "util.h"

/**
 * Gear: everything strapped on over the clothes. Belts with pouches and
 * holsters, bandoliers and harnesses, a guard on one shoulder, wraps, bracers
 * and pads on the arms and legs. Each piece measures what is worn under it
 * and sits just outside, so any of it goes with any outfit.
 */
namespace fx::parts {

namespace gear {
inline constexpr Vec3 Y(0, 1, 0);
using Gap = Fn<double(double theta, double t)>;

// ---- placing things ---------------------------------------------------------------

/** A point `off` above a tube's surface, with the normal there. */
Pt on(const Tube& tube, double t, double theta, double off);
}  // namespace gear

/** A frame lying on a surface: x across, y as near `up` as the surface allows, z straight out. */
Mat4 frame(const Pt& at, const Vec3& up, double lift = 0);

struct SlabOpts {
  /** 0.5 = a soft pillow, 0.85 = nearly a box. */
  double square = 0.7;
  /** Wider at the top than the bottom by this fraction (negative: the other way). */
  double taper = 0;
  int rows = 6;
  int cols = 12;
};

/**
 * A rounded slab lying on a surface: pouches, pads, plates, holsters. `w` is
 * its width across, `h` its height along `up`, `d` how far it stands out.
 */
void slab(Sink& sink, const Pt& at, const Vec3& up, double w, double h, double d, const Skin& skin, const SlabOpts& o = {});

/** A flat-faced plate. */
void plate(Sink& sink, const Pt& at, const Vec3& up, double w, double h, double d, const Skin& skin);

/** A wire ring lying on a surface. */
void ringOn(Sink& sink, const Pt& at, double r, double wire, const Skin& skin, double squash = 1);

/** A spike standing on a surface. */
void spike(Sink& sink, const Pt& at, double r, double len, const Skin& skin);

/** A pouch with a flap and a snap. */
void pouch(Ctx& c, const Str& body, const Str& flap, const Str& snap, const Pt& at, const Vec3& up, double w, double h, double d, const Skin& skin);

/** `mixSkin({{Chest, 0.6}, {Spine, 0.4}})` */
inline Skin mixSkin(std::initializer_list<std::pair<Bone, double>> parts) { return skin(parts); }

inline constexpr double BARE = 0.0055;

namespace gear {
/** A strap round a limb. */
void strap(Ctx& c, const Str& channel, const Tube& tube, double t0, double t1, const Of<double(double theta, double t)>& gap, double thick = 0.0036);
}

// ---- what is worn underneath ------------------------------------------------------

/** How far out a belt has to sit to lie on whatever covers the hips. */
gear::Gap waistGap(Ctx& c, bool apron = true);

/** Gap for things strapped to a leg. `low`: at or below the knee. */
double legGap(Ctx& c, bool low = false);
/** The same on the shin, where a boot shaft may be in the way. */
double shinGap(Ctx& c);

/** Gap for things strapped to an arm. */
double armGap(Ctx& c, bool fore = false);

// ---- belts ---------------------------------------------------------------------------

struct BeltOpts {
  /** Height of the belt's middle (reference metres above the floor). */
  double y = 0;
  double width = 0;
  /** How far it hangs down on one side, and which side (an angle). */
  double drop = 0;
  double dropAt = 0;
  double thick = 0.0045;
  /** Extra gap, for a belt worn over another piece. */
  double extra = 0;
};
/** Points on a belt's outer face: `at(theta)`, `at(theta, lift, dy)`. */
struct BeltAt {
  Fn<Pt(double theta, double lift, double dy)> at;
  Pt operator()(double theta, double lift = 0, double dy = 0) const { return at(theta, lift, dy); }
};

/** A belt round the hips. Returns a locator for points on its outer face. */
BeltAt belt(Ctx& c, const Str& channel, const BeltOpts& o);
Skin hipSkin(Ctx& c, const Vec3& p);

/** A square frame buckle with a plate behind it. */
void plateBuckle(Ctx& c, const Str& channel, const Pt& at, double w, double h);

// ---- harnesses ---------------------------------------------------------------------

/** Points along a loop round the trunk: `at(theta)`, `at(theta, lift)`. */
struct SlingAt {
  Fn<Pt(double theta, double lift)> at;
  Pt operator()(double theta, double lift = 0) const { return at(theta, lift); }
};
struct SlingOpts { double hi = 0, lo = 0, top = 0, extra = 0; };
/** A loop slung from one shoulder to the far side of the body. Returns a locator along it. */
SlingAt sling(Ctx& c, const SlingOpts& o);
void slingStrap(Ctx& c, const Str& channel, const Fn<Pt(double theta)>& at, double halfW, double thick = 0.004);

/** A guard over one shoulder: a ridged dome and two lames down the arm. */
void shoulderGuard(Ctx& c, Side side, const Str& main, const Str& trim, int spikes = 0);

// ---- arms -----------------------------------------------------------------------------

/** Bandage wound round a limb: each turn overlaps the last. */
void wrapping(Ctx& c, const Str& channel, const Tube& tube, double t0, double t1, double gap, double pitch = 0.023, const Str& ink = "ink");

/** A hard pad strapped over a joint. */
void jointPad(Ctx& c, const Str& pad, const Str& cap, const Str& strapCh, const Tube& tube, double tJ, double theta, double gap, double w, double h, double dp);

/** A leather bracer with a plate on the back of the forearm and buckled straps. */
void bracer(Ctx& c, Side side, const Str& main, const Str& plateCh, const Str& metal);

/** A band round the upper arm. */
void armBand(Ctx& c, Side side, const Str& channel, const Str& metal, double at = 0.02, double width = 0.026);

/** A cuff with a row of spikes. */
void spikedCuff(Ctx& c, Side side, const Str& channel, const Str& metal);

inline const ChannelDef WRAP{.label = "Wraps", .color = "#cdc2a5", .kind = "cloth"};

// ---- legs -----------------------------------------------------------------------------

void kneePad(Ctx& c, Side side, const Str& pad, const Str& cap, const Str& strapCh);

/** A plate down the front of the shin with two straps round the calf. */
void shinGuard(Ctx& c, Side side, const Str& main, const Str& strapCh, const Str& metal);

/** A pouch strapped to the thigh, hung from the belt line. */
void thighRig(Ctx& c, Side side, const Str& main, const Str& pouchCh, const Str& metal);

inline const Named<ChannelDef> PAD_CHANNELS{
  {"main", {.label = "Pads", .color = "#33363b", .kind = "rubber"}},
  {"cap", {.label = "Caps", .color = "#8a8d93", .kind = "metal"}},
  {"strap", {.label = "Straps", .color = "#1f1f22", .kind = "cloth"}},
};

namespace gear {
using parts::frame, parts::SlabOpts, parts::slab, parts::plate, parts::ringOn, parts::spike, parts::pouch, parts::mixSkin, parts::BARE, parts::waistGap, parts::legGap, parts::shinGap, parts::armGap;
using parts::BeltOpts, parts::BeltAt, parts::belt, parts::hipSkin, parts::plateBuckle, parts::SlingAt, parts::SlingOpts, parts::sling, parts::slingStrap, parts::shoulderGuard, parts::wrapping;
using parts::jointPad, parts::bracer, parts::armBand, parts::spikedCuff, parts::WRAP, parts::kneePad, parts::shinGuard, parts::thighRig, parts::PAD_CHANNELS;
}  // namespace gear

}  // namespace fx::parts
