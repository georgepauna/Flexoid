// The options of a skirt (src/parts/util.ts), in a header of their own: `Ctx` keeps those of the skirts that are worn, and what draws them reads `Ctx`.
#pragma once
#include "../core/bones.h"
#include "../three/math.h"
#include "folds.h"

namespace fx::parts {

/** A place on the cloth of a skirt: the point, the way the cloth faces there, and its weights. */
struct Stitch { Vec3 p, n; Skin s; };
/** Finds one: by angle, by how far down (0 the waist, 1 the hem) and how far off the cloth. */
struct Sewn {
  Fn<Stitch(double theta, double v, double lift)> find;
  explicit operator bool() const { return bool(find); }
  Stitch operator()(double theta, double v, double lift = 0) const { return find(theta, v, lift); }
};

/** The rows and columns a skirt was drawn with, and how many folds it has room for, 0 where it hangs in none (the faceted look has them). Whose they are is told by which object it is (`Lines`), so what lies on a skirt is handed that skirt's own. */
struct SkirtLines { double rows, cols; Opt<V2> theta; int folds = 0; };
using Lines = std::shared_ptr<const SkirtLines>;

/** Extra hem length by angle. A trim made of its skirt's options has the very same one, and is known by it. */
class HemFn {
  std::shared_ptr<const Fn<double(double)>> f;
 public:
  HemFn() = default;
  template <class T> requires(!std::is_same_v<std::decay_t<T>, HemFn> && std::is_constructible_v<Fn<double(double)>, T>)
  HemFn(T&& fn) : f(std::make_shared<const Fn<double(double)>>(std::forward<T>(fn))) {}
  explicit operator bool() const { return f != nullptr; }
  double operator()(double theta) const { return (*f)(theta); }
  bool operator==(const HemFn& o) const { return f == o.f; }
};

struct SkirtMore;
struct SkirtOpts {
  /** Heights (reference metres above the floor) of the waist seam and hem. */
  double top = 0;
  double hem = 0;
  /** Gap from the body at the waist. */
  double offset = 0;
  /** How much wider the hem is than the hips (0.2 = 20%). */
  double flare = 0;
  double pleats = 0;
  double pleatDepth = 0.012;
  /** Knife pleats: each fold swells slowly and breaks off in a hard edge (default: soft waves). */
  bool sharp = false;
  /** Open sweep, e.g. coat tails that leave the front open. */
  Opt<V2> theta = {};
  /** Extra hem length by angle (tattered edges, high-low hems). */
  HemFn hemFn = {};
  Opt<double> rows = {};
  Opt<double> cols = {};
  /** 0 = follows the legs fully, 1 = hangs from the hips only. From 0.3 it also keeps all of its `clear` from the hip joints down: it cannot go with a leg. */
  double stiff = 0;
  /** Draw only part of the length (0 = waist, 1 = hem): trims and borders in another channel. */
  Opt<V2> range = {};
  /** Added to the gap everywhere (a trim drawn just outside its skirt). */
  double extra = 0;
  /** Fold the hem inward so the cloth looks solid (default 0.008; 0 for none). */
  double lip = 0.008;
  /** Extra gap that opens up just below the waist seam (a belted tunic blousing out over trousers). */
  double bloom = 0;
  /**
   * A strip of another skirt's shape, lying on it (an apron's panel): the rows and columns that skirt was drawn
   * with, the `lines` of its entry in `c.skirts()`. The strip then has its points on the skirt's own lines and moves
   * with the cloth under it, so the two do not cut through each other however coarse they are; `rows` and `cols`
   * are not used.
   */
  Lines on = {};
  /** The cloth before its folds and `extra` is at least this far from the body, by angle and height: what lies on a skirt and on the shirt tail hanging over it. */
  Fn<double(double theta, double y)> over = {};
  /** Heights relative to the hip joint between which the cloth passes from the hips to the legs (default [0.05, -0.1]). */
  Opt<V2> blend = {};
  /** Room kept around the bare thighs from 25 cm under the hip joints down, less the nearer the joints (default: most of `offset`). Garments worn over trousers want about 0.03. */
  Opt<double> clear = {};
  /** false = keep `clear` as given, whatever trousers are worn underneath. */
  bool room = true;
  /** How much further down the back stays with the hips before it passes to the legs (metres): coat tails that drape over the seat in a bow. */
  Opt<double> seat = {};
  /**
   * Half the width of the strip between the legs across which the cloth passes from one leg to the other (default
   * 0.13: a wide skirt swings as one piece and needs its flare or `clear` for the stride). Cloth that hangs close to
   * the legs wants about 0.06, so that what lies on a thigh goes with that thigh.
   */
  Opt<double> split = {};
  /**
   * More room at the top of the thighs, from 4 cm higher up and gone by 13 cm below the hip joint. A thigh that is
   * lifted or turned out comes through the cloth at the crease of the hip first, and thick trousers sooner; a skirt
   * that hangs close needs its room there and not at its hem.
   */
  Opt<double> crease = {};
  /** Keep the hem whole however worn the part is. */
  bool whole = false;
  /**
   * What is sewn to it (a mirror, a shell, a nail): called when the cloth has been drawn, with a way to find a place on
   * it by angle and by how far down it is (0 the waist, 1 the hem), `lift` off it. It gives the weights of the cloth
   * there: with those of the hips or a leg a small thing low on a skirt parts from it at the first step.
   */
  Fn<void(const Sewn& at)> sewn = {};
  /** Draws nothing: only `sewn` is called (`overCloth`). */
  bool unseen = false;
  /**
   * An open skirt whose fronts a hand can sweep back: 0..1, how much of what the legs carry of the cloth, from a little
   * behind each side seam forward, goes to that side's skirt bone instead (`LeftSkirt`, `RightSkirt`: on the thigh,
   * turning about its axis). The part says so with the tag `swept`, and a clip that goes to a place under the front
   * turns the bone (`underTails` in carry.h).
   */
  double sweep = 0;

