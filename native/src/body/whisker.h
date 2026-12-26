#pragma once
#include "../core/builder.h"

namespace fx::parts { struct Ctx; }
namespace fx::body {
struct FaceOptions;
struct HeadGrid;

/** One hair: a ribbon a hair wide along `C`, lying with its face to `up`, that runs out to nothing. `roots`: the place on the face it grows from, for each vertex. */
void whisker(Sink& sink, const List<Vec3>& C, const Vec3& up, double wide, const Skin& skin, int root, List<int>* roots, double tone);
/**
 * Brows and lashes hair by hair, on the finished face: for a character in a realistic style, whose paint leaves them
 * out. Each vertex is noted with the place of the face it grows from (`HeadGrid.hairs`), and goes where that goes.
 */
void faceHairs(parts::Ctx& c, HeadGrid& g, const FaceOptions& face);
/**
 * Brows and the line of the upper lashes in the faceted look: a few flat shards each, that stand a little off the skin.
 * As with `faceHairs`, every corner is noted with the place of the face it grows from, and goes where that goes.
 */
void faceShards(parts::Ctx& c, HeadGrid& g, const FaceOptions& face);
/**
 * A beard that is hairs: what is drawn of it as a solid goes in under them and dark, and they grow out of that, down and
 * out over the jaw, to the sides on the upper lip.
 */
void beardHairs(parts::Ctx& c, Sink& sink);

}  // namespace fx::body
