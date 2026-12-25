#include "heyday.h"

#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "bottoms.h"
#include "capes.h"
#include "gear.h"
#include "gloves.h"
#include "hair.h"
#include "hats.h"
#include "marks.h"
#include "modern.h"
#include "tops.h"
#include "worlds.h"

/**
 * The days off of a century, and its odd jobs: the suit with too much cloth in it, a skirt with a dog on it, the week
 * that everything was tied up and dyed, the year that everything rustled; a gown for one afternoon, a hat with a net round
 * it, stripes for whoever has the whistle, and a sheet with two holes in it.
 */
namespace fx::parts {

using gear::on, hats::gapOf, tops::Fit;

namespace {

constexpr Vec3 X{1, 0, 0}, Y{0, 1, 0};
constexpr double SQRT2 = 1.4142135623730951;

/** `[one, ...more, ...last]` */
List<Cover> all(const Cover& one, const List<Cover>& more, const List<Cover>& last = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  l.insert(l.end(), last.begin(), last.end());
  return l;
}

/** What a function makes of each number of a row: `spread(…).map(…)`. */
template <class F> auto mapped(const List<double>& row, const F& make) {
  List<std::decay_t<decltype(make(row[0]))>> out;
  out.reserve(row.size());
  for (const double x : row) out.push_back(make(x));
  return out;
}

/** The places of a closed line: `n` of them from 0 on, the last one short of `end`. */
List<double> ring(double end, int n) {
  List<double> row = spread(0, end, n + 1);
  row.pop_back();
  return row;
}

/** Seams and folds in a colour of their own. */
ChannelDef ink(const char* color) { return {.label = INK.label, .color = color, .kind = INK.kind}; }

/** A ball with its sides pushed out to a square: a buckle, a card. `least`: how far in the corners may start. */
Fn<void(Vec3&)> squared(double least) {
  return [=](Vec3& q) { q.multiplyScalar(1 / max(abs(q.x), abs(q.y), least)); };
}

/** What lies close on the breast and ends across it stands off a little there: a strong chest swells out over the tube the cloth is measured from. */
Fit breast(Ctx& c) {
  const Tube& t = c.t.torso;
  return [=, chest = t.m("chest", 0.0), length = t.length](double th, double tt) { return 0.0065 * near(th, FRONT, 1.25) * exp(-pow(((tt - chest) * length) / 0.075, 2)); };
}

/** How far round from the front an angle is, to either side: 0 … PI. */
double fromMiddle(double th) { return abs(mod(th - FRONT + 3 * PI, TAU) - PI); }

/** The two furs a mascot is made of, and what else a piece of it has. */
Named<ChannelDef> furAnd(const Named<ChannelDef>& more) {
  Named<ChannelDef> channels{{"main", {.label = "Fur", .color = "#b9753a", .kind = "fur"}}, {"pale", {.label = "Belly & muzzle", .color = "#f0dcb4", .kind = "fur"}}};
  return channels.take(more);
}
/** How the plush lies in tufts. */
double shag(double th, double t) { return 0.0022 * sin(th * 9 + t * 40) + 0.0018 * sin(th * 17 - t * 31); }

void bring() {
  // ------------------------------------------------------------------------------------------------ the wide suit

  registerPart({
    .id = "zootcoat",
    .slot = "top",
    .filed = filed("machine-modern americas europe"),
    .label = "Coat of the wide suit",
    .about = "A coat with twice the cloth it needs: shoulders out past the arms, lapels to their edge, one button at a narrow waist and the skirts down to the fingertips; a broad short tie with a pattern on it. Cloth was rationed the year it was worn most, and that was the point.",
    .walks = {"performer", "rogue", "townsfolk"},
    .tags = {"outer", "open", "ease", "thicksleeves"},
    .channels = {
      {"main", {.label = "Cloth", .color = "#3a6a8c", .kind = "felt"}},
      {"trim", {.label = "Lapels", .color = "#335e7c", .kind = "felt"}},
      {"shirt", {.label = "Shirt", .color = "#f3ecd8"}},
      {"tie", {.label = "Tie", .color = "#b5302c"}},
      {"dots", {.label = "Pattern of the tie", .color = "#f0c65a"}},
      {"buttons", {.label = "Buttons", .color = "#1d1b1a", .kind = "plastic"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer + 0.002, hem = t.m("hips", 0.01), close = t.m("waist", 0.0);
      const Ease ease = torsoEase(c, 0.35);
      const Line neck = [n = t.m("neckBase", -0.012)] { return n; };
      const Fit fit = [=, belt = t.m("belt", 0.05)](double th, double tt) { return O + ease(th, tt) + 0.006 * (1 - smoothstep(hem, belt, tt)); };
      const auto open = [=, up = t.m("shoulder", -0.02)](double tt) { return 0.05 + 0.4 * pow(smoothstep(close, up, tt), 0.75) + 0.07 * (1 - smoothstep(hem, close, tt)); };
      bodice(c, "shirt", t.m("hips", 0.03), neckline(c, 0.004), LAYER.top - 0.003, V2{FRONT - 0.8, FRONT + 0.8}, 22, 8);
      turnCollar(c, "shirt", LAYER.top - 0.001, {.leaf = 0.05, .point = 0.045, .spread = 0.8});
      c.loft("main", t, {.from = hem, .to = neck, .rows = 44, .cols = 44, .theta = V2{0, 1}, .lipStart = 0, .lipEnd = 0.004, .warp = [=, &t](Vec3& p, double, double u, double tt) {
        const double g = open(tt), th = lerp(FRONT + g, FRONT + TAU - g, u);
        const Pt q = on(t, tt, th, 0.0);
        p = q.p.clone().addScaledVector(q.n, fit(th, tt));
      }, .tear = false});
      // the skirts, nearly to the knee, rounded away in front
      const double g0 = open(hem);
      const SkirtOpts shape{.top = t.sOf(hem), .hem = c.d.hipY - (c.torn() ? 0.15 : 0.27), .offset = fit(BACK, hem), .flare = 0.1, .pleats = 0, .theta = V2{FRONT + g0, FRONT + TAU - g0}, .hemFn = [](double th) { return -0.05 * near(th, FRONT, 0.55); }, .rows = 10, .cols = 56, .lip = 0.007, .clear = 0.034, .seat = 0.05};
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, {BACK, BACK + 1.35, BACK - 1.35}, {0.02, 0.98}, 0.007);
      button(c, "buttons", close + 0.004 / L, FRONT - 0.04, fit(FRONT, close) + 0.004, 0.0125);
      // lapels with a peak that points at the shoulder
      for (const double s : {1, -1}) {
        c.loft("trim", t, {.from = close + 0.012 / L, .to = t.m("neckBase", -0.002), .rows = 20, .cols = 6, .theta = V2{0, 1}, .lipEnd = 0.002, .warp = [=, &t, up = t.m("shoulder", 0.0)](Vec3& p, double, double u, double tt) {
          const double f = smoothstep(close, up, tt);
          const double w = 0.72 * pow(sin(PI * min(0.9, 0.08 + f * 0.8)), 0.8) * (f > 0.72 ? 1 - 0.55 * smoothstep(0.72, 0.8, f) : 1);
          const double th = FRONT + s * (open(tt) - 0.02 + u * w);
          p = on(t, tt, th, fit(th, tt) + 0.003 + 0.0045 * sin(PI * u)).p;
        }, .tear = false});
        const double y = t.m("belt", -0.012), m = FRONT + s * 0.98;
        patch(c, "main", t, y - 0.028 / L, y + 0.016 / L, m - 0.3, m + 0.3, [=](double, double th, double tt) { return fit(th, tt); }, 0.004, 4);
        strokes(c, "ink", t, [=](double th, double tt) { return fit(th, tt) + 0.0046; }, {{y + 0.016 / L, y + 0.016 / L, m - 0.3, m + 0.3}}, {.width = 0.0014, .taper = false, .n = 8});
      }
      bodyLines(c, "ink", fit, hem + 0.01 / L, {.front = 0});
      strokes(c, "ink", t, fit, {{t.m("shoulder", -0.04), hem, BACK, BACK}}, {.width = 0.0014, .taper = false, .n = 14});
      // the tie: broad, short, spotted
      if (!c.torn()) {
        const double y0 = t.m("neckBase", -0.014), y1 = t.m("chest", -0.11);
        const List<Pt> P = mapped(spread(0, 1, 10), [&](double f) { return on(t, lerp(y0, y1, f), FRONT, LAYER.top + 0.006 + 0.003 * f); });
        ribbon(c.m("tie"), P, [](double f) { return f > 0.86 ? 0.036 * max(0.08, (1 - f) / 0.14) : lerp(0.011, 0.036, pow(f / 0.86, 0.75)); }, 0.0024, torsoSkin(c));
        ball(c.m("tie"), facing(P[0].p, P[0].n, {0.0155, 0.0135, 0.0085}), skinAt(t, y0), {.rows = 5, .cols = 9, .warp = [](Vec3& q) { q.x *= 1 + 0.3 * q.y; }});
        for (int i = 0; i < 9; i++) {
          const double f = 0.24 + i * 0.075, w = lerp(0.011, 0.036, pow(min(1, f / 0.86), 0.75)), y = lerp(y0, y1, f);
          const Pt q = on(t, y, FRONT, LAYER.top + 0.0086 + 0.003 * f);
          for (const double e : i % 2 ? List<double>{-0.5, 0.5} : List<double>{0.0}) ball(c.m("dots"), facing(q.p.clone().add(Vec3(e * w, 0, -0.0004)), q.n, {0.0042, 0.0042, 0.0016}), skinAt(t, y), {.rows = 3, .cols = 7});
        }
      }
      // the pads
      const double w = arm.m("wrist", 0.004), a0 = arm.m("shoulder", -0.02), a1 = arm.m("shoulder", 0.055), el = arm.m("elbow", 0.08), pad = c.torn() ? 0.014 : 0.031;
      const Fit base = fitted(c, O - 0.002, {.tight = 0.009, .slack = 0.012, .folds = 0.004});
      const Fit sl = [=](double th, double tt) {
        return base(th, tt) + pad * pow(max(0, sin(th)), 0.8) * smoothstep(a0 - 0.03 / AL, a0 + 0.012 / AL, tt) * (1 - smoothstep(a1, a1 + 0.1 / AL, tt)) + 0.007 * (1 - smoothstep(a1, a1 + 0.16 / AL, tt)) * smoothstep(a0, a1, tt) - 0.006 * smoothstep(el, w, tt);
      };
      fittedSleeves(c, "main", w, sl, {.ink = "ink", .neck = neck});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("chest", -0.02)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "pegtrousers",
    .slot = "bottom",
    .filed = filed("machine-modern americas europe"),
    .label = "Trousers of the wide suit",
    .about = "Trousers that begin at the ribs, are wide enough at the knee for two and close round the ankle, with a chain from the belt that swings past the knee and comes back up to the pocket, where there is no watch on it.",
    .walks = {"performer", "rogue", "townsfolk"},
    .tags = {"trousers", "full"},
    .channels = {{"main", {.label = "Cloth", .color = "#3a6a8c", .kind = "felt"}}, {"belt", {.label = "Belt", .color = "#1d1a18", .kind = "leather"}}, {"chain", {.label = "Chain & buckle", .color = "#d9b04a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& leg = c.t.legL;
      const double L = leg.length, B = LAYER.bottom + 0.001, top = seat(c, "main", B, 0.06), knee = leg.m("knee"), end = leg.m("ankle", -0.016);
      const Ease fold = creases(leg, leg.m("knee", 0.02), BACK, 0.005);
      const Fit off = [=](double th, double tt) {
        const double k = clamp(tt / end, 0, 1);
        return B + 0.034 * pow(sin(PI * pow(k, 0.72)), 0.9) * (0.75 + 0.35 * near(th, FRONT, 1.7) + 0.2 * near(th, BACK, 1.4)) + 0.004 * k + (tt > 0 ? fold(th, tt) : 0) + 0.006 * smoothstep(0.86, 0.92, k) * (1 - smoothstep(0.94, 0.98, k));
      };
      const auto rows = finer(leg, knee, 30, 0.14);
      trouserLegs(c, "main", end, [=](double, double th, double tt) { return off(th, tt); }, 0.006, rows);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        for (const double a : {FRONT, BACK}) {
          ridge(c, "main", tube, leg.m("hip", 0.06), end - 0.02 / L, a, 0.06, [=](double, double th, double tt) { return off(th, tt); }, 0.003, rows);
          strokes(c, "ink", tube, [=](double th, double tt) { return off(th, tt) + 0.003; }, {{leg.m("hip", 0.08), end - 0.03 / L, a, a}}, {.width = 0.0012, .taper = false, .n = 18});
        }
        if (!c.ragged()) band(c, "main", tube, end - 0.042 / L, end + 0.002 / L, off(0, end) + 0.0006, 0.0034);
        legLines(c, "ink", tube, sgn, off, end, {.stack = true});
        // pleats out of the band
        for (const double x : {0.32, 0.62}) piping(c, "ink", t, [&](double f) { return V2{top - (0.03 + 0.085 * f) / t.length, FRONT + sgn * (x - 0.05 * f)}; }, B + 0.0008, 0.0016, 8, 4);
      });
      tailoring(c, "main", top, B, {.loops = true, .back = false, .ink = "ink"});
      band(c, "belt", t, top - 0.026, top - 0.007, B, 0.0026);
      const Pt b = on(t, top - 0.0165, FRONT, B + 0.004);
      ball(c.m("chain"), facing(b.p, b.n, {0.016, 0.0115, 0.003}), skinAt(t, top), {.rows = 3, .cols = 8, .warp = squared(0.72)});
      // the chain: from the front, past the knee, back up to the hip
      if (!c.torn()) {
        const Tube& tube = c.t.legR;
        const double G = 0.012;
        const int n = 34;
        const List<Pt> pts = mapped(spread(0, 1, n), [&](double f) {
          const double deep = sin(PI * f), y = lerp(leg.m("hip", 0.03), leg.m("knee", 0.02), pow(deep, 0.75)), th = lerp(FRONT + 0.35, BACK - 0.7, f);
          return on(tube, y, th, off(th, y) + G);
        });
        List<Vec3> line{on(t, top - 0.02, FRONT - 0.62, B + 0.007).p, on(t, t.m("hips", 0.03), FRONT - 0.72, B + 0.012).p};
        for (int i = 4; i < n - 4; i++) line.push_back(pts[i].p);
        line.push_back(on(t, t.m("belt", -0.03), BACK + 0.95, B + 0.007).p);
        for (int i = 0; i + 1 < int(line.size()); i++) {
          const Vec3 m = line[i].clone().lerp(line[i + 1], 0.5), d = line[i + 1].clone().sub(line[i]);
          const double l = d.length(), k = max(1, round(l / 0.019));
          for (int j = 0; j < k; j++) {
            const Vec3 p = line[i].clone().addScaledVector(d, (j + 0.5) / k);
            sweep(c.m("chain"), {p.clone().addScaledVector(d, -0.0085 / l), p.clone().addScaledVector(d, 0.0085 / l)}, (i + j) % 2 ? 0.0056 : 0.0044, skinAt(tube, clamp(tube.tOf(m.y), 0.02, 0.4)), {.cols = 5, .caps = true});
          }
        }
      }
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.05)), legCover(c.t.legL.m("ankle", c.ragged() ? -0.07 : -0.016))); },
  });

