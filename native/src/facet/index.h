#pragma once
#include "../body/head.h"
#include "../game/bake.h"

namespace fx::facet {

/**
 * The faceted look: a figure of flat triangles big enough to be seen, each in a tone of its own. It is cut out of the
 * same pieces every other look is drawn with (`cut`), so whatever the library can make comes out in it; here is how big
 * a triangle is where, what is too fine to be one, and what colour each gets.
 */
struct Facets {
  const game::GamePiece* piece = nullptr;
  /** Its mesh as it was cut from, with corners enough. */
  std::shared_ptr<const Geometry> geometry;
  /** Three corners for each triangle, by the vertices of that mesh. */
  List<int> tri;
  /** Where those vertices are now, and three numbers for each triangle: what its material's colour is multiplied by. */
  Floats pos;
  Floats tone;
  /** For each triangle, how much light of its own it gives, as a share of its colour; nothing where none does. */
  Opt<Floats> glow;
  /** How much paint shows on it (`MUCH`). */
  int paint = 0;
  /** 1 for each that was drawn as it is (`Sink::planes`), if any was. */
  List<uint8_t> planes;
  /** Which way each triangle faces, as the light is to find it: nearer the smooth form it stands for than its own flat side. */
  Floats faces;
};
/** The face the pieces are of, and the colours it is painted in, which are in no material. */
struct FacetFace {
  std::shared_ptr<const body::HeadGrid> grid;
  Str skin, eyes, mouth;
};
/**
 * Pieces that are cut together, as often as it is asked: for each level of a figure, and again where one came out with
 * more triangles than it may have. What is the same however big the triangles are to be (what lies on what, how big one
 * is to be where, the mesh and the first cut of it) is found once, and each cut goes on from the one before.
 * The pieces are somebody else's, and stay where they are for as long as this does.
 */
class Cuttings {
 public:
  /** `who`: the face, null for things alone. `thing`: the pieces are of a thing somebody carries, and not of a body. */
  Cuttings(const List<const game::GamePiece*>& pieces, double K, const FacetFace* who = nullptr, bool thing = false);
  ~Cuttings();
  /**
   * Cuts them, and gives back how many triangles that makes.
   * `steps`: for a figure further off, how much bigger the triangles are made, step by step (`Wanted::steps`).
   * Small things worn that read smaller than `smallest` are left out (`GameOptions.smallest`).
   */
  int cut(const Doubles& steps = {}, double smallest = 0);
  /** The face in other colours, from the next cut on. */
  void paint(const FacetFace& who);
  /** What was cut last, each layer clear of the next, every triangle in its tone. */
  List<Facets> done();

 private:
  struct Own;
  std::unique_ptr<Own> own;
};

/** A tone is a share of the colour, so there has to be room over the usual one for a lighter. */
inline constexpr double ROOM = 0.78;

/** The mesh of what was cut: every triangle with three corners of its own, for a renderer that lights and colours by corner. */
Geometry facetGeometry(const Facets& f);

/** A piece of a thing that is carried: which part of it that moves, its channel, and what it is drawn with. */
struct ThingOf {
  Str channel, part;
  std::shared_ptr<Geometry> geometry;
  std::shared_ptr<const Material> material;
  std::shared_ptr<const Sink> sink;
};
/**
 * The pieces of a thing that is carried (`propPieces`), cut into big triangles: each part that moves by itself, so that
 * none is left out for lying behind another. Gives back, for each that is left, its place in the list and its mesh.
 */
List<std::pair<int, Geometry>> facetThing(const List<ThingOf>& pieces, double K = 1);

}  // namespace fx::facet
