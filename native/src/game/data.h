#pragma once
#include "../base.h"
#include "../carry.h"
#include "../config.h"

namespace fx::anim { struct ClipData; }  // anim/clips.h
namespace fx { struct AnimationClip; }  // three/mixer.h

namespace fx::game {

/**
 * A game build that is made: what it is made with and what it holds. How it is made is `bake.h`. (What the TypeScript
 * makes of it for three.js, meshes with materials and textures, has no place here: a renderer takes the arrays.)
 */

/** The clip that was made of its arrays, for as long as those are there: a copy of the arrays begins without one. */
struct MadeClip {
  std::shared_ptr<AnimationClip> clip;
  MadeClip() = default;
  MadeClip(const MadeClip&) {}
  MadeClip& operator=(const MadeClip&) { return clip = nullptr, *this; }
};

/**
 * A baked clip as plain arrays, to keep with the build of the character it was baked for (`GameData.clips`): its name,
 * which way round it is, its tracks by the bone and the property each moves (`Hips.position`, `Spine.quaternion`) with
 * the number of keys each has, the times of all of them one after the other and their values likewise (three numbers
 * a key for a position, four for a quaternion), and what the clip says of itself (`AnimationClip.userData`: its
 * marks, a seated clip's contacts).
 */
struct ClipData {
  Str name;
  bool mirror = false;
  double duration = 0;
  List<Str> tracks;
  List<int> keys;
  Floats times, values;
  std::shared_ptr<anim::ClipData> info;
  mutable MadeClip made;
};

/** Which of the lines that parts draw on their surfaces are kept as geometry: none, a check, laces and stitches, or those and the seams and folds of the ink channel as well. In JSON `false`, `true` and `"ink"`. */
enum class Lines : uint8_t { None, Own, Ink };

struct GameOptions {
  /**
   * How much of the full build is kept, as one of four ready sets of the options below
   * (each can still be given on its own). Default 1.
   *
   *   0  close up: the full build, baked. Its own mesh density, every drawn line, tiles and
   *      face at the resolution the full build shows them, shine and glow; thinned only
   *      where nothing visible is lost, with no triangle budget.
   *   1  the game's usual distance: 8,000 triangles, a 1024 px texture.
   *   2  further off: 5,000 triangles, 512 px, few bones.
   *   3  a crowd: 2,500 triangles, 256 px, few bones.
   */
  Opt<int> lod;
  /** Triangle budget for the whole figure: thinning stops there. Default 8000; 5000 still reads at game distance. Level 0 has none (0) and stops at its `tolerance`. */
  Opt<double> triangles;
  /**
   * Thin by what is lost instead of by a count: rows and columns go only while the surface
   * moves less than this (metres on a 1.75 m figure) and the painted shade by about a
   * hundredth of that in a step of colour. Level 0 uses a fifth of a millimetre.
   */
  Opt<double> tolerance;
  /** Side of the texture in pixels: 256, 512, 1024 (default) or 2048 (level 0). */
  Opt<int> atlas;
  /**
   * 'few' hangs the ring and little fingers on the middle finger's bones and the
   * last joint of every finger on the joint before it. The figure keeps its
   * skeleton, but 18 finger bones carry no vertex any more.
   * It is for a file, or for an engine that counts joints. A figure this library
   * draws has all its bones either way, so there it saves nothing, and three
   * fingers on one finger's two joints do not close to a fist: the ring and the
   * little finger bend where the middle one does, and no fingertip bends.
   * Default 'all', at every level.
   */
  Opt<Str> bones;
  /** Mesh density the parts are drawn at before thinning. Default 0.5; level 0 takes the character's own. */
  Opt<double> detail;
  /**
   * Keep the lines that parts draw on their surfaces as geometry (a check, laces,
   * stitches). They cost triangles and are finer than a pixel at game distance, so
   * only level 0 keeps them by default; `Ink` keeps the seams and folds of the ink
   * channel as well, as level 0 does.
   */
  Opt<Lines> lines;
  /**
   * Every tile at the resolution of the full build and the face at its own, with what
   * each material is made of (how rough, how much metal, what glows) in two small
   * textures beside the atlas. Without it, the default below level 0, the figure is one
   * matte surface and tiles shrink to fit.
   */
  Opt<bool> sharp;
  /**
   * Carry the face shapes (`FACE_SHAPES`: the jaw, the lids, the mouth, the brows, where the eyes look) as morph
   * targets, so the face can move: the lines of the head that part the lips and close the lids are then the last
   * to be thinned. The head, the eyes and what rides on the lips are welded into a mesh of their own for it
   * (`face`), so that a shape costs three numbers for each vertex of the face and not of the figure, and the card
   * works the shapes out for those alone. Default false.
   */
  Opt<bool> face;
  /**
   * Triangle budget for each thing the outfit keeps (a sword, a pistol), so that it is not the first to lose
   * its shape: thinned by itself to this many. At home in its scabbard it is part of the one mesh, and these
   * come out of `triangles`; out as an object of its own it is one stiff mesh of this many
   * beside the figure's, on the same picture. Default 400, 250 and 120 at levels 1 to 3. 0, the default
   * of level 0: no budget, a thing is thinned by `tolerance` like everything else, or with the figure.
   */
  Opt<double> thing;
  /**
   * The smallest of the small things worn that is still shown (metres across on a 1.75 m figure). A jewel in an ear
   * says how big it reads (`Sink.small`): one that reads smaller than this is left out whole, and one that does not
   * is kept as its plainest solid, a few triangles; thinned by what its lines cost it would be neither, a sliver on
   * one figure and nothing on the next. Default 0.004, 0.012 and 0.03 at levels 1 to 3: ear studs are there at
   * level 1, hoops and drops at level 2 as well, none at level 3. 0, the default of level 0, shows them all.
   */
  Opt<double> smallest;
  /**
   * How strong the pen's hatching on cloth, leather and metal is, from 0 (none) to 1 (as the full build has it, the
   * default at every level). On light, plain cloth seen from some way off its marks can read as dirt. The lines round
   * the pieces, the pen lines of hair and fur and those of the face are not touched.
   */
  Opt<double> hatch;
  /**
   * Channels of a part that are one surface with its ground: no line is drawn between them. By slot, as
   * `{ bottom: ['stripe'] }` for the stripes of pyjamas, which have a line down both sides otherwise and at a distance
   * more line than cloth. The ground is the channel `main`, or the part's first where it has none.
   */
  Opt<Named<List<Str>>> oneSurface;
  /** Say which vertices are of which colour channel (`GameArrays.channels`), so that a game can colour a sash or a cap for a player without another bake (`tintGame`). Default false. */
  Opt<bool> channels;
  /**
   * 'arms': the two arms alone as the outfit dresses them, cut across the upper arm and closed there, for a camera at the
   * figure's own eyes (`arms.h`). The skeleton is the whole figure's, and so are the clips. A
   * triangle budget is then all the arms'. The level is 0 unless one is given, on one
   * texture of 1024 px (`sharp: true` adds the two that say what shines and glows). Default 'all'.
   */
  Opt<Str> only;
};

/** The options of a game build, every one filled in. */
struct GameSettings {
  int lod = 1;
  double triangles = 8000, tolerance = INF;
  int atlas = 1024;
  Str bones = "all";
  double detail = 0.5;
  Lines lines = Lines::None;
  bool sharp = false, face = false;
  double thing = 400, smallest = 0.004, hatch = 1;
  Named<List<Str>> oneSurface;
  bool channels = false;
  Str only = "all";
  bool operator==(const GameSettings&) const = default;
};

/** Side of the face's square in an atlas with bands: 0.31 of the atlas, and half of one of 256 px, where 80 px is too few for eyes and a mouth. */
inline int faceSquare(int atlas) { return static_cast<int>(round(atlas * (atlas <= 256 ? 0.5 : 0.3125))); }

/** Every option filled in: the level's set, then what was given. `detail` is the character's own; `faceted`: of that look, which has triangles by their size and a budget only where one is given. */
GameSettings gameSettings(const GameOptions& o, double detail = 1, bool faceted = false);

/**
 * Triangles drawn, triangles of the build it was made from, and those left out as hidden; the
 * furthest the thinning moved the surface (metres); and the pixels one repeat of an inked tile
 * has in the atlas (the full build shows 256). `things`: the triangles of the kept things that are
 * out, which count beside the figure's.
 */
struct GameStats {
  int triangles = 0, from = 0, hidden = 0;
  double worst = 0;
  int tile = 0;
  Opt<int> things;
};

/** The vertices of one colour channel in a mesh of a game build, and the colour they have. */
struct GameChannel {
  /** Runs of vertices: the first and how many, two numbers a run (most channels are one run). */
  List<int> at;
  /** The channel's colour, linear; and what it is darkened by for a metal, or a tile that has no place in the atlas. What a vertex's colour has beside these two is its painted shade. */
  V3 color{};
  double grey = 1;
  /** Of a faceted build: its colours are as they are drawn, nearer each other than they were chosen (`greyed`). */
  bool drawn = false;
};

/** The vertices of one mesh of a game build. Glass has no texture and no surface ids, and its colours have an alpha; a thing has no skin. */
struct GameArrays {
  Floats position;
  Floats normal;
  Opt<Floats> uv;
  Opt<List<uint8_t>> inkId;
  List<uint16_t> color;
  List<uint8_t> skinIndex;
  List<uint8_t> skinWeight;
  /** (written down as 16 bits where there are no more than 65,535 vertices: `wide` says which) */
  List<uint32_t> index;
  /** With `face`: the shapes laid over the pieces, by name, as offsets for every vertex (morph targets). */
  Opt<Named<Floats>> shapes;
  /** At levels 0 and 1: what the shapes that do anything of the kind do to the normals and to the colours of the skin, by the same names. A cheek that swells is seen by the light on it, not by its outline; further off it is not seen. */
  Opt<Named<Floats>> turns;
  Opt<Named<Floats>> tints;
  /** With `channels`: the vertices of each colour channel, by the name its mesh has in the full build (`bottom_stripe`, `body_skin`). */
  Opt<Named<GameChannel>> channels;
  /** Of a faceted build, which has no surface numbers: the vertices that are skin, in runs, the first and how many. */
  Opt<List<int>> bare;

