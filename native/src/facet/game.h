#pragma once
#include "../game/bake.h"
#include "index.h"

namespace fx::facet {

/**
 * The game build of a faceted figure. A triangle is one colour all over and faces one way, and that is told once: its
 * first corner says it (what a card calls the provoking vertex), so that corners are shared all the same and there is
 * about one to a triangle, not three. There is no picture. What a level further off has is what the level before it
 * had with more of the corners gone, so that little of a figure changes where one takes over from the other.
 *
 * What it is made of is kept, so that every level of a figure is cut out of the same pieces, drawn once.
 */
class FacetBuilds {
 public:
  /** `who`: the face, null for things alone. */
  FacetBuilds(List<game::GamePiece> pieces, double K, const FacetFace* who = nullptr, Doubles joints = {});
  ~FacetBuilds();
  /** Its pieces have been given other colours, and this is the face in them. */
  void paint(const FacetFace* who);
  /** The whole bake, as `bakeGameData` makes one for the other looks. */
  game::GameData at(const game::GameSettings& opts);
  /** What it is made of. Each may be given another material between two builds, of the same kind; nothing else of it may change. */
  List<game::GamePiece> pieces;

 private:
  double K;
  Opt<FacetFace> who;
  Doubles joints;
  List<const game::GamePiece*> own;
  /** The figure, and by its name each thing that stands alone: what they are cut out of, once they have been. */
  std::unique_ptr<Cuttings> figure;
  Named<std::unique_ptr<Cuttings>> alone;
  std::unique_ptr<FacetBuilds> arms;
};
/** One of them. */
inline game::GameData bakeFacets(List<game::GamePiece> pieces, double K, const FacetFace* who, const game::GameSettings& opts, Doubles joints = {}) { return FacetBuilds(std::move(pieces), K, who, std::move(joints)).at(opts); }

/** The same mesh with every triangle on three corners of its own, each saying what the first of them said: for what cuts it, and for a file that knows of no such thing. */
game::GameArrays parted(const game::GameArrays& a);

}  // namespace fx::facet
