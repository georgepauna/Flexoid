// Clothes of the old world (src/parts/historic.ts), as other files use it.
#pragma once
#include "back.h"
#include "gear.h"
#include "util.h"

namespace fx { struct FlexoidConfig; }

namespace fx::parts {

/** Original characters dressed from this file, mixed with the base catalogue. */
const Named<FlexoidConfig>& HISTORIC_PRESETS();

/** A loop of strap over the belt: what a scabbard, a pouch or a flask actually hangs from. Returns its lower end. */
Pt hanger(Ctx& c, const Str& channel, const BeltAt& at, double th, double halfW = 0.009);
/** Where hip gear hangs from: the belt that is worn or, failing that, a narrow strap of its own slung towards `dropAt`. */
BeltAt hipHang(Ctx& c, const Str& channel, double dropAt, double drop = 0.03);
/** A point hanging `dy` below the belt line: on the hip, and clear of a coat or tunic skirt if one is worn. */
Pt hung(Ctx& c, const BeltAt& at, double th, double dy, double lift = 0);

/** A point on a skirt made with `skirt()`: the same arithmetic, for whatever hangs against the cloth. */
Pt onSkirt(Ctx& c, const SkirtOpts& o, double theta, double y, double lift = 0);
/** What hangs down over a skirt lies on it as it flares: a point moved straight out until it stands `off` clear of every skirt worn. */
Vec3 overSkirts(Ctx& c, const Vec3& p, double off);

/** A yoke lying over the shoulders round the neck: point at torso (t, theta), `extra` above the top that is worn. */
struct Yoke { Fn<Vec3(double t, double theta, double extra)> at; double gap; };
Yoke yokeOn(Ctx& c, double over = 0.011);

/** Gap for things worn on an arm over whatever sleeve is there, including the sleeves in this file. */
double armGapH(Ctx& c, bool fore = false);

/** A strap from one point to another, sagging a little. */
void dropStrap(Ctx& c, const Str& channel, const Vec3& a, const Vec3& b, const Vec3& out, const SkinAlong& skin, double halfW = 0.007);

/** A gap that keeps a face covering clear of the nose, spread wider than the nose itself the way stretched cloth or leather is. */
Ease faceGap(Ctx& c, double base, double spreadBy = 1);

}  // namespace fx::parts
