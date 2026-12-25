#include "pockets.h"

#include "handle.h"

namespace fx::anim {

void heldItem(Pose& p, double look) {
  stand(p);
  p.reach(R, {.at = {0.09, -0.03, 0.3}, .elbow = {0.6, -1, -0.25}, .roll = 80});
  p.fingers(R, ITEM_CURL, {}, 0.5);
  p.head(24 * look, -6 * look, 0);
}

namespace {
/** Seconds into the take: the hand is at the mouth, has the thing, is out of the mouth again, and has settled where the thing is held. */
struct Times { double at = 0, has = 0, out = 0, held = 0; };

struct Stash {
  Hand hand = R;
  Times when{};
  Toward elbow{};
  struct Via { V3 at{}; Toward elbow{}; V2 span{-0.08, 0.2}; };
  /** Round a point on the way between the place and where the thing is held (from the chest joint, world axes): out past the hip, for a hand that comes from behind. `span` is seconds either side of `out`. */
  Opt<Via> via{};
  /** The trunk helps while the hand is in: the chest turned (degrees, + to the character's left) and bowed, the hips turned, the shoulder rolled forward and lifted. */
  double turn = 0;
  double bow = 0;
  /** And bent sideways (degrees): to the side of the hand, to let the shoulder down to a place low at the hip, or with a minus away from it, to give the elbow its room over one at the waist. */
  double lean = 0;
  double hips = 0;
  double shoulder = 0;
  double shrug = 0;
  /**
   * The body makes room for the hand before it gets there: the weight goes onto the foot of the other side (`weigh`;
   * 1 is all of it) and comes back past the middle as the thing comes out, and the knees give by `dip` leg lengths
   * while the hand is in.
   */
  double weight = 0;
  double dip = 0;
  /** The eyes go to it: pitch and yaw of the head. */
  Opt<V2> look{};
  /** The other hand holds what the thing is in, the flap of a bag or the edge of a coat: where, in the place's own axes. */
  Opt<V3> steady{};
  /** Where it holds nothing, the other arm swings against the turn of the trunk: its pose at the full lean. */
  Opt<ArmPose> other{};
};

/** `x` is seconds into the take; `care` 0..1 is how much the eyes help. */
Drawn stash(const Stash& o) {
  const Hand H = o.hand, O = other(H);
  const double s = H == L ? -1 : 1;
  const auto [at, has, out, held] = o.when;
  const Curve go = curve({{0, 0}, {at * 0.3, 0.1}, {at * 0.85, 0.95}, {at, 1}});
  // the weight is over before the hand is there, and swings back a little past the middle before it settles
  const Curve sway = curve({{0, 0}, {at * 0.8, 1}, {has + 0.04, 1}, {out + 0.22, -0.2}, {held, 0}});
  return [=, at = at, has = has, out = out, held = held](Pose& p, double x, double care) {
    stand(p);
    const Pose to = mixPose(p, [](Pose& item) { heldItem(item); }, smoothstep(out - 0.12, held, x));
    const Opt<Reach>& ready = to.reachOf(H);
    // down into it, a moment on the thing, and out again
    const double deep = smoothstep(at - 0.05, has - 0.05, x) * (1 - smoothstep(has + 0.06, out, x));
    const double settled = smoothstep(out + (o.via ? o.via->span[1] - 0.1 : -0.04), held, x);
    // the trunk goes with the hand and comes back as the thing comes out
    const double lean = pulse(x, 0, at * 0.8, out - 0.12, out + 0.3);
    const double twist = (o.turn - o.hips) * 0.5 * lean;
    p.q[Hips].premultiply(ry(o.hips * lean));
    const Quat bend = rx(o.bow * 0.5 * lean).multiply(rz(s * o.lean * 0.5 * lean));
    p.q[Spine].premultiply(ry(twist)).multiply(bend);
    p.q[Chest].premultiply(ry(twist)).multiply(bend);
    p.q[sided(H, LeftShoulder)].premultiply(ry(s * o.shoulder * lean)).multiply(rz(-s * o.shrug * lean));
    p.aside = heldAside(x, at * 0.15, at * 0.8, out - 0.02);
    weigh(p, s * o.weight * sway(x));
    p.hipsOffset.y -= o.dip * lean;
    // the arm with nothing to do goes a little after the trunk, and is the last thing to come to rest
    if (o.other && !o.steady) p.arm(O, mixArm(REST, *o.other, pulse(x, 0.06, at, out - 0.04, out + 0.42)));
    if (o.look) {
      // the eyes are on the mouth before the hand is half way there, and leave it once the hand has the thing; putting away, they stay until it is in
      const double see = pulse(x, 0, at * 0.5, lerp(has - 0.1, has, care), lerp(out, out + 0.15, care)) * lerp(0.6, 1, care);
      const auto [down, aside] = *o.look;
      p.q[Neck].multiply(ypr(down * 0.4 * see, aside * 0.4 * see, 0));
      p.q[Head].multiply(ypr(down * 0.6 * see, aside * 0.6 * see, 0));
    }
    p.reach(H, {.space = "carry", .out = 1 - deep, .elbow = o.elbow, .mix = go(x) * (ready ? 1 : 1 - settled)});
    p.over[H].clear();
    if (o.via) p.reachOver(H, {.at = o.via->at, .space = "body", .hand = 0, .elbow = o.via->elbow, .mix = smoothstep(out + o.via->span[0], out + o.via->span[1], x)});
    if (ready) p.reachOver(H, but(*ready, [&](Reach& r) { r.hand = 0, r.mix = settled; }));
    // flat to go in, or hooked where the hand lies over the mouth (`Pose.hook`), and closed on the thing from then on
    const double flat = pulse(x, 0.04, at * 0.7, has - 0.1, has);
    const double grab = smoothstep(has - 0.08, has + 0.02, x);
    p.fingers(H, lerp(lerp(0.45, 0.1, flat), to.curl[H], grab), {}, lerp(lerp(0.4, 0.15, flat), orElse(to.thumb[H], ITEM_CURL), grab));
    p.hook[H] = flat * (1 - grab);
    if (o.steady) {
      const double there = pulse(x, 0.02, at * 0.9, out - 0.1, out + 0.25);
      p.reach(O, {.at = *o.steady, .space = "carry", .hand = 0, .mix = there});
      p.over[O].clear();
      p.curl[O] = lerp(p.curl[O], 0.7, there);
    }
  };
}

constexpr Times FRONT{.at = 0.42, .has = 0.74, .out = 1.04, .held = 1.5};
constexpr Times SEAT{.at = 0.46, .has = 0.8, .out = 1.12, .held = 1.62};
constexpr Times BREAST{.at = 0.4, .has = 0.66, .out = 0.9, .held = 1.32};
constexpr Times COAT{.at = 0.44, .has = 0.76, .out = 1.06, .held = 1.5};
constexpr Times PACK{.at = 0.5, .has = 0.84, .out = 1.16, .held = 1.7};

Drawn front() {
  return stash({
    .hand = R,
    .when = FRONT,
    .elbow = {1, 0, -0.35},
    .turn = -6,
    .bow = 8,
    .lean = 5,
    .shoulder = 10,
    .shrug = 8,
    .weight = 0.7,
    .dip = 0.006,
    .look = V2{34, -24},
    .other = ArmPose{.raise = -66, .swing = 6, .twist = -8, .elbow = 36},
  });
}

// behind the hip: the elbow goes back and out, the chest turns a little to let the hand round
Drawn seat() {
  return stash({
    .hand = R,
    .when = SEAT,
    .elbow = {0.8, 0.1, -1},
    .via = Stash::Via{.at = {0.3, -0.26, 0.02}, .elbow = {1, -0.3, -0.5}},
    .turn = -12,
    .bow = -3,
    .hips = 4,
    .shoulder = -14,
    .shrug = 6,
    .weight = 0.9,
    .dip = 0.004,
    .look = V2{14, -34},
    .other = ArmPose{.raise = -65, .swing = 14, .twist = -4, .elbow = 46},
  });
}

// across the chest: the elbow stays low, the hand turns palm down over the mouth and its fingers hook in
Drawn breast() {
  return stash({
    .hand = R,
    .when = BREAST,
    .elbow = {0.8, -1, 0.3},
    .turn = 5,
    .bow = 3,
    .shoulder = 12,
    .shrug = 2,
    .weight = 0.25,
    .look = V2{38, 16},
    .other = ArmPose{.raise = -64, .swing = -12, .twist = -8, .elbow = 38},
  });
}

// flat under the coat front, the other hand holding its edge away
Drawn coat() {
  return stash({
    .hand = R,
    .when = COAT,
    .elbow = {1, -0.1, 0.2},
    .turn = 4,
    .shoulder = 14,
    .weight = 0.3,
    .look = V2{30, 10},
    .steady = V3{-0.09, 0.12, -0.1},
  });
}

Drawn pouch() {
  return stash({
    .hand = R,
    .when = FRONT,
    .elbow = {1, 0, -0.4},
    .turn = -5,
    .bow = 8,
    .lean = 3,
    .shoulder = 8,
    .shrug = 8,
    .weight = 0.5,
    .dip = 0.006,
    .look = V2{36, -28},
    .other = ArmPose{.raise = -66, .swing = 4, .twist = -8, .elbow = 34},
  });
}

// a bag hangs at the hip, its mouth at the waist: the elbow goes back and out to bring the hand over it, and the trunk leans away to give the arm its room
Drawn bag() {
  return stash({
    .hand = R,
    .when = SEAT,
    .elbow = {0.8, -0.5, -0.6},
    .turn = -14,
    .bow = 3,
    .lean = -7,
    .hips = 4,
    .shoulder = -10,
    .shrug = 12,
    .weight = 0.8,
    .dip = 0.004,
    .look = V2{46, -56},
    .other = ArmPose{.raise = -64, .swing = 12, .twist = -4, .elbow = 44},
  });
}

// the side pocket of a pack: the elbow out and up, the hand back past the ribs
Drawn pack() {
  return stash({
    .hand = R,
    .when = PACK,
    .elbow = {1, 0.5, -0.3},
    .via = Stash::Via{.at = {0.34, -0.08, 0.06}, .elbow = {1, -0.2, -0.3}},
    .turn = -10,
    .shoulder = -16,
    .shrug = 12,
    .weight = 0.6,
    .look = V2{6, -38},
    .other = ArmPose{.raise = -64, .swing = 16, .twist = -4, .elbow = 50},
  });
}

/** {seconds, seconds into the take} keys of a put-away: back to the mouth, in, a moment to let go, and the hand home. */
List<V2> back(const Times& d, double len) { return {{0, d.held}, {0.5, d.out}, {0.5 + (d.out - d.has) * 1.3, d.has}, {0.66 + (d.out - d.has) * 1.3, d.has - 0.12}, {len, 0}}; }

ClipMark mark(double t, const MarkKind& kind) { return {round(t * 100) / 100, kind, RightHand}; }

/**
 * The take and the put of one kind of place, with what the hand has and when: the thing is in it from `take` and
 * out of it at `stow`. `care` is how much the eyes help with each, `len` how long each lasts.
 */
Named<ClipDef> pair(const Str& name, const Str& place, const std::array<Str, 2>& labels, const CarryId& point, const Drawn& run, const Times& d, const V2& care, const V2& len) {
  const ClipCarry carry{.hand = R, .points = {point}, .holds = {ITEM}};
  const List<V2> keys = back(d, len[1]);
  const double stowed = keys[2][0], looks = care[0];
  Named<ClipDef> two;
  two[name + "Take"] = {.label = labels[0], .group = "Act", .duration = len[0], .loop = false,
    .hands = {.R = HandUse{.thing = "what is in the " + place, .grip = "item", .from = d.has}},
    .marks = {mark(d.has - 0.04, "reach"), mark(d.has, "take")},
    .carry = carry, .into = "HoldItem",
    .fn = [=](Pose& p, double t) { run(p, t, looks, false); }};
  two[name + "Put"] = {.label = labels[1], .group = "Act", .duration = len[1], .loop = false,
    .hands = {.R = HandUse{.thing = "what goes in the " + place, .grip = "item", .from = 0, .to = round(stowed * 100) / 100}},
    .marks = {mark(stowed, "stow"), mark(stowed + 0.1, "release")},
    .carry = carry, .from = "HoldItem",
    .fn = away(run, keys, care[1])};
  return two;
}
}  // namespace

const Named<ClipDef>& POCKETS() {
  static const Named<ClipDef> all = [] {
    Named<ClipDef> d;
    d["HoldItem"] = {.label = "Thing in hand", .group = "Act", .duration = 4, .loop = true,
      .hands = {.R = HandUse{.thing = "what was taken out, or is to be put away: phone, flask, purse, tool", .grip = "item"}},
      .fn = [] {
        const auto weight = shifts(4, {{0.7, 0.25}, {2.5, 0}});
        return [=](Pose& p, double, double u) {
          const double a = -0.8 * (1 + breath(u, 1));
          heldItem(p, 1 - 0.25 * max(0, sin(u * TAU * 2)) * (u > 0.5 ? 1 : 0));
          p.q[Spine].multiply(rx(0.8 * a));
          p.q[Chest].multiply(rx(0.8 * a));
          shiftWith(p, weight(u), 0.006);
        };
      }(),
      .body = 0};  // (every take ends in the start of it)
    d.take(pair("Pocket", "trouser pocket", {"Take from pocket", "Put in pocket"}, "pocketR", front(), FRONT, {0.3, 1}, {1.6, 1.8}));
    d.take(pair("BackPocket", "back pocket", {"Take from back pocket", "Put in back pocket"}, "seatR", seat(), SEAT, {0.2, 0.5}, {1.75, 1.95}));
    d.take(pair("BreastPocket", "breast pocket", {"Take from breast pocket", "Put in breast pocket"}, "breastL", breast(), BREAST, {0.6, 1}, {1.45, 1.7}));
    d.take(pair("CoatPocket", "pocket inside the coat", {"Take from inside coat", "Put inside coat"}, "insideL", coat(), COAT, {0.5, 1}, {1.6, 1.9}));
    d.take(pair("Pouch", "belt pouch", {"Take from belt pouch", "Put in belt pouch"}, "pouchR", pouch(), FRONT, {0.6, 1}, {1.6, 1.8}));
    d.take(pair("Bag", "bag at the side", {"Take from bag", "Put in bag"}, "sideR", bag(), SEAT, {0.7, 1}, {1.75, 1.95}));
    d.take(pair("Pack", "side pocket of the pack", {"Take from pack pocket", "Put in pack pocket"}, "packR", pack(), PACK, {0.1, 0.3}, {1.85, 2.05}));
    return d;
  }();
  return all;
}

}  // namespace fx::anim