  /** `{ ...this, ...more }`: the same with what is said here in its place. `shape.with({.range = V2{0.95, 0.99}, .extra = 0.0022, .lip = 0})` */
  SkirtOpts with(const SkirtMore& more) const;
};

/** Some of a skirt's options, to be put over those of another (`SkirtOpts::with`). To take one away: `.sewn = nullptr`, `.hemFn = HemFn()`. */
struct SkirtMore {
  Opt<double> top = {}, hem = {}, offset = {}, flare = {}, pleats = {}, pleatDepth = {};
  Opt<bool> sharp = {};
  Opt<Opt<V2>> theta = {};
  Opt<HemFn> hemFn = {};
  Opt<double> rows = {}, cols = {}, stiff = {};
  Opt<Opt<V2>> range = {};
  Opt<double> extra = {}, lip = {}, bloom = {};
  Opt<Lines> on = {};
  Opt<Fn<double(double theta, double y)>> over = {};
  Opt<V2> blend = {};
  Opt<double> clear = {};
  Opt<bool> room = {};
  Opt<double> seat = {}, split = {}, crease = {};
  Opt<bool> whole = {};
  Opt<Fn<void(const Sewn& at)>> sewn = {};
  Opt<bool> unseen = {};
  Opt<double> sweep = {};
};

/**
 * For a closed skirt worn over trousers: each side goes with its own thigh soon below the hip, where the default is a
 * wide strip between the legs that both thighs share and a slow hand-over from the hips, as suits a full skirt that
 * swings as one piece. A robe over trousers lets them through in a sit, a crouch and a kneel without it.
 */
inline const SkirtMore OWN_THIGH{.blend = V2{0.04, -0.06}, .split = 0.045};
/** `{ ...o, ...OWN_THIGH }`, where what `o` says itself stays: `skirt(c, "main", ownThigh({.top = 1, .hem = 0.2}))`. */
SkirtOpts ownThigh(SkirtOpts o);

/**
 * For a skirt that ends between the hips and the knee (a tunic, a gambeson, a hauberk): it hangs straight down from
 * the hips and the seat, close to the legs. That only holds in a stride if each side goes with its own thigh soon
 * below the hip, the back stays with the hips over the seat, and there is room at the crease of the hip, so these go
 * together. Give such a skirt a `flare` of 0.03 to 0.05; with more, or with the wide `clear` of a full skirt, the hem
 * stands off the thighs like a lampshade.
 */
inline const SkirtMore HIP_LENGTH{.blend = V2{0.04, -0.06}, .clear = 0.02, .seat = 0.06, .split = 0.045, .crease = 0.01};
/** `{ ...o, ...HIP_LENGTH }`, where what `o` says itself stays. */
SkirtOpts hipLength(SkirtOpts o);

}  // namespace fx::parts
