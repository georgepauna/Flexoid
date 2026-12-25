#include "antiquity.h"
#include "../config.h"
#include "../core/prims.h"
#include "boots.h"
#include "capes.h"
#include "gear.h"
#include "hats.h"
#include "modern.h"
#include "tops.h"
#include "types.h"
#include "util.h"

/**
 * More of the ancient world: the helmet of the arena, a traveller's broad hat, the soft cap and the pointed shoes of the
 * empire in the east, a felt coat for the saddle, and what was worn across the ocean before anybody came to look: a cloth
 * round the hips, a cape knotted at the shoulder, a coat of cotton that turns an arrow.
 */
namespace fx::parts {

using gear::on;
using hats::gapOf;
using tops::Fit;

namespace {

constexpr Vec3 X{1, 0, 0}, Y{0, 1, 0}, Z{0, 0, 1};

/** `[one, ...more, ...]`. */
List<Cover> all(const Cover& one, const List<Cover>& more, const List<Cover>& rest = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  l.insert(l.end(), rest.begin(), rest.end());
  return l;
}

/** The gap of what lies on a garment of this fit, `more` over it: for a piece of its own, and for a line along it. */
Off along(const Fit& fit, double more = 0) { return [=](double, double th, double tt) { return fit(th, tt) + more; }; }
Over over(const Fit& fit, double more = 0) { return [=](double th, double tt) { return fit(th, tt) + more; }; }

/** A bump of height 1 at an angle, `width` wide. */
double bump(double a, double at, double width) { return exp(-pow((a - at) / width, 2)); }

/** One step of the frets woven into a border, across and up. */
constexpr V2 FRET[] = {{-1, 0}, {-0.4, 0}, {-0.4, 0.35}, {0.1, 0.35}, {0.1, 0.7}, {0.6, 0.7}, {0.6, 1}};

void bringHats() {
  registerPart({
    .id = "gladiatorhelm",
    .slot = "hat",
    .filed = filed("ancient mediterranean | fantasy wasteland"),
    .label = "Helmet of the arena",
    .about = "A heavy helmet of bronze shut over the whole face, two round windows of pierced metal to see through, a broad brim all round that turns a blow aside and a tall crest with a fringe of feathers along it: made to be known from the top row, and to breathe in badly.",
    .walks = {"guard", "performer", "rogue"},
    .tags = {"closed"},
    .channels = {{"main", {.label = "Bronze", .color = "#b08a45", .kind = "metal"}}, {"trim", {.label = "Tinned rims", .color = "#c8c6bb", .kind = "metal"}}, {"crest", {.label = "Feathers", .color = "#a5282a", .kind = "fur"}}, {"ink", {.label = "Holes", .color = INK.color, .kind = INK.kind}}},
    .hat = HatDef{.line = 0.7, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      c.whole();
      const Tube& head = c.t.head;
      const double hs = c.d.hs, H = head.length;
      const Skin& hd = c.rigid(Head);
      const double line = lineOf(c), g = gapOf(c, line - 0.03) + 0.008 * hs, eyes = head.m("eyes");
      // the face stands off as one curve, over the nose
      const Ease off = [=, nose = noseClear(c)](double th, double t) { return max(g, g + 0.018 * hs * pow(near(th, FRONT, 1.25), 1.2), nose(th, t) + 0.004 * hs); };
      const Line rim = [](double th) { return 0.05 * near(th, FRONT, 0.7) * (1 - near(th, FRONT, 0.25)); };
      dome(c, "main", rim, along(off), {}, 48, 26);
      piping(c, "trim", "head", [&](double f) { return V2{rim(f * TAU) + 0.004, f * TAU}; }, over(off, 0.0006), 0.0042 * hs, 48, 5);
      // the two halves of the visor meet down the nose; a band across the brow with rivets
      piping(c, "trim", "head", [&](double f) { return V2{lerp(rim(FRONT) + 0.012, line - 0.02, f), FRONT}; }, over(off, 0.0004), 0.0032 * hs, 14, 5);
      hoop(c, "trim", line - 0.028, line + 0.012, over(off, 0.0006), 0.0022 * hs, 44);
      // the windows: a raised ring with a grid of holes in it
      Vec3 n;
      const auto window = [&](double a, double r, double s, double lift) {
        const double th = FRONT + s * 0.42 + (r * cos(a)) / (0.1 * hs), t = eyes + (r * sin(a)) / H;
        Vec3 p;
        head.surf(t, th, p, n);
        return p.addScaledVector(n, off(th, t) + lift);
      };
      struct Ring { double r; int n; };
      for (const double s : {1, -1}) {
        List<Vec3> round;
        for (const double a : spread(0, TAU * (19 / 20.0), 20)) round.push_back(window(a, 0.0225 * hs, s, 0.001 * hs));
        sweep(c.m("trim"), round, 0.0036 * hs, hd, {.closed = true, .cols = 6});
        for (const Ring& ring : {Ring{0, 1}, Ring{0.0078, 6}, Ring{0.0152, 11}})
          for (int i = 0; i < ring.n; i++) {
            const Vec3 p = window((i / double(ring.n)) * TAU + ring.r * 40, ring.r * hs, s, 0.0008 * hs);
            ball(c.m("ink"), facing(p, n, {0.0027 * hs, 0.0027 * hs, 0.0012 * hs}), hd, {.rows = 3, .cols = 6});
          }
        // breaths in the cheek
        for (int i = 0; i < 3; i++) hats::rivets(c, "ink", 1, [&] { return V2{0.17 + 0.05 * i, FRONT + s * (0.26 + 0.07 * i)}; }, off(FRONT + s * 0.3, 0.2) + 0.0006, 0.0028 * hs);
      }
      // the brim: high over the brow, down behind
      const Mat4 m = bandFrame(c, line + 0.004, off(0, line), {.tilt = 5});
      const double bent = c.torn() ? 0.07 : 0;
      const auto sway = [=](double a) { return 0.03 * max(0, sin(a)) - 0.035 * max(0, -sin(a)) + bent * bump(a, 0.7, 0.4); };
      brim(c, m, {.r1 = 1.44, .y = [](double r) { return 0.006 - 0.02 * pow(max(0, r - 1) / 0.44, 1.3); }, .thick = 0.006, .warp = [=](Vec3& p, double a) {
        const double k = max(0, hypot(p.x, p.z) - 1) / 0.44;
        p.z *= 1 + 0.04 * k;
        p.y += k * sway(a);
      }, .sweat = "", .cols = 44});
      lathe(c.m("trim"), {{1.42, -0.02}, {1.462, -0.021}, {1.468, -0.014}, {1.462, -0.008}, {1.42, -0.008}}, m, hd, {.cols = 44, .warp = [&](Vec3& p, double a) {
        p.z *= 1.04;
        p.y += sway(a);
      }});
      // the crest: a fin of bronze that rises to the front and hooks over, the feathers standing along its edge
      const int many = 18;
      const List<Vec3> foot = overTop(c, line + 0.075, line + 0.03, g + 0.002, many);
      const Vec3 c0 = head.pos(line, FRONT).setZ(0);
      const auto high = [&](double f) { return hs * (0.03 + 0.05 * pow(sin(PI * lerp(0.2, 0.98, f)), 0.9) * (1.15 - 0.5 * f)); };
      List<Vec3> out, fin, edge;
      for (size_t i = 0; i < foot.size(); i++) {
        const double h = high(i / double(many));
        out.push_back(foot[i].clone().sub(c0).setX(0).normalize());
        fin.push_back(foot[i].clone().addScaledVector(out[i], h / 2));
        edge.push_back(foot[i].clone().addScaledVector(out[i], h));
      }
      sweep(c.m("main"), fin, [&](double f) { return Girth(0.0055 * hs, high(f) / 2); }, hd, {.cols = 8, .caps = true, .up = X});
      sweep(c.m("trim"), edge, 0.0048 * hs, hd, {.cols = 6, .caps = true});
      for (int i = 0; i <= many; i++)
        for (const double q : i < many ? Doubles{0, 0.5} : Doubles{0}) {
          if (c.ragged() && c.rand(i * 2 + q * 2) < (c.torn() ? 0.55 : 0.2)) continue;
          const double f = (i + q) / many, l = hs * (0.036 + 0.008 * sin(i * 2.4));
          const int next = min(many, i + 1);
          const Vec3 u = out[i].clone().lerp(out[next], q).normalize();
          const Vec3 b = foot[i].clone().lerp(foot[next], q).addScaledVector(u, high(f));
          sweep(c.m("crest"), {b, b.clone().addScaledVector(u, l * 0.55), b.clone().addScaledVector(u, l).add(Vec3(0, 0, -0.006 * hs))}, [&](double k) { return Girth(0.0062 * hs * (1 - 0.75 * k), 0.0075 * hs * pow(max(0.05, sin(PI * lerp(0.25, 0.95, k))), 0.6)); }, hd, {.cols = 6, .caps = true, .up = X});
        }
    },
  });

  registerPart({
    .id = "petasos",
    .slot = "hat",
    .filed = filed("ancient mediterranean"),
    .label = "Traveller's broad hat",
    .about = "A hat of pale felt with a low round crown and a wide flat brim that has given way a little to the weather, a cord from it under the chin, by which it hangs down the back in a town: a messenger, a horseman, a god who does not want to be known.",
    .walks = {"traveller", "labourer", "learned", "townsfolk", "performer", "rogue"},
    .channels = {{"main", {.label = "Felt", .color = "#cbb78f", .kind = "felt"}}, {"band", {.label = "Band & binding", .color = "#7a3b28", .kind = "cloth"}}, {"cord", {.label = "Cord", .color = "#4a3524", .kind = "leather"}}},
    .hat = HatDef{.line = 0.74, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double line = lineOf(c), g = gapOf(c, line);
      const Mat4 m = bandFrame(c, line, g, {.tilt = -5});
      // (a ragged brim hangs at one place, a torn one at two)
      const double worn = c.ragged() ? 0.05 : 0, torn = c.torn() ? 0.07 : 0;
      brim(c, m, {.r1 = 1.82, .y = [](double r) { return 0.004 + 0.016 * pow(max(0, r - 1) / 0.8, 2); }, .n = 8, .warp = [=](Vec3& p, double a) {
        const double k = min(1, max(0, hypot(p.x, p.z) - 1) / 0.8);
        p.y += k * k * (0.018 * sin(a * 2 + 0.6) + 0.012 * noise1(a * 2.1 + 3) - worn * bump(a, 2.2, 0.5) - torn * bump(a, 5.2, 0.4));
      }, .edge = "band", .cols = 48});
      lathe(c.m("main"), {{1.02, 0.004}, {1.025, 0.03}, {0.97, 0.07}, {0.82, 0.1}, {0.56, 0.121}, {0.26, 0.129}, {0.1, 0.131}, {0.075, 0.142}, {0.04, 0.149}, {0, 0.15}}, m, hd, {.cols = 36});
      lathe(c.m("band"), {{1.02, 0.005}, {1.04, 0.007}, {1.04, 0.019}, {1.02, 0.021}}, m, hd, {.cols = 36});
      for (const double s : {1, -1}) piping(c, "cord", "head", [&](double f) { return V2{lerp(line - 0.02, 0.02, pow(f, 0.9)), FRONT + s * lerp(82, 3, pow(f, 1.6)) * DEG}; }, [=](double, double t) { return lerp(0.0035, g, smoothstep(0.1, 0.55, t)); }, 0.0022 * hs, 14, 5);
      if (c.torn()) return;
      Vec3 p, n;
      c.t.head.surf(0.02, FRONT, p, n);
      ball(c.m("cord"), facing(p.clone().addScaledVector(n, 0.0045), n, {0.0068 * hs, 0.0062 * hs, 0.005 * hs}), hd, {.rows = 4, .cols = 7});
    },
  });

  registerPart({
    .id = "softcap",
    .slot = "hat",
    .filed = filed("ancient mideast | ancient steppe"),
    .label = "Soft tall cap",
    .about = "A tall cap of soft felt whose top falls over to one side, long flaps down over the ears that can be drawn across the mouth against the dust, a woven band round the brow: a rider of the empire in the east, a groom, an archer, a satrap out of his robes.",
    .walks = {"guard", "traveller", "gentry", "labourer", "townsfolk", "learned"},
    .channels = {{"main", {.label = "Felt", .color = "#c9a24a", .kind = "felt"}}, {"trim", {.label = "Woven band", .color = "#7a2f38", .kind = "braid"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.72, .hair = "tuck", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double line = lineOf(c), g = gapOf(c, line - 0.03) + 0.004;
      const Mat4 m = bandFrame(c, line - 0.005, g, {.tilt = -8});
      // the crown goes up and falls over to the front and the right, in two folds
      const double top = 0.248;
      lathe(c.m("main"), {{1.0, -0.012}, {1.03, 0.03}, {1.0, 0.075}, {0.9, 0.12}, {0.74, 0.16}, {0.58, 0.19}, {0.44, 0.214}, {0.3, 0.232}, {0.15, 0.244}, {0, top}}, m, hd, {.cols = 34, .warp = [&](Vec3& p, double a) {
        const double k = smoothstep(0.09, top, p.y), sag = k * k;
        p.x -= 0.5 * sag;
        p.z += 0.34 * sag;
        p.y -= 0.1 * sag * sag;
        p.y += 0.012 * sin(a * 2 + 1) * smoothstep(0.02, 0.1, p.y) * (1 - k);
        const double r = 1 + 0.045 * sin(a * 5 + p.y * 30) * smoothstep(0.03, 0.12, p.y);
        p.x *= r;
        p.z *= r;
      }});
      // the flaps: long over the ears, short behind
      const Line low = [line, torn = c.torn()](double th) {
        const double s = max(near(th, FRONT - 1.25, 0.6), near(th, FRONT + 1.25, 0.6));
        return line - 0.02 - (torn && cos(th) > 0 ? 0.3 : 0.66) * pow(s, 0.45) - 0.2 * near(th, BACK, 1.3);
      };
      const double open = 0.62;
      c.loft("main", "head", {.from = [=](double th) { return max(0.02, low(th)); }, .to = line + 0.01, .rows = 14, .cols = 52, .theta = V2{FRONT + open, FRONT + TAU - open}, .offset = [=](double k, double th) { return g + 0.0015 + 0.003 * hs * noise1(th * 3 + k * 2) + 0.008 * hs * (1 - k); }, .lipStart = 0.005, .tear = false});
      hoop(c, "trim", line - 0.028, line + 0.028, g + 0.0035, 0.002, 44);
      strokes(c, "ink", "head", g + 0.0035, {{line - 0.05, line - 0.3, FRONT + 1.1, FRONT + 1.2}, {line - 0.05, line - 0.28, FRONT - 1.2, FRONT - 1.12}}, {.width = 0.0018});
    },
  });
}

const BootSpec& PERSIAN() {
  static const BootSpec spec{.off = 0.0055, .top = 0.062, .shaftOff = [](double k) { return LAYER.boot + 0.0035 + 0.003 * (1 - k); }, .throat = 0.02, .sole = 0.0055, .margin = 0.002, .crisp = 0.32, .toe = Toe::Point};
  return spec;
}

void bringShoes() {
  registerPart({
    .id = "pointedshoes",
    .slot = "boots",
    .filed = filed("ancient mideast"),
    .label = "Pointed ankle shoes",
    .about = "Close shoes of dyed leather to just over the ankle, drawn out to a point at the toe and shut with three straps that end in little knobs, no heel: what the guard on the palace stair wears, and the tribute bearers on either side.",
    .walks = {"gentry", "guard", "townsfolk", "traveller", "learned", "performer", "rogue"},
    .channels = {{"main", {.label = "Leather", .color = "#b5702f", .kind = "leather"}}, {"sole", {.label = "Sole", .color = "#4d3420", .kind = "leather"}}, {"strap", {.label = "Straps", .color = "#6a2f2a", .kind = "leather"}}, {"metal", {.label = "Knobs", .color = "#c9a44a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, auto) {
        const Shoe sh = shoe(c, side, sgn, PERSIAN());
        upper(sh, "main", 30);
        sole(sh, "sole");
        welt(sh, "sole", 0.0018);
        shaft(sh, "main");
        collar(sh, "strap", 0.0028, 0.0004, 20);
        // the straps, across the instep to the outside
        const double straps[] = {0.045, 0.072, 0.1};
        for (int i = 0; i < 3; i++) {
          if (c.torn() && i == 1 && sgn > 0) continue;
          const double z = straps[i], end = 90 + sgn * -58;
          for (const double w : {-0.0035, 0.0035}) seam(sh, "strap", [&](double f) { return V2{sh.fz(z + w), lerp(90 + sgn * 66, end, f) * DEG}; }, 0.0012, 0.0036, 12);
          if (c.ragged() && i == 2) continue;
          Vec3 n;
          const Vec3 at = onUpper(sh, sh.fz(z), end * DEG, 0.0042, &n);
          ball(c.m("metal"), facing(at, n, {0.0058, 0.0058, 0.0044}), c.rigid(sh.footBone), {.rows = 4, .cols = 8});
        }
        seam(sh, "ink", [&](double f) { return V2{sh.fz(lerp(0.12, 0.19, f)), 90 * DEG}; }, 0.0004, 0.001, 8);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, PERSIAN()); },
  });
}

void bringCoats() {
  registerPart({
    .id = "feltcoat",
    .slot = "top",
    .filed = filed("ancient steppe | prehistoric steppe"),
    .label = "Felt riding coat",
    .about = "A coat of thick felt to the knee, shut down the middle with toggles of bone, its sleeves long and close, curling beasts and commas of another colour cut out and sewn over the breast and round the hem: warm to forty below, and the horse has one that matches.",
    .walks = {"guard", "traveller", "gentry", "labourer", "rogue", "townsfolk"},
    .tags = {"outer", "skirted", "longsleeve", "thicksleeves"},
    .channels = {{"main", {.label = "Felt", .color = "#7f3a2f", .kind = "felt"}}, {"trim", {.label = "Sewn-on felt", .color = "#d9b36a", .kind = "felt"}}, {"edge", {.label = "Edges", .color = "#33454f", .kind = "felt"}}, {"bone", {.label = "Toggles", .color = "#e6dcc2", .kind = "plastic"}}, {"belt", {.label = "Belt", .color = "#3f2b1d", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer, waist = t.m("waist", -0.03);
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = neckline(c, 0.006);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, along(fit), {}, 30);
      // a low collar, and the front bound from it to the hem
      c.loft("edge", t, {.from = [=](double th) { return neck(th) - 0.01 / L; }, .to = t.m("neckBase", 0.02), .cols = 40, .steps = 5, .theta = V2{FRONT + 0.08, FRONT + TAU - 0.08}, .offset = [=](double k) { return lerp(O, 0.0105, k) + 0.003 * sin(PI * k); }, .lipEnd = 0.005, .tear = false});
      ridge(c, "edge", t, waist, neck(FRONT) - 0.002 / L, FRONT, 0.075, along(fit, 0.0006), 0.0022, 30);
      // a comma: a round head and a tail that curls away from it, flat on the cloth
      const auto comma = [&](double th0, double t0, double r, double turn, double flip) {
        const auto at = [&](double x, double y) {
          const double th = th0 + (flip * (x * cos(turn) - y * sin(turn))) / 0.13, tt = t0 + (x * sin(turn) + y * cos(turn)) / L;
          return on(t, tt, th, fit(th, tt) + 0.0014);
        };
        List<Pt> tail;
        List<Vec3> path;
        for (const double f : spread(0, 1, 13)) {
          const double a = 0.3 + 4.4 * f, q = r * (0.42 + 1.25 * f);
          tail.push_back(at(q * cos(a), q * sin(a)));
          path.push_back(tail.back().p);
        }
        const Vec3 across = Vec3().crossVectors(path[1].clone().sub(path[0]), tail[0].n).normalize();
        sweep(c.m("trim"), path, [&](double f) { return Girth(r * 0.44 * pow(1 - f, 0.55) + 0.0012, 0.002); }, [&](const Vec3&, double f) { return skinAt(t, t.tOf(path[min(12, toInt(round(f * 12)))].y)); }, {.cols = 6, .caps = true, .up = across});
        const Pt h = at(r * 0.42, r * 0.05);
        ball(c.m("trim"), facing(h.p, h.n, {r * 0.62, r * 0.62, 0.0026}), skinAt(t, t.tOf(h.p.y)), {.rows = 4, .cols = 11});
      };
      for (const double s : {1, -1}) {
        if (c.torn() && s > 0) continue;
        comma(FRONT + s * 0.52, t.m("chest", 0.0), 0.027, 0.2, s);
        comma(FRONT + s * 0.5, t.m("waist", 0.075), 0.022, 2.6, s);
        comma(BACK + s * 0.42, t.m("chest", -0.01), 0.03, 0.6, s);
      }
      // the toggles, each in its two loops
      for (int i = 0; i < 4; i++) {
        if (c.ragged() && i == 2) continue;
        const double tt = lerp(waist + 0.05 / L, neck(FRONT) - 0.024 / L, i / 3.0);
        const Pt q = on(t, tt, FRONT, fit(FRONT, tt) + 0.0062);
        List<Vec3> toggle;
        for (const double f : {-1.0, -0.4, 0.4, 1.0}) toggle.push_back(q.p.clone().addScaledVector(X, f * 0.017).addScaledVector(q.n, -0.002 * f * f));
        sweep(c.m("bone"), toggle, [](double f) { return Girth(0.0052 - 0.0024 * abs(2 * f - 1)); }, skinAt(t, tt), {.cols = 7, .caps = true});
        for (const double e : {1, -1}) piping(c, "edge", t, [&](double f) { return V2{tt + (0.0045 * sin(PI * f)) / L, FRONT + e * lerp(0.02, 0.24, f)}; }, over(fit, 0.0022), 0.0022, 5, 4);
      }
      const double end = arm.m("wrist", 0.004);
      const Fit sl = fitted(c, O - 0.002, {.tight = 0.003, .slack = 0.006, .folds = 0.004});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, auto) {
        const Tube& tube = c.tube("arm", side);
        if (!c.ragged()) band(c, "edge", tube, end - 0.03 / AL, end + 0.001 / AL, sl(0, end) + 0.0002, 0.0026);
        const double b = arm.m("bicep", 0.0);
        for (const double k : {-0.5, 0.5}) piping(c, "trim", tube, [&](double f) { return V2{b + (k * 0.018 + 0.006 * sin(f * TAU * 6)) / AL, f * TAU}; }, over(sl, 0.001), 0.0034, 40, 5);
      });
      bustLines(c, "ink", fit, {.gap = 0.1, .under = false});
      torsoStrokes(c, "ink", over(fit, 0.0004), {{t.m("waist", 0.07), t.m("waist", 0.03), 1.3, 0.85}, {t.m("waist", 0.06), t.m("waist", 0.025), 0.9, 0.5}}, {}, BACK);
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.24 : 0.36), .offset = O, .flare = 0.1, .pleats = 5, .pleatDepth = 0.007, .theta = V2{FRONT + 0.03, FRONT + TAU - 0.03}, .cols = 56, .bloom = 0.006, .clear = 0.026});
      skirt(c, "main", shape);
      skirt(c, "edge", shape.with({.range = V2{0.9, 0.99}, .extra = 0.0022, .lip = 0.002}));
      for (const double s : {1, -1}) skirt(c, "edge", shape.with({.theta = s > 0 ? V2{FRONT + 0.03, FRONT + 0.11} : V2{FRONT + TAU - 0.11, FRONT + TAU - 0.03}, .cols = 2, .range = V2{0, 0.99}, .extra = 0.0022, .lip = 0}));
      // a running wave over the border
      const auto wave = [&c](const Sewn& at) {
        List<Stitch> pts;
        for (const double a : spread(FRONT + 0.16, FRONT + TAU - 0.16, 96)) pts.push_back(at(a, 0.8 + 0.035 * sin(a * 16), 0.003));
        for (int i = 0; i < 95; i++) {
          // (worn off six stitches at a time)
          if (c.ragged() && c.rand(i / 6) < (c.torn() ? 0.4 : 0.15)) continue;
          sweep(c.m("trim"), {pts[i].p, pts[i + 1].p}, 0.0038, pts[i].s, {.cols = 5});
        }
      };
      skirt(c, "trim", shape.with({.sewn = wave, .unseen = true}));
      c.loft("belt", t, {.from = waist - 0.018 / L, .to = waist + 0.018 / L, .cols = 48, .steps = 5, .offset = [=](double k, double th) { return fit(th, waist) + 0.002 + 0.004 * pow(max(0, sin(PI * k)), 0.4); }, .tear = false});
      const Pt q = on(t, waist, FRONT, fit(FRONT, waist) + 0.0072);
      ball(c.m("bone"), facing(q.p, q.n, {0.021, 0.0165, 0.0048}), skinAt(t, waist), {.rows = 5, .cols = 12});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.04)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "cottonarmour",
    .slot = "top",
    .filed = filed("ancient-renaissance americas"),
    .label = "Quilted cotton armour",
    .about = "A sleeveless coat of cotton two fingers thick, soaked in brine and stitched through in squares until it stands by itself, tied on the shoulders with tapes, a painted border at the neck and the hem: an arrow stops in it, and the strangers in steel soon asked for some.",
    .walks = {"guard", "rogue", "traveller", "performer"},
    .tags = {"outer", "padded", "skirted", "sleeveless"},
    .channels = {{"main", {.label = "Quilted cotton", .color = "#e6dcc4"}}, {"trim", {.label = "Painted border", .color = "#a5402c"}}, {"second", {.label = "Second colour", .color = "#2f6b6a"}}, {"tie", {.label = "Tapes", .color = "#8a6a40", .kind = "straw"}}, {"ink", {.label = "Stitching", .color = INK.color, .kind = INK.kind}}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.outer + 0.003, waist = t.m("waist", -0.02), row = 0.046 / L;
      const StrapLine line = strapLine(c, 0.12, 0.05, 0.02, 1, 0.07);
      const int squares = 24;
      // a pillow in every square
      const Fit fit = [=](double th, double tt) { return O + 0.0042 * sqrt(abs(sin((squares / 2.0) * th) * sin((PI * (tt - waist)) / row))); };
      underBriefs(c, "main");
      bodice(c, "main", waist, line, along(fit), {}, 44, 96);
      rims(c, "trim", *line.cut, [=] { return O + 0.002; }, 0.0052);
      piping(c, "trim", t, [&](double f) { return V2{line.cut->neck(f * TAU), f * TAU}; }, O + 0.002, 0.0056, 48, 6);
      // the stitches run on over the breast; a bar of paint under the throat
      const double top = t.m("chest", 0.03);
      const int rows = toInt(floor((top - waist) / row));
      List<Stroke> stitches;
      for (int i = 0; i <= rows; i++) stitches.push_back({waist + i * row, waist + i * row, 0, TAU});
      for (int i = 0; i < squares; i++) stitches.push_back({waist, top, (i / double(squares)) * TAU, (i / double(squares)) * TAU});
      strokes(c, "ink", t, [=] { return O + 0.0004; }, stitches, {.width = 0.0017, .taper = false, .n = 30});
      struct Bar { double y; const char* ch; };
      for (const Bar& bar : {Bar{0.052, "trim"}, Bar{0.036, "second"}})
        for (const double mid : {FRONT, BACK}) ridge(c, bar.ch, t, t.m("chest", bar.y - 0.013), t.m("chest", bar.y - 0.002), mid, 0.62, along(fit, 0.0012), 0.001, 3);
      // the tapes on the shoulders
      for (const double s : {1, -1}) {
        if (c.torn() && s < 0) continue;
        const double th = s > 0 ? 0.5 : PI - 0.5, tt = line.cut->neck(th) - 0.03 / L;
        const Pt q = on(t, tt, th, O + 0.012);
        const Skin sk = skinAt(t, tt);
        ball(c.m("tie"), facing(q.p, q.n, {0.0105, 0.0095, 0.0068}), sk, {.rows = 4, .cols = 8});
        for (const double e : {1, -1}) sweep(c.m("tie"), {q.p, q.p.clone().addScaledVector(Z, e * 0.018).addScaledVector(q.n, 0.003), q.p.clone().addScaledVector(Z, e * 0.03).addScaledVector(q.n, -0.005).add(Vec3(0, -0.014, 0))}, Girth(0.0052, 0.0016), sk, {.cols = 5, .caps = true, .up = Y});
      }
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.08 : 0.17), .offset = O, .flare = 0.05, .pleats = 24, .pleatDepth = 0.0038, .rows = 12, .cols = 96, .stiff = 0.12, .bloom = 0.002, .clear = 0.026});
      skirt(c, "main", shape);
      Doubles down;
      for (const double a : spread(0, TAU * (23 / 24.0), 24))
        if (near(a, FRONT, 0.12) == 0) down.push_back(a);
      skirtLines(c, "ink", shape, down, {0.04, 0.78}, 0.0055);
      for (const double v : {0.2, 0.4, 0.6}) skirt(c, "ink", shape.with({.range = V2{v - 0.006, v + 0.006}, .extra = 0.0008, .lip = 0}));
      skirt(c, "trim", shape.with({.range = V2{0.8, 0.9}, .extra = 0.0018, .lip = 0}));
      skirt(c, "second", shape.with({.range = V2{0.9, 0.99}, .extra = 0.0018, .lip = 0.002}));
      bustLines(c, "ink", [=] { return O + 0.004; }, {.under = false});
      piping(c, "tie", t, [&](double f) { return V2{waist, f * TAU}; }, over(fit, 0.002), 0.0052, 48, 6);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.02), c.t.torso.m("chest", 0.0)), underBriefsCovers(c)); },
  });
}

