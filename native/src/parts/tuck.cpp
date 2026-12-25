#include "tuck.h"

#include "types.h"

namespace fx::parts {

namespace {
/** A hem hangs and swings on bones of its own; what is tucked in goes with the limb. */
int heldBy(int bone) { return bone == LeftHem ? LeftLowerLeg : bone == RightHem ? RightLowerLeg : bone == LeftSkirt ? LeftUpperLeg : bone == RightSkirt ? RightUpperLeg : bone; }
const std::array<int, BONE_COUNT>& RIGHT() {
  static const auto all = [] {
    std::array<int, BONE_COUNT> r{};
    for (int i = 0; i < BONE_COUNT; i++) r[i] = startsWith(boneName(static_cast<Bone>(i)), "Right") ? -1 : startsWith(boneName(static_cast<Bone>(i)), "Left") ? 1 : 0;
    return r;
  }();
  return all;
}

/** How far off a tube's surface a point beside it is; leaves the way out in `n`. */
double outOf(const Tube& tube, const Vec3& p, double s, Vec3& n) {
  const double t = tube.tOf(s);
  const Vec3 d = p.clone().sub(tube.ring(t).c);
  Vec3 q;
  tube.surf(t, atan2(d.dot(tube.v), d.dot(tube.u)), q, n);
  return n.dot(p) - n.dot(q);
}

/**
 * Press what is drawn round a tube down to within `cap` of the body, as far as `share` says at each length along it: what
 * lay further out than another stays so, and what is over `most` out is something else and is left alone. The left limb's
 * tube stands for both.
 */
void press(MeshBuilder& b, const Tube& tube, double cap, double most, const Fn<double(double s)>& share) {
  const Vec3 o = tube.ring(0).c;
  const bool both = abs(o.x) > 0.02;
  const auto& right = RIGHT();
  for (auto& [name, made] : b.sinks) {
    Sink& k = *made;
    for (int i = 0; i < static_cast<int>(k.pos.size()); i += 3) {
      Vec3 p, n;
      p.fromArray(k.pos, i);
      const int j0 = (i / 3) * 4;
      // (which leg it is on goes by what moves it: a wide leg reaches over the middle)
      double on = 0;
      if (both) for (int j = j0; j < j0 + 4; j++) on += right[k.si[j]] * k.sw[j];
      const double sgn = both && either(on, p.x) < 0 ? -1 : 1;
      p.x *= sgn;
      const double s = tube.s0 + p.clone().sub(o).dot(tube.axis), w = s > tube.s0 && s < tube.s1 ? share(s) : 0;
      if (w <= 0) continue;
      const double off = outOf(tube, p, s, n);
      if (off <= 0.35 * cap || off > most) continue;
      // (a curve that never gets to `cap`: a crease drawn on the cloth stays drawn on it)
      const double to = min(off, (cap * off) / (off + 0.35 * cap));
      p.addScaledVector(n, (to - off) * w);
      k.pos[i] = p.x * sgn;
      k.pos[i + 1] = p.y;
      k.pos[i + 2] = p.z;
      if (w > 0.5) for (int j = j0; j < j0 + 4; j++) k.si[j] = heldBy(k.si[j]);
    }
  }
}

/** The span of a body tube that what is worn in a slot hides. */
Opt<Cover> coverOf(Ctx& c, std::string_view slot, std::string_view tube) {
  const Str made = std::exchange(c.variant, Str());
  Opt<Cover> span;
  const PartDef* worn = c.wears(slot);
  if (worn && worn->covers) for (const Cover& v : worn->covers(c)) if (!span && v.tube == tube) span = v;
  c.variant = made;
  return span;
}
}  // namespace

void tuckLegs(Ctx& c, MeshBuilder& b) {
  // (a crease or a seam under what is wound or strapped round the leg lies flat)
  const Tube& leg = c.t.legL;
  const double knee = leg.sOf(leg.m("knee", 0.02));
  if (c.has("legs", "wound")) press(b, leg, 0.0105, 0.03, [=](double s) { return smoothstep(knee, knee + 0.02, s); });
  else if (c.has("legs", "over")) press(b, leg, 0.0105, 0.03, [](double) { return 1.0; });
  const PartDef* boots = c.wears("boots");
  if (!boots || !boots->covers) return;
  const auto shaft = coverOf(c, "boots", "legL");
  if (!shaft) return;
  const double top = leg.sOf(shaft->from);
  const Vec3 o = leg.ring(0).c;
  Doubles out;
  for (const auto& [name, k] : b.sinks) for (int i = 0; i < static_cast<int>(k->pos.size()); i += 3) {
    Vec3 p, n;
    p.fromArray(k->pos, i);
    if (p.x < 0.01) continue;
    const double s = leg.s0 + p.clone().sub(o).dot(leg.axis);
    if (s > top - 0.02 && s < leg.s1) out.push_back(outOf(leg, p, s, n));
  }
  if (out.empty()) return;
  // (nobody pulls a trouser leg down over a boot to the knee, however wide it is)
  if (!(top < leg.sOf(leg.m("knee", 0.16)))) {
    std::stable_sort(out.begin(), out.end());
    if (out[toInt(floor(out.size() * 0.8))] > 0.026) return;
  }
  press(b, leg, 0.0075, 0.2, [=](double s) { return smoothstep(top - 0.018, top + 0.006, s); });
}

void tuckWaist(Ctx& c, MeshBuilder& b) {
  // (a top with a skirt says only what of it is close to the body)
  const Tube& t = c.t.torso;
  const Opt<Cover> over = c.has("top", "skirted") ? Opt<Cover>(Cover{"torso", 0}) : coverOf(c, "top", "torso");
  // (a bib and its braces go on over the top, unless that has a skirt or is plate: `bib`)
  if (!over || (c.has("bottom", "bib") && !c.has("top", "skirted") && !c.has("top", "armor"))) return;
  const double y = t.sOf(over->from) + (over->from != 0 ? 0.012 : -0.02);
  // (the shirt under a jacket or a waistcoat lies closer than one worn alone)
  press(b, t, c.has("top", "open") ? 0.0062 : 0.009, 0.045, [=](double s) { return smoothstep(y, y + 0.012, s); });
}

void tuckCollar(Ctx& c, MeshBuilder& b) {
  if (!c.wound()) return;
  const Tube& t = c.t.torso;
  const double y = t.sOf(t.m("neckBase", -0.05));
  press(b, t, 0.009, 0.05, [=](double s) { return smoothstep(y, y + 0.02, s); });
}

}  // namespace fx::parts
