#include "rig.h"

#include "../body/muscle.h"
#include "ear.h"
#include "math.h"
#include "solid.h"

namespace fx {

TubeName tubeOf(std::string_view name) {
  for (size_t i = 0; i < std::size(TUBE_NAMES); i++) if (TUBE_NAMES[i] == name) return static_cast<TubeName>(i);
  throw Refused("no tube by the name " + Str(name));
}

const Tube& Tubes::operator[](TubeName n) const {
  switch (n) {
    case TubeName::torso: return torso;
    case TubeName::neck: return neck;
    case TubeName::head: return head;
    case TubeName::armL: return armL;
    case TubeName::armR: return armR;
    case TubeName::handL: return handL;
    case TubeName::handR: return handR;
    case TubeName::legL: return legL;
    case TubeName::legR: return legR;
    case TubeName::footL: return footL;
    case TubeName::footR: return footR;
  }
  throw Refused("no such tube");
}

namespace {

/** Life-size left hand, relative to the wrist: [base, direction, lengths, radius], by `Finger`. */
struct HandFinger { V3 base, dir, len; double radius; };
const std::array<HandFinger, 5>& HAND() {
  static const std::array<HandFinger, 5> hand{{
    {{0.022, -0.006, 0.026}, {0.72, -0.22, 0.66}, {0.04, 0.031, 0.027}, 0.0115},
    {{0.088, -0.001, 0.0265}, {cos(0.07), 0, sin(0.07)}, {0.04, 0.024, 0.022}, 0.0086},
    {{0.091, 0, 0.0065}, {1, 0, 0}, {0.044, 0.028, 0.023}, 0.0088},
    {{0.087, -0.001, -0.0125}, {cos(-0.07), 0, sin(-0.07)}, {0.041, 0.026, 0.022}, 0.0082},
    {{0.079, -0.003, -0.03}, {cos(-0.16), 0, sin(-0.16)}, {0.032, 0.019, 0.02}, 0.0072},
  }};
  return hand;
}

constexpr Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1), NY(0, -1, 0);

/** Blend through three bones along a station axis. */
template <class W1, class W2> Tube::SkinFn chain3(Bone a, Bone b, Bone c, W1 w1, W2 w2) {
  return [=](double s, Skin& out) -> Skin& {
    const double p = w1(s);
    const double q = w2(s);
    out.fill(0);
    out[a] = float(1 - p);
    out[b] = float(p * (1 - q));
    out[c] = float(p * q);
    return out;
  };
}

/** A ring of a skull at life size: [height fraction, front z, back z, half width, widest plane z, exponent in front, behind]. */
using SkullRing = std::array<double, 7>;

/**
 * A person's skull, ring for ring what `SKULL` is of the comic's: measured (the averages of grown men; the sliders make
 * the rest of it), where the comic's is a fifth too wide and too deep for the face it carries. In the same units.
 */
constexpr SkullRing REAL_SKULL[] = {
  {0.013, 0.067, 0.047, 0.0165, 0.057, 2.0, 2.0},
  {0.031, 0.0755, 0.036, 0.0235, 0.054, 2.0, 2.3},
  {0.0615, 0.0805, 0.022, 0.0315, 0.038, 2.02, 2.8},
  {0.1175, 0.085, 0.0, 0.0425, 0.012, 2.1, 2.5},
  {0.179, 0.0885, -0.022, 0.0495, 0.0, 2.2, 2.25},
  {0.2509, 0.0895, -0.047, 0.0548, -0.006, 2.25, 2.15},
  {0.3432, 0.089, -0.063, 0.0592, -0.008, 2.3, 2.15},
  {0.4459, 0.0885, -0.079, 0.0625, -0.008, 2.4, 2.04},
  {0.5485, 0.0905, -0.0865, 0.0655, -0.01, 2.4, 2.06},
  {0.6499, 0.0885, -0.088, 0.0682, -0.014, 2.35, 2.08},
  {0.7502, 0.081, -0.082, 0.0635, -0.016, 2.12, 2.06},
  {0.8253, 0.066, -0.068, 0.0512, -0.017, 2.05, 2.04},
  {0.8754, 0.047, -0.051, 0.0365, -0.018, 2.02, 2.02},
  {0.9047, 0.024, -0.034, 0.0208, -0.019, 2, 2},
};
/** Its height: over the brow it is a sixth lower, so that the eyes are half-way up the head. */
constexpr double REAL_CROWN = 0.917, BROW_AT = 0.5536;

constexpr SkullRing SKULL[] = {
  // The cranium is an egg. Below the ears the rings are the jaw alone, each a D: round in front, and ending
  // close behind its widest plane (rounded into the neck, not flat, or there is a notch under the ear). That plane goes back as it goes up, so the corners of the Ds make the line
  // of the jaw from the chin to under the ear, their flat backs the plane under it, and the neck comes out from
  // under the jaw instead of the head hanging down round it. The chin is a small round cap at the front.
  // (the widest plane goes back evenly all the way up: a ring that stays where the last one was is a band round the head)
  // The front and the back of a ring have their own squareness: flat across the eyes and the cheekbones, which turn
  // to the side of the head beyond the outer corner of the eye, and round behind.
  {0.013, 0.068, 0.047, 0.0165, 0.058, 2.0, 2.0},
  {0.031, 0.076, 0.036, 0.027, 0.054, 2.0, 2.3},
  {0.0615, 0.0808, 0.02, 0.0382, 0.036, 2.02, 2.8},
  {0.1175, 0.0852, -0.004, 0.0518, 0.01, 2.1, 2.5},
  {0.179, 0.0898, -0.03, 0.0619, -0.003, 2.3, 2.25},
  {0.2509, 0.0908, -0.062, 0.0678, -0.01, 2.4, 2.15},
  {0.3432, 0.0902, -0.08, 0.0728, -0.012, 2.42, 2.15},
  {0.4459, 0.0893, -0.106, 0.0758, -0.012, 2.6, 2.04},
  {0.5485, 0.0914, -0.113, 0.0785, -0.013, 2.6, 2.06},
  {0.6716, 0.0912, -0.1125, 0.0795, -0.0145, 2.5, 2.08},
  {0.7948, 0.0862, -0.103, 0.0712, -0.016, 2.16, 2.06},
  {0.8871, 0.071, -0.086, 0.057, -0.017, 2.05, 2.04},
  {0.9487, 0.051, -0.066, 0.0398, -0.018, 2.02, 2.02},
  {0.9846, 0.026, -0.045, 0.0225, -0.019, 2, 2},
};

}  // namespace

