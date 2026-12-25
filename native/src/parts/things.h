/**
 * Things a character keeps on the body and takes in the hand, drawn in their own frame: the one a grip point gives
 * a held thing (hold.h), +Y along the handle and out past the thumb, +Z the way it faces, the origin where the
 * hand takes it. `M` puts that frame where the thing is kept: the matrix `c.keep` hands to what draws it.
 */
#pragma once
#include "../core/prims.h"
#include "types.h"

namespace fx::parts {

struct PocketOpts { double taper = 0; double lean = 0; V3 turn = {0, 0, 0}; double k = 0.8; int rows = 6; int cols = 8; };
/**
 * A pouch cut to what it holds: a block with its edges cut, wider at the top by `taper` and leaning over by `lean`
 * (both as shares of its half width). In a frame with x across, y up and z out: its centre and its half sizes.
 */
void pocket(Sink& sink, const Mat4& M, const V3& at, const V3& half, const Skin& skin, const PocketOpts& o = {});

/** A block with its edges cut, in a thing's frame: its centre, its half sizes, and how it is turned. */
inline void block(Sink& sink, const Mat4& M, const V3& at, const V3& half, const Skin& skin, const PocketOpts& o = {}) { pocket(sink, M, at, half, skin, o); }

/** A strap or bar bent through points of a thing's frame, `w` half across the thing and `t` half thick. */
void bent(Sink& sink, const Mat4& M, const List<V3>& pts, double w, double t, const Skin& skin);

/** A service pistol: a slide over its frame, a trigger guard and a raked grip. The barrel runs along +Z, the hand is on the grip. */
void pistol(Ctx& c, const Str& gun, const Str& grip, const Mat4& M, const Skin& skin);

/**
 * The open mouth of a holster or a sleeve: a welt turned over its rim and down the inside to a floor, so it reads as
 * hollow with or without the thing in it. `M` has +Y out of the mouth, its origin at the rim; x and z are half sizes.
 */
void mouth(Sink& sink, const Mat4& M, double x, double z, const Skin& skin, double deep = 0.014, double tall = 0.03);

/** The frame of a holster round a pistol kept at `M`: x across it the way the pistol's +Y goes (forward, on a hip), y up out of the mouth, z outward; the origin is the pistol's. */
Mat4 holsterFrame(const Mat4& M);

/**
 * A holster round the pistol (or blaster) kept at `M`: a pouch cut to the gun, straight along the slide and raked in
 * from under the trigger guard to the muzzle, with a welted mouth that is open whether the gun is in it or not.
 * `long_` is how far down from the gun's grip it reaches, `thick` its half thickness.
 */
void holster(Sink& sink, const Mat4& M, const Skin& skin, double long_ = 0.16, double thick = 0.018);

}  // namespace fx::parts
