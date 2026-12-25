// Clothes and machines of the days to come (src/parts/scifi.ts), as other files use it.
#pragma once
#include "back.h"
#include "util.h"

namespace fx { struct FlexoidConfig; }

namespace fx::parts {

const Named<FlexoidConfig>& SCIFI_PRESETS();

/** A ribbed rubber joint round a tube: rounded ribs with sharp valleys, about `pitch` metres apart. What `o` says takes the place of the joint's own. */
void bellows(Ctx& c, const Str& channel, const AnyTube& tube, double t0, double t1, const Over& base, double depth = 0.006, double pitch = 0.015, const LoftOpts& o = {});
/** A status light: a bezel with a lens set in it. */
void lamp(Ctx& c, const Pt& at, const Vec3& up, double w, double h, const Skin& skin, const Str& housing, const Str& glow, double d = 0.004);
/** The channel a light is drawn in: lit, or `dead` (a dark one of the same part) once the piece is torn, and for the odd lamp of a ragged one. */
Str lit(Ctx& c, const Str& dead, double n = 0);
/** True when a torn piece has lost its n-th optional bit. */
bool lost(Ctx& c, double n, double chance = 0.5);
/** A muzzle: room for the nose and lips inside a closed face. */
Ease muzzle(Ctx& c, double base, double extra = 0.005);

struct PanelOpts {
  /** How far the face stands above `base`. */
  double thick = 0.005;
  /** Width of the bevel along the tube (metres); round it the bevel is one column wide. */
  double bevel = 0.005;
  Opt<int> rows = {};
  double cols = 6;
  /** Extra height over the face: u runs across (0..1), k along. */
  Fn<double(double u, double k)> shape = {};
};
/** A hard panel on a tube: a flat face with bevelled edges that sink into whatever is under it. */
void panel(Ctx& c, const Str& channel, const AnyTube& tube, double t0, double t1, double th0, double th1, const Over& base, const PanelOpts& o = {});
/** A pipe stub standing on a surface: a flange, a neck and an open mouth. */
void port(Sink& sink, const Vec3& pos, const Vec3& dir, double r, double len, const Skin& skin, int cols = 10);
/** A strap round the back of the head at head t, from `a0` degrees either side of the front, lying on the hair. */
void headStrap(Ctx& c, const Str& channel, double t, double a0, double halfW = 0.007);

/** A blaster in its own frame (things.h): a slab-sided receiver with a charge window, a shrouded barrel and a raked grip. `lamp` is the channel its lights are in. */
void blasterGun(Ctx& c, const Str& metal, const Str& grip, const Str& lamp, const Mat4& M, const Skin& skin);

namespace scifi {
/** A bevelled block lying on a surface (squarer than a pouch). */
void block(Sink& sink, const Pt& at, const Vec3& up, double w, double h, double d, const Skin& skin, double square = 0.87);
/** A flat strip (a light, a tape) lying on a tube along a path of [t, theta]; it sits from `off` to `off + thick`. */
void strip(Ctx& c, const Str& channel, const AnyTube& tube, const Path& path, const Over& off, double halfW = 0.004, int n = 12, double thick = 0.0024);
}  // namespace scifi

}  // namespace fx::parts