  int vertices() const { return static_cast<int>(position.size() / 3); }
  int triangles() const { return static_cast<int>(index.size() / 3); }
  /** Whether its index has 32 bits a number in the TypeScript, and in a file. */
  bool wide() const { return vertices() > 65535; }
};

/** What a build was made from: see `GameData.source`. */
struct GameSource {
  FlexoidConfig config;
  GameOptions game;
  int face = 0;
  List<CarryId> out;
  Str skeleton;
};
struct GameThing {
  CarryId id;
  GameArrays arrays;
};

/**
 * A game build as plain arrays: all of the work done. So it can be
 * made on another thread and handed over.
 */
struct GameData {
  double K = 1;
  /**
   * Of the faceted look: every triangle is of one colour, says so at its first corner and at no other (its normal, what
   * its colour is, and in `uv` the two numbers it is painted by: `shaped` and `told` in facet/paint.h; where the second is 0 it has no paint, and
   * the first is how much light of its own it gives, as a share of its colour), and corners are shared. A
   * renderer passes these on `flat`, taken from the first corner. The atlas is white; the one picture all are painted from is `netPicture` (facet/net.h).
   */
  bool faceted = false;
  GameArrays opaque;
  Opt<GameArrays> glass;
  /** With `face`: what the face shapes move, apart from the rest of the figure. */
  Opt<GameArrays> face;
  /** The atlas, RGBA, `side` pixels square. `sharp`: laid out in blocks (level 0) rather than strips. */
  List<uint8_t> atlas;
  int side = 0;
  bool sharp = false;
  /** Level 0: roughness and metalness, and what glows if anything does, `small` pixels square. */
  Opt<List<uint8_t>> made;
  Opt<List<uint8_t>> glow;
  int small = 0;
  /** A real surface (`Style.surface`), from an atlas of 512 px up: its relief as normals, and its roughness and metalness, each laid out as the atlas is and `side` pixels square. */
  Opt<List<uint8_t>> relief;
  Opt<List<uint8_t>> stuff;
  /** A place in the atlas that is white all round, if it has one, and the number its skin has among the surfaces (`GameArrays.inkId`, of 128), if any is seen: for what is laid on it later (`patch.h`). */
  Opt<V2> white;
  Opt<int> skin;
  GameStats stats;
  /** The carry points the outfit gives (`carry.h`): they are nodes on the skeleton, not part of the mesh. */
  Opt<List<KeptData>> carry;
  /** The kept things that are out as objects of their own, by carry point. */
  Opt<List<GameThing>> things;
  /** Where the eyes are, from the head bone: what a look at something starts from (`Expression.eyeAt`). */
  Opt<V3> eye;
  /** How far what is worn stands before the left and the right eye, in metres (`Flexoid.beforeEye`): what a thing brought to the eye stops at. */
  Opt<V2> beforeEye;
  /** The hand a walking aid is in, which is closed on its handle while it holds nothing else: 'L' or 'R'. */
  Opt<char> aid;
  /** The colour of its skin, linear. */
  Opt<V3> tone;
  /**
   * What it was made from, so that it can be shown without being made again (`Flexoid.fromGameData`): the
   * configuration, the options, the size the face was painted at and the kept things that are out; and the skeleton
   * it is skinned to (`Stance.skeleton`), by which a build given to another body is told.
   */
  Opt<GameSource> source;
  /**
   * The same character at further levels (`Flexoid.gameData` with a list of options): builds of the one
   * configuration for the one skeleton, each whole by itself, that a character made from this one can change to
   * (`setLevel`). They go into a pack with it.
   */
  List<GameData> further;
  /** Clips kept with the build as this character plays them (`Flexoid.clipData`): had from here instead of baked. */
  List<ClipData> clips;
};

/** A build that is given with its further levels, the first first. Each has to say what it was made from. */
List<const GameData*> levelsOf(const GameData& data);

/** A build that is given has to be for this skeleton (`Stance.skeleton`), and its further levels of the same character. */
void fits(const GameData& data, const Str& skeleton);

/** The brightest a lamp's material is set (`makeMaterial`): the glow texture holds a share of this. */
inline constexpr double GLOW = 1.4;

/**
 * The colours of a mesh of a game build made with `channels`, with some of its channels in other colours, by the names
 * `GameArrays.channels` has: `tintGame(data.opaque, {{"cape_main", "#2f6fb0"}})`. A new array, for a geometry of the
 * caller's own; the painted shade stays. A channel the mesh does not have is passed over (a figure's channels may be
 * spread over its meshes). The colour goes on as it is given: what a worn part's colour loses to dust is not taken off it.
 */
List<uint16_t> tintGame(const GameArrays& a, const Named<Str>& colors);

}  // namespace fx::game