void bringCape() {
  registerPart({
    .id = "knottedcape",
    .slot = "cape",
    .filed = filed("ancient-renaissance americas"),
    .label = "Cape knotted at the shoulder",
    .about = "A square of cotton knotted by two of its corners on the right shoulder so that it hangs round the left arm and leaves the right one free, a border of stepped frets woven into its edge: how long it is, and of what, is laid down by law.",
    .walks = {"gentry", "guard", "learned", "townsfolk", "traveller", "performer", "labourer"},
    .channels = {{"main", {.label = "Cotton", .color = "#e9e2cf"}}, {"lining", {.label = "Inside", .color = "#cfc4a8"}}, {"trim", {.label = "Border", .color = "#a5402c"}}, {"fret", {.label = "Frets", .color = "#f0c45a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const auto& d = c.d;
      const double L = t.length, TIE = PI - 0.95, hemY = d.ankleY + d.legL * (c.torn() ? 0.62 : 0.52);
      Fn<double(double a)> frayed;
      if (c.ragged()) frayed = [torn = c.torn()](double a) { return 1 - 0.05 * abs(sin(a * 7)) - (torn ? 0.12 * smoothstep(0.2, 0.7, a) : 0); };
      const Cloak k = cloak(c, "main", "lining", {.hemY = hemY, .hemW = 0.25, .folds = 3, .foldDepth = 0.024, .lean = 0.02, .hemFn = frayed, .cols = 30, .ink = "ink"});
      // the cloth over the breast, from under the knot round the left arm to the back
      const double lo = t.m("waist", -0.075);
      const Line front = [=, edge = k.edge](double th) { return lerp(lo, edge(th), smoothstep(FRONT - 0.5, TIE - 0.1, th)); };
      const auto lift = [](double kk, double th) { return (th < -0.4 ? -0.004 : 0.004 * pow(sin(th * 3.2 + 0.4), 2) * (1 - kk) + 0.001) + 0.009 * (1 - kk) * (1 - kk); };
      c.loft("main", "torso", {.from = front, .to = [=, edge = k.edge](double th) { return edge(th) + 0.004 / L; }, .rows = 14, .cols = 30, .theta = V2{-1.25, TIE - 0.08}, .lipStart = 0.006, .warp = [=, yoke = k.yoke](Vec3& p, double kk, double th, double tt) { p = yoke(tt, th, lift(kk, th)); }, .tear = false});
      c.loft("trim", "torso", {.from = front, .to = [=](double th) { return front(th) + 0.034 / L; }, .rows = 3, .cols = 30, .theta = V2{-1.25, TIE - 0.08}, .warp = [=, yoke = k.yoke](Vec3& p, double, double th, double tt) { p = yoke(tt, th, lift(0, th) + 0.0016); }, .tear = false});
      const SkirtOpts shape{.top = t.sOf(lo) + 0.012, .hem = hemY - 0.02 + (c.ragged() ? 0.05 : 0), .offset = k.gap + 0.011, .flare = 0.16, .pleats = 3, .pleatDepth = 0.02, .theta = V2{-1.25, FRONT - 0.5}, .hemFn = [](double th) { return -0.05 * smoothstep(0.2, FRONT - 0.5, th); }, .cols = 26, .clear = 0.034};
      skirt(c, "main", shape);
      // the border, stepped frets in it, all along the lower edge and up the open side
      skirt(c, "trim", shape.with({.range = V2{0.8, 0.985}, .extra = 0.002, .lip = 0}));
      const auto frets = [&c](const Sewn& at) {
        for (int i = 0; i < 7; i++) {
          if (c.ragged() && c.rand(i) < 0.3) continue;
          const double a0 = lerp(-1.15, FRONT - 0.62, i / 6.6), w = 0.06;
          List<Stitch> q;
          for (const V2& f : FRET) q.push_back(at(a0 + f[0] * w, lerp(0.96, 0.825, f[1]), 0.0042));
          for (size_t j = 0; j + 1 < q.size(); j++) sweep(c.m("fret"), {q[j].p, q[j + 1].p}, 0.0042, q[j].s, {.cols = 5, .caps = true});
        }
      };
      skirt(c, "fret", shape.with({.sewn = frets, .unseen = true}));
      const Fn<Skin(double y)> skinOf = capeSkin(c);
      const auto by = [&](const Vec3& p) { return skinOf(p.y); };
      const Vec3 away(0, 0, -1);
      sheet(c.m("trim"), 5, 30, [&](double u, double v, Vec3& q) { q = k.point(u * 2 - 1, lerp(0.86, 0.99, v), -0.0022); }, by, away);
      sheet(c.m("trim"), c.n(26), 3, [&](double u, double v, Vec3& q) { q = k.point(lerp(-1, -0.86, u), lerp(0.004, 0.99, v), -0.0024); }, by, away);
      for (int i = 0; i < 9; i++) {
        if (c.ragged() && c.rand(i + 20) < 0.3) continue;
        const double a0 = lerp(0.93, -0.72, i / 8.0), S = 0.034;
        List<Vec3> q;
        for (const V2& f : FRET) q.push_back(k.point(a0 + f[0] * S, lerp(0.968, 0.882, f[1]), -0.0062));
        for (size_t j = 0; j + 1 < q.size(); j++) sweep(c.m("fret"), List<Vec3>{q[j], q[j + 1]}, 0.0042, skinOf(q[j].y), {.cols = 5, .caps = true});
      }
      // the knot on the right shoulder, its two corners standing out of it
      const Vec3 at = k.yoke(k.edge(TIE) + 0.014 / L, TIE - 0.1, 0.016);
      Vec3 under, n;
      t.surf(k.edge(TIE), TIE - 0.1, under, n);
      const Skin& chest = c.rigid(Chest);
      ball(c.m("main"), facing(at, n, {0.023, 0.021, 0.0165}), chest, {.rows = 6, .cols = 10, .warp = [](Vec3& p) { p.multiplyScalar(1 + 0.07 * sin(p.x * 7 + p.y * 5)); }});
      struct Corner { Vec3 way; double l; };
      for (const Corner& corner : {Corner{{-0.6, -0.5, 0.45}, 0.075}, Corner{{0.55, -0.85, 0.3}, 0.09}}) {
        const double l = corner.l;
        const Vec3 u = corner.way.clone().normalize(), e = at.clone().addScaledVector(u, l), across = Vec3().crossVectors(u, n).normalize();
        sweep(c.m("main"), {at, at.clone().addScaledVector(u, l * 0.5).addScaledVector(n, 0.008), e}, [](double f) { return Girth(0.008 + 0.017 * sin(PI * min(1, f * 0.75 + 0.1)), 0.0032); }, chest, {.cols = 7, .caps = true, .up = across});
        sweep(c.m("trim"), {at.clone().addScaledVector(u, l * 0.8).addScaledVector(n, 0.0035), e.clone().addScaledVector(u, 0.004)}, [](double f) { return Girth(0.0225 - 0.006 * f, 0.0036); }, chest, {.cols = 7, .caps = true, .up = across});
      }
    },
  });
}

void bringHipcloth() {
  registerPart({
    .id = "hipcloth",
    .slot = "bottom",
    .filed = filed("ancient-sail americas"),
    .label = "Hip cloth with a front flap",
    .about = "One long strip of cotton wound twice round the hips and between the legs, its end brought over in front and let fall to the knees, woven there in bars of colour with a fringe, a shorter end behind: under a cape it is a senator's dress, without one a ball player's.",
    .walks = {"labourer", "guard", "performer", "gentry", "traveller", "learned", "rogue", "townsfolk"},
    .channels = {{"main", {.label = "Cotton", .color = "#e9e2cf"}}, {"trim", {.label = "Bars", .color = "#a5402c"}}, {"second", {.label = "Second colour", .color = "#2f6b6a"}}, {"fringe", {.label = "Fringe", .color = "#e0b04a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, U = LAYER.under + 0.001, top = t.m("belt", 0.012);
      seat(c, "main", U, 0);
      trouserLegs(c, "main", c.t.legL.m("hip", 0.03), U, 0.004);
      // the two ends (the one in front hangs out under a short coat, and is not seen under a long one)
      struct Bar { const char* ch; double a, b; };
      struct End { double w, hem, mid; List<Bar> bars; };
      const End ends[] = {
        {0.3, c.d.hipY - (c.torn() ? 0.22 : 0.4), FRONT, {{"trim", 0.56, 0.62}, {"second", 0.65, 0.76}, {"trim", 0.79, 0.85}, {"second", 0.88, 0.93}}},
        {0.34, c.d.hipY - 0.2, BACK, {{"trim", 0.66, 0.76}, {"second", 0.82, 0.9}}},
      };
      for (const End& end : ends) {
        const double w = end.w, mid = end.mid;
        SkirtOpts o{.top = t.sOf(top), .hem = end.hem, .offset = U + 0.008, .flare = 0.02, .theta = V2{mid - w, mid + w}, .rows = 20, .cols = 16, .stiff = 0.3, .lip = 0.004, .clear = 0.02};
        if (c.ragged()) o.hemFn = [](double th) { return -0.03 * noise1(th * 17 + 2); };
        skirt(c, "main", o);
        if (c.torn()) continue;
        for (const Bar& bar : end.bars) skirt(c, bar.ch, o.with({.range = V2{bar.a, bar.b}, .extra = 0.0016, .lip = 0}));
        for (const double s : {1, -1}) skirt(c, "trim", o.with({.theta = V2{mid + s * w - 0.028, mid + s * w + 0.028}, .cols = 2, .range = V2{0.04, 0.95}, .extra = 0.0018, .lip = 0}));
        skirtLines(c, "ink", o, {mid - 0.1, mid + 0.12}, {0.08, 0.5}, 0.008);
        // the fringe, tied in bunches
        const auto fringe = [&c, w, mid](const Sewn& at) {
          for (int i = 0; i < 9; i++) {
            if (c.ragged() && c.rand(i + (mid > 3 ? 20 : 0)) < 0.35) continue;
            const Stitch q = at(lerp(mid - w * 0.92, mid + w * 0.92, i / 8.0), 0.985, 0.002);
            sweep(c.m("fringe"), {q.p.clone().add(Vec3(0, 0.006, 0)), q.p.clone().add(Vec3(0, -0.016, 0)), q.p.clone().add(Vec3(0, -0.042, 0))}, [](double f) { return Girth(0.0036 + 0.0022 * f); }, q.s, {.cols = 5, .caps = true});
          }
        };
        skirt(c, "fringe", o.with({.sewn = fringe, .unseen = true}));
      }
      // twice round the hips, the turns lying over each other, and a knot where the end comes out
      for (const int i : {0, 1}) {
        const double dy = i ? -0.014 : 0.014;
        const auto edge = [=](double up) { return [=](double th) { return top + (dy + up + 0.005 * sin(th + i * 2)) / L; }; };
        c.loft("main", t, {.from = edge(-0.02), .to = edge(0.018), .cols = 44, .steps = 5, .offset = [=](double k) { return U + 0.0075 + 0.002 * i + 0.006 * sqrt(max(0, sin(PI * k))); }, .tear = false});
      }
      strokes(c, "ink", t, U + 0.0145, {{top + 0.022 / L, top + 0.012 / L, FRONT + 0.5, FRONT + 1.5}, {top - 0.004 / L, top - 0.016 / L, FRONT - 1.6, FRONT - 0.6}, {top + 0.018 / L, top + 0.026 / L, BACK - 0.7, BACK + 0.6}}, {.width = 0.002});
      const Pt q = on(t, top - 0.004 / L, FRONT, U + 0.0165);
      ball(c.m("main"), facing(q.p, q.n, {0.034, 0.024, 0.012}), skinAt(t, top), {.rows = 5, .cols = 12, .warp = [](Vec3& p) { p.multiplyScalar(1 + 0.05 * sin(p.x * 9)); }});
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt")), legCover(c.t.legL.m("hip", 0.03))); },
  });
}

void bring() {
  bringHats();
  bringShoes();
  bringCoats();
  bringCape();
  bringHipcloth();
}

}  // namespace

const Named<FlexoidConfig>& ANTIQUITY_PRESETS() {
  static const Named<FlexoidConfig> presets{
    // the crowd does not know the face, and has a great deal to say about it
    {"Arenafighter", {
      .age = "adult", .build = "heavy", .features = "square",
      .body = {{"height", 1.8}, {"shoulders", 1.12}, {"arms", 1.12}},
      .colors = {{"skin", "#a8714c"}, {"hair", "#2a1c14"}, {"eyes", "#4a3322"}, {"mouth", "#7d4a3c"}},
      .face = {.mouth = "neutral", .brows = "thick"},
      .parts = {{"hair", "buzz"}, {"hat", "gladiatorhelm"}, {"bottom", "loincloth"}, {"boots", "strapsandals"}, {"arms", "manica"}, {"belt", "heavy"}},
    }},
    // three days on foot, and the letter is still dry
    {"Roadherald", {
      .age = "adult", .build = "athletic", .features = "fine",
      .body = {{"height", 1.76}},
      .colors = {{"skin", "#c08a60"}, {"hair", "#5a3b22"}, {"eyes", "#5f6a4a"}, {"mouth", "#94584a"}},
      .face = {.mouth = "smile"},
      .parts = {{"hair", "curls"}, {"hat", "petasos"}, {"top", "chiton"}, {"bottom", "briefs"}, {"cape", "pinnedcloak"}, {"boots", "strapsandals"}, {"back", "scrip"}},
    }},
    // a finger taller for the knot, and he has heard every joke about it
    {"Forestspear", {
      .age = "adult", .build = "athletic", .features = "long",
      .body = {{"height", 1.84}},
      .colors = {{"skin", "#d9ab86"}, {"hair", "#b98a4a"}, {"eyes", "#5d7f92"}, {"mouth", "#a4665a"}},
      .face = {.mouth = "neutral", .brows = "thick"},
      .parts = {{"hair", "sideknot"}, {"beard", "full"}, {"cape", "woolcloak"}, {"bottom", "braccae"}, {"boots", "hideshoes"}, {"back", "longshield"}, {"arms", "armlets"}},
    }},
    // counts what the provinces send, and what they do not
    {"Satrapsrider", {
      .age = "adult", .build = "average", .features = "hawk",
      .body = {{"height", 1.75}},
      .colors = {{"skin", "#a97a55"}, {"hair", "#1f1712"}, {"eyes", "#3e2c1d"}, {"mouth", "#7a4a3c"}},
      .face = {.mouth = "neutral", .brows = "thick"},
      .parts = {{"hair", "curls"}, {"beard", "full"}, {"hat", "softcap"}, {"top", "feltcoat"}, {"bottom", "braccae"}, {"boots", "pointedshoes"}, {"hip", "bowcase"}},
    }},
    // nobody in the square asks whose cape that is
    {"Knottedlord", {
      .age = "adult", .build = "average", .features = "heart",
      .body = {{"height", 1.7}},
      .colors = {{"skin", "#9c6340"}, {"hair", "#17110e"}, {"eyes", "#33231a"}, {"mouth", "#74423a"}},
      .face = {.mouth = "neutral"},
      .parts = {{"hair", "bob"}, {"hat", "featherband"}, {"bottom", "hipcloth"}, {"cape", "knottedcape"}, {"boots", "hidesandals"}, {"neck", "beadcollar"}, {"arms", "armlets"}},
    }},
    // the coat drinks the arrows
    {"Cottonguard", {
      .age = "adult", .build = "athletic", .features = "broad",
      .body = {{"height", 1.71}},
      .colors = {{"skin", "#93593a"}, {"hair", "#15100e"}, {"eyes", "#2e2019"}, {"mouth", "#6d3d35"}},
      .face = {.mouth = "neutral", .brows = "thick"},
      .parts = {{"hair", "topknot"}, {"marks", "warpaint"}, {"top", "cottonarmour"}, {"bottom", "hipcloth"}, {"boots", "hidesandals"}, {"back", "hideshield"}},
    }},
  };
  return presets;
}

}  // namespace fx::parts

namespace fx { void bring_parts_antiquity() { parts::bring(); } }