  // ------------------------------------------------------------------------------------------------ the skirt with a dog on it

  registerPart({
    .id = "circleskirt",
    .slot = "bottom",
    .filed = filed("machine-modern americas europe | modern"),
    .label = "Circle skirt with a dog",
    .about = "A whole circle of felt that stands out over a stiff petticoat and ends under the knee, a wide belt, and cut out and sewn on near the hem a small clipped dog on a lead that runs in a loop up to the waist. Made for one thing: to be spun round in.",
    .walks = {"performer", "townsfolk", "learned"},
    .frame = "feminine",
    .channels = {
      {"main", {.label = "Felt", .color = "#e58fa6", .kind = "felt"}},
      {"dog", {.label = "Dog", .color = "#26222a", .kind = "fur"}},
      {"lead", {.label = "Lead", .color = "#f4f0e6", .kind = "braid"}},
      {"net", {.label = "Petticoat", .color = "#f8f3ec"}},
      {"belt", {.label = "Belt", .color = "#26222a", .kind = "leather"}},
      {"buckle", {.label = "Buckle", .color = "#d9dade", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Dims& d = c.d;
      const double top = t.m("waist", -0.045), O = LAYER.bottom + 0.002, hem = d.hipY - d.legU + (c.torn() ? 0.1 : -0.03), waist = t.sOf(top);
      const SkirtOpts shape{.top = waist, .hem = hem, .offset = O, .flare = 0.62, .pleats = 8, .pleatDepth = 0.03, .rows = 14, .cols = 88, .stiff = 0.12, .bloom = 0.012, .clear = 0.05, .sewn = [=, &c](const Sewn& at) {
        const double th0 = FRONT - 0.62;
        const auto put = [&](double x, double v, double lift = 0.004) { return at(th0 - x / 0.27, v, lift); };
        const auto blob = [&](double x, double v, double rx, double ry, double k = 0.0045, const char* ch = "dog") {
          const Stitch q = put(x, v);
          ball(c.m(ch), facing(q.p, q.n, {rx, ry, k}), q.s, {.rows = 5, .cols = 12});
        };
        const auto line = [&](const V2& from, const V2& to, double r) {
          const Stitch a = put(from[0], from[1], 0.0045), b = put(to[0], to[1], 0.0045);
          sweep(c.m("dog"), {a.p, b.p}, r, b.s, {.cols = 5, .caps = true});
        };
        const auto v = [&](double y) { return 0.8 - y / (waist - hem); };
        // body, breast, head with a topknot and an ear, muzzle; four legs with a ball on each, the tail with one
        blob(0.0, v(0.0), 0.027, 0.0165);
        blob(0.024, v(0.012), 0.021, 0.022, 0.006);
        line({0.03, v(0.024)}, {0.038, v(0.045)}, 0.0062);
        blob(0.043, v(0.054), 0.0125, 0.0115, 0.0055);
        blob(0.04, v(0.067), 0.0115, 0.0095, 0.006);
        blob(0.0585, v(0.05), 0.0115, 0.0048);
        blob(0.032, v(0.047), 0.0072, 0.0135, 0.007);
        for (const double x : {-0.022, -0.012, 0.022, 0.032}) {
          line({x, v(-0.008)}, {x + (x < 0 ? -0.003 : 0.002), v(-0.044)}, 0.0036);
          blob(x + (x < 0 ? -0.004 : 0.003), v(-0.036), 0.0076, 0.0076, 0.0055);
        }
        line({-0.024, v(0.006)}, {-0.036, v(0.03)}, 0.0028);
        blob(-0.037, v(0.036), 0.0082, 0.0082, 0.0055);
        blob(0.035, v(0.034), 0.0068, 0.0026, 0.0068, "lead");
        if (!c.ragged()) {
          const List<Stitch> Q = mapped(spread(0, 1, 26), [&](double f) { return put(0.036 + 0.05 * sin(f * PI * 1.1) + 0.022 * sin(f * TAU * 1.6), lerp(v(0.036), 0.02, f) + 0.045 * sin(f * TAU * 1.3), 0.0032); });
          for (size_t i = 0; i + 1 < Q.size(); i++) sweep(c.m("lead"), {Q[i].p, Q[i + 1].p}, 0.0028, Q[i].s, {.cols = 5, .caps = true});
        }
      }};
      skirt(c, "net", shape.with({.hem = hem - 0.022, .flare = 0.56, .pleats = 26, .pleatDepth = 0.012, .cols = 120, .extra = -0.006, .lip = 0, .sewn = nullptr}));
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, pleatLines(shape), {0.08, 0.96}, 0.008);
      band(c, "belt", t, top - 0.006 / t.length, top + 0.042 / t.length, O, 0.0036, {.tear = false});
      const Pt b = on(t, top + 0.018 / t.length, FRONT, O + 0.004);
      ball(c.m("buckle"), facing(b.p, b.n, {0.022, 0.0215, 0.0034}), skinAt(t, top), {.rows = 4, .cols = 12, .warp = squared(0.75)});
      underBriefs(c, "net");
    },
    .covers = underBriefsCovers,
  });

  // ------------------------------------------------------------------------------------------------ dyed, shiny, stretched

  registerPart({
    .id = "tiedyetee",
    .slot = "top",
    .filed = filed("modern americas europe southasia | modern wasteland"),
    .label = "Tie-dyed shirt",
    .about = "A loose cotton shirt that was wound up from its middle, tied with string and put in four buckets: arms of colour turn out from the breast to the hem, and from another middle on the back. No two are the same, and that was somebody's whole business.",
    .walks = {"performer", "traveller", "townsfolk"},
    .tags = {"ease", "halfsleeves"},
    .channels = {{"main", {.label = "Cotton", .color = "#f0c23c"}}, {"second", {.label = "Second dye", .color = "#d8403a"}}, {"third", {.label = "Third dye", .color = "#3f6fc0"}}, {"fourth", {.label = "Fourth dye", .color = "#6a3f98"}}, {"ink", ink("#4a2f5a")}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, O = LAYER.top + 0.001, hem = t.m("hips", 0.0), end = arm.m("bicep", 0.045);
      const Ease ease = torsoEase(c, 0.45);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = neckline(c);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.006, .slack = 0.004});
      bodice(c, "main", hem, neck, [=](double, double th, double tt) { return fit(th, tt); });
      collarTrim(c, "second", neck, O);
      // the arms of the whirl, each a band that widens as it goes round; what runs over an edge ends there
      const auto whirl = [&](double mid, double y0, double turn) {
        const int N = 9;
        const char* const dyes[] = {"second", "third", "fourth"};
        for (int i = 0; i < N; i++) {
          const double r1 = 0.33;
          sheet(c.m(dyes[i % 3]), 64, 7, [&](double u, double v, Vec3& q) {
            const double r = 0.006 + r1 * u, a = (double(i) / N) * TAU + turn * (r * 9.5) + (v - 0.5) * (TAU / N) * 0.62 * (1 + 0.1 * sin(r * 70 + i));
            const double th = mid + clamp((r * cos(a)) / 0.145, -1.68, 1.68), tt = clamp(y0 + (r * sin(a)) / L, hem + 0.004 / L, neck(th) - 0.007 / L);
            q = on(t, tt, th, fit(th, tt) + 0.0026).p;
          }, torsoSkin(c), Vec3(0, 0, sin(mid) > 0 ? 1 : -1));
        }
      };
      whirl(FRONT, t.m("chest", -0.02), 1);
      whirl(BACK, t.m("chest", -0.03), -1);
      bodyLines(c, "ink", fit, hem);
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      cuffs(c, "third", end, sl(0, end) + 0.0005, 0.016, 0.002);
      struct Dyed { double y; const char* channel; };
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double A = tube.length;
        for (const Dyed& o : {Dyed{0.035, "fourth"}, Dyed{0.075, "second"}, Dyed{0.11, "third"}}) {
          const double a = arm.m("shoulder", o.y);
          if (a < end - 0.03 / A) c.loft(o.channel, tube, {.from = [=](double th) { return a + (0.006 * sin(th * 5)) / A; }, .to = [=](double th) { return a + (0.02 + 0.007 * sin(th * 4 + 1)) / A; }, .cols = 30, .steps = 3, .offset = [=](double, double th, double tt) { return sl(th, tt) + 0.0013; }, .tear = false});
        }
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.0), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("bicep", 0.045))); },
  });

  registerPart({
    .id = "shelltop",
    .slot = "top",
    .filed = filed("modern europe | modern scifi"),
    .label = "Shell suit, jacket",
    .about = "A jacket of thin crackling nylon, blown up a little by whoever is in it: zigzags of three colours over the breast and the sleeves, elastic at the waist and the wrists, a small stand collar. It announces its owner from the next street and is not to go near a fire.",
    .walks = {"townsfolk", "rogue", "performer", "traveller"},
    .tags = {"ease", "sleeves", "thicksleeves"},
    .channels = {
      {"main", {.label = "Nylon", .color = "#5a3fa8"}},
      {"second", {.label = "Zigzag", .color = "#2fb7b0"}},
      {"third", {.label = "Zigzag, narrow", .color = "#f04f8f"}},
      {"trim", {.label = "Elastic", .color = "#46308a", .kind = "knit"}},
      {"zip", {.label = "Zip", .color = "#f0f0ea", .kind = "plastic"}},
      {"ink", ink("#241a4a")},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, hem = t.m("hips", 0.02), O = LAYER.top + 0.004, chest = t.m("chest");
      const Ease e = torsoEase(c, 0.55);
      const Fit fit = [=](double th, double tt) { return O + e(th, tt) + 0.014 * pow(sin(PI * clamp((tt - hem) / (chest - hem), 0, 1)), 0.8) * (1 + 0.12 * sin(th * 7 + tt * 14)); };
      const Line neck = [&t](double th) { return t.m("neckBase", 0.0 - 0.012 * near(th, FRONT, 0.5)); };
      bodice(c, "main", hem, neck, [=](double, double th, double tt) { return fit(th, tt); }, {}, 34);
      band(c, "trim", t, hem - 0.004 / L, hem + 0.034 / L, O - 0.001, 0.005, {.cols = 72, .offset = [=](double k, double th) { return O - 0.001 + 0.005 * sqrt(max(0, sin(PI * k))) + 0.0009 * cos(th * 34); }});
      // the zigzags: round the breast and the back, a broad one over a thin one
      const auto zz = [](double th, double n) { return 2 * abs(mod((th * n) / TAU + 100, 1) - 0.5) - 0.5; };
      const double ch = t.m("chest", -0.045);
      const Off over = [=](double, double th, double tt) { return fit(th, tt) + 0.0016; };
      c.loft("second", t, {.from = [=](double th) { return ch + (0.05 * zz(th, 6)) / L; }, .to = [=](double th) { return ch + (0.05 + 0.05 * zz(th, 6)) / L; }, .cols = 72, .steps = 5, .offset = over, .tear = false});
      c.loft("third", t, {.from = [=](double th) { return ch - (0.026 - 0.05 * zz(th, 6)) / L; }, .to = [=](double th) { return ch - (0.01 - 0.05 * zz(th, 6)) / L; }, .cols = 72, .steps = 3, .offset = over, .tear = false});
      c.loft("main", t, {.from = [=](double th) { return neck(th) - 0.01 / L; }, .to = t.m("neckBase", 0.036), .steps = 5, .theta = V2{FRONT + 0.08, FRONT + TAU - 0.08}, .offset = [=](double k) { return O - 0.001 + 0.005 * pow(sin(PI * min(1, k * 1.05)), 0.6); }, .lipEnd = 0.005, .tear = false});
      const double z1 = neck(FRONT) + 0.02 / L;
      strokes(c, "zip", t, [=](double th, double tt) { return fit(th, tt) + 0.0026; }, {{hem + 0.004 / L, c.ragged() ? chest : z1, FRONT, FRONT}}, {.width = 0.0042, .taper = false, .n = 40});
      bodyLines(c, "ink", fit, hem + 0.035 / L, {.front = 0});
      const double w = arm.m("wrist", -0.008), bicep = arm.m("bicep");
      const Fit base = fitted(c, O, {.tight = 0.009, .slack = 0.012, .folds = 0.006});
      const Fit sl = [=](double th, double tt) { return base(th, tt) + 0.008 * sin(PI * clamp((tt - bicep) / (w - bicep), 0, 1)) + 0.006 * smoothstep(w - 0.07 / AL, w - 0.03 / AL, tt) * (1 - smoothstep(w - 0.03 / AL, w - 0.006 / AL, tt)); };
      fittedSleeves(c, "main", w, sl, {.ink = "ink", .neck = neck});
      cuffs(c, "trim", w, sl(0, w) - 0.002, 0.026, 0.004);
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double a = arm.m("bicep", 0.01);
        const Off sewn = [=](double, double th, double tt) { return sl(th, tt) + 0.0016; };
        c.loft("second", tube, {.from = [=](double th) { return a + (0.035 * zz(th, 3)) / AL; }, .to = [=](double th) { return a + (0.045 + 0.035 * zz(th, 3)) / AL; }, .cols = 36, .steps = 4, .offset = sewn, .tear = false});
        c.loft("third", tube, {.from = [=](double th) { return a + (0.057 + 0.035 * zz(th, 3)) / AL; }, .to = [=](double th) { return a + (0.071 + 0.035 * zz(th, 3)) / AL; }, .cols = 36, .steps = 3, .offset = sewn, .tear = false});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.02), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "shellpants",
    .slot = "bottom",
    .filed = filed("modern europe | modern scifi"),
    .label = "Shell suit, trousers",
    .about = "Wide thin nylon trousers drawn in at the ankle, with a zigzag down each side: they rustle at every step.",
    .walks = {"townsfolk", "rogue", "performer", "traveller"},
    .tags = {"bulky"},
    .channels = {{"main", {.label = "Nylon", .color = "#5a3fa8"}}, {"second", {.label = "Zigzag", .color = "#2fb7b0"}}, {"trim", {.label = "Elastic", .color = "#46308a", .kind = "knit"}}, {"ink", ink("#241a4a")}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double L = leg.length, B = LAYER.bottom + 0.002, top = seat(c, "main", B), knee = leg.m("knee"), end = leg.m("ankle", -0.02);
      const Ease fold = creases(leg, leg.m("knee", 0.01), BACK, 0.005);
      const Fit off = [=](double th, double tt) {
        const double k = clamp(tt / end, 0, 1);
        return B + 0.017 * pow(sin(PI * pow(k, 0.8) * 0.97), 0.7) * (1 + 0.14 * sin(th * 5 + k * 9)) + 0.009 * smoothstep(0.82, 0.9, k) * (1 - smoothstep(0.92, 0.985, k)) + (tt > 0 ? fold(th, tt) : 0);
      };
      trouserLegs(c, "main", end, [=](double, double th, double tt) { return off(th, tt); }, 0.004, finer(leg, knee, 28, 0.14));
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = outer(sgn);
        const auto zig = [=](double tt) { return 0.17 * (2 * abs(mod((tt * L) / 0.13 + 50, 1) - 0.5) - 0.5); };
        c.loft("second", tube, {.from = leg.m("hip", 0.02), .to = end - 0.05 / L, .rows = 60, .cols = 3, .theta = V2{0, 1}, .warp = [=, &tube](Vec3& p, double, double u, double tt) {
          const double th = o + zig(tt) + lerp(-0.13, 0.13, u);
          p = on(tube, tt, th, off(th, tt) + 0.0018).p;
        }, .tear = false});
        c.loft("trim", tube, {.from = end - 0.012 / L, .to = end + 0.026 / L, .cols = 48, .steps = 5, .offset = [=](double k, double th) { return B - 0.002 + 0.0046 * sqrt(max(0, sin(PI * k))) + 0.0008 * cos(th * 22); }, .tear = false});
        legLines(c, "ink", tube, sgn, off, end, {.seam = false});
      });
      band(c, "trim", c.t.torso, top - 0.036, top + 0.002, B, 0.003, {.cols = 72});
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", c.ragged() ? -0.07 : -0.02))); },
  });

  registerPart({
    .id = "leotard",
    .slot = "top",
    .filed = filed("machine-modern | scifi"),
    .label = "Leotard & belt",
    .about = "A shiny leotard cut very high at the hip and low at the neck, over tights that end where the leg warmers begin, with a belt round it that holds nothing up: five, six, seven, eight, and once more.",
    .walks = {"performer", "townsfolk"},
    .frame = "feminine",
    .tags = {"lowneck", "fitted", "hips"},
    .channels = {{"main", {.label = "Leotard", .color = "#e8407a", .kind = "knit"}}, {"trim", {.label = "Binding & side stripe", .color = "#3fb8c8", .kind = "knit"}}, {"belt", {.label = "Belt", .color = "#f2efe8", .kind = "leather"}}, {"ink", ink("#7a1f42")}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& leg = c.t.legL;
      const double L = t.length, O = c.has("bottom") ? LAYER.bottom + 0.0066 : LAYER.under + 0.0024, low = t.m("belt", 0.0);
      const StrapLine line = strapLine(c, 0.125, 0.115, c.torn() ? 0.1 : 0.12, 1, 0.034);
      seat(c, "main", O, 0);
      bodice(c, "main", low, line, O);
      c.sides([&](Side side, double sgn, SideBone) {
        const Line cut = [&leg, sgn](double th) { return leg.m("hip", 0.1 - 0.075 * max(0, sgn * cos(th)) + 0.02 * near(th, BACK, 1.2)); };
        const Tube& tube = c.tube("leg", side);
        c.loft("main", tube, {.from = 0, .to = cut, .rows = 24, .cols = 40, .offset = O, .lipEnd = 0.003});
        c.loft("trim", tube, {.from = [=, up = 0.008 / leg.length](double th) { return cut(th) - up; }, .to = cut, .cols = 40, .steps = 3, .offset = [=](double k) { return O + 0.0005 + 0.0014 * sin(PI * k); }});
      });
      for (const double a : {0.0, PI}) c.loft("trim", t, {.from = low, .to = [=](double th) { return line(th) - 0.012 / L; }, .rows = 18, .cols = 5, .theta = V2{a - 0.22, a + 0.22}, .offset = O + 0.0009, .tear = false});
      edging(c, "trim", line, O + 0.0004, 0.0028);
      bustLines(c, "ink", [=] { return O; });
      const double y = t.m("waist", -0.03);
      band(c, "belt", t, y - 0.012 / L, y + 0.012 / L, O + 0.0006, 0.0034, {.tear = false});
      const Pt b = on(t, y, FRONT, O + 0.0046);
      ball(c.m("trim"), facing(b.p, b.n, {0.015, 0.0165, 0.0032}), skinAt(t, y), {.rows = 4, .cols = 12});
    },
    .covers = [](Ctx& c) { return List<Cover>{torsoCover(c, c.t.torso.m("belt", 0.0), c.t.torso.m("chest", -0.05)), seatCover(c, c.t.torso.m("belt"))}; },
  });

  registerPart({
    .id = "legwarmers",
    .slot = "legs",
    .filed = filed("modern | scifi"),
    .label = "Leg warmers",
    .about = "Two knitted tubes that end at the ankle and at the knee and stay at neither: pushed down into thick folds, with a stripe at the top. They began in cold rehearsal rooms and got as far as offices.",
    .walks = {"performer", "townsfolk"},
    .channels = {{"main", {.label = "Wool", .color = "#3fb8c8", .kind = "knit"}}, {"stripe", {.label = "Stripes", .color = "#f2e24a", .kind = "knit"}}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double L = leg.length, B = max(0.0035, c.has("bottom") ? LAYER.bottom - 0.001 : 0) + (c.has("boots", "high") ? 0.02 : 0);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double a = leg.m("knee", c.ragged() && sgn < 0 ? 0.17 : 0.075), z = leg.m("ankle", 0.012), n = 7.5;
        const Fit S = [=](double th, double tt) {
          const double f = clamp((tt - a) / (z - a), 0, 1);
          return B + 0.003 + (0.003 + 0.011 * pow(f, 0.8)) * pow(abs(sin(f * PI * n + 0.35 * sin(th * 2 + sgn))), 0.75) + 0.006 * smoothstep(0.55, 0.95, f);
        };
        c.loft("main", tube, {.from = a, .to = z, .rows = 150, .cols = 46, .offset = [=](double, double th, double tt) { return S(th, tt) + 0.0006 * cos(th * 24); }, .lipStart = 0.004, .lipEnd = 0.006, .tear = false});
        for (const double y : {0.012, 0.03}) band(c, "stripe", tube, a + y / L, a + (y + 0.01) / L, 0, 0, {.cols = 46, .steps = 4, .offset = [=](double, double th, double tt) { return S(th, tt) + 0.0012; }, .tear = false});
      });
    },
  });

  registerPart({
    .id = "discoshirt",
    .slot = "top",
    .filed = filed("modern americas europe | modern"),
    .label = "Shirt open to the breastbone",
    .about = "A satin shirt that fits like a skin and is buttoned from half-way down, a collar with points out to the shoulders, broad figured bands down the front and sleeves that puff over a deep cuff. It has one good night a week.",
    .walks = {"performer", "rogue", "townsfolk"},
    .tags = {"sleeves", "lowneck"},
    .channels = {{"main", {.label = "Satin", .color = "#e8e2f0"}}, {"figure", {.label = "Pattern", .color = "#b5762f"}}, {"second", {.label = "Second pattern", .color = "#6a3a24"}}, {"buttons", {.label = "Buttons", .color = "#d9b04a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top, hem = t.m("hips", 0.03), low = t.m("chest", -0.085);
      const Ease e = topEase(c);
      const Fit fit = [=, swell = breast(c)](double th, double tt) { return O + 0.5 * e(th, tt) + swell(th, tt); };
      const Line neck = [=, up = t.m("neckBase", -0.006)](double th) { return lerp(low, up, smoothstep(0, 0.62, fromMiddle(th))); };
      bodice(c, "main", hem, neck, [=](double, double th, double tt) { return fit(th, tt); });
      // figures: rows of rings between two bands, down both fronts and once down the back
      for (const double m : {FRONT + 0.62, FRONT - 0.62, BACK}) {
        for (const double x : {-0.17, 0.17}) c.loft("second", t, {.from = hem, .to = [=](double th) { return neck(th) - 0.004 / L; }, .rows = 22, .cols = 2, .theta = V2{m + x - 0.022, m + x + 0.022}, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0009; }, .tear = false});
        for (int i = 0; i < 9; i++) {
          const double y = hem + (0.026 + i * 0.05) / L;
          if (y > t.m("shoulder", -0.05) || y > neck(m - sign(m - FRONT) * 0.1) - 0.02 / L) continue;
          const Pt q = on(t, y, m, fit(m, y) + 0.0006);
          ball(c.m("figure"), facing(q.p, q.n, {0.0172, 0.0205, 0.0014}), skinAt(t, y), {.rows = 3, .cols = 14});
          ball(c.m("second"), facing(q.p, q.n, {0.0085, 0.0105, 0.0026}), skinAt(t, y), {.rows = 3, .cols = 10});
        }
      }
      // the collar: two long points that lie out on the shoulders
      const double stand = t.m("neckBase", 0.018), wing = t.m("collar", -0.052);
      for (const double s : {1, -1})
        c.loft("main", t, {.from = stand, .to = [=](double u) { return lerp(low + 0.03 / L, wing, smoothstep(0, 0.45, u)) + 0.001 * u; }, .rows = 12, .cols = 14, .theta = V2{0, 1}, .lipEnd = 0.003, .warp = [=, &t](Vec3& p, double k, double u, double tt) {
          const double top = FRONT + s * lerp(0.42, PI, u), out = 0.55 * pow(1 - u, 1.4) * k, th = top + s * out, f = lerp(stand, tt, 1);
          p = on(t, min(f, neck(th) + 0.024 / L + (1 - k) * 0.02), th, O + 0.003 + 0.011 * sin(PI * min(1, k * 1.15)) + 0.002 * k).p;
        }, .tear = false});
      buttonRow(c, "buttons", hem + 0.03 / L, low - 0.016 / L, c.ragged() ? 3 : 4, FRONT, [=](double th, double tt) { return fit(th, tt) + 0.002; }, 0.0062, 5);
      strokes(c, "ink", t, [=](double th, double tt) { return fit(th, tt) + 0.0004; }, {{hem, low, FRONT - 0.05, FRONT - 0.05}}, {.width = 0.0014, .taper = false, .n = 12});
      bodyLines(c, "ink", fit, hem, {.front = 0});
      const double w = arm.m("wrist", -0.01), el = arm.m("elbow");
      const Fit base = fitted(c, O - 0.0005, {.tight = 0.002, .slack = 0.002});
      const Fit sl = [=](double th, double tt) { return base(th, tt) + 0.024 * smoothstep(el - 0.02 / AL, w - 0.085 / AL, tt) * (1 - smoothstep(w - 0.075 / AL, w - 0.05 / AL, tt)) * (1 + 0.12 * sin(th * 7)); };
      fittedSleeves(c, "main", w, sl, {.ink = "ink", .neck = neck});
      cuffs(c, "main", w, base(0, w) + 0.0008, 0.052, 0.003);
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        for (const double y : {0.014, 0.032}) {
          const Pt q = on(tube, w - y / AL, 200 * DEG, base(200 * DEG, w) + 0.004);
          ball(c.m("buttons"), facing(q.p, q.n, {0.0056, 0.0056, 0.0024}), skinAt(tube, w), {.rows = 3, .cols = 7});
        }
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("chest", -0.12)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  // ------------------------------------------------------------------------------------------------ for an afternoon, and for a trade

  registerPart({
    .id = "gradgown",
    .slot = "cape",
    .filed = filed("renaissance-modern europe | modern"),
    .label = "Graduation gown & hood",
    .about = "A black gown of thin stuff worn open over whatever is one's best, gathered into a yoke, with wide sleeves that hang from the elbow like flags, and round the neck a hood nobody pulls up, lined in the colour of what was studied. Hired until four o'clock.",
    .walks = {"learned", "townsfolk"},
    .tags = {"long"},
    .channels = {{"main", {.label = "Gown", .color = "#17161b"}}, {"lining", {.label = "Lining of the hood", .color = "#8a2f4a"}}, {"edge", {.label = "Edge of the hood", .color = "#e9e4d6", .kind = "fur"}}, {"ink", ink("#4a4852")}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = topLayer(c) + 0.007, waist = t.m("waist", -0.02), g = 0.34;
      const V2 open{FRONT + g, FRONT + TAU - g};
      const Ease e = topEase(c);
      const Line neck = [n = t.m("neckBase", -0.008)] { return n; };
      const Fit fit = [=, chest = t.m("chest", 0.02)](double th, double tt) { return O + e(th, tt) + 0.012 * (1 - smoothstep(waist, chest, tt)); };
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); }, open, 24, 46);
      const SkirtOpts shape{.top = t.sOf(waist), .hem = c.torn() ? 0.5 : 0.3, .offset = O + 0.012, .flare = 0.3, .pleats = 10, .pleatDepth = 0.02, .theta = open, .rows = 18, .cols = 88, .lip = 0.006, .clear = 0.05, .seat = 0.09, .sweep = 0.5};
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, {BACK, BACK + 0.62, BACK - 0.62, BACK + 1.24, BACK - 1.24}, {0.03, 0.95}, 0.007);
      for (const double s : {1, -1}) ridge(c, "main", t, waist, neck(FRONT) - 0.006 / L, FRONT + s * (g + 0.05), 0.07, [=](double, double th, double tt) { return fit(th, tt) + 0.0005; }, 0.0026, 18);
      // gathers under the yoke
      for (const double x : {-0.8, -0.5, -0.2, 0.2, 0.5, 0.8}) strokes(c, "ink", t, fit, {{t.m("shoulder", -0.06), waist + 0.02 / L, BACK + x * 0.8, BACK + x}}, {.width = 0.0022});
      strokes(c, "ink", t, fit, {{t.m("shoulder", -0.055), t.m("shoulder", -0.055), BACK - 1.1, BACK + 1.1}}, {.width = 0.0016, .taper = false, .n = 16});
      // the sleeve: a bell, wider all the way to its mouth and deepest under the arm
      const double el = arm.m("wrist", c.torn() ? -0.12 : -0.035);
      const Fit sl = [=, root = arm.m("shoulder", 0.05)](double th, double tt) {
        const double f = smoothstep(root, el, tt);
        return O + 0.004 + (0.022 * f + 0.085 * pow(f, 1.5) * near(th, 270 * DEG, 1.75)) * (1 + 0.1 * sin(th * 5 + 1) * f);
      };
      fittedSleeves(c, "main", el, sl, {.lip = 0.005, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        for (const double a : {236, 270, 304}) strokes(c, "ink", c.tube("arm", side), sl, {{arm.m("shoulder", 0.1), el - 0.012 / AL, (270 + (a - 270) * 0.6) * DEG, a * DEG}}, {.width = 0.0024});
      });
      // the hood: a V of its lining in front, a long bag of it down the back
      const double G = O + 0.008;
      for (const double s : {1, -1}) {
        List<Pt> P = mapped(spread(0, 1, 16), [&](double f) { return on(t, lerp(t.m("chest", 0.0), t.m("neckBase", -0.002), pow(f, 0.7)), FRONT + s * lerp(0.05, 1.9, pow(f, 1.25)), G); });
        ribbon(c.m("main"), P, 0.021, 0.005, torsoSkin(c));
        for (Pt& q : P) q.p.add(Vec3(0, 0.012, 0)).addScaledVector(q.n, 0.003);
        ribbon(c.m("edge"), P, 0.0075, 0.005, torsoSkin(c));
      }
      struct Layer { const char* channel; double k, up, deep; };
      for (const Layer& o : {Layer{"main", 1, 0, 1}, Layer{"lining", 0.66, 0.006, 0.86}, Layer{"edge", 0.82, 0.003, 0.86}})
        sheet(c.m(o.channel), 18, 14, [&](double u, double v, Vec3& q) {
          const double x = u * 2 - 1, w = lerp(0.95, 0.42, pow(v, 0.8)) * o.k * (1 - 0.35 * smoothstep(0.9, 1, v));
          const double y = lerp(t.m("neckBase", 0.0), t.m("waist", -0.01), v * o.deep * (1 - 0.06 * x * x)), th = BACK + x * w;
          q = on(t, y, th, fit(th, y) + 0.005 + o.up + 0.016 * (1 - x * x) * sin(PI * min(1, v * 1.1 + 0.05))).p;
        }, torsoSkin(c), Vec3(0, 0, -1));
    },
  });

  registerPart({
    .id = "mortarboard",
    .slot = "hat",
    .filed = filed("renaissance-modern europe | modern"),
    .label = "Square cap",
    .about = "A black skull cap with a square board on top of it, one corner to the front, and a tassel from a button in the middle that is on one side before and on the other side after. Thrown in the air once, and then looked for.",
    .walks = {"learned", "townsfolk"},
    .channels = {{"main", {.label = "Cloth", .color = "#17161b", .kind = "felt"}}, {"tassel", {.label = "Tassel", .color = "#d9b04a", .kind = "braid"}}},
    .hat = HatDef{.line = 0.72, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c) - 0.01, g = gapOf(c, line - 0.02) + 0.002;
      const Skin& hd = c.rigid(Head);
      dome(c, "main", [=](double th) { return line - 0.035 * hair::near(th, BACK, 2.2); }, g, {}, 40, 14);
      hoop(c, "main", line - 0.004, line + 0.03, g + 0.001, 0.002);
      // the board: a point of it at x to one corner and z to the next, each -1 … 1
      const Vec3 top = onHead(c, 1, 0, g).p;
      const double W = 0.147 * hs;
      const Vec3 C(0, top.y + 0.007 * hs, Vec3(0, 0, 0).applyMatrix4(bandFrame(c, line, g, {.tilt = -3})).z + 0.004);
      const auto P = [&](double x, double z, double y = 0) {
        const double sag = c.ragged() ? -0.02 * pow(max(0, x), 2) : 0;
        return Vec3(C.x + ((x - z) / SQRT2) * W, C.y + y + sag + 0.1 * -0.05 * (x + z) * W, C.z + ((x + z) / SQRT2) * W);
      };
      for (const double s : {1, -1}) sheet(c.m("main"), 6, 6, [&](double u, double v, Vec3& q) { q = P(s > 0 ? u * 2 - 1 : 1 - u * 2, v * 2 - 1, s * 0.0028 * hs); }, [&] { return hd; }, Vec3(0, s, 0));
      const V2 corners[] = {{-1, -1}, {1, -1}, {1, 1}, {-1, 1}};
      List<Vec3> rim;
      for (int i = 0; i < 4; i++) {
        const V2 &from = corners[i], &to = corners[(i + 1) % 4];
        for (const double f : {0.02, 0.5, 0.98}) rim.push_back(P(lerp(from[0], to[0], f), lerp(from[1], to[1], f)));
      }
      sweep(c.m("main"), rim, 0.0034 * hs, hd, {.closed = true, .cols = 6});
      lathe(c.m("main"), {{0.055 * hs, -0.034 * hs}, {0.06 * hs, -0.012 * hs}, {0.064 * hs, -0.001 * hs}}, xf({C.x, C.y, C.z}), hd, {.cols = 20});
      if (c.torn()) return;
      ball(c.m("tassel"), xf({C.x, C.y + 0.004 * hs, C.z}, {0, 0, 0}, {0.0085 * hs, 0.0045 * hs, 0.0085 * hs}), hd, {.rows = 4, .cols = 10});
      const Vec3 over = P(0.98, 0.2, 0.004 * hs), down = over.clone().add(Vec3(0.006 * hs, -0.012 * hs, 0)), end = down.clone().add(Vec3(0, -0.05 * hs, 0));
      sweep(c.m("tassel"), {P(0, 0, 0.005 * hs), P(0.5, 0.1, 0.005 * hs), over, down, end}, 0.0022 * hs, hd, {.cols = 5});
      lathe(c.m("tassel"), {{0, -0.056 * hs}, {0.0105 * hs, -0.056 * hs}, {0.0078 * hs, -0.02 * hs}, {0.0062 * hs, -0.01 * hs}, {0.0076 * hs, -0.004 * hs}, {0.003 * hs, 0.002 * hs}}, xf(end.toArray()), hd, {.cols = 10});
    },
  });

  registerPart({
    .id = "beesuit",
    .slot = "top",
    .filed = filed("steam-modern europe americas | modern wasteland"),
    .label = "Beekeeper's smock",
    .about = "A loose smock of thick white cotton with elastic at the hem and the wrists, a zip round the collar for the hood and one big pocket on the breast that holds the hive tool and a tin of sweets: white, because the bees take anything dark for a bear.",
    .walks = {"labourer", "townsfolk", "learned"},
    .tags = {"ease", "sleeves", "thicksleeves"},
    .channels = {{"main", {.label = "Cotton", .color = "#efece0"}}, {"trim", {.label = "Elastic & zip", .color = "#c9a24a", .kind = "knit"}}, {"tool", {.label = "Hive tool", .color = "#b8402e", .kind = "metal"}}, {"ink", ink("#7a7566")}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.004, hem = t.m("hips", -0.01), collar = t.m("neckBase", 0.0);
      const Ease e = torsoEase(c, 0.6);
      const Fit fit = [=, chest = t.m("chest")](double th, double tt) { return O + e(th, tt) + 0.012 * sin(PI * clamp((tt - hem) / (chest - hem), 0, 1)) + 0.0014 * sin(th * 6); };
      const Line neck = [=] { return collar; };
      bodice(c, "main", hem, neck, [=](double, double th, double tt) { return fit(th, tt); });
      band(c, "main", t, hem - 0.003 / L, hem + 0.026 / L, O, 0.005, {.cols = 72, .offset = [=](double k, double th) { return O + 0.005 * sqrt(max(0, sin(PI * k))) + 0.001 * cos(th * 30); }});
      band(c, "trim", t, collar - 0.004 / L, collar + 0.014 / L, O + 0.001, 0.004, {.tear = false});
      strokes(c, "trim", t, [=](double th, double tt) { return fit(th, tt) + 0.0016; }, {{hem + 0.02 / L, collar, FRONT, FRONT}}, {.width = 0.004, .taper = false, .n = 30});
      bodyLines(c, "ink", fit, hem + 0.02 / L, {.front = 0});
      // the pocket, and what sticks out of it
      const double y0 = t.m("chest", -0.1), y1 = t.m("chest", -0.005), m = FRONT + 0.52;
      patch(c, "main", t, y0, y1, m - 0.29, m + 0.29, [=](double, double th, double tt) { return fit(th, tt); }, 0.006, 5);
      strokes(c, "ink", t, [=](double th, double tt) { return fit(th, tt) + 0.0062; }, {{y1 - 0.01 / L, y1 - 0.01 / L, m - 0.29, m + 0.29}}, {.width = 0.0014, .taper = false, .n = 10});
      if (!c.torn()) {
        const Vec3 a = on(t, y1 - 0.02 / L, m + 0.08, fit(m, y1) + 0.004).p, b = on(t, y1 + 0.035 / L, m + 0.08, fit(m, y1) + 0.008).p;
        sweep(c.m("tool"), {a, b, b.clone().add(Vec3(-0.004, 0.012, -0.006))}, Girth(0.0085, 0.0018), skinAt(t, y1), {.cols = 6, .caps = true, .up = X});
      }
      const double w = arm.m("wrist", 0.0);
      const Fit sl = fitted(c, O, {.tight = 0.008, .slack = 0.012, .folds = 0.004});
      fittedSleeves(c, "main", w, [=](double th, double tt) { return sl(th, tt) + 0.005 * smoothstep(w - 0.08 / AL, w - 0.035 / AL, tt) * (1 - smoothstep(w - 0.03 / AL, w, tt)); }, {.ink = "ink", .neck = neck});
      cuffs(c, "main", w, sl(0, w) - 0.002, 0.024, 0.004);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", -0.01), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "beeveil",
    .slot = "hat",
    .filed = filed("steam-modern europe americas | modern wasteland"),
    .label = "Beekeeper's hat & veil",
    .about = "A straw hat with a wide brim and a black net hung from the edge of it all the way round, held off the face by two hoops and tied down over the shoulders. From inside one sees the bees very well.",
    .walks = {"labourer", "townsfolk", "learned"},
    .tags = {"hood-up"},
    .channels = {{"main", {.label = "Straw", .color = "#d9c48a", .kind = "straw"}}, {"net", {.label = "Net", .color = "#1c1c1e", .kind = "glass", .opacity = 0.42}}, {"hoops", {.label = "Hoops & skirt", .color = "#efece0"}}},
    .hat = HatDef{.line = 0.71, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.003, R = 0.182 * hs, sh = topGap(c) + 0.03;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line, g, {.tilt = -3});
      lathe(c.m("main"), {{1.03, -0.004}, {1.02, 0.05}, {0.96, 0.088}, {0.72, 0.108}, {0, 0.112}}, m, hd, {.cols = 34});
      const Vec3 mid = Vec3(0, 0, 0).applyMatrix4(m);
      const double top = mid.y + 0.002 * hs, low = c.d.shoulderY + sh + 0.02, sq = 1.1;
      for (const double s : {1, -1})
        sheet(c.m("main"), 48, 5, [&](double u, double v, Vec3& q) {
          const double a = (s > 0 ? -u : u) * TAU, r = lerp(0.072 * hs, R, v);
          q.set(r * cos(a), top - 0.013 * hs * v * v + s * 0.0016, mid.z + r * sq * sin(a));
        }, [&] { return hd; }, Y.clone().multiplyScalar(s));
      // the net: see-through, a few of its folds drawn
      const auto at = [&](double a, double v) {
        const double y = lerp(top - 0.014 * hs, low, v), r = R * (1 - 0.06 * v) * (1 + 0.014 * sin(a * 9 + v * 4));
        return Vec3(r * cos(a), y, mid.z + r * sq * sin(a) + 0.012 * v);
      };
      sheet(c.m("net"), 72, 8, [&](double u, double v, Vec3& q) { q = at(-u * TAU, v); }, [&] { return hd; }, [&](const Vec3& p) { return Vec3(p.x, 0, p.z - mid.z).normalize(); });
      for (const double v : {0.02, 0.5}) sweep(c.m("hoops"), mapped(ring(TAU, 44), [&](double a) { return at(a, v); }), 0.0026 * hs, hd, {.closed = true, .cols = 5});
      // the skirt of it, over the shoulders
      for (const double s : {1, -1})
        sheet(c.m("hoops"), 56, 6, [&](double u, double v, Vec3& q) {
          const double a = (s > 0 ? -u : u) * TAU, w = abs(cos(a));
          const Vec3 p = at(a, 1);
          q.set(p.x * lerp(1, 1.24, v), low - v * 0.055 - 0.03 * w * v, mid.z + (p.z - mid.z) * lerp(1, 1.03, v));
          q.y += s * 0.001;
        }, [&] { return c.rigid(Chest); }, Vec3(0, s, 0));
    },
  });

  registerPart({
    .id = "barwig",
    .slot = "hat",
    .filed = filed("renaissance-modern europe | modern"),
    .label = "Short wig of the bar",
    .about = "A small grey horsehair wig that sits on top of the hair like a hat a size too small: a frizzed crown, three rows of stiff curls behind each ear and two thin tails with a loop at the back. The older and yellower it is, the more cases it has lost.",
    .walks = {"learned", "gentry"},
    .channels = {{"main", {.label = "Horsehair", .color = "#dcd4c0", .kind = "hair"}}, {"ink", ink("#7a715c")}},
    .hat = HatDef{.line = 0.74, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.02) + 0.006 * hs;
      const Skin& hd = c.rigid(Head);
      const auto edge = [=](double th) { return lerp(line - 0.3, line - 0.005, pow(hair::near(th, FRONT, 1.7), 0.5)); };
      dome(c, "main", edge, [=](double k, double th) { return g + 0.0024 * hs * sin(k * 30 + th * 3) * (1 - 0.6 * k) + 0.002 * hs * sin(th * 24) * (1 - k); }, {}, 60, 26);
      sweep(c.m("main"), mapped(spread(-1.25, 1.25, 22), [&](double x) { return onHead(c, edge(FRONT + x) + 0.006, FRONT + x, g).p; }), 0.0058 * hs, hd, {.cols = 6, .caps = true});
      const auto roll = [&](double t, double th, double w, double r) {
        const Pt q = onHead(c, t, th, g + 0.006 * hs);
        const Vec3 d = Vec3(-q.n.z, 0, q.n.x).normalize(), a = q.p.clone().addScaledVector(d, -w), z = q.p.clone().addScaledVector(d, w);
        sweep(c.m("main"), {a, q.p, z}, [=](double f) { return r * (0.9 + 0.1 * sin(PI * f)); }, hd, {.cols = 9, .caps = true});
        for (const Vec3& e : {a, z}) ball(c.m("ink"), xf(e.toArray(), {0, 0, 0}, 0.0042 * hs), hd, {.rows = 4, .cols = 6});
      };
      for (const double s : {1, -1})
        for (int i = 0; i < 3; i++)
          for (int j = 0; j < 2; j++)
            if (!(c.torn() && i == 2 && s > 0)) roll(line - 0.12 - i * 0.075, FRONT + s * (1.62 + j * 0.56), 0.0235 * hs, 0.0125 * hs);
      // the two tails
      const Vec3 nape = onHead(c, line - 0.32, BACK, g + 0.004 * hs).p;
      for (const double s : {1, -1}) {
        const double x = s * 0.0125 * hs;
        const Vec3 a = nape.clone().add(Vec3(x, 0.02 * hs, -0.004)), e = a.clone().add(Vec3(x * 0.6, -0.085 * hs, -0.016 * hs));
        sweep(c.m("main"), {a, a.clone().add(Vec3(x * 0.4, -0.04 * hs, -0.012 * hs)), e}, 0.0052 * hs, hd, {.cols = 6, .caps = true});
        sweep(c.m("main"), mapped(ring(TAU, 12), [&](double q) { return e.clone().add(Vec3(0.0085 * hs * sin(q), -0.012 * hs + 0.012 * hs * cos(q), 0)); }), 0.0034 * hs, hd, {.closed = true, .cols = 5});
      }
    },
  });

  // ------------------------------------------------------------------------------------------------ the match

  registerPart({
    .id = "wrestlesinglet",
    .slot = "top",
    .filed = filed("machine-modern | scifi"),
    .label = "Wrestler's singlet",
    .about = "One piece of stretch from the middle of the thighs to two narrow straps, cut so low under the arms that there is nothing there to take hold of, a stripe down each side: it hides nothing, and least of all what one had for dinner.",
    .walks = {"performer", "guard", "labourer"},
    .tags = {"lowneck", "fitted", "hips"},
    .channels = {{"main", {.label = "Stretch", .color = "#a8242c", .kind = "knit"}}, {"side", {.label = "Side stripe", .color = "#f2efe6", .kind = "knit"}}, {"trim", {.label = "Binding", .color = "#24232a", .kind = "knit"}}, {"ink", ink("#4a1216")}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& leg = c.t.legL;
      const double L = t.length, LL = leg.length, O = LAYER.under + 0.0026, low = t.m("belt", 0.0), end = leg.m("hip", 0.2);
      const StrapLine line = strapLine(c, 0.18, 0.13, 0.12, 0.92, 0.036);
      const Fit fit = [=, e = topEase(c), swell = breast(c)](double th, double tt) { return O + 0.8 * e(th, tt) + swell(th, tt); };
      seat(c, "main", O, 0);
      bodice(c, "main", low, line, [=](double, double th, double tt) { return fit(th, tt); });
      trouserLegs(c, "main", end, O, 0.003, finer(leg, leg.m("hip", 0.05), 26, 0.12));
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = outer(sgn);
        band(c, "trim", tube, end - 0.014 / LL, end + 0.002 / LL, O, 0.0018, {.tear = false});
        c.loft("side", tube, {.from = leg.m("hip", -0.02), .to = end - 0.015 / LL, .rows = 14, .cols = 6, .theta = V2{o - 0.36, o + 0.36}, .offset = O + 0.0011, .tear = false});
      });
      for (const double a : {0.0, PI}) c.loft("side", t, {.from = t.m("hips", -0.02), .to = [=](double th) { return line(th) - 0.01 / L; }, .rows = 20, .cols = 6, .theta = V2{a - 0.34, a + 0.34}, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0011; }, .tear = false});
      edging(c, "trim", line, O + 0.0014, 0.003);
      bustLines(c, "ink", fit);
      if (!c.torn()) {
        const double y = t.m("chest", -0.06);
        const Pt q = on(t, y, FRONT, fit(FRONT, y) + 0.0008);
        ball(c.m("side"), facing(q.p, q.n, {0.027, 0.03, 0.0018}), skinAt(t, y), {.rows = 3, .cols = 16});
        ball(c.m("trim"), facing(q.p, q.n, {0.0175, 0.02, 0.0028}), skinAt(t, y), {.rows = 3, .cols = 4});
      }
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("belt", 0.0), c.t.torso.m("chest", -0.07)), {seatCover(c, c.t.torso.m("belt"))}, legCover(c.t.legL.m("hip", 0.2))); },
  });

  registerPart({
    .id = "refshirt",
    .slot = "top",
    .filed = filed("machine-modern | scifi wasteland"),
    .label = "Referee's shirt",
    .about = "A shirt in upright stripes of black and white so that nobody passes to it, a black collar, a pocket with two cards in it, a yellow and a red. It is the only one on the field that everybody agrees about.",
    .walks = {"guard", "townsfolk", "performer"},
    .tags = {"ease", "halfsleeves"},
    .channels = {{"main", {.label = "White", .color = "#f4f2ea", .kind = "knit"}}, {"stripe", {.label = "Black", .color = "#1b1b20", .kind = "knit"}}, {"card", {.label = "Card", .color = "#f0c43a", .kind = "plastic"}}, {"card2", {.label = "Second card", .color = "#d8342a", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.001, hem = t.m("hips", 0.03);
      const Fit fit = [=, e = torsoEase(c)](double th, double tt) { return O + e(th, tt); };
      const Line neck = neckline(c);
      const int N = 13;
      bodice(c, "main", hem, neck, [=](double, double th, double tt) { return fit(th, tt); });
      for (int i = 0; i < N; i++) {
        const double a = FRONT + ((i + 0.5) / N) * TAU;
        c.loft("stripe", t, {.from = hem, .to = [=](double th) { return neck(th) - 0.003 / L; }, .rows = 30, .cols = 4, .theta = V2{a - (0.26 * TAU) / N, a + (0.26 * TAU) / N}, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0009; }});
      }
      turnCollar(c, "stripe", O + 0.001, {.leaf = 0.036, .point = 0.018});
      band(c, "stripe", t, hem - 0.001 / L, hem + 0.012 / L, 0, 0, {.steps = 2, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0016; }});
      bodyLines(c, "ink", fit, hem, {.front = 0});
      // the pocket and its cards
      const double m = FRONT + 0.5, y1 = t.m("chest", 0.02), y0 = y1 - 0.075 / L;
      patch(c, "main", t, y0, y1, m - 0.23, m + 0.23, [=](double, double th, double tt) { return fit(th, tt) + 0.0008; }, 0.0034, 4);
      strokes(c, "ink", t, [=](double th, double tt) { return fit(th, tt) + 0.0046; }, {{y1 - 0.004 / L, y1 - 0.004 / L, m - 0.23, m + 0.23}}, {.width = 0.0014, .taper = false, .n = 8});
      const auto card = [&](const char* channel, double x, double h, double o) {
        const Pt q = on(t, y1 + 0.004 / L, m + x, fit(m, y1) + o);
        ball(c.m(channel), facing(q.p, q.n, {0.0155, h, 0.0014}), skinAt(t, y1), {.rows = 3, .cols = 8, .warp = squared(0.72)});
      };
      if (!c.ragged()) card("card2", 0.05, 0.021, 0.0022);
      card("card", -0.03, 0.016, 0.0032);
      const double end = arm.m("bicep", 0.03);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.005, .slack = 0.002});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        for (int i = 0; i < 5; i++) {
          const double a = 90 * DEG + (i / 5.0) * TAU;
          c.loft("stripe", tube, {.from = arm.m("shoulder", 0.012), .to = end, .rows = 14, .cols = 4, .theta = V2{a - 0.3, a + 0.3}, .offset = [=](double, double th, double tt) { return sl(th, tt) + 0.001; }, .tear = false});
        }
        band(c, "stripe", tube, end - 0.012 / AL, end + 0.001 / AL, sl(0, end) + 0.0008, 0.0016, {.tear = false});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("bicep", 0.03))); },
  });

  registerPart({
    .id = "cheertop",
    .slot = "top",
    .filed = filed("modern americas | modern"),
    .label = "Cheerleader's top",
    .about = "A sleeveless shell in the colours of the school that stops above the waist, two chevrons down the front with a letter between them that could be any school's, over a long-sleeved bodysuit when it is November.",
    .walks = {"performer", "townsfolk"},
    .frame = "feminine",
    .tags = {"fitted", "crop"},
    .channels = {{"main", {.label = "Shell", .color = "#1f3f8a"}}, {"stripe", {.label = "Chevrons", .color = "#f4f2ea"}}, {"second", {.label = "Second chevron & letter", .color = "#f0b62c"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top - 0.001, hem = t.m("waist", 0.0);
      const Fit fit = [=] { return O; };
      const StrapLine line = strapLine(c, 0.12, 0.05, 0.03, 0.96, 0.055);
      const auto V = [=](double th, double y) { return y + (0.06 * min(1, fromMiddle(th) / 1.1)) / L; };
      bodice(c, "main", hem, line, O);
      edging(c, "stripe", line, O + 0.0006, 0.0034);
      band(c, "stripe", t, hem - 0.001 / L, hem + 0.014 / L, O, 0.002, {.tear = false});
      band(c, "second", t, hem + 0.018 / L, hem + 0.025 / L, O, 0.0016, {.tear = false});
      struct Chevron { const char* channel; double y, w; };
      for (const Chevron& o : {Chevron{"stripe", 0.0, 0.02}, Chevron{"second", 0.027, 0.009}}) {
        const double lo = t.m("chest", -0.075 + o.y), hi = t.m("chest", -0.075 + o.y + o.w);
        c.loft(o.channel, t, {.from = [=](double th) { return min(V(th, lo), line(th) - 0.004 / L); }, .to = [=](double th) { return min(V(th, hi), line(th) - 0.003 / L); }, .cols = 66, .steps = 3, .offset = O + 0.0013, .tear = false});
      }
      // a letter: an A, for any of them
      if (!c.torn()) {
        const double y0 = t.m("chest", -0.035), h = 0.052 / L;
        struct Bar { V2 from, to; };
        for (const Bar& o : {Bar{{-0.5, 0}, {0, 1}}, Bar{{0.5, 0}, {0, 1}}, Bar{{-0.3, 0.36}, {0.3, 0.36}}})
          piping(c, "second", t, [&](double f) { return V2{y0 + lerp(o.from[1], o.to[1], f) * h, FRONT - lerp(o.from[0], o.to[0], f) * 0.3}; }, O - 0.0035, 0.0072, 10, 6);
      }
      bustLines(c, "ink", fit);
      strokes(c, "ink", t, fit, {{hem + 0.03 / L, line(BACK) - 0.01 / L, BACK, BACK}}, {.width = 0.0014, .taper = false, .n = 10});
    },
    .covers = [](Ctx& c) { return List<Cover>{torsoCover(c, c.t.torso.m("waist", 0.0), c.t.torso.m("chest", -0.02))}; },
  });

  registerPart({
    .id = "cheerskirt",
    .slot = "bottom",
    .filed = filed("modern americas | modern"),
    .label = "Short pleated skirt",
    .about = "A very short skirt of box pleats with the second colour down inside every one of them, so that it changes colour when its wearer jumps, and shorts under it.",
    .walks = {"performer", "townsfolk"},
    .frame = "feminine",
    .channels = {{"main", {.label = "Skirt", .color = "#1f3f8a"}}, {"inner", {.label = "Inside the pleats", .color = "#f4f2ea"}}, {"trim", {.label = "Band & hem", .color = "#f0b62c"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double top = t.m("belt", 0.02), O = LAYER.bottom;
      const int n = 14;
      const SkirtOpts shape{.top = t.sOf(top), .hem = c.d.hipY - (c.torn() ? 0.06 : 0.115), .offset = O, .flare = 0.3, .pleats = n, .pleatDepth = 0.013, .sharp = true, .rows = 7, .cols = 126, .clear = 0.02, .crease = 0.01};
      underBriefs(c, "main");
      skirt(c, "main", shape);
      for (int i = 0; i < n; i++) {
        const double a = FRONT + (double(i) / n) * TAU;
        skirt(c, "inner", shape.with({.theta = V2{a - 0.045, a + 0.045}, .cols = 3, .range = V2{0.22, 0.985}, .extra = 0.0014, .lip = 0}));
      }
      skirt(c, "trim", shape.with({.range = V2{0.9, 0.95}, .extra = 0.0022, .lip = 0}));
      band(c, "trim", t, top - 0.004, top + 0.014, O, 0.003, {.tear = false});
    },
    .covers = underBriefsCovers,
  });

  // ------------------------------------------------------------------------------------------------ after dark

  registerPart({
    .id = "glowbands",
    .slot = "arms",
    .filed = filed("modern scifi | wasteland"),
    .label = "Glow bands",
    .about = "Rings of plastic that were cracked over a knee at midnight and light up from inside, five on one arm and three on the other, in every colour there is. By noon they are grey, and still on.",
    .walks = {"performer", "townsfolk", "rogue"},
    .channels = {{"main", {.label = "Green", .color = "#7dff5a", .kind = "glow"}}, {"second", {.label = "Pink", .color = "#ff4fc0", .kind = "glow"}}, {"third", {.label = "Blue", .color = "#4fc8ff", .kind = "glow"}}, {"clip", {.label = "Joints", .color = "#e8e8ea", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const Tube& arm = c.t.armL;
      const double g = (c.has("top", "sleeves") ? topLayer(c) : 0.003) + 0.003;
      const char* const colours[] = {"main", "second", "third"};
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const int n = (sgn > 0 ? 5 : 3) - (c.ragged() ? 1 : 0);
        for (int i = 0; i < n; i++) {
          const double h = 0.022 + i * 0.0165, tilt = 0.003 * sin(i * 2.1 + sgn);
          piping(c, colours[(i + (sgn > 0 ? 0 : 1)) % 3], tube, [&](double f) { return V2{arm.m("wrist", -h - tilt * cos(f * TAU + i)), 0.2 + f * (TAU - 0.4)}; }, g, 0.005, 30, 7);
          const Pt q = on(tube, arm.m("wrist", -h - tilt * cos(i)), 0, g);
          const Vec3 d = Vec3().crossVectors(q.n, X).normalize();
          sweep(c.m("clip"), {q.p.clone().addScaledVector(d, -0.008), q.p.clone().addScaledVector(d, 0.008)}, 0.0045, skinAt(tube, arm.m("wrist", -h)), {.cols = 7, .caps = true});
        }
      });
    },
  });

  registerPart({
    .id = "mimeface",
    .slot = "marks",
    .filed = filed("machine-modern europe | modern"),
    .label = "Face of a mime",
    .about = "What is drawn on a face that has been painted white: thin brows high up on the forehead, a black stroke down through each eye that ends in a point on the cheek, one small tear. The white is the skin colour one gives it. It says everything but words.",
    .walks = {"performer"},
    .channels = {{"main", {.label = "Black", .color = "#1a181c", .kind = "cloth"}}, {"tear", {.label = "Tear", .color = "#3a6ab0", .kind = "cloth"}}},
    .build = [](Ctx& c) {
      const Tube& head = c.t.head;
      const double H = head.length, e = head.m("eyes"), br = head.m("brow");
      // a stroke that starts `w` wide on either side and ends in a point
      const auto taper = [&](double y0, double y1, double m, double w) {
        for (int i = 0; i < 6; i++) {
          const double k = w * (1 - ((i + 0.5) / 6) * 0.86), a = lerp(y0, y1, i / 6.0), b = lerp(y0, y1, (i + 1) / 6.0);
          skinPatch(c, "main", TubeName::head, min(a, b), max(a, b), {m - k, m + k}, 2);
        }
      };
      for (const double s : {1, -1}) {
        const double m = FRONT + s * 0.42;
        taper(e - 0.016 / H, e - 0.05 / H, m, 0.036);
        taper(e + 0.013 / H, e + 0.026 / H, m, 0.03);
        const auto brow = [&](double f) { return V2{br + (0.017 + 0.014 * sin(PI * f)) / H, FRONT + s * lerp(0.2, 0.66, f)}; };
        for (int i = 0; i < 6; i++) {
          const V2 a = brow(i / 6.0), b = brow((i + 1) / 6.0);
          skinLines(c, "main", TubeName::head, {{a[0], b[0], a[1], b[1]}}, 0.0021);
        }
      }
      skinPatch(c, "tear", TubeName::head, e - 0.066 / H, e - 0.057 / H, {FRONT + 0.39, FRONT + 0.45}, 3);
    },
  });

  // ------------------------------------------------------------------------------------------------ inside something large

  registerPart({
    .id = "mascotsuit",
    .slot = "top",
    .filed = filed("modern | horror"),
    .label = "Mascot suit, body",
    .about = "The body of a big friendly animal of no particular kind: thick plush over foam, a pear of a stomach in a paler colour, arms like bolsters. Inside it is forty degrees and somebody who needed the money.",
    .walks = {"performer"},
    .tags = {"outer", "thicksleeves", "longsleeve"},
    .channels = furAnd({{"ink", ink("#6a3f1c")}}),
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, hem = t.m("hips", -0.02), O = 0.03, low = t.m("hips", -0.06), high = t.m("chest", 0.05), waist = t.m("waist");
      const Fit fit = [=](double th, double tt) { return O + 0.05 * sin(PI * clamp((tt - low) / (high - low), 0, 1)) * (0.75 + 0.5 * near(th, FRONT, 1.7)) + shag(th, tt); };
      const Line neck = [n = t.m("neckBase", 0.01)] { return n; };
      bodice(c, "main", hem, neck, [=](double, double th, double tt) { return fit(th, tt); }, {}, 40, 72);
      seat(c, "main", O - 0.004, 0.01);
      const auto oval = [](double th) { return sqrt(max(0, 1 - pow((th - FRONT) / 0.98, 2))); };
      c.loft("pale", t, {.from = [=](double th) { return lerp(waist, hem + 0.01 / L, oval(th)); }, .to = [=, chest = t.m("chest", 0.03)](double th) { return lerp(waist, chest, oval(th)); }, .rows = 26, .cols = 24, .theta = V2{FRONT - 0.975, FRONT + 0.975}, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0035; }, .tear = false});
      const double w = arm.m("wrist", 0.0), root = arm.m("shoulder");
      const Fit sl = [=](double th, double tt) { return 0.024 + 0.014 * sin(PI * clamp((tt - root) / (w - root), 0, 1)) + shag(th, tt * 1.7); };
      fittedSleeves(c, "main", w, sl, {.lip = 0.01, .neck = neck});
      for (const double y : {0.045, 0.02}) strokes(c, "ink", t, [=](double th, double tt) { return fit(th, tt) + 0.0038; }, {{t.m("waist", y - 0.06), t.m("waist", y - 0.06), FRONT - 0.05, FRONT + 0.05}}, {.width = 0.003, .n = 5});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", -0.02), c.t.torso.m("collar", 0.0)), {seatCover(c, c.t.torso.m("belt"))}, armCover(c.t.armL.m("wrist", -0.01))); },
  });

  registerPart({
    .id = "mascotlegs",
    .slot = "bottom",
    .filed = filed("modern | horror"),
    .label = "Mascot suit, legs",
    .about = "Two thick legs of plush that walk as if through snow, and a short round tail behind.",
    .walks = {"performer"},
    .tags = {"bulky", "trousers"},
    .channels = furAnd({{"ink", ink("#6a3f1c")}}),
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& leg = c.t.legL;
      const double end = leg.m("ankle", -0.004), knee = leg.m("knee"), hips = t.m("hips", 0.0);
      const Ease fold = creases(leg, knee, BACK, 0.007);
      seat(c, "main", 0.02, 0.02);
      trouserLegs(c, "main", end, [=](double, double th, double tt) {
        const double k = clamp(tt / end, 0, 1);
        return 0.017 + 0.021 * pow(sin(PI * pow(k, 0.85)), 0.7) * (0.8 + 0.4 * near(th, BACK, 2)) + 0.012 * k + (tt > 0 ? fold(th, tt) : 0) + shag(th, tt * 1.4);
      }, 0.012, finer(leg, knee, 30, 0.14));
      const Pt q = on(t, hips, BACK, 0.055);
      ball(c.m("pale"), facing(q.p, q.n, {0.062, 0.062, 0.056}), skinAt(t, hips), {.rows = 10, .cols = 16, .warp = [](Vec3& p) { p.multiplyScalar(1 + 0.05 * sin(p.x * 11 + p.y * 9)); }});
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.0)), legCover(c.t.legL.m("ankle", -0.004))); },
  });

  registerPart({
    .id = "mascothead",
    .slot = "hat",
    .filed = filed("modern | horror"),
    .label = "Mascot head",
    .about = "A head as wide as the shoulders with round ears, a great pale muzzle, a nose like a bun and a smile that does not go away; whoever is in there looks out through the mouth. Taken off it sits on a bench and goes on smiling.",
    .walks = {"performer"},
    .tags = {"rigid"},
    .channels = furAnd({{"dark", {.label = "Nose, pupils & smile", .color = "#1c1a1d", .kind = "plastic"}}, {"eye", {.label = "Eyes", .color = "#fbfaf4", .kind = "plastic"}}, {"blush", {.label = "Cheeks", .color = "#e8705a", .kind = "felt"}}}),
    .hat = HatDef{.hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Vec3 chin = onHead(c, 0, 0, 0).p, top = onHead(c, 1, 0, 0).p;
      const Vec3 C(0, (chin.y + top.y) / 2 + 0.03 * hs, onHead(c, c.t.head.m("ears"), 0, 0).p.z + 0.012 * hs);
      const V3 R{0.205 * hs, 0.195 * hs, 0.19 * hs};
      // a place on the big ball and the way out of it there, by how far round and how high up
      const auto at = [&](double az, double el, double k = 1) { return Vec3(C.x + R[0] * k * sin(az) * cos(el), C.y + R[1] * k * sin(el), C.z + R[2] * k * cos(az) * cos(el)); };
      const auto out = [&](double az, double el) { return Vec3(sin(az) * cos(el) / R[0], sin(el) / R[1], (cos(az) * cos(el)) / R[2]).normalize(); };
      const auto put = [&](const char* channel, double az, double el, double k, const V3& r, const BallOpts& o = {.rows = 10, .cols = 18}) { ball(c.m(channel), facing(at(az, el, k), out(az, el), {r[0] * hs, r[1] * hs, r[2] * hs}), hd, o); };
      ball(c.m("main"), xf(C.toArray(), {0, 0, 0}, R), hd, {.rows = 26, .cols = 40, .warp = [](Vec3& p) {
        p.multiplyScalar(1 + 0.012 * sin(p.x * 16 + p.y * 9) + 0.01 * sin(p.z * 21 - p.y * 13) + 0.06 * max(0, -p.y) * max(0, 1 - abs(p.y)));
      }});
      for (const double s : {1, -1}) {
        if (c.torn() && s < 0) continue;
        const Vec3 e = at(s * 0.92, 0.86, 1.06), way = Vec3(s * 0.25, 0.1, 1).normalize();
        ball(c.m("main"), facing(e, way, {0.068 * hs, 0.068 * hs, 0.034 * hs}), hd, {.rows = 10, .cols = 18});
        ball(c.m("pale"), facing(e.clone().add(Vec3(-s * 0.004, -0.002, 0.018 * hs)), way, {0.044 * hs, 0.044 * hs, 0.022 * hs}), hd, {.rows = 8, .cols = 14});
      }
      // the muzzle, the nose, and the smile over them
      put("pale", 0, -0.28, 0.9, {0.112, 0.085, 0.082}, {.rows = 14, .cols = 26});
      const Vec3 tip = at(0, -0.12, 1.0).add(Vec3(0, 0, 0.056 * hs));
      ball(c.m("dark"), facing(tip, Vec3(0, 0.25, 1).normalize(), {0.041 * hs, 0.028 * hs, 0.026 * hs}), hd, {.rows = 8, .cols = 14});
      const Vec3 o = at(0, -0.28, 0.9);
      const auto M = [&](double x, double y) {
        const double mz = sqrt(max(0.02, 1 - pow(x / 0.112, 2) - pow(y / 0.085, 2)));
        return Vec3(x * hs, o.y + y * 0.97 * hs, o.z + 0.083 * hs * mz + 0.0005 * hs);
      };
      for (const double s : {1, -1}) sweep(c.m("dark"), mapped(spread(0, 1, 10), [&](double f) { return M(s * 0.074 * f, -0.028 - 0.022 * sin(PI * f * 0.92) + 0.022 * f * f); }), [=](double f) { return 0.0062 * hs * (1 - 0.35 * f); }, hd, {.cols = 6, .caps = true});
      sweep(c.m("dark"), {M(0, 0.012), M(0, -0.008), M(0, -0.028)}, 0.005 * hs, hd, {.cols = 6, .caps = true});
      for (const double s : {1, -1}) {
        put("eye", s * 0.42, 0.24, 0.965, {0.036, 0.047, 0.017});
        const Vec3 p = at(s * 0.4, 0.225, 0.965).addScaledVector(out(s * 0.4, 0.225), 0.0125 * hs);
        ball(c.m("dark"), facing(p, out(s * 0.4, 0.225), {0.02 * hs, 0.028 * hs, 0.0075 * hs}), hd, {.rows = 7, .cols = 12});
        ball(c.m("eye"), facing(p.clone().add(Vec3(0.006 * hs, 0.011 * hs, 0.0065 * hs)), Y, 0.0052 * hs), hd, {.rows = 5, .cols = 7});
        sweep(c.m("dark"), mapped(spread(-1, 1, 7), [&](double u) { return at(s * 0.42 + u * 0.16, 0.56 - 0.05 * u * u, 1.02); }), [=](double f) { return 0.0075 * hs * sin(PI * (0.15 + 0.7 * f)); }, hd, {.cols = 6, .caps = true});
        put("blush", s * 0.78, -0.12, 0.985, {0.027, 0.02, 0.007});
      }
    },
  });

  registerPart({
    .id = "mascotpaws",
    .slot = "gloves",
    .filed = filed("modern | horror"),
    .label = "Mascot paws",
    .about = "Mittens as big as a pillow with four fat fingers' worth of plush and a pad on the palm: they wave well, and cannot open a door.",
    .walks = {"performer"},
    .channels = furAnd({{"pad", {.label = "Pads", .color = "#5a3a2a", .kind = "felt"}}}),
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const double hs = d.handLen / 0.172;
      struct Finger { double z, x, r; };
      c.sides([&](Side, double sgn, SideBone bone) {
        const Skin &hand = c.rigid(bone("Hand")), &fingers = c.rigid(bone("MiddleProximal")), &thumb = c.rigid(bone("ThumbProximal"));
        const auto at = [&](double x, double y, double z) { return V3{(d.wristX + x * hs) * sgn, d.shoulderY + y * hs, z * hs}; };
        ball(c.m("main"), xf(at(0.055, 0, 0), {0, 0, 0}, {0.072 * hs, 0.044 * hs, 0.062 * hs}), hand, {.rows = 12, .cols = 20});
        for (const Finger& f : {Finger{-0.036, 0.122, 0.029}, Finger{0.0, 0.135, 0.032}, Finger{0.036, 0.126, 0.03}}) {
          ball(c.m("main"), xf(at(f.x, 0, f.z), {0, 0, 0}, {0.036 * hs, 0.031 * hs, f.r * hs}), fingers, {.rows = 9, .cols = 14});
          ball(c.m("pad"), xf(at(f.x + 0.006, -0.0235, f.z), {0, 0, 0}, {0.0165 * hs, 0.0105 * hs, 0.0155 * hs}), fingers, {.rows = 6, .cols = 10});
        }
        ball(c.m("main"), xf(at(0.062, 0.0, 0.066), {0, sgn * -0.7, 0}, {0.038 * hs, 0.026 * hs, 0.026 * hs}), thumb, {.rows = 8, .cols = 12});
        ball(c.m("pad"), xf(at(0.058, -0.0385, 0), {0, 0, 0}, {0.034 * hs, 0.0085 * hs, 0.036 * hs}), hand, {.rows = 6, .cols = 14});
      });
    },
    .covers = [](Ctx& c) { return gloveCovers(c, 0); },
  });

  registerPart({
    .id = "mascotfeet",
    .slot = "boots",
    .filed = filed("modern | horror"),
    .label = "Mascot feet",
    .about = "Two plush feet the size of a small dog each, with three round toes and a rubber sole, worn over whatever shoes the person inside came in.",
    .walks = {"performer"},
    .channels = furAnd({{"sole", {.label = "Soles", .color = "#2a2724", .kind = "rubber"}}}),
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const double k = d.footLen / 0.272;
      struct Toe { double dx, r; };
      // flat where it stands
      const auto flat = [](double low) { return [=](Vec3& q) { if (q.y < low) q.y = low; }; };
      c.sides([&](Side, double sgn, SideBone bone) {
        const Skin &foot = c.rigid(bone("Foot")), &toes = c.rigid(bone("Toes"));
        const double x0 = sgn * d.hipX;
        const auto P = [&](double dx, double y, double z) { return V3{x0 + dx * k * sgn, y * k, z * k}; };
        ball(c.m("main"), xf(P(0.006, 0.058, 0.03), {0, 0, 0}, {0.078 * k, 0.062 * k, 0.12 * k}), foot, {.rows = 12, .cols = 20, .warp = flat(-0.72)});
        for (const Toe& o : {Toe{-0.044, 0.034}, Toe{0.006, 0.039}, Toe{0.056, 0.034}}) ball(c.m("main"), xf(P(o.dx, 0.042, 0.158 - abs(o.dx - 0.006) * 0.32), {0, 0, 0}, {o.r * k, 0.037 * k, 0.05 * k}), toes, {.rows = 9, .cols = 14, .warp = flat(-0.8)});
        ball(c.m("sole"), xf(P(0.006, 0.008, 0.05), {0, 0, 0}, {0.076 * k, 0.011 * k, 0.14 * k}), foot, {.rows = 5, .cols = 20});
      });
    },
    .covers = [](Ctx&) { return List<Cover>{{"footL", 0, 1}, {"footR", 0, 1}}; },
  });

  registerPart({
    .id = "ghostsheet",
    .slot = "top",
    .filed = filed("modern | medieval-modern horror"),
    .label = "Ghost's sheet, body",
    .about = "A bed sheet, white, with the crease from the cupboard still in it, that hangs from the shoulders over both arms to the shins: the rest of it is over the head. Whoever is under it says one word, and says it well.",
    .walks = {"performer", "townsfolk"},
    .tags = {"outer", "skirted", "longsleeve"},
    .channels = {{"main", {.label = "Sheet", .color = "#f3f2ee"}}, {"ink", ink("#9a9aa6")}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double AL = arm.length, O = LAYER.outer, waist = t.m("waist", -0.02);
      const Line neck = [n = t.m("neckBase", 0.0)] { return n; };
      const Fit fit = [=, e = torsoEase(c, 0.8), chest = t.m("chest", 0.04)](double th, double tt) { return O + e(th, tt) + 0.02 * (1 - smoothstep(waist, chest, tt)); };
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); });
      const SkirtOpts shape{.top = t.sOf(waist), .hem = c.torn() ? 0.34 : 0.17, .offset = fit(0, waist), .flare = 0.34, .pleats = 9, .pleatDepth = 0.026, .hemFn = [&c](double th) { return 0.045 * sin(th * 2 + 0.6) + (c.ragged() ? 0.05 * abs(sin(th * 5)) : 0); }, .rows = 18, .cols = 80, .stiff = 0.1, .clear = 0.05};
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, pleatLines(shape), {0.02, 0.95}, 0.008);
      // the arms: under the sheet, which hangs from them in a deep fold and ends past the fingers
      const double w = arm.m("wrist", 0.035);
      const Fit sl = [=, root = arm.m("shoulder", 0.02), el = arm.m("elbow")](double th, double tt) { return O - 0.002 + 0.012 + 0.075 * smoothstep(root, el, tt) * near(th, 270 * DEG, 1.35) + 0.014 * smoothstep(el, w, tt); };
      fittedSleeves(c, "main", w, sl, {.lip = 0.005, .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        for (const double a : {215, 250, 290, 325}) strokes(c, "ink", c.tube("arm", side), sl, {{arm.m("shoulder", 0.07), w - 0.02 / AL, (a < 270 ? 232 : 308) * DEG, a * DEG}}, {.width = 0.0026});
      });
      for (const double x : {-0.9, -0.35, 0.35, 0.9})
        for (const double m : {FRONT, BACK}) strokes(c, "ink", t, fit, {{t.m("chest", 0.03), waist, m + x * 0.8, m + x}}, {.width = 0.0024});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.02), c.t.torso.m("collar", -0.02)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.01))); },
  });

  registerPart({
    .id = "ghosthood",
    .slot = "hat",
    .filed = filed("modern | medieval-modern horror"),
    .label = "Ghost's sheet, head",
    .about = "The top of the sheet, over the head and down on the shoulders in folds, with two holes for the eyes that somebody cut with the kitchen scissors and will hear about.",
    .walks = {"performer", "townsfolk"},
    .tags = {"hood-up"},
    .channels = {{"main", {.label = "Sheet", .color = "#f3f2ee"}}, {"dark", {.label = "Holes", .color = "#17161c", .kind = "felt"}}, {"ink", ink("#9a9aa6")}},
    .hat = HatDef{.hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const Tube& head = c.t.head;
      const double hs = c.d.hs, yS = c.d.shoulderY + topGap(c) + 0.012, mid = onHead(c, head.m("ears"), 0, 0).p.z, y0 = onHead(c, 1, 0, 0).p.y + 0.012 * hs;
      const Vec3 eye = onHead(c, head.m("eyes"), FRONT, 0).p;
      const Skin &hd = c.rigid(Head), &chest = c.rigid(Chest);
      // as wide and as deep as the head is anywhere
      double wide = 0, deep = 0;
      for (const double h : {0.25, 0.42, 0.6, 0.75})
        for (const double a : {0.0, PI}) wide = max(wide, abs(onHead(c, h, a, 0.014).p.x));
      for (const double h : {0.42, 0.6, 0.75})
        for (const double a : {FRONT, BACK}) deep = max(deep, abs(onHead(c, h, a, 0.012).p.z - mid));
      const double W = max(0.1 * hs, wide + 0.012 * hs), D = max(0.122 * hs, deep + 0.004);
      const auto sk = [&](const Vec3& p) {
        const double k = smoothstep(c.d.shoulderY + 0.02, c.d.chinY - 0.02 * hs, p.y);
        Skin w;
        for (size_t i = 0; i < w.size(); i++) w[i] = float(lerp(chest[i], hd[i], k));
        return w;
      };
      // from the crown down: a dome, straight sides, and out over the shoulders
      const auto at = [&](double a, double v, double o = 0) {
        const double cx = cos(a), sz = sin(a), f = clamp(v / 0.34, 0, 1), dome = sin((f * PI) / 2), g = smoothstep(0.62, 1, v);
        const double fold = (0.004 + 0.012 * smoothstep(0.3, 1, v)) * sin(a * 9 + 1.2) * hs;
        const double y = v < 0.34 ? y0 - (1 - cos((f * PI) / 2)) * 0.095 * hs : lerp(y0 - 0.095 * hs, yS - 0.05, (v - 0.34) / 0.66);
        const double rx = W * dome + fold + g * (0.105 * pow(abs(cx), 1.2) + 0.03), rz = D * dome + fold + g * 0.03;
        return Vec3((rx + o) * cx, y + 0.045 * g * (1 - abs(cx)) * 0.4 + 0.02 * g * abs(cx), mid + 0.012 * hs + (rz + o) * sz);
      };
      for (const double s : {1, -1}) sheet(c.m("main"), 84, 26, [&](double u, double v, Vec3& q) { q = at((s > 0 ? -u : u) * TAU, 0.002 + 0.998 * v, s > 0 ? 0 : -0.002); }, sk, Vec3(0, s, 0));
      // where the sheet lies before a point of the face, x off the middle and y high
      const auto face = [&](double x, double y) {
        double lo = 0.1, hi = 0.9;
        for (int i = 0; i < 18; i++) {
          const double m = (lo + hi) / 2;
          (at(FRONT, m).y > y ? lo : hi) = m;
        }
        return at(FRONT - asin(clamp(x / W, -0.95, 0.95)) * 0.96, lo, 0.0022);
      };
      for (const double s : {1, -1}) ball(c.m("dark"), facing(face(s * 0.034 * hs, eye.y), Vec3(s * 0.32, 0.05, 1).normalize(), {0.0195 * hs, 0.026 * hs, 0.004 * hs}, s * 0.12), hd, {.rows = 5, .cols = 16});
      for (const double x : {-0.8, 0.8, 2.3, 3.9, 5.2}) sweep(c.m("ink"), mapped(spread(0.4, 0.96, 12), [&](double v) { return at(FRONT + x, v, 0.0016); }), [](double f) { return 0.0018 * sin(PI * (0.1 + 0.8 * f)); }, sk, {.cols = 4});
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& HEYDAY_PRESETS() {
  static const Named<FlexoidConfig> presets{
    // has ironed it himself, twice, and will not sit down
    {"Jiveking", {
      .age = "adult",
      .build = "slight",
      .features = "fine",
      .colors = {{"skin", "#a8714a"}, {"hair", "#17100c"}, {"eyes", "#3a2416"}},
      .parts = {
        {"hair", "sidepart"},
        {"beard", "moustache"},
        {"hat", dyed("fedora", {{"main", "#e8dcc0"}, {"band", "#3a6a8c"}})},
        {"top", "zootcoat"},
        {"bottom", "pegtrousers"},
        {"boots", dyed("oxfords", {{"main", "#efe6d2"}})},
      },
    }},
    // can be thrown over a shoulder and come down on the beat
    {"Sockhopper", {
      .age = "adult",
      .build = "average",
      .frame = "feminine",
      .features = "heart",
      .colors = {{"skin", "#f1ccb2"}, {"hair", "#c98a4a"}, {"eyes", "#5a7a8a"}, {"mouth", "#c2404a"}},
      .parts = {
        {"hair", "ponytail"},
        {"top", dyed("blouse", {{"main", "#f8f5ee"}})},
        {"bottom", "circleskirt"},
        {"boots", dyed("loafers", {{"main", "#26222a"}})},
        {"neck", dyed("neckerchief", {{"main", "#e58fa6"}})},
      },
    }},
    // came for the weekend; it is Thursday
    {"Flowerchild", {
      .age = "adult",
      .build = "slight",
      .features = "fine",
      .colors = {{"skin", "#e8bb98"}, {"hair", "#8a5a34"}, {"eyes", "#6a7a4a"}},
      .parts = {
        {"hair", "long"},
        {"beard", "goatee"},
        {"hat", dyed("headband", {{"main", "#b5402e"}})},
        {"glasses", dyed("round", {{"lens", "#8a4a9a"}})},
        {"top", "tiedyetee"},
        {"bottom", "bellbottoms"},
        {"boots", "sandals"},
        {"arms", "bangles"},
      },
    }},
    // is on the way to the shop, by way of the pub
    {"Shellsuiter", {
      .age = "adult",
      .build = "average",
      .features = "broad",
      .colors = {{"skin", "#ecb79c"}, {"hair", "#6a4426"}, {"eyes", "#4a5a6a"}},
      .parts = {
        {"hair", "curls"},
        {"beard", "moustache"},
        {"top", "shelltop"},
        {"bottom", "shellpants"},
        {"boots", dyed("sneakers", {{"main", "#f4f2ec"}})},
        {"neck", "chain"},
      },
    }},
    // and one, and two, and smile
    {"Aerobicist", {
      .age = "adult",
      .build = "athletic",
      .frame = "feminine",
      .features = "heart",
      .colors = {{"skin", "#e9b48e"}, {"hair", "#d8a75a"}, {"eyes", "#4a7a8a"}, {"mouth", "#d0486a"}},
      .parts = {
        {"hair", "ringlets"},
        {"hat", dyed("headband", {{"main", "#f2e24a"}})},
        {"top", "leotard"},
        {"bottom", dyed("tights", {{"main", "#e9c9b8"}, {"tights", "#e9c9b8"}, {"band", "#e9c9b8"}})},
        {"legs", "legwarmers"},
        {"boots", dyed("sneakers", {{"main", "#f6f4ee"}, {"accent", "#e8407a"}})},
      },
    }},
    // points at the ceiling, and it turns
    {"Discodancer", {
      .age = "adult",
      .build = "average",
      .features = "hawk",
      .colors = {{"skin", "#d99e74"}, {"hair", "#1c120c"}, {"eyes", "#3c2618"}},
      .parts = {
        {"hair", "afro"},
        {"beard", "chops"},
        {"top", "discoshirt"},
        {"bottom", dyed("bellbottoms", {{"main", "#6a3a24"}})},
        {"boots", "platforms"},
        {"neck", "amulet"},
      },
    }},
    // owes it all to her grandmother, and the rest to the bank
    {"Graduate", {
      .age = "adult",
      .build = "average",
      .frame = "feminine",
      .features = "round",
      .colors = {{"skin", "#8a5a3c"}, {"hair", "#140e0b"}, {"eyes", "#2e1c12"}, {"mouth", "#8a3a40"}},
      .parts = {
        {"hair", "braid"},
        {"hat", "mortarboard"},
        {"top", "blouse"},
        {"bottom", dyed("pencilskirt", {{"main", "#24232b"}})},
        {"boots", "heels"},
        {"cape", "gradgown"},
      },
    }},
    // moves slowly, on principle
    {"Beekeeper", {
      .age = "elder",
      .build = "average",
      .features = "lean",
      .colors = {{"skin", "#e2ae8c"}, {"hair", "#d8d4ca"}, {"eyes", "#5a6a4a"}},
      .parts = {
        {"hair", "short"},
        {"beard", "full"},
        {"hat", "beeveil"},
        {"top", "beesuit"},
        {"bottom", dyed("chinos", {{"main", "#e6e2d4"}})},
        {"boots", dyed("wellies", {{"main", "#3f5a3a"}})},
        {"gloves", dyed("long", {{"main", "#d9c08a"}})},
      },
    }},
    // is instructed that it was dark
    {"Barrister", {
      .age = "adult",
      .build = "average",
      .frame = "feminine",
      .features = "hawk",
      .colors = {{"skin", "#e8bda2"}, {"hair", "#3a2418"}, {"eyes", "#55606a"}},
      .parts = {
        {"hair", "chignon"},
        {"hat", "barwig"},
        {"glasses", "square"},
        {"top", "shirt"},
        {"bottom", dyed("slacks", {{"main", "#1d1d22"}})},
        {"boots", dyed("oxfords", {{"main", "#141416"}})},
        {"cape", dyed("gradgown", {{"main", "#17161b"}, {"lining", "#17161b"}, {"edge", "#17161b"}})},
        {"neck", "fallingband"},
      },
    }},
    // has been up since two, and says it is fresh
    {"Fishmonger", {
      .age = "adult",
      .build = "heavy",
      .features = "heavy",
      .colors = {{"skin", "#e8a88c"}, {"hair", "#7a4a2a"}, {"eyes", "#4a6272"}},
      .parts = {
        {"hair", "short"},
        {"beard", "chops"},
        {"hat", dyed("flatcap", {{"main", "#f0ede4"}})},
        {"top", dyed("rollneck", {{"main", "#2a3a52"}})},
        {"bottom", dyed("slacks", {{"main", "#2c3038"}})},
        {"boots", dyed("wellies", {{"main", "#f0eee6"}})},
        {"harness", "stripedapron"},
        {"gloves", dyed("long", {{"main", "#c2503a"}})},
      },
    }},
    // wants to talk about it on the mat
    {"Matwrestler", {
      .age = "adult",
      .build = "heroic",
      .features = "broad",
      .colors = {{"skin", "#dba27c"}, {"hair", "#2a1a10"}, {"eyes", "#4a3a24"}},
      .parts = {{"hair", "buzz"}, {"top", "wrestlesinglet"}, {"bottom", "briefs"}, {"boots", dyed("hightops", {{"main", "#24232a"}})}, {"legs", "kneepads"}},
    }},
    // it was the wind
    {"Golfer", {
      .age = "adult",
      .build = "average",
      .frame = "feminine",
      .features = "round",
      .colors = {{"skin", "#edc0a2"}, {"hair", "#b98a4a"}, {"eyes", "#5a7a6a"}},
      .parts = {
        {"hair", "ponytail"},
        {"hat", dyed("eyeshade", {{"main", "#f4f2ec"}})},
        {"top", dyed("polo", {{"main", "#e58fa6"}})},
        {"bottom", dyed("chinos", {{"main", "#f0ece0"}})},
        {"boots", dyed("sneakers", {{"main", "#f4f2ec"}})},
        {"gloves", dyed("fingerless", {{"main", "#f4f2ec"}})},
      },
    }},
    // saw it
    {"Referee", {
      .age = "adult",
      .build = "average",
      .features = "lean",
      .colors = {{"skin", "#c98f66"}, {"hair", "#2a1c14"}, {"eyes", "#3a2a1a"}},
      .parts = {
        {"hair", "short"},
        {"top", "refshirt"},
        {"bottom", dyed("shorts", {{"main", "#1b1b20"}, {"band", "#2a2a30"}})},
        {"boots", dyed("sneakers", {{"main", "#1b1b20"}, {"accent", "#1b1b20"}})},
        {"neck", "lanyard"},
        {"arms", "watch"},
      },
    }},
    // believes in them, and they are twenty-eight behind
    {"Cheerleader", {
      .age = "adult",
      .build = "athletic",
      .frame = "feminine",
      .features = "heart",
      .colors = {{"skin", "#b57a52"}, {"hair", "#1c120c"}, {"eyes", "#3a2416"}, {"mouth", "#a83a48"}},
      .parts = {{"hair", "puffs"}, {"top", "cheertop"}, {"bottom", "cheerskirt"}, {"boots", dyed("sneakers", {{"main", "#f6f4ee"}})}},
    }},
    // has not been to bed, and it is Sunday
    {"Raver", {
      .age = "adult",
      .build = "slight",
      .frame = "feminine",
      .features = "fine",
      .colors = {{"skin", "#edc2a8"}, {"hair", "#4fc8ff"}, {"eyes", "#4a6a7a"}, {"mouth", "#d84fa0"}},
      .parts = {
        {"hair", "spacebuns"},
        {"glasses", "shades"},
        {"top", dyed("crop", {{"main", "#ff4fc0"}})},
        {"bottom", dyed("shorts", {{"main", "#26222e"}, {"band", "#ff4fc0"}})},
        {"legs", dyed("legwarmers", {{"main", "#7dff5a"}, {"stripe", "#ff4fc0"}})},
        {"boots", dyed("sneakers", {{"main", "#f4f2ec"}, {"accent", "#7dff5a"}})},
        {"arms", "glowbands"},
        {"neck", "choker"},
      },
    }},
    // is in a box
    {"Mime", {
      .age = "adult",
      .build = "slight",
      .features = "fine",
      .colors = {{"skin", "#f6f3ee"}, {"hair", "#1a1614"}, {"eyes", "#3a4a52"}, {"mouth", "#c2303a"}},
      .parts = {
        {"hair", "sidepart"},
        {"hat", dyed("beret", {{"main", "#1a181c"}})},
        {"marks", "mimeface"},
        {"top", dyed("breton", {{"stripe", "#1a181c"}})},
        {"bottom", dyed("slacks", {{"main", "#1a181c"}})},
        {"boots", dyed("flats", {{"main", "#1a181c"}})},
        {"gloves", dyed("short", {{"main", "#f6f4ee"}})},
        {"harness", dyed("suspenders", {{"main", "#b5282e"}})},
      },
    }},
    // is paid by the hour, and is loved
    {"Mascot", {
      .age = "adult",
      .build = "average",
      .features = "round",
      .colors = {{"skin", "#e2ae8c"}, {"hair", "#4a2e1c"}, {"eyes", "#4a5a4a"}},
      .parts = {{"hair", "short"}, {"hat", "mascothead"}, {"top", "mascotsuit"}, {"bottom", "mascotlegs"}, {"gloves", "mascotpaws"}, {"boots", "mascotfeet"}},
    }},
    // boo
    {"Sheetghost", {
      .age = "child",
      .build = "average",
      .features = "round",
      .colors = {{"skin", "#ecc0a2"}, {"hair", "#7a5230"}, {"eyes", "#4a6a8a"}},
      .parts = {{"hair", "short"}, {"hat", "ghosthood"}, {"top", "ghostsheet"}, {"bottom", "briefs"}, {"boots", dyed("sneakers", {{"main", "#c2302c"}})}},
    }},
  };
  return presets;
}

}  // namespace fx::parts

namespace fx { void bring_parts_heyday() { parts::bring(); } }