Rig buildRig(const SomeBody& input, double real) {
  // (whose sliders may go how far is the character's business: a rig takes a caricature's as well)
  const BodyParams P = resolveBody(input, DEFAULT_BODY, true);
  const double bust = P.bust, belly = P.belly;
  // The house style is heroic comic-book anatomy: at the neutral sliders the
  // figure already has broad shoulders, a deep chest, a tight waist, long legs
  // and oversized hands, forearms, calves and feet. The sliders work on top.
  const double sh = P.shoulders * 1.17;
  const double ch = P.chest * 1.1;
  const double wa = P.waist * 0.93;
  const double hi = P.hips * 0.94;
  const double LEG = P.legLength * 1.05;
  const auto mix = lerp;

  // ---- vertical layout (reference metres) --------------------------------
  const double ankleY = 0.08;
  const double legU = 0.43 * LEG;
  const double legL = 0.41 * LEG;
  const double hipY = ankleY + legL + legU;
  const double spineY = hipY + 0.16;
  const double chestY = hipY + 0.3;
  const double shoulderY = hipY + 0.47;
  const double neckY = hipY + 0.545;
  // life-size head: about 7.5 heads tall at the default proportions
  const double hs = P.headSize * 1.09;
  const double headY = neckY + 0.07 * P.neckLength;
  const double chinY = headY - 0.03 * hs;
  const double hh = 0.25 * hs;
  const double squat = lerp(1, (REAL_CROWN - BROW_AT) / (1 - BROW_AT), real);
  const auto up = [&](double f) { return f > BROW_AT ? BROW_AT + (f - BROW_AT) * squat : f; };
  const double crownY = chinY + up(1) * hh;
  const double headZ = 0.018;
  const double K = P.height / crownY;

  // ---- horizontal layout ---------------------------------------------------
  const double hipX = 0.09 * pow(hi, 0.8);
  const double shX = 0.185 * sh;
  const double AL = P.armLength;
  const double elbowX = shX + 0.27 * AL;
  const double wristX = shX + 0.52 * AL;
  const double hd = P.hands * 1.27;
  const double handLen = 0.172 * hd;
  const double ft = P.feet * 1.2;
  const double toesZ = 0.11 * ft;
  const double footLen = 0.272 * ft;

  const Dims dims{.hipY = hipY, .spineY = spineY, .chestY = chestY, .shoulderY = shoulderY, .neckY = neckY, .headY = headY, .chinY = chinY, .crownY = crownY, .hh = hh, .hs = hs, .headZ = headZ, .hipX = hipX, .shX = shX, .elbowX = elbowX, .wristX = wristX, .handLen = handLen, .legU = legU, .legL = legL, .ankleY = ankleY, .toesZ = toesZ, .footLen = footLen};

  // ---- joints ---------------------------------------------------------------
  Rig rig{.params = P, .K = K, .dims = dims};
  std::array<Vec3, BONE_COUNT>& J = rig.joints;
  std::array<bool, BONE_COUNT> placed{};
  const auto set = [&](Bone n, double x, double y, double z) {
    J[n] = Vec3(x, y, z);
    placed[n] = true;
  };
  /** The bone of a side by the rest of its name. */
  const auto of = [](int side, const char* n) { return boneOf(Str(side > 0 ? "Left" : "Right") + n); };
  set(Root, 0, 0, 0);
  set(Hips, 0, hipY + 0.04, 0);
  set(Spine, 0, spineY, 0);
  set(Chest, 0, chestY, 0);
  set(Neck, 0, neckY, 0);
  set(Head, 0, headY, headZ * 0.5);
  for (const int side : {1, -1}) {
    const auto L = [&](const char* n) { return of(side, n); };
    set(L("Shoulder"), 0.035 * side, shoulderY + 0.01, 0);
    set(L("UpperArm"), shX * side, shoulderY, 0);
    for (const char* n : {"Deltoid", "ArmTwist"}) set(L(n), shX * side, shoulderY, 0);
    set(L("LowerArm"), elbowX * side, shoulderY, 0);
    set(L("Hand"), wristX * side, shoulderY, 0);
    set(L("UpperLeg"), hipX * side, hipY, 0);
    set(L("LowerLeg"), hipX * side, hipY - legU, 0);
    set(L("Foot"), hipX * side, ankleY, 0);
    set(L("Toes"), hipX * side, 0.02, toesZ);
  }
  for (const Finger f : FINGERS) {
    const auto& [b, dr, ln, r] = HAND()[static_cast<int>(f)];
    const Vec3 base(wristX + b[0] * hd, shoulderY + b[1] * hd, b[2] * hd);
    const Vec3 dir = Vec3(dr[0], dr[1], dr[2]).normalize();
    const V3 len{ln[0] * hd, ln[1] * hd, ln[2] * hd};
    rig.fingers[f] = {.base = base, .dir = dir, .len = len, .radius = r * hd};
    double at = 0;
    for (const Phalanx seg : PHALANGES) {
      for (const int side : {1, -1}) {
        const Vec3 p = base.clone().addScaledVector(dir, at);
        set(fingerBone(side > 0, f, seg), p.x * side, p.y, p.z);
      }
      at += len[static_cast<int>(seg)];
    }
  }
  set(Cape1, 0, shoulderY + 0.02, -0.12);
  set(Cape2, 0, shoulderY - 0.2, -0.12);
  set(Cape3, 0, shoulderY - 0.42, -0.12);
  set(Cape4, 0, shoulderY - 0.64, -0.12);
  // the joints of what a hand moves on the body (HELPER_BONES): where a scabbard hangs from the belt, the thigh's own
  // axis, which a coat's front goes round to the back (a hinge on the side seam stands it out like a door; 4 mm off
  // the axis lands it that much proud of the coat's back), the side of the chest its front opens about, and the
  // middle of the back a blade carried there turns on
  for (const int side : {1, -1}) {
    set(of(side, "HipGear"), (0.172 * hi + 0.02) * side, hipY - 0.01, 0.045);
    set(of(side, "Skirt"), (hipX + 0.004) * side, hipY, -0.004);
    set(of(side, "Lapel"), shX * 0.95 * side, shoulderY - 0.16, 0.02);
  }
  set(BackGear, 0, shoulderY - 0.1, -0.11);
  // a hem hangs from the knee (CLOTH_BONES)
  for (const int side : {1, -1}) set(side > 0 ? LeftHem : RightHem, hipX * side, hipY - legU, 0);
  // and comes down on a lifted thigh (LAP_BONES): the knee's own fold at the knee, the rest about the hip joint
  for (const int side : {1, -1}) {
    for (const char* n : {"Bend", "Fall"}) set(of(side, n), hipX * side, hipY - legU, 0);
    for (const char* n : {"Lap", "BendLap", "Drape"}) set(of(side, n), hipX * side, hipY, 0);
  }

  // ---- torso ---------------------------------------------------------------
  const double neckTop = headY + 0.045 * hs;
  const double nbY = shoulderY + 0.112;
  const double nmY = max(nbY + 0.012, (neckY + headY) / 2);
  const double nk = pow(hs, 0.5);
  // a slight jaw and a slight build carry a slimmer neck
  // (a narrow or gaunt face sits on a thinner neck, or the neck would stand out beside the jaw)
  const double nw = 1.06 * lerp(1, min(P.jaw, 1.15), 0.5) * (1 - 0.17 * min(1.0, bust * 2)) * lerp(0.86, 1, saturate((P.arms - 0.65) / 0.35)) * lerp(1, min(1.0, P.faceWidth), 0.8) * (1 + 0.2 * min(0.0, P.cheeks - 1));
  const double hipW = 0.172 * hi;
  const double seat = P.seat, hz = pow(hi, 0.6);
  // over the top of the slider the cheeks stand out as balls of their own (`makeCheeks`), and the trunk behind them
  // stays back: it is the valley between the two, tucks in under them, and fills out over them, where they run into the back
  const double ball = min(1.0, max(0.0, seat - 1) / 0.6), firm = min(seat, 1.0);
  // the underside of the trunk is the top of the thighs: it goes some of the way with the legs, or the seat is a
  // shelf over thin ones, and between the fronts of thick ones there is a pit over the fork
  const double under = pow(P.legs, 0.3);
  const auto k = [](double s, const V3& c, const Radii& r, double e = 2) { return TubeKeyDef{.s = s, .c = c, .r = r, .e = e}; };
  const auto kb = [](double s, const V3& c, const Radii& r, double e, double eb) { return TubeKeyDef{.s = s, .c = c, .r = r, .e = e, .eb = eb}; };
  // A muscle stands no further out of the joint it runs into than its length carries (metres a metre): a thick limb,
  // a short one most of all, is else a string of balls with a crease round every joint. (clear of the default)
  const auto swell = [](double r, double joint, double len, double most = 0.27) { return min(r, joint + most * len); };
  const auto sym = [](double rx, double zf, double zb) { return Radii(rx, rx, zf, zb); };
  const double wc = mix(wa, ch, 0.65);
  // A chest is no wider than the shoulders it hangs from: what a big one has over that goes forward and back, or its
  // sides stand out under the arms as wings. (the ribs under it keep inside it, and the limits are clear of the default)
  const double chestW = smin(0.166 * ch * mix(1, sh, 0.4), shX + 0.02, 0.04);
  const double ribW = smin(0.15 * wc, chestW - 0.008, 0.02);
  Tube torso(
    "torso",
    Y,
    X,
    Z,
    {
      // the trunk ends in a wedge that runs down between the thighs and fills the fork of them in front: the crotch is
      // its point, a little under the fold of the seat and forward of the hip joints
      k(hipY - 0.12, {0, hipY - 0.12, 0.022}, 0),
      k(hipY - 0.105, {0, hipY - 0.105, 0.02}, {0.37 * hipX, 0.37 * hipX, 0.043 * under * under, 0.026}),
      // the seat: fullest a little under the hip joints, and turning under sharply, so it stands over the back of the
      // thighs and there is a fold beneath it (squarer behind than in front: two cheeks, not one round)
      kb(hipY - 0.09, {0, hipY - 0.09, 0}, sym(0.122 * hi, 0.072 * under, (0.092 + 0.024 * firm - 0.012 * ball) * hz * under), 2.2, 2.4),
      kb(hipY - 0.045, {0, hipY - 0.045, 0}, sym(0.155 * hi, 0.092, (0.104 + 0.031 * firm + 0.006 * ball) * hz * sqrt(under)), 2.25, 2.5),
      kb(hipY, {0, hipY, 0}, sym(hipW, 0.098 + 0.03 * belly, (0.104 + 0.02 * seat + 0.01 * ball) * hz), 2.3, 2.5),
      // (over wide hips the flank is fuller, so they flare from the waist in a curve and not to a corner at the joint)
      k(hipY + 0.075, {0, hipY + 0.075, 0}, sym(0.158 * mix(hi, wa, 0.45 - 0.375 * max(0.0, hi - 0.94)), 0.1 * mix(1, wa, 0.5) + 0.06 * belly, 0.104 * mix(1, wa, 0.4)), 2.3),
      k(spineY, {0, spineY, 0}, sym(0.142 * wa, 0.092 * wa + 0.075 * belly, 0.08 * pow(wa, 0.7)), 2.25),
      k(chestY - 0.02, {0, chestY - 0.02, 0}, sym(ribW, 0.102 * wc + 0.04 * belly, 0.096 * pow(ch, 0.5)), 2.35),
      k(hipY + 0.39, {0, hipY + 0.39, 0}, sym(chestW, 0.116 * ch + 0.008, 0.106 * pow(ch, 0.7)), 2.85),
      k(shoulderY + 0.002, {0, shoulderY + 0.002, 0}, sym(smin(0.168 * sh * mix(1, ch, 0.3), shX + 0.006, 0.018), 0.104 * pow(ch, 0.5), 0.096), 2.8),
      // the shoulder girdle, then the trapezius sloping up to the neck
      k(shoulderY + 0.04, {0, shoulderY + 0.04, 0}, sym(0.158 * sh * mix(1, ch, 0.2), 0.075 * pow(ch, 0.4), 0.082), 2.2),
      k(shoulderY + 0.058, {0, shoulderY + 0.058, -0.003}, sym(0.129 * mix(1, sh, 0.8), 0.063, 0.078), 2.1),
      k(shoulderY + 0.076, {0, shoulderY + 0.076, -0.005}, sym(0.099 * mix(1, sh, 0.5), 0.056, 0.073), 2.05),
      k(shoulderY + 0.093, {0, shoulderY + 0.093, -0.007}, sym(lerp(0.058 * nw, 0.083, 0.75), 0.0525, 0.0705), 2),
      // the torso runs on through the neck, so there is no seam at the collar
      // (the slope of the shoulders eases into the column of the neck: a shelf here is a line right round the throat)
      // (the slope gives out by degrees over three rings: a ring where it stops is a dent in the side of the neck)
      k(nbY, {0, nbY, -0.008}, sym(0.0635 * nw, 0.0492, 0.069), 2),
      k(nmY, {0, nmY, -0.008}, sym(0.0582 * nw, 0.0465, 0.0683), 2),
      k(nmY + 0.24 * (neckTop - nmY), {0, nmY + 0.24 * (neckTop - nmY), -0.0085}, sym(lerp(0.0552 * nw, 0.057 * nk * lerp(1, nw, 0.8), 0.25), lerp(0.0448, 0.0495, real), 0.068), 2),
      // (a person's skull stands out less behind than the comic's: the neck goes in under it, or it would run on up past it)
      k(neckTop, {0, neckTop, -0.011}, sym(lerp(0.057, 0.053, real) * nk * lerp(1, nw, 0.8), lerp(0.04, 0.0535, real) * nk, lerp(0.07, 0.058, real) * nk), 2),
      // carries on up inside the skull, so the nape has no ledge
      k(chinY + 0.46 * hh, {0, chinY + 0.46 * hh, 0}, sym(lerp(0.062, 0.047, real) * nk * lerp(1, nw, 0.5), lerp(0.04, 0.0535, real) * nk, lerp(0.076, 0.056, real) * nk), 2),
    },
    {{"crotch", hipY - 0.105}, {"hips", hipY}, {"belt", hipY + 0.075}, {"waist", spineY}, {"ribs", chestY - 0.02}, {"chest", hipY + 0.39}, {"shoulder", shoulderY + 0.002}, {"collar", shoulderY + 0.038}, {"neckBase", nbY}, {"neckMid", nmY}, {"neckTop", headY}},
    [=](double y, Skin& out) -> Skin& {
      const double a = smoothstep(spineY - 0.09, spineY + 0.05, y);
      const double b = smoothstep(chestY - 0.07, chestY + 0.07, y);
      const double n = smoothstep(neckY + 0.015, neckY + 0.055, y);
      const double h = smoothstep(headY - 0.035, headY + 0.015, y);
      out.fill(0);
      out[Hips] = float(1 - a);
      out[Spine] = float(a * (1 - b));
      out[Chest] = float(a * b * (1 - n));
      out[Neck] = float(n * (1 - h));
      out[Head] = float(n * h);
      return out;
    });
  const std::shared_ptr<Bust> bustShape = bust > 0 ? makeBust(bust, hipY, chestW) : nullptr;

  // ---- neck ------------------------------------------------------------------
  Tube neck(
    "neck",
    Y,
    X,
    Z,
    {
      k(nbY, {0, nbY, -0.005}, sym(0.06 * nw, 0.054, 0.067)),
      k(nmY, {0, nmY, -0.006}, sym(0.0555 * nw, 0.0475, 0.068)),
      // the top sits inside the head: narrower than the jaw, well behind the chin, and under the back of the skull
      k(neckTop, {0, neckTop, -0.011}, sym(0.055 * nk * lerp(1, nw, 0.8), 0.04 * nk, 0.07 * nk)),
    },
    {{"base", nbY}, {"mid", nmY}, {"top", headY}},
    chain3(
      Chest,
      Neck,
      Head,
      [=](double y) { return smoothstep(neckY - 0.025, neckY + 0.02, y); },
      [=](double y) { return smoothstep(headY - 0.035, headY + 0.015, y); }));

  // ---- head ------------------------------------------------------------------
  const double jw = P.jaw;
  // skull and jaw at life size (`SKULL`)
  const double UH = hh / 0.229;
  // a narrow jaw also comes to more of a point, a wide one is squarer at the chin. A slight face is a V from under the
  // eyes down (but no narrower than a face can be), unless its cheeks are full: then it is round, a child's.
  const double jt = jw < 1 ? max(0.72, pow(jw, lerp(1.8, 1.1, smoothstep(1.15, 1.35, P.cheeks)))) : pow(jw, 1.1);
  // (and a jaw that is not a slight one has its corners: the face comes down broad to them and only then in to the chin)
  const auto jf = [&](double f) { return lerp(jt, 1, smoothstep(0.02, jw < 1 ? 0.44 : 0.36, f)) * (1 + 0.055 * smoothstep(0.9, 1.02, jw) * (1 - 0.9 * smoothstep(1.02, 1.16, jw)) * (1 - smoothstep(1.15, 1.35, P.cheeks)) * exp(-pow((f - 0.1) / 0.075, 2))); };

  // faces differ: long or broad, the lower face hollow or full (where a child's is round), the chin small and set back or jutting
  const double full = P.cheeks - 1;
  const double jut = P.chin - 1;
  const auto bell = [](double f, double at, double w) { return exp(-((f - at) * (f - at)) / (w * w)); };
  // (smooth in height, or the rings show as rolls)
  const auto cheek = [&](double f) { return 0.34 * bell(f, 0.32, f < 0.32 ? 0.16 : 0.2); };
  const auto low = [](double f) { return 1 - smoothstep(0.03, 0.17, f); };
  const auto wide = [&](double f) { return P.faceWidth * (1 + full * (full > 0 ? 1 : 0.6) * cheek(f)) * (1 + 0.45 * jut * low(f)); };
  // (a small chin is small, not set far back: that is a weak one)
  const auto fore = [&](double f) { return (jut > 0 ? 0.012 : 0.005) * jut * (1 - smoothstep(0.03, 0.2, f)); };
  // a heavy jaw is square at its corner and across the chin, full cheeks round the whole lower face out
  const auto square = [&](double f) { return 0.5 * max(0.0, jw - 1) * (1 - smoothstep(0.2, 0.34, f)) + 0.25 * max(0.0, full) * bell(f, 0.26, 0.13); };
  List<TubeKeyDef> skull{k(chinY, {0, chinY, headZ + (0.057 + 0.5 * fore(0)) * UH}, 0)};
  for (size_t i = 0; i < std::size(SKULL); i++) {
    SkullRing ring = SKULL[i];
    if (real) for (size_t j = 0; j < ring.size(); j++) ring[j] = lerp(ring[j], REAL_SKULL[i][j], real);
    const auto [f, zF, zB, rx, zc, e, eb] = ring;
    skull.push_back(kb(chinY + f * hh, {0, chinY + f * hh, headZ + zc * UH}, sym(rx * jf(f) * wide(f) * UH, (zF + fore(f) - zc) * UH, (zc - zB) * UH), e + square(f), eb + square(f)));
  }
  skull.push_back(k(crownY, {0, crownY, headZ - 0.02 * UH}, 0));
  Tube head(
    "head",
    Y,
    X,
    Z,
    skull,
    {
      {"chin", chinY},
      {"mouth", chinY + 0.171 * hh},
      {"nose", chinY + 0.3145 * hh},
      {"ears", chinY + 0.392 * hh},
      {"eyes", chinY + 0.461 * hh},
      {"brow", chinY + 0.5536 * hh},
      {"hatLine", chinY + up(0.7127) * hh},
      {"hairline", chinY + up(0.7948) * hh},
      {"crown", crownY},
    },
    [](double, Skin& out) -> Skin& { return skinRamp(out, Head, Head, 0); },
    true);

  // ---- arm (left) --------------------------------------------------------------
  const double a = P.arms * 1.14;
  // forearms like a dock worker's; thicker or thinner still, the elbow and the wrist go some of the way with them
  const double fo = P.forearms, fa = 1.23 * fo, fe = pow(fo, 0.5), fw = pow(fo, 0.35);
  const double a6 = pow(a, 0.6);
  const double ad = pow(a, 0.9);
  // the cap of the shoulder grows outwards with the arm, far less upwards or into the armpit: its top stays level with the collar bone
  const double au = pow(a, 0.35);
  // a slighter build carries a smaller cap
  const double al = pow(a, 0.7) * (1 - 0.1 * min(1.0, bust * 2));
  const double ai = pow(a, 0.5);
  // The cap is of the trunk too: it is no deeper than the chest it sits on carries, nor much higher over the collar
  // bone, however thick the arm is, which comes to its own girth at the biceps. A cap deeper than the trunk is a ball
  // stuck on its side. (both limits are clear of the default)
  const double cap = smin(ad, 1.42 * pow(ch / 1.1, 0.5), 0.15), capL = smin(al, 1.3, 0.2);
  const auto ak = [&](double dx, double zf, double zb, double yu, double yd, double e = 2) { return k(shX + dx, {shX + dx, shoulderY, 0}, {zf, zb, yu, yd}, e); };
  // the biceps over the elbow and the forearm under it, no fuller than their length carries: `swell`
  const auto muscle = [&](double dx, const V4& joint, double len, const V4& r) { return ak(dx, swell(r[0], joint[0], len), swell(r[1], joint[1], len), swell(r[2], joint[2], len), swell(r[3], joint[3], len)); };
  Tube armL(
    "armL",
    X,
    Z,
    Y,
    {
      // a blunt end, hidden inside the chest: from there out the arm is nearly a cylinder, so it leaves the torso at a shallow angle
      ak(-0.058, 0, 0, 0, 0),
      ak(-0.05, 0.04 * cap, 0.04 * cap, 0.032 * au, 0.04 * ai),
      ak(-0.03, 0.049 * cap, 0.049 * cap, 0.041 * au, 0.046 * ai),
      // the deltoid caps the joint: the widest part of the arm, whatever the biceps do
      ak(0.0, 0.057 * cap, 0.056 * cap, 0.052 * ai, 0.052 * ai),
      ak(0.04 * AL, 0.058 * cap, 0.056 * cap, 0.059 * capL, 0.05 * a6),
      ak(0.09 * AL, 0.052 * mix(cap, ad, 0.5), 0.05 * mix(cap, ad, 0.5), 0.054 * mix(capL, al, 0.5), 0.047 * pow(a, 0.8)),
      // biceps in front, triceps behind
      muscle(0.15 * AL, {0.039 * a6, 0.039 * a6, 0.039 * a6, 0.039 * a6}, 0.085 * AL, {0.048 * a, 0.046 * a, 0.045 * a, 0.044 * a}),
      ak(0.235 * AL, 0.039 * a6, 0.039 * a6, 0.039 * a6, 0.039 * a6),
      ak(0.27 * AL, 0.04 * a6 * fe, 0.041 * a6 * fe, 0.04 * a6 * fe, 0.041 * a6 * fe),
      muscle(0.325 * AL, {0.04 * a6, 0.041 * a6, 0.04 * a6, 0.041 * a6}, 0.055 * AL, {0.041 * a6 * fa, 0.041 * a6 * fa, 0.04 * a6 * fa, 0.042 * a6 * fa}),
      ak(0.42 * AL, 0.035 * a6 * fa, 0.035 * a6 * fa, 0.033 * a6 * fa, 0.034 * a6 * fa),
      ak(0.5 * AL, 0.033 * a6 * fw, 0.033 * a6 * fw, 0.025 * a6 * fw, 0.025 * a6 * fw),
      // the wrist is a flat oval, no thicker than the hand it runs into
      ak(0.52 * AL, 0.032 * a6, 0.032 * a6, 0.0215 * a6, 0.0215 * a6),
      ak(0.555 * AL, 0, 0, 0, 0),
    },
    {{"start", shX - 0.058}, {"shoulder", shX}, {"bicep", shX + 0.14 * AL}, {"elbow", elbowX}, {"forearm", shX + 0.4 * AL}, {"wrist", wristX}, {"end", shX + 0.555 * AL}},
    [=](double x, Skin& out) -> Skin& {
      const double e = smoothstep(elbowX - 0.05, elbowX + 0.05, x);
      const double w = smoothstep(wristX - 0.03, wristX + 0.015, x);
      // the inboard half of the shoulder ball stays with the collar bone, so a lowered arm does not lift a bump above the shoulder line
      const double sh = 0.7 * smoothstep(shX + 0.02, shX - 0.05, x);
      // the arm's turn about its own length comes on between the shoulder's cap and the biceps, in two steps (TURN_BONES)
      const double turn = (x - shX - 0.03) / (0.16 * AL), cap = 1 - smoothstep(0, 0.5, turn), own = smoothstep(0.5, 1, turn), upper = (1 - e) * (1 - sh);
      out.fill(0);
      out[LeftShoulder] = float(sh);
      out[LeftDeltoid] = float(upper * cap);
      out[LeftArmTwist] = float(upper * (1 - cap - own));
      out[LeftUpperArm] = float(upper * own);
      out[LeftLowerArm] = float(e * (1 - w));
      out[LeftHand] = float(e * w);
      return out;
    });

  // ---- hand (left): a mitten, palm down in the T-pose ----------------------------
  const auto hkey = [&](double dx, double zf, double zb, double y, double dy, double e = 2.8) { return k(wristX + dx * hd, {wristX + dx * hd, shoulderY + dy * hd, 0.002}, {zf * hd, zb * hd, y * hd, y * hd}, e); };
  // The hand starts as a stub of wrist that carries the forearm on: a little
  // slimmer than the arm where it is still inside it, a little fuller where the
  // arm ends, so the two cross at a slight angle and no crease shows.
  const auto stub = [&](double dx, double grow, double e) {
    const V4 r = armL.ring(armL.tOf(wristX + dx)).r;
    return k(wristX + dx, {wristX + dx, shoulderY, 0.001}, {r[0] + grow, r[1] + grow, r[2] + grow, r[3] + grow}, e);
  };
  Tube handL(
    "handL",
    X,
    Z,
    Y,
    {
      k(wristX - 0.036, {wristX - 0.036, shoulderY, 0}, 0, 2),
      stub(-0.024, -0.002, 2),
      stub(-0.004, 0.0006, 2.1),
      // the palm; the fingers are separate, jointed sweeps (see body.ts)
      hkey(0.03, 0.038, 0.036, 0.0165, -0.001, 2.7),
      hkey(0.065, 0.0405, 0.0395, 0.0145, -0.001, 3),
      hkey(0.082, 0.039, 0.0385, 0.0126, -0.001, 3),
      // a blunt front edge for the fingers to grow out of, set back on the little finger's side
      hkey(0.091, 0.038, 0.03, 0.0114, -0.001, 3),
      hkey(0.097, 0.0365, 0.017, 0.0106, -0.001, 2.8),
      hkey(0.1005, 0.033, 0.011, 0.0082, -0.001, 2.4),
      hkey(0.1025, 0, 0, 0, -0.001, 2),
    },
    {{"wrist", wristX}, {"palm", wristX + 0.045 * hd}, {"knuckles", wristX + 0.088 * hd}, {"tip", wristX + 0.1025 * hd}},
    [](double, Skin& out) -> Skin& { return skinRamp(out, LeftHand, LeftHand, 0); });

  // ---- leg (left); stations are distance below the hip joint ---------------------
  const double l = P.legs * 1.13;
  const double l7 = pow(l, 0.7);
  const double legLen = legU + legL;
  // The top of a thigh is of the hips it comes out of: it is as wide as they are and as deep behind, and has little
  // of the leg's own girth, which it comes to on the way down to the middle of the thigh (`thigh`). Thin legs are else
  // two sticks under a box, thick ones two domes that stand out of the trunk, and wide hips a shelf right round.
  const auto hipLine = [&](double d) { return hipW - hipX - 0.009 + 0.015 * smoothstep(-0.03, 0.02, d); };
  const double wider = hipW - hipX - (0.172 * 0.94 - 0.09 * pow(0.94, 0.8)), deeper = hz / pow(0.94, 0.6), ball7 = pow(1.13, 0.7);
  // clear of the other leg all the way down, and at the crotch the two stand a little apart, an arch that closes a
  // hand's breadth further down (`arch`: not so near the key over it, in a short leg, that the two make a ledge)
  const double arch = max(0.13 * LEG, 0.125);
  const auto other = [&](double d) { return hipX - 0.004 - 0.007 * (1 - smoothstep(0.095, arch, d)) + min(0.002, max(0.0, d - arch) * 0.05); };
  const auto lk = [&](double d, double xo, double xi, double zf, double zb, double e = 2) {
    // (from the knee down a leg that has no room on the inside stands out by as much on the outside)
    if (d > legU - 0.05) xo += max(0.0, xi - other(d));
    // the head of the thigh stays inside the pelvis, and from the joint down it carries the line of the hip on: a thick
    // one stands out of that line in a curve (out by a straight line and then level, it has a corner round it)
    return k(d, {hipX, hipY - d, 0}, {min(xo, hipLine(d) + 0.035 * (1 - exp(-max(0.0, d - 0.02) / 0.09))), min(xi, other(d)), zf, zb}, e);
  };
  const auto thigh = [&](double d, double xo, double xi, double zf, double zb) {
    // (a thin thigh evenly on the way down, a cone; a thick one most of it by the level of the crotch and the rest by
    // the middle of the thigh, so it is fullest over a hand's breadth: fullest at one height, it has a ridge round it there)
    const double g = 1.13 * pow(P.legs, 0.3 + (P.legs > 1 ? 0.3 * saturate((d - 0.02) / 0.075) + 0.4 * smoothstep(0.095, 0.27, d) : 0.7 * saturate((d - 0.02) / 0.26)));
    // (and it runs down to the knee, not out over it: `swell`)
    const double len = legU - 0.045 - d;
    const auto over = [&](double r, double knee) { return swell(r, knee * l7, len, 0.22); };
    return lk(d, over(xo * g, 0.056) + wider * (1 - saturate((d - 0.02) / 0.24)), xi * g, over(zf * g, 0.058), over(zb * g, 0.056) * lerp(1, deeper, 1 - smoothstep(0.08, 0.3, d)));
  };
  Tube legLTube(
    "legL",
    NY,
    X,
    Z,
    {
      lk(-0.065, 0, 0, 0, 0),
      lk(-0.03, 0.068 * ball7 + 0.5 * wider, 0.07 * ball7, 0.074 * ball7, 0.078 * ball7 * deeper),
      thigh(0.02, 0.08, 0.085, 0.087, 0.091),
      thigh(0.095, 0.0794, 0.082, 0.0844, 0.0871),
      thigh(arch, 0.079, 0.08, 0.083, 0.085),
      thigh(0.27 * LEG, 0.068, 0.066, 0.07, 0.07),
      lk(legU - 0.045, 0.056 * l7, 0.055 * l7, 0.058 * l7, 0.056 * l7),
      lk(legU, 0.052 * l7, 0.052 * l7, 0.056 * l7, 0.052 * l7),
      lk(legU + 0.1 * LEG, swell(0.056 * l7, 0.052 * l7, 0.1 * LEG), 0.053 * l7, 0.048 * l7, swell(0.07 * l7, 0.052 * l7, 0.1 * LEG)),
      lk(legU + 0.23 * LEG, 0.045 * l7, 0.043 * l7, 0.041 * l7, 0.052 * l7),
      lk(legLen - 0.05, 0.036 * l7, 0.036 * l7, 0.037 * l7, 0.039 * l7),
      lk(legLen, 0.035 * l7, 0.035 * l7, 0.038 * l7, 0.038 * l7),
      lk(legLen + 0.04, 0, 0, 0, 0),
    },
    {{"start", -0.065}, {"hip", 0}, {"thigh", 0.2 * LEG}, {"knee", legU}, {"calf", legU + 0.1 * LEG}, {"shin", legU + 0.23 * LEG}, {"ankle", legLen}, {"end", legLen + 0.04}},
    chain3(
      LeftUpperLeg,
      LeftLowerLeg,
      LeftFoot,
      [=](double d) { return smoothstep(legU - 0.055, legU + 0.055, d); },
      [=](double d) { return smoothstep(legLen - 0.04, legLen + 0.015, d); }));
  // what is worn on the hips lies on the trunk and the thighs as one form, as what is worn on the chest lies on the bust
  const Opt<Cheeks> cheeks = makeCheeks(ball, hipY, P.hips, pow(P.hips, 0.6));
  SeatKey who{};
  for (size_t i = 0; i < std::size(BODY_PARAMS); i++) who[i] = P.*BODY_PARAMS[i].field;
  who.back() = real;
  static_assert(std::size(BODY_PARAMS) + 1 == std::tuple_size_v<SeatKey>);
  const auto hips = seatRelief(torso, legLTube, cheeks, who);
  // and over the muscle of the back, the arms and the legs, which is as much of the form of what is worn as of the skin
  const auto back = body::trunkRelief(dims, P);
  torso.relief = [=](Vec3& p) {
    back(p);
    if (bustShape) bustShape->lift(p);
    hips(p);
  };
  armL.relief = body::armRelief(dims, P);
  legLTube.relief = body::legRelief(dims, P);

  // ---- foot (left); stations are z ---------------------------------------------
  const auto fk = [&](double z, double x, double yu, double yd, double cy, double e = 2.3) { return k(z * ft, {hipX, cy, z * ft}, {x * ft, x * 0.94 * ft, yu, yd}, e); };
  Tube footL(
    "footL",
    Z,
    X,
    Y,
    {
      fk(-0.072, 0, 0, 0, 0.04, 2),
      fk(-0.05, 0.03, 0.04, 0.045, 0.04, 2.2),
      fk(-0.01, 0.039, 0.056, 0.048, 0.04),
      fk(0.04, 0.043, 0.046, 0.045, 0.037),
      fk(0.1, 0.049, 0.03, 0.04, 0.03, 2.5),
      fk(0.15, 0.047, 0.023, 0.034, 0.025, 2.5),
      fk(0.185, 0.035, 0.017, 0.026, 0.02, 2.3),
      fk(0.2, 0, 0, 0, 0.018, 2),
    },
    {{"heel", -0.072 * ft}, {"ankle", 0}, {"arch", 0.04 * ft}, {"ball", toesZ}, {"toe", 0.2 * ft}},
    [=](double z, Skin& out) -> Skin& { return skinRamp(out, LeftFoot, LeftToes, smoothstep(toesZ - 0.03, toesZ + 0.02, z)); });

  // ---- where what swings hangs (HANG_BONES) --------------------------------------
  {
    const auto at = [](const Tube& tube, double y, double th) { return tube.pos(tube.tOf(y), th); };
    const double F = PI / 2;
    // a chain turns about the sides of the neck, where it goes over the shoulders; what is long, about the middle of the chest as well
    set(Pendant, 0, shoulderY + 0.062, 0.004);
    set(PendantTip, 0, shoulderY - 0.13, at(torso, shoulderY - 0.13, F).z + 0.012);
    const double belt = hipY + 0.055;
    set(BeltFront, 0, belt, at(torso, belt, F).z + 0.012);
    for (const int side : {1, -1}) {
      const double th = side > 0 ? 0.82 : PI - 0.82;
      const Vec3 p = at(torso, belt, th);
      set(of(side, "Belt"), p.x + 0.012 * cos(th), belt, p.z + 0.012 * sin(th));
      const Vec3 ear = pierced(earOn(head, dims, P.earSize, side));
      set(of(side, "Earring"), ear.x, ear.y, ear.z);
      const Vec3 q = at(head, chinY + 0.5 * hh, side > 0 ? -0.35 : PI + 0.35);
      set(of(side, "Tail"), q.x, q.y, q.z);
    }
    const double back = at(head, chinY + 0.6 * hh, -F).z - 0.012 * hs;
    set(Tail, 0, chinY + 0.6 * hh, back);
    set(TailTip, 0, chinY - 0.02, back - 0.035 * hs);
  }
  for (const Bone n : BONES()) if (!placed[n]) throw Refused("missing joint " + boneName(n));

  rig.tubes.armR = armL.mirror("armR");
  rig.tubes.handR = handL.mirror("handR");
  rig.tubes.legR = legLTube.mirror("legR");
  rig.tubes.footR = footL.mirror("footR");
  rig.tubes.torso = std::move(torso);
  rig.tubes.neck = std::move(neck);
  rig.tubes.head = std::move(head);
  rig.tubes.armL = std::move(armL);
  rig.tubes.handL = std::move(handL);
  rig.tubes.legL = std::move(legLTube);
  rig.tubes.footL = std::move(footL);
  rig.bust = bustShape;
  rig.cheeks = cheeks;
  return rig;
}

}  // namespace fx
