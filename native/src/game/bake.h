#pragma once
#include "../core/builder.h"
#include "../materials.h"
#include "../three/geometry.h"
#include "data.h"

namespace fx::game {

/**
 * The game build: the whole character as one skinned mesh with one texture
 * (and a second, small mesh when it wears glass), thin enough to put a crowd
 * of them on a handheld.
 *
 * It is made from the ordinary build, one piece per colour channel, in four
 * steps: what lies under something else is taken out (`hidden.h`), the rest
 * is thinned to a triangle budget (`simplify.h`), the inked tiles the pieces
 * use are laid into one atlas, and everything is welded into one geometry.
 * Colour moves from the materials into the vertex colours, multiplied into
 * the painted shading that is there already, so the atlas holds only the grey
 * inked tiles and the painted face, and recolouring a part stays cheap.
 *
 * What it is made with and what comes of it is `data.h`.
 */

/** Of a piece of a kept thing: the slot of the part that keeps the thing, and where it sits in it: a matrix from the thing's frame to the figure's. */
struct KeptIn {
  Str slot;
  Mat4 at;
};

/** One colour channel of the ordinary build, as `Flexoid::rebuild` hands it over. */
struct GamePiece {
  Str key;
  std::shared_ptr<Geometry> geometry;
  std::shared_ptr<const Material> material;
  std::shared_ptr<const Sink> sink;
  /** Drawn seams and folds: lines too fine for this build, left out. */
  bool ink = false;
  /** Drawn seams and folds in a colour of their own: the faceted look leaves out what is thin of them. */
  bool drawn = false;
  /**
   * A piece of a kept thing that is out as an object of its own, by its carry point: stiff, in the thing's
   * own frame. Baked beside the figure on its atlas, to a budget of its own, into a mesh of its own.
   */
  CarryId thing = {};
  Opt<KeptIn> kept = {};
  /**
   * The thing is at home, in what keeps it: the piece is in the figure's frame and skinned like any other, and
   * is welded into the figure. It is still thinned by itself, to the budget of a thing, taken from the figure's.
   */
  bool home = false;
};

/**
 * For `bones: "few"`: where the middle finger of each hand bends, for the ring and the little finger that ride on its
 * bones. Their own joints lie up to 2.4 cm nearer the wrist; carried by the middle finger's bones as they were
 * weighted for their own, they turn about the wrong places and stand off a closed fist as wedges. Weighted again by
 * where they lie along the middle finger (`mitten`), they bend on its lines and close with it, as a mitten's do.
 */
struct Mitten { Bone hand, prox, mid; V3 at, dir; double len, r; };
std::array<Mitten, 2> mittens(const Doubles& joints, double K);
/** What a vertex of a piece hangs on, onto the end of `ats` and `much`: weights go out as bytes that add up to 255 exactly. */
void hang(List<uint8_t>& ats, List<uint8_t>& much, const Floats& pos, const List<uint16_t>& si, const Floats& sw, uint32_t v, bool few, const Opt<std::array<Mitten, 2>>& mitts);

/** Colours and normals of a piece once the rows and columns taken out of it are counted in (`spread`). */
struct Spread {
  Opt<Floats> col;
  Floats nor;
};
/**
 * Of two surfaces that run into each other and are not one, `a` takes its facing and its shade from `b` where they are
 * less than `near` apart. Each was thinned by itself, and what is left of the one is not lit there as what is left of
 * the other: across the back of a bald head was a step. `kept`: of `a`, which corners are left; `idx`: the triangles of `b`.
 */
void meetLight(const Floats& posA, Spread& a, const List<uint8_t>& kept, const Floats& posB, const Spread& b, const List<uint32_t>& idx, double near);

/**
 * Colours and normals for a thinned piece. A vertex that stays stands for the
 * rows and columns taken out beside it. Left with its own shade, a sleeve
 * thinned to two rings of vertices, one in the shadow of each cuff, is dark
 * from end to end: it takes the shade most of that cloth had where it could
 * be seen (the median; the mean makes it grey). Left with its own normal, the
 * same sleeve is lit as the two rims that turn in under the cuffs, and a flat
 * strap down to its two edges as two sides with no top: it takes the mean
 * normal of what it stands for where that could be seen, which is not where
 * it lies face down on something (`down`: the underside of the strap). Round
 * a ring that is counted round the seam, so a tube stays round and the two
 * vertices of the seam get the same, as do the two ends of a loop where they
 * meet. Both count each row by the cloth it
 * stands for and not as one row among others: the rows of a rolled hem are
 * many, dark and turned under, and a finger wide together, and a coat whose
 * last vertices took after them would end in a dark band facing the floor.
 */
Spread spread(const Floats* col, const Floats& nor, const Floats& pos, const List<int>& grids, const List<uint8_t>& kept, const List<uint8_t>& seen, const List<uint8_t>& down);

/** Per bone, how far it turns about x, y and z, in degrees (about z first). */
struct BoneSwing { Bone bone; double x, y, z; };
using Swing = List<BoneSwing>;
/**
 * The poses a thinned surface is held to beside the one it is built in (arms out, legs straight): a runner's stride
 * each way (its turns are the furthest of `Run` and `Sprint`), a crouch, and a reach up with a turn. Per bone, how
 * far it turns about x, y and z, in degrees (about z first). What hangs far from the joint that swings it (the
 * skirt of a coat, a scabbard) goes much further in them than the one lever a weight is priced by says: thinned by
 * that alone, the skirt stands a finger inside its full form at the top of a stride and the trousers show through.
 */
const List<Swing>& SWINGS();

/**
 * Where each bone takes a point in each of `SWINGS`, from where the point is as the figure is built: twelve
 * numbers a bone, a 3 × 4 matrix by rows. `joints`: where each bone turns, three numbers a bone.
 */
List<Floats> swings(const Doubles& joints);

/** Skinned points where the bones of one pose (`swings`) take them. */
Floats swung(const Floats& pos, const List<uint16_t>& si, const Floats& sw, const Floats& bones);

/**
 * The game builds of the same pieces: the levels of a figure, or one level in other colours. What of them is the same (what
 * lies on what, and once a level is thinned how it is laid out) is found once.
 */
class Bakes {
 public:
  /** `joints`: where each bone turns (three numbers a bone), for the poses a thinned surface is held to (`swings`); empty: it is held to none. */
  Bakes(List<GamePiece> pieces, double K, Doubles joints = {});
  ~Bakes();
  /** The whole bake, as plain arrays. */
  GameData at(const GameSettings& set);
  /** Its pieces have been given other colours. */
  void paint();
  /** What it is made of. Each may be given another material between two builds, of the same kind; nothing else of it may change. */
  List<GamePiece> pieces;

 private:
  struct Own;
  std::unique_ptr<Own> own;
};
/** One of them. */
inline GameData bakeGameData(List<GamePiece> pieces, double K, const GameSettings& set, Doubles joints = {}) { return Bakes(std::move(pieces), K, std::move(joints)).at(set); }
inline GameData bakeGameData(List<GamePiece> pieces, double K, const GameOptions& options = {}, Doubles joints = {}) { return bakeGameData(std::move(pieces), K, gameSettings(options), std::move(joints)); }

}  // namespace fx::game
