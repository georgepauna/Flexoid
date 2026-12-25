// Clothes of the present day (src/parts/modern.ts), as other files use it.
#pragma once
#include "back.h"
#include "tops.h"
#include "util.h"

namespace fx { struct FlexoidConfig; }

namespace fx::parts {

/** Ready-made present-day characters built from these parts (plus a few from the base set). */
const Named<FlexoidConfig>& MODERN_PRESETS();

/** How far out the covering of the upper arm reaches, whatever the top is. */
double upperArmGap(Ctx& c);

/** How far a mask has to stand off the face to clear the nose: a broad, smooth hump. */
Ease noseClear(Ctx& c);

/** One button on the torso. */
void button(Ctx& c, const Str& channel, double t, double theta, double offset, double size = 0.0065);
/** A row of buttons; a ragged garment has lost one of them. */
void buttonRow(Ctx& c, const Str& channel, double t0, double t1, int count, double theta, const Over& offset, double size = 0.0065, double seed = 0);

struct TurnCollar { double gap = 0.1, leaf = 0.03, point = 0.035, roll = 0.011, spread = 0.6; };
/** A turned-down collar with points at the front: it stands at the neck and its leaf lies on the shoulders. */
void turnCollar(Ctx& c, const Str& channel, double off, const TurnCollar& o = {});

/** Rings of ink round a tube at the given t (quilting, ribbing, stripes). */
void rings(Ctx& c, const Str& channel, const AnyTube& tube, const List<double>& ts, const Over& off, double width = 0.0018, double th0 = 0, double th1 = TAU);

struct SleevesM { Opt<double> rows = {}, lip = {}; Line neck = {}; };
/** Sleeves like `fittedSleeves`, but with a row density of their own (quilting needs many rows). */
void sleevesM(Ctx& c, const Str& channel, double to, const Ease& off, const SleevesM& o = {});

/** A hole in a shell over the face, and the two edges of all of them: both lie on `mid` outside the holes. */
struct FaceHole { double at, w, up, down; };
struct HoleEdges { Line top, bottom; };
HoleEdges holes(double mid, const List<FaceHole>& list);

namespace modern {
/** A strap from the back, over one shoulder and down the front: keys are [degrees round from the side, height above the shoulder]. */
List<Pt> overShoulder(Ctx& c, double sgn, const List<V2>& keys, double gap);
}  // namespace modern

}  // namespace fx::parts
