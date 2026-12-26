#pragma once
#include "../core/builder.h"
#include "../core/ear.h"

namespace fx { struct DataTexture; }
namespace fx::parts { struct Ctx; }
namespace fx::body {
struct FaceOptions;

/**
 * The sculpted head. The head tube gives the skull; this module lays a grid
 * over it whose rows follow the eyelids and the lips exactly, pushes the
 * features in and out, and paints a face texture in the same grid space, so
 * geometry and paint always line up, whatever the proportions.
 *
 * Feature sizes below are metres on a life-size head (U = 1).
 */
using fx::HH;
using fx::LOBE;
/** The eyelids lie this far off the eyeball. */
inline constexpr double LID_GAP = 0.0015;
/**
 * The iris is a disc of its own that lies on the white, so that it can go where the eye looks and the white, with the
 * shade the lids leave on it, stays where it is. The disc is on the ball; the white lies under it: by `WHITE_UNDER` at
 * the corners of the eye (enough for a depth buffer to tell the two apart from across a room) and by `WHITE_DEEP`, a
 * share of the ball's radius, where the iris goes about, since a shape moves in a straight line and half-way round an
 * arc that is the chord: the disc of an eye half turned both sideways and down is a fortieth of the radius inside the
 * ball. The disc ends so far out, as a share of the iris: in the dark of its rim.
 */
inline constexpr double WHITE_UNDER = 0.0003, WHITE_DEEP = 0.042, IRIS_EDGE = 1.03;
/** The iris in the eye's texture, as a radius (the texture's own is 0.5), for an iris so much bigger than usual. */
double irisRho(double size);

/** The row of the grid each feature is on, from under the chin to the crown. */
// (between the edges of the two lips, `lineL` and `lineU`, the rows are the inside of the mouth: down behind the lower lip
// to the gum, up its teeth to where they bite, back over the tongue into the dark (`lineM`), and the same way out above)
struct Anchors {
  int pole0 = 0, chin = 0, lipB = 0, lineL = 0, gumL = 0, bitL = 0, lineM = 0, bitU = 0, gumU = 0, lineU = 0, lipT = 0, base = 0, tip = 0, eyeLo = 0, lidL = 0, lidU = 0, crease = 0, eyeHi = 0, brow = 0, top = 0, pole1 = 0;
};

struct HeadGrid {
  int rows = 0, cols = 0;
  /** Reference-space positions, rows × cols. */
  Floats P;
  /** Face coordinates per vertex: metres on a life-size head, X to the character's left, Y up from the chin. */
  Floats X, Y;
  /** 1 on the face, 0 on the back of the head. */
  Floats F;
  /** The skull's own normal under each vertex, rows × cols × 3: what skin slides along when a face moves. */
  Floats N;
  /** Under the nose: how far a place faces down, and so lies in the nose's own shadow, and how far inside a nostril's outline it is (they are painted); both 0..1. */
  Floats under, hole;
  /** Arc length round the head from the back seam, life-size metres. */
  Floats S;
  /** Angle of each column from straight ahead, degrees (-180..180). */
  Floats ang;
  /** Texture u of each column, cols + 1 long: 0 at the back seam, 1 back at it. Evener than the columns, so texels are about square on the skin. */
  Floats uc;
  /** Texture v of each row: by height on the head (rows crowd round the eyes and lips; texels should not). */
  Floats vr;
  /** Row index of each anchor. */
  Anchors row;
  /** Head scale: reference metres per life-size metre. */
  double U = 1;
  /** Where the face coordinates start, in reference space: the height of the chin and the depth of the head's axis. */
  double chinY = 0, headZ = 0;
  /** The grid's first vertex in its mesh, once drawn; each row holds cols + 1 of them (the seam column comes twice). */
  int base = 0;
  /** The columns that frame each eye, from the inner corner out: shut, the last one open, two between, the last one open, shut. */
  List<List<int>> frame;
  /** An iris, once drawn: the first vertex of its grid in the eye mesh, its rings and its columns (each ring holds one more: the seam comes twice). */
  struct Disc { int at = 0, rows = 0, cols = 0; };
  /**
   * The eyes. `centreL`, `centreR`, `radius`: the ball each is a piece of. `turn`: how far each looks outward of straight
   * ahead, radians (the ball's middle lies nearer the nose than the eye's). `cap`: the angle from the gaze that the eye's
   * texture spans.
   */
  struct Eye {
    double xc = 0, ye = 0, w = 0, hu = 0, hl = 0;
    /** How far the brow has gone up to make room for the eye. */
    double browUp = 0;
    Fn<V2(double s)> lids;
    Vec3 centreL, centreR;
    double radius = 0, turn = 0, cap = 0, iris = 1;
    /** An iris is so much higher than it is wide: a cartoon's is an egg. */
    double tallIris = 1;
    /** The irises, once drawn (left, right). */
    List<Disc> discs;
  } eye;
  struct Mouth { double w = 0; bool open = false; } mouth;
  /** How soft the face is, 0..1, from the jaw and the cheeks: fuller cheeks and lips, a rounder chin, and a lighter hand with the pen. */
  double soft = 0;
  /** What the paint has to follow of the face's own shape: the width of the head and of the nose, how much nose, cheek, chin and lip there is. */
  struct Look { double wide = 1, noseW = 1, nose = 1, cheeks = 1, chin = 1, lips = 1; } look;
  /** Brows and lashes that are hairs (`faceHairs`): for every vertex of theirs, the point of the grid it grows from. */
  struct Hairs { List<int> brow, lash; };
  Opt<Hairs> hairs;
  /** Stable description of everything the paint depends on. */
  Str key;
};

/** Across the line of sight, how far from it the rim of an eyepiece meets what is worn before an eye (metres, whatever the body's size). */
inline constexpr double EYEPIECE = 0.0175;
/**
 * How far what is drawn in `b` stands before each eye of a body in the bind pose: [left, right], in the rig's own
 * lengths from `eyeOf`, 0 where nothing does. It is the furthest surface an eyepiece would meet straight ahead of the
 * eye: anything close to the face that its rim comes down on (the frame of a pair of spectacles, the cup of a goggle),
 * and further off, to a hand's breadth, only what lies right across it (a visor; not the brim of a hat that comes down
 * to the height of the eye well ahead of it). What is brought to an eye stops there (`Pose.beforeEye`).
 */
V2 beforeEyes(const MeshBuilder& b, const Rig& rig);
/**
 * The tip of the nose in reference space, for what is worn over a nose and is made before the face is. (Of the broad
 * forms of a face only the arch of the teeth reaches the foot of the nose, which the tip is measured from; and the
 * forms of the nose run into each other softly at the tip, which stands a millimetre further out for it.)
 */
Vec3 noseTip(parts::Ctx& c);
HeadGrid buildHeadGrid(parts::Ctx& c, const FaceOptions& face);
/** How surely a place so far across an eye is between its lids, `s` from -1 at the inner corner to 1 at the outer one. */
double inside(double s);
/** The normals of a head whose grid's points are at `P`, rows × cols × 3. */
Floats headNormals(const HeadGrid& g, const Floats& P);
/** Draws the head and the eyes, and notes in the grid where they are in their meshes (`base`, `eye.discs`). */
void drawHead(parts::Ctx& c, HeadGrid& g);

struct FaceColors {
  /** How real the face is painted (`realOf`): 0 for the drawn one, 1 for skin as it is, with no pen and next to no painted light. */
  double real = 0;
  /** Its brows and lashes are hairs of their own (`HeadGrid.hairs`): the paint has only the shade under them. */
  bool hairs = false;
  /** Painted as a cartoon's: 1 for flat colour with a clean line, 0.5 for a storybook's soft paint. */
  double toon = 0;
  /** Looked at a triangle at a time (the faceted look): a beard's shadow, which is dots, is as dark as a short beard. */
  bool flat = false;
  Str skin, brows, mouth;
};
struct FaceTextures {
  std::shared_ptr<DataTexture> map, normalMap;
  /** Where skin shines: only a real face has it (null for any other). */
  std::shared_ptr<DataTexture> roughnessMap;
};
/** 1024 square: the columns are dense over the face, and the rows need the height for drawn lines to stay crisp. */
inline constexpr int FACE_SIZE = 1024;
/**
 * Paint the face for a head grid: skin tones, lips, brows, lashes; plus a matching normal map. One painted finer
 * before is given instead, unless `exact`: a game build lays its face out by its size, and has to be the same
 * build whatever was made before it.
 */
FaceTextures faceTextures(const HeadGrid& g, const FaceColors& colors, const FaceOptions& face, int size = FACE_SIZE, bool exact = false);
/**
 * Paint a face a few rows at a time, so a viewer can keep drawing frames while
 * a fine texture is on its way. `step` paints for about `budget` milliseconds
 * and returns the finished textures once every row is done.
 */
struct FaceJob {
  Fn<Opt<FaceTextures>(double budget)> work;
  Opt<FaceTextures> step(double budget = 8) const { return work(budget); }
};
FaceJob faceTexturesSliced(const HeadGrid& g, const FaceColors& colors, const FaceOptions& face, int size = FACE_SIZE);
/** The texture of an eye. */
std::shared_ptr<DataTexture> eyeTexture(const Str& irisColor, double irisSize = 1, double real = 0, double toon = 0);

/** The ear of a character: `earOn` with its own sliders. */
EarFrame earFrame(parts::Ctx& c, double sgn);
void drawEar(parts::Ctx& c, double sgn);

}  // namespace fx::body
