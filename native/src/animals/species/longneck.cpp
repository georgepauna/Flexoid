#include "../dinosaurs.h"

#include "../clips/fight.h"

namespace fx::animals {

using namespace dinosaurs;
using quadruped_clips::carried, quadruped_clips::down, quadruped_clips::QUADRUPED;

namespace {

constexpr int NECK = 8, TAIL = 11;

// ---- its shape ----------------------------------------------------------------------------------------------------------------------------------
const Rec<Skull>& SKULLS() {
  static const Rec<Skull> all{
      // a small soft face with a wide lip
      {"smooth", {.top = {P(-0.012, 0.002, 0.038, 0.037, 0.035), P(0.03, 0.008, 0.047, 0.041, 0.037), P(0.072, 0.0, 0.04, 0.034, 0.03), P(0.115, -0.009, 0.036, 0.027, 0.024), P(0.152, -0.017, 0.038, 0.02, 0.0175), P(0.174, -0.022, 0.03, 0.013, 0.012)}, .low = {P(0.012, -0.047, 0.037, 0.018, 0.02), P(0.06, -0.047, 0.034, 0.016, 0.018), P(0.115, -0.043, 0.032, 0.013, 0.0155), P(0.15, -0.042, 0.033, 0.011, 0.013), P(0.166, -0.041, 0.025, 0.008, 0.0095)},
                  .corner = 0.062, .eye = {0.0395, 0.018, 0.062}, .eyeR = 0.0165, .look = {0.9, 0.05, 0.45}, .nostril = {0.017, 0.006, 0.148}, .nr = 0.0062, .hinge = {-0.028, 0.0}, .teeth = {0.13, 0.16, 3, 0.0095}, .brow = 0.42, .cheek = 0.7}},
      // the same with a round arch of bone over the nose to call through
      {"arched", {.top = {P(-0.012, 0.002, 0.038, 0.038, 0.035), P(0.03, 0.01, 0.047, 0.047, 0.038), P(0.072, 0.006, 0.041, 0.06, 0.034), P(0.108, -0.006, 0.036, 0.044, 0.026), P(0.142, -0.018, 0.038, 0.02, 0.0175), P(0.164, -0.023, 0.03, 0.013, 0.012)}, .low = {P(0.012, -0.049, 0.037, 0.018, 0.02), P(0.06, -0.049, 0.034, 0.016, 0.018), P(0.11, -0.044, 0.032, 0.013, 0.0155), P(0.14, -0.043, 0.033, 0.011, 0.013), P(0.156, -0.042, 0.025, 0.008, 0.0095)},
                  .corner = 0.06, .eye = {0.0395, 0.012, 0.058}, .eyeR = 0.0165, .look = {0.9, 0.05, 0.45}, .nostril = {0.0165, 0.03, 0.108}, .nr = 0.0066, .hinge = {-0.028, 0.0}, .teeth = {0.122, 0.15, 3, 0.0095}, .brow = 0.42, .cheek = 0.7}},
  };
  return all;
}
struct Body : Head {
  double w = 1;
  Line L;
  double eyes = 1;
  double leg = 1;
  /** Half as thick as its neck and its tail are, along them. */
  Fn<double(double f)> thick, tail;
  /** Its shoulders over its hips. */
  double tall = 1;
};
const Body& bodyOf(const Skel& s) { return *s.kept.find<Body>(); }
bool has(const Str& name, const char* what) { return name.find(what) != Str::npos; }

Skel skeleton(const Traits& t) {
  const Rec<double>& b = t.body;
  const double w = b["bulk"], hs = 1.18 * b["head"] * (1 + 0.15 * t.toon), tr = b["trunk"], foot = 0.034, hl = b["legs"], fl = b["legs"] * b["shoulders"];
  const auto up = [&](double y, double l) { return foot + (y - foot) * l; };
  const double hipY = up(0.42, hl), shY = up(0.42, fl);
  const auto mid = [&](double f) { return lerp(hipY, shY, f) - 0.42; };
  const auto Q = [&](double y, double z) { return YZ{y + mid(clamp((z + 0.17) / 0.33, 0, 1.15)), z * tr}; };
  // the neck goes up from the shoulders, steepest at the middle, and brings the head in level
  const double long_ = (0.74 / NECK) * b["neck"];
  List<YZ> neck{Q(0.515, 0.195)};
  for (int i = 0; i < NECK; i++) {
    const double f = double(i) / (NECK - 1), a = b["rise"] * (26 + 36 * sin(PI * pow(f, 0.75))) * (1 - 0.25 * f);
    const YZ at = neck[i];
    neck.push_back({at[0] + sin(a * D) * long_, at[1] + cos(a * D) * long_});
  }
  const YZ head = neck.back(), rump = Q(0.475, -0.265);
  neck.pop_back();
  const List<YZ> tail = filled(TAIL + 1, [&](int i) { const double f = double(i) / TAIL; return YZ{rump[0] - 0.15 * b["tail"] * sin(min(1, f * 1.25) * PI * 0.5) * hl + 0.05 * f * f * b["tail"], rump[1] - 0.86 * b["tail"] * f}; });
  Skull skull = SKULLS()[t.options["nose"]];
  skull.eyeR = skull.eyeR * 1.1 * b["eyes"];
  skull.brow = skull.brow * (1 - 0.8 * smoothstep(1.05, 1.3, b["eyes"]));
  const dinosaurs::Place H = headFrame({0, head[0], head[1]}, hs, NOD), J = jawFrame(H, skull.hinge, OPEN);
  const double fx = 0.045 + 0.07 * w, hx = 0.045 + 0.074 * w, zf = 0.165 * tr, zh = -0.165 * tr;
  const V3 hinge = H(0, skull.hinge[0], skull.hinge[1]);
  Skel s = quadruped({
      .body = Q(0.515, 0), .loin = Q(0.517, -0.09), .hips = Q(0.495, -0.18), .chest = Q(0.503, 0.115), .neck = neck, .head = head, .jaw = {hinge[1], hinge[2]}, .tail = tail,
      .fore = {.x = fx, .blade = {up(0.5, fl), zf - 0.02}, .shoulder = {up(0.4, fl), zf}, .elbow = {up(0.262, fl), zf - 0.034}, .wrist = {up(0.112, fl), zf - 0.006}, .ball = {foot, zf + 0.004}},
      .hind = {.x = hx, .hip = {up(0.42, hl), zh}, .knee = {up(0.25, hl), zh + 0.03}, .hock = {up(0.105, hl), zh - 0.022}, .ball = {foot, zh - 0.002}},
      .eye = H(skull.eye),
  });
  s.bone("Tongue", "Jaw", J(0, -0.03, 0.06)).bone("Tongue2", "Tongue", J(0, -0.03, 0.105));
  const double whip = b["whip"], G = lerp(0.35, 1, w);
  Body o;
  o.hs = hs, o.H = H, o.J = J, o.skull = skull;
  o.w = w, o.eyes = b["eyes"], o.leg = hl, o.tall = b["shoulders"];
  o.L = Line(s, [&](const Str& n) { return has(n, "Neck") || has(n, "Head") ? 0.006 : has(n, "Tail") ? 0 : 0.05 * w; });
  o.thick = [=](double f) { return lerp(0.102 * G, 0.043 * hs, pow(f, 0.62)) * (1 - 0.06 * sin(PI * f)); };
  o.tail = [=](double f) { return 0.094 * G * pow(1 - f, lerp(1.1, 2.6, smoothstep(0.9, 1.6, whip))) + lerp(0.0115, 0.0045, smoothstep(0.9, 1.6, whip)); };
  s.kept.set(std::move(o));
  if (t.options["egg"] == "shell") eggBones(s, {.r = 0.33, .h = 0.42, .rim = 8});
  s.kept.set(Mouth{v3(H(0, -0.03, skull.top.back().z))});
  return s;
}

// ---- its flesh --------------------------------------------------------------------------------------------------------------------------------------
void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Body& b = bodyOf(k.skel);
  const dinosaurs::Place& H = b.H;
  const double w = b.w, G = lerp(0.3, 1, w), lg = 1.12 * lerp(0.62, 1, w);
  const V3 body = k.j("Body"), loin = k.j("Loin"), hips = k.j("Hips"), chest = k.j("Chest");
  const double by = body[1], bz = body[2], ly = loin[1], lz = loin[2], hy = hips[1], hz = hips[2], cy = chest[1], cz = chest[2];
  f.cell = 0.0128;
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {{0, hy - 0.02, hz - 0.075}, {0.104 * G, 0.088 * G, 0.104 * G}},
    {{0, hy - 0.03, hz - 0.005}, {0.136 * G, 0.108 * G, 0.138 * G}},
    {{0, ly - 0.045, lz}, {0.166 * G, 0.122 * G, 0.166 * G}},
    {{0, by - 0.05, bz}, {0.176 * G, 0.126 * G, 0.18 * G}},
    {{0, cy - 0.042, cz - 0.01}, {0.156 * G, 0.116 * G, 0.164 * G}},
    {{0, cy - 0.028, cz + 0.066}, {0.114 * G, 0.106 * G, 0.132 * G}},
  }, .k = 0.055});
  const List<Str>& names = k.skel.roles.neck;
  const List<V3> nk = mapped(names, [&](const Str& n) { return k.j(n); });
  const double N = double(nk.size());
  f.tube({.part = "neck", .bones = listOf<Str>("Chest", names, "Head"), .keys = listOf<TubeKey>(
    TubeKey{{0, cy - 0.018, cz + 0.035}, {0.108 * G, 0.1 * G, 0.12 * G}},
    mapped(nk, [&](const V3& p, int i) { const double r = b.thick(i / N); return TubeKey{{0, p[1], p[2]}, {r * 0.88, r, r * 1.1}}; }),
    TubeKey{H(0, 0, 0.004), b.thick(1) * 0.98}), .k = 0.05});
  const List<Str>& tail = k.skel.roles.tail;
  const V3 end = k.j(tail[TAIL - 1]), last = k.j(tail[TAIL - 2]);
  f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = listOf<TubeKey>(
    TubeKey{{0, hy - 0.025, hz - 0.045}, {0.108 * G, 0.092 * G, 0.112 * G}},
    mapped(tail, [&](const Str& n, int i) { const double r = b.tail((i + 0.25) / TAIL); return TubeKey{k.j(n), {r * 0.9, r * 1.02, r * 1.08}}; }),
    TubeKey{{0, 2 * end[1] - last[1], 2 * end[2] - last[2]}, max(0.0042, b.tail(1) * 0.75)}), .k = 0.05});
  skullFlesh(k, b, 0.003);

  const V3 sp{1, 0, 0};
  f.both([&] {
    const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
    // pillars: hardly narrower at the knee, and wider again where they stand
    f.limb("fore", 0.045, [&] {
      f.tube({.part = "arm", .bones = {"Chest", "LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {{sh[0] * 0.74, sh[1] + 0.075, sh[2] - 0.018}, {0.04 * G, 0.066 * G}}, {{sh[0] * 0.95, sh[1] + 0.005, sh[2]}, {0.054 * lg, 0.074 * lg}}, {{el[0], el[1], el[2] + 0.004}, {0.046 * lg, 0.055 * lg}}, {mix3(el, wr, 0.55), {0.041 * lg, 0.044 * lg}}, {wr, {0.04 * lg, 0.041 * lg}}, {{ba[0], 0.05, ba[2]}, {0.044 * lg, 0.046 * lg}}, {{ba[0], 0.019, ba[2] + 0.003}, {0.05 * lg, 0.052 * lg}},
      }, .k = 0.024, .side = sp, .cap = 0.3});
    });
    f.limb("hind", 0.05, [&] {
      f.tube({.part = "thigh", .bones = {"Hips", "LeftThigh", "LeftShin", "LeftFoot", "LeftToe"}, .keys = {
        {{hp[0] * 0.74, hp[1] + 0.05, hp[2] - 0.004}, {0.046 * G, 0.082 * G}}, {{hp[0] * 0.97, hp[1] - 0.03, hp[2] + 0.006}, {0.062 * lg, 0.09 * lg}}, {{kn[0], kn[1], kn[2] - 0.002}, {0.052 * lg, 0.064 * lg}}, {mix3(kn, ho, 0.55), {0.044 * lg, 0.05 * lg}}, {ho, {0.043 * lg, 0.047 * lg}}, {{bt[0], 0.05, bt[2]}, {0.047 * lg, 0.05 * lg}}, {{bt[0], 0.019, bt[2] + 0.006}, {0.053 * lg, 0.06 * lg}},
      }, .k = 0.024, .side = sp, .cap = 0.3});
    });
    // wrinkles over the knees and the wrists, the edge of shoulder and haunch, the ribs
    const auto wrinkles = [&](const V3& j, double r, const Doubles& at) {
      for (double o : at) if (j[1] + o < by - 0.075 - 0.18 * G) f.crease({{j[0] - r * lg * 0.5, j[1] + o, j[2] + r * lg * 0.95}, {j[0] + r * lg * 0.62, j[1] + o + 0.004, j[2] + r * lg * 0.75}, {j[0] + r * lg * 0.95, j[1] + o + 0.01, j[2]}}, 0.0075, 0.0034);
    };
    wrinkles(el, 0.05, {-0.018, 0.0, 0.018});
    wrinkles(kn, 0.06, {-0.018, 0.0, 0.018});
    wrinkles(wr, 0.041, {0.012, -0.008});
    wrinkles(ho, 0.047, {0.012, -0.008});
    f.crease({{sh[0] * 0.75, sh[1] + 0.09, sh[2] - 0.07 * G}, {sh[0] + 0.02, sh[1] + 0.01, sh[2] - 0.074 * lg}, {el[0] + 0.03, el[1] + 0.03, el[2] - 0.045 * lg}}, 0.015, 0.0065);
    f.crease({{hp[0] * 0.8, hp[1] + 0.09, hp[2] + 0.055 * G}, {hp[0] + 0.03, hp[1] - 0.01, hp[2] + 0.092 * lg}, {lerp(hp[0], kn[0], 0.42) + 0.045 * lg, lerp(hp[1], kn[1], 0.42), lerp(hp[2], kn[2], 0.42) + 0.075 * lg}}, 0.015, 0.0065);
    for (int i = 0; i < 4; i++) { const double z = bz + 0.085 - 0.046 * i; f.crease({{0.1 * G, by + 0.028, z + 0.014}, {0.168 * G, by - 0.05, z}, {0.152 * G, by - 0.05 - 0.07 * G, z - 0.012}}, 0.012, -0.0032); }
    // the long muscle down the side of the neck
    List<V3> muscle;
    const double count = double((nk.size() + 1) / 2);
    for (size_t i = 0; i * 2 < nk.size(); i++) { const V3& p = nk[i * 2]; const double r = b.thick(double(i * 2) / N); muscle.push_back({r * 0.86, p[1] - r * (0.35 - 0.1 * (double(i) / count)), p[2] + r * 0.2}); }
    f.crease(muscle, 0.013, 0.0045);
  });
  f.finer('y', -0.01, 0.045, 1.2);
  f.finer('z', H(0, 0, 0.02)[2], H(0, 0, 0.18)[2], 1.9);
  f.finer('y', H(0, -0.06, 0.02)[1], H(0, 0.05, 0.02)[1], 1.35);
}

// ---- its coat ------------------------------------------------------------------------------------------------------------------------------------------
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Body& b = chart(t, [](const Traits& u) { return Body(bodyOf(skeleton(u))); });
  const std::string_view part = p.part;
  const bool leg = part == "thigh" || part == "arm";
  if (p.on == "plate") return void(p.set(c["back"]).mix(c["mark"], 0.4 * edge(noise(p.x, p.y, p.z, 0.03, 3), 0.5, 0.2)).mix(c["rim"], 0.5 * edge(p.ny, 0.55, 0.2)));
  if (p.on == "spine") return void(p.set(c["spine"]).tone(0.92 + 0.14 * noise(p.x, p.y, p.z, 0.03, 3)));
  if (p.on == "lid" || part == "head" || part == "jaw" || part == "brow" || part == "cheek") return face(p, c, b, {.band = t.options["mask"] != "none", .ear = 0.055});
  const double top = 0.3 * b.leg + 0.05 * (hash(floor(p.z / 0.024) + 7 * floor(p.x / 0.03)) - 0.5);
  const Scale scale = hide(p, c, b.L, t, {.size = leg ? 0.026 : 0.03, .back = part == "neck" ? 44.0 : 50.0, .light = part == "neck" ? -4.0 : -14.0, .belly = -42, .ink = 0.85, .tile = 0.045}, {}, leg && (p.y < top || p.side * p.nx < 0.2));
  // large patches with light lines between them, as they are on something that stands among leaves
  if (t.pattern == "patched" && (!leg || p.y > 0.14) && scale.round > -38) {
    const Cell q = cells(scale.x, scale.y * 0.9, scale.z, part == "neck" ? 0.062 : 0.088, 31, 0.75);
    const double g = q.d2 - q.d;
    p.mix(c["mark"], edge(g, 0.13, 0.02) * edge(q.id, 0.08, 0.02)).mix(c["rim"], 0.9 * edge(g, 0.05, 0.02) * (1 - edge(g, 0.13, 0.02)));
  }
  if (leg) {
    legBars(p, scale, c, t, 0.085, 0.09, 0.27 * b.leg);
    if (p.y < 0.052) p.mix(c["foot"], edge(0.052 - p.y, 0.004 * (1 + scale.id), 0.004));
    if (p.y < 0.006) p.mix(c["ink"], 0.4);
  }
}

// ---- what is not skin ------------------------------------------------------------------------------------------------------------------------------
void parts(Kit& k) {
  const Body& b = bodyOf(k.skel);
  const double lg = 1.12 * lerp(0.62, 1, b.w);
  skullParts(k, b, {.round = true, .teeth = b.eyes > 1.2 ? 0.0 : 1.0, .lid = 16, .low = false});
  // blunt nails: three behind, and before one great thumb turned inward and two small ones
  k.sides([&](int s, const Str& side) {
    const V3 ba = k.j("LeftPaw"), bt = k.j("LeftToe");
    const auto nail = [&](const char* bone, const V3& c, const V2& r, double a, double z) {
      const Vec3 d(sin(a * D) * s, 0, cos(a * D));
      k.bead("claw", Vec3(c[0] * s + d.x * r[0], 0.0135 * z, c[2] + d.z * r[1]), {0.0125 * z, 0.0145 * z, 0.0095 * z}, k.on(side + bone), {.rows = 6, .cols = 9, .turn = {0, a * s, 0}});
    };
    for (double a : {-34, 2, 36}) nail("Toe", {bt[0], 0, bt[2] + 0.006}, {0.05 * lg, 0.056 * lg}, a, lg * 1.05);
    for (double a : {4, 46}) nail("Paw", {ba[0], 0, ba[2] + 0.003}, {0.047 * lg, 0.049 * lg}, a, lg * 0.9);
    const double h = 0.03 * k.b("claws");
    k.spike("claw", {{(ba[0] - 0.034 * lg) * s, 0.034, ba[2] + 0.03 * lg}, {(ba[0] - 0.05 * lg) * s, 0.027, ba[2] + 0.03 * lg + h * 0.6}, {(ba[0] - 0.052 * lg) * s, 0.012, ba[2] + 0.03 * lg + h}}, 0.0115 * lg, k.on(side + "Paw"), {.cols = 8, .steps = 5});
  });
  const Backbone line = backbone(k);
  const Rec<double>& f = line.f;
  const double n = k.b("spines");
  const Str kind = k.opt("back");
  const auto stand = [&](double v, double len, double wide, double lean) {
    const Vec3 d = line.way(v);
    if (const auto q = onHide(k, line.c(v), d, 90)) k.lock(q->p.clone().addScaledVector(q->n, -0.006), q->n.clone().addScaledVector(d, -lean), {.len = len, .wide = wide, .thick = 0.42, .droop = 0, .flat = d, .points = 4, .on = "spine", .belly = 0.08});
  };
  if (kind == "crest" && n > 0.05) for (int i = 0; i <= 38; i++) { const double u = i / 38.0, v = lerp(f["Tail8"], f["Head"] - 0.012, u); stand(v, n * lerp(0.02, 0.036, sin(PI * clamp(u, 0.05, 0.95))) * (i % 2 ? 0.85 : 1.1), n * 0.011, 0.7); }
  if (kind == "forked" && n > 0.05) {
    // two rows of long spines up the neck, longest where it leaves the shoulders, and small ones on down the back
    k.sides([&](int s) {
      for (int i = 0; i < 9; i++) {
        const double u = i / 8.0, v = lerp(f["Chest"] + 0.015, f["Head"] - 0.022, u), len = n * lerp(0.24, 0.055, pow(u, 0.8)) * (i == 0 ? 0.75 : 1);
        auto q = onHide(k, line.c(v), line.way(v), 66, s);
        if (!q) continue;
        q->n.lerp(Vec3(0, 1, 0), 0.25).normalize();
        thorn(k, "horn", *q, len, lerp(0.021, 0.01, u) * lerp(0.7, 1, n), 0.5, {.cols = 8});
      }
    });
    for (int i = 0; i <= 18; i++) stand(lerp(f["Tail7"], f["Chest"], i / 18.0), n * 0.034 * sin(PI * clamp(i / 18.0, 0.15, 0.9)), n * 0.012, 0.8);
  }
  if (kind == "studs") {
    // ovals of bone in the hide, in rows, the biggest along the back, and a spike or two over the hips and at the tail's end
    const double r0 = 0.021 * lerp(0.7, 1, n);
    struct Studs { double round; int m; double size, off; };
    for (const Studs& e : {Studs{78, 15, 1, 0}, Studs{44, 13, 0.92, 0.5}, Studs{12, 10, 0.72, 0}}) k.sides([&](int s) {
      for (int i = 0; i < e.m; i++) {
        const double v = lerp(f["Tail6"], f["Neck2"], (i + 0.5 * e.off + 0.2) / e.m), z = e.size * lerp(0.62, 1.1, sin(PI * clamp((i + 0.5) / e.m, 0, 1))) * (0.85 + 0.3 * hash(i * 1.7 + e.round));
        if (const auto q = onHide(k, line.c(v), line.way(v), e.round + 5 * (hash(i + e.round) - 0.5), s)) boss(k, "plate", *q, r0 * z, 1.35, r0 * z * (0.8 + 0.5 * n), 0.9 * n);
      }
    });
    k.sides([&](int s) {
      for (int i = 0; i < 5; i++) {
        const double v = lerp(f["Tail9"], f["Tail11"], i / 4.0) - 0.012;
        if (const auto q = onHide(k, line.c(v), line.way(v), 24, s)) thorn(k, "horn", *q, 0.042 * n * lerp(1, 0.7, i / 4.0), 0.0095, 0.45, {.cols = 7});
      }
      for (const V2& e : {V2{f["Hips"] + 0.01, 0.052}, V2{f["Hips"] - 0.035, 0.045}}) if (const auto q = onHide(k, line.c(e[0]), line.way(e[0]), 58, s)) thorn(k, "horn", *q, e[1] * n, 0.014, 0.45, {.cols = 8});
    });
  }
  eggShell(k);
  const V3 by = k.j("Body");
  if (const auto top = onHide(k, Vec3(0, by[1], by[2]), Vec3(0, 0, 1), 90)) k.anchor("rider", {.bone = "Body", .at = top->p, .r = 0.12 * b.w});
}

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------------
/** The mouth brought down in one long bow of the neck, `k` of the way, to `y` leg lengths over the ground; one with high shoulders goes down before as well. */
void bow(APose& p, double k, double y, double left = 0, double pitch = -34) {
  const Body& b = bodyOf(p.skel);
  const double tall = b.tall - 1;
  // (a great head on short legs hangs further under its own mouth)
  seek(p, k, y + 0.16 * max(0, b.hs / b.leg - 1.35), [&](double v) {
    const double s = clamp(v / 0.72, 0, 1), d = clamp((v - 0.6) / 0.4, 0, 1);
    p.up -= (3 + 26 * max(0, tall)) * v + 5 * d;
    p.y -= 0.05 * d + 0.5 * max(0, tall) * v * 0.3;
    lay(p, s, [&](double f) { return V2{lerp(-4, -58, pow(f, 0.8)) - 16 * d, left * f}; }, {.up = pitch, .left = left * 1.15});
  });
  p.shift("FL", {.out = 0.05 * k + 0.12 * tall * k, .ahead = 0.12 * k});
  p.shift("FR", {.out = 0.05 * k + 0.12 * tall * k, .ahead = -0.06 * k});
}
/** Down on its haunches: the hind legs folded under it and the forehand held up. */
void haunch(APose& p, double k) {
  p.y -= 0.34 * k;
  p.z -= 0.06 * k;
  p.up += 21 * k;
  p.hips(10 * k);
  p.leg("H", {.out = 0.16 * k, .ahead = 0.34 * k, .lay = 0.5 * k, .splay = 22 * k});
  p.leg("F", {.ahead = -0.05 * k});
  p.neck({.up = -9 * k}).head({.up = -9 * k});
}
double slope(const Skel& s) { const Vec3 &h = s.where("Hips"), &c = s.where("Chest"); return atan2(c.y - h.y - 0.008, c.z - h.z) / D; }
/** (lying, the trunk is as much lower as its belly was over the ground) */
double under(const APose& p) { return p.skel.at[0].y - 0.05 - 0.18 * lerp(0.3, 1, bodyOf(p.skel).w) + p.sink * legOf(p.skel); }
/** On its belly, all four legs folded beside it. */
void rest(APose& p, double k) {
  const Body& b = bodyOf(p.skel);
  const double d = smoothstep(0, 1, k);
  p.lie = d;
  p.sink = -(0.045 + 0.13 * max(0, b.tall - 1)) * d;
  // (whatever the shoulders are standing, lying the back is level)
  p.up -= slope(p.skel) * d;
  p.turn(p.skel.roles.tail[0], -0.8 * slope(p.skel) * d);
  drape(p, d, under(p), [&](double f) { return b.tail(f) * 1.12 + 0.024; });
  p.leg("H", {.out = 0.26 * d, .ahead = 0.3 * d, .lay = d, .splay = 34 * d, .toe = 10 * d});
  p.leg("F", {.out = 0.16 * d, .ahead = 0.34 * d, .lay = d, .splay = 10 * d});
}
/** The neck laid out along the ground and round to its side, `k` of the way, the chin on the ground. */
void laid(APose& p, double k) {
  const Body& b = bodyOf(p.skel);
  seek(p, k, 0.03 + (0.05 * b.hs + under(p)) / legOf(p.skel), [&](double v) { lay(p, clamp(v * 1.3, 0, 1), [&](double f) { return V2{lerp(-6, -34, sin(PI * f)) * (0.5 + 0.8 * v) + 16 * f, 12 + 62 * f}; }, {.up = 2, .left = 80, .tilt = 5}); });
}
void amble(APose& p, double u, const Gait& g, double much, double step = 1) {
  stride(p, g, u, {.much = step});
  // twice a stride the head goes out ahead and comes back, once from side to side against the shoulders; the tail does what the hips say
  sway(p, 3.5 * much, 0, u * 2 + 0.1, 0.4);
  sway(p, 0, -7 * much, u + 0.2, 0.3);
  p.level(0.5);
  p.head({.tilt = -2.5 * much * wave(u)});
  lash(p, [&](double f) { return 3.6 * much * wave(u + 0.1 - 0.45 * f); }, [&](double f) { return 0.7 * much * wave(u * 2 - 0.4 * f); });
}
void gone(APose& p, double k, double limp) {
  constexpr double FALL = -1;
  down(p, k);
  // the neck goes down to the ground from the shoulder and lies along it
  const List<Str>& n = p.skel.roles.neck;
  for (size_t i = 0; i < n.size(); i++) p.turn(n[i], -1.5 * limp, FALL * (i * 2 < n.size() ? 9 : -6) * limp);
  p.head({.left = -FALL * 8 * limp});
  lash(p, [&](double f) { return 3 * f * limp; });
}

OwnClips clips() {
  return {
      {"Idle", clip("Stand", "stand", 8, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         const double s = wave(u);
         p.x += 0.03 * s;
         p.roll -= 1.2 * s;
         p.breathe(u * 2, 0.9);
         sway(p, 5, 13, u, 0.3);
         p.head({.up = -3 * wave(u * 2), .left = 8 * wave(u - 0.22), .tilt = 3 * wave(u + 0.2)});
         lash(p, [&](double f) { return 3.2 * wave(u - 0.35 * f); }, [&](double f) { return 0.8 * wave(u * 2 - 0.4 * f); });
         p.jaw(5 * hold(t, 2, 2.3, 2.6, 3) * (0.5 + 0.5 * wave(t * 1.5)));
         p.blink(blinks(t, 1.1, 3.6, 3.85, 6.6));
       })},
      {"LookAround", clip("Look about", "stand", 8, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         const double l = keys(t, {{0, 0}, {0.7, 0}, {1.9, 74}, {3.2, 66}, {4.5, -56}, {5.8, -70}, {7.2, 0}, {8, 0}}), up = keys(t, {{0, 0}, {1.9, 8}, {3.3, -6}, {5.4, 14}, {8, 0}});
         p.neck({.up = up, .left = l * 0.75}).head({.up = up * 0.2, .left = l * 0.4, .tilt = l * 0.1});
         p.x -= l * 0.0006;
         p.spine({.left = l * 0.06});
         lash(p, [&](double f) { return l * 0.05 * (0.4 + f); });
         p.look(l * 0.2 * hold(t, 0.8, 1.2, 1.8, 2.4));
         p.breathe(u * 3, 0.7);
         p.blink(blinks(t, 1.2, 3.8, 6.4));
       })},
      {"Alert", clip("Head up", "stand", 4, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         p.neck({.up = 22, .left = 10 * hold(t, 1.2, 1.5, 2.4, 2.8)}).head({.up = -20, .left = 16 * hold(t, 1.2, 1.45, 2.4, 2.8)});
         p.up += 2;
         lash(p, [&](double f) { return 1.5 * wave(u - 0.3 * f); }, [] { return 1.6; });
         p.breathe(u * 4, 0.6);
         p.blink(blinks(t, 2.9));
       })},
      {"Walk", clip("Walk", "move", "walk", true, [](APose& p, double, double u, const ClipContext& a) { carried(p, a, 0.2); amble(p, u, a.gaits["walk"], 1); })},
      {"Trot", clip("Stride out", "move", "trot", true, [](APose& p, double, double u, const ClipContext& a) { carried(p, a, 0.6); p.neck({.up = -5}).head({.up = 4}); amble(p, u, a.gaits["trot"], 1.1); })},
      {"Run", clip("Hurry", "move", "gallop", true, [](APose& p, double, double u, const ClipContext& a) {
         // it never has all its feet off the ground: it walks, as fast as so much can be walked
         carried(p, a, 1);
         p.neck({.up = -10}).head({.up = 8});
         amble(p, u, a.gaits["gallop"], 1.7);
         p.jaw(9 + 4 * wave(u * 2));
         lash(p, [] { return 0.0; }, [] { return 2.0; });
       })},
      {"WalkBack", clip("Walk backward", "move", "walk", true, [](APose& p, double, double u, const ClipContext& a) { carried(p, a); p.neck({.up = 7}).head({.up = -5}); amble(p, 1 - u, a.gaits["walk"], 0.6, 0.5); }, {.speed = -0.5})},
      {"Sneak", clip("Tread softly", "move", "stalk", true, [](APose& p, double, double u, const ClipContext& a) { carried(p, a); p.neck({.up = -24}).head({.up = 20}); amble(p, u, a.gaits["stalk"], 0.6); p.look(8 * wave(u)); })},

      {"SitDown", clip("Sit down", "rest", 1.6, false, [](APose& p, double t, double, const ClipContext& a) { carried(p, a); haunch(p, keys(t, {{0, 0}, {1.2, 1.03}, {1.6, 1}})); }, {.into = "Sit"})},
      {"Sit", clip("Sit", "rest", 6, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         haunch(p, 1);
         p.breathe(u * 2);
         sway(p, 4, 14, u);
         p.head({.left = 9 * wave(u - 0.2), .tilt = 4 * wave(u + 0.2)});
         lash(p, [&](double f) { return 3 + 2.4 * wave(u - 0.4 * f); });
         p.blink(blinks(t, 0.8, 3.1, 5.1));
       })},
      {"StandUp", clip("Stand up from sitting", "rest", 1.4, false, [](APose& p, double t, double, const ClipContext& a) {
         const double k = keys(t, {{0, 1}, {1.1, -0.03}, {1.4, 0}});
         carried(p, a);
         haunch(p, k);
         p.neck({.up = -14 * hold(t, 0.05, 0.4, 0.5, 1.1)}).head({.up = 10 * hold(t, 0.05, 0.4, 0.5, 1.1)});
         lash(p, [&] { return 3 * clamp(k, 0, 1); });
       }, {.into = "Idle"})},
      {"LieDown", clip("Lie down", "rest", 2.4, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         rest(p, ramp(t, 0.2, 2.1));
         p.up += 7 * hold(t, 0.2, 0.9, 1.1, 2);
         p.neck({.up = 10 * hold(t, 0.2, 0.9, 1.1, 2.2)});
         lash(p, [&](double f) { return 4 * f * ramp(t, 0.6, 2.2); });
       }, {.into = "Lie"})},
      {"Lie", clip("Lie", "rest", 7, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         rest(p, 1);
         p.breathe(u * 2, 1.1);
         sway(p, 4, 14, u);
         p.head({.left = 8 * wave(u - 0.2), .tilt = 4 * wave(u + 0.2)});
         lash(p, [&](double f) { return 4 * f + 1.5 * wave(u - 0.4 * f); });
         p.jaw(5 + 5 * wave(t * 1.0) * hold(t, 1, 1.4, 4.6, 5));
         p.blink(blinks(t, 0.7, 3.4, 5.6));
       })},
      {"FallAsleep", clip("Fall asleep", "rest", 3.2, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         rest(p, 1);
         laid(p, keys(t, {{0, 0}, {0.8, 0.3}, {1.2, 0.2}, {2.8, 1}}));
         lash(p, [&](double f) { return 4 * f + 5 * f * ramp(t, 0.5, 2.8); });
         p.blink(keys(t, {{0, 0}, {0.7, 0.7}, {1.1, 0.3}, {2.2, 1}}));
       }, {.into = "Sleep"})},
      {"Sleep", clip("Sleep", "rest", 6, true, [](APose& p, double, double u, const ClipContext& a) {
         carried(p, a);
         rest(p, 1);
         p.y += 0.004 * wave(u);
         p.spine({.arch = 2 * wave(u)});
         laid(p, 1);
         lash(p, [](double f) { return 9 * f; });
         p.jaw(2 + 1.5 * wave(u));
         p.blink(1);
       })},
      {"GetUp", clip("Get up", "rest", 2, false, [](APose& p, double t, double, const ClipContext& a) {
         const double k = 1 - ramp(t, 0.15, 1.7);
         carried(p, a);
         rest(p, k);
         p.up += 10 * hold(t, 0.2, 0.8, 0.9, 1.7);
         p.neck({.up = 8 * hold(t, 0.1, 0.6, 0.9, 1.6)});
         lash(p, [&](double f) { return 4 * f * k; });
       }, {.into = "Idle"})},

      {"EatStart", clip("Head down to eat", "eat", 1.4, false, [](APose& p, double t, double, const ClipContext& a) { carried(p, a); bow(p, ramp(t, 0, 1.4), 0.09); p.jaw(5 * ramp(t, 0.9, 1.4)); }, {.into = "Eat"})},
      {"Eat", clip("Eat off the ground", "eat", 5, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         bow(p, 1, 0.09 + 0.14 * hold(t, 2.6, 3.1, 4, 4.7), 22 * wave(u));
         p.jaw(5 + 7 * abs(wave(t)));
         p.head({.up = 4 * wave(t * 2 + 0.2), .tilt = 5 * wave(u * 2)});
         lash(p, [&](double f) { return 3 * wave(u - 0.35 * f); });
         p.breathe(u * 2, 0.5);
         p.blink(blinks(t, 0.6, 2.8));
       })},
      {"EatEnd", clip("Head up again", "eat", 1.4, false, [](APose& p, double t, double, const ClipContext& a) { carried(p, a); bow(p, 1 - ramp(t, 0, 1.4), 0.09); p.jaw(5 * (1 - t / 1.4) + 6 * abs(wave(t)) * (1 - ramp(t, 1, 1.4))); }, {.into = "Idle"})},
      {"Drink", clip("Drink", "eat", 4, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         bow(p, 1, 0.05, 6 * wave(u), -40);
         p.jaw(5 + 3 * wave(t * 2));
         // (a gulp goes up the neck)
         const List<Str>& n = p.skel.roles.neck;
         const double at = mod(t * 0.75, 1);
         for (size_t i = 0; i < n.size(); i++) { const double g = 0.07 * exp(-pow((double(i) / double(n.size()) - (1 - at)) / 0.12, 2)) * sin(PI * at); if (g > 0.002) p.scales.set(n[i], {1 + g, 1 + g, 1}); }
         lash(p, [&](double f) { return 2.5 * wave(u - 0.3 * f); });
         p.breathe(u * 2, 0.5);
         p.blink(blinks(t, 1.4, 3.2));
       })},
      {"Sniff", clip("Sniff the ground", "eat", 4, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         bow(p, 1, 0.17 + 0.05 * wave(u * 2), 40 * wave(u));
         p.head({.up = 4 * wave(t * 3), .left = 8 * wave(u + 0.1)});
         p.breathe(u * 4, 0.5);
         lash(p, [&](double f) { return -3 * wave(u - 0.3 * f); });
         p.blink(blinks(t, 1.8));
       })},

      {"Call", clip("Bellow", "voice", 3.6, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         // down and back for breath, and then all of the neck is one horn
         const double w = hold(t, 0.1, 0.9, 1.0, 1.5), k = hold(t, 0.95, 1.6, 2.7, 3.5), jit = wave(t * 6) * hold(t, 1.4, 1.7, 2.6, 2.9);
         p.neck({.up = 12 * w});
         p.head({.up = -34 * w});
         lay(p, k, [&](double f) { return V2{lerp(34, 58, sin(PI * f)) + 0.8 * jit, 10 * wave(t * 0.25) * f}; }, {.up = 14 + jit, .left = 0});
         p.up += -1.5 * w + 4 * k;
         p.jaw(5 * w + 30 * hold(t, 1.2, 1.6, 2.6, 3));
         p.turn("Tongue", 4 * jit - 6 * k);
         p.scales.set(p.skel.roles.neck[2], {1 + 0.07 * w + 0.03 * k, 1 + 0.07 * w + 0.03 * k, 1});
         lash(p, [&](double f) { return 2.5 * k * wave(t * 0.6 - 0.4 * f); }, [&] { return 2.2 * k; });
         p.blink(0.6 * k);
       }, {.marks = {{"call", 1.3}}})},
      {"Yawn", clip("Yawn", "voice", 3, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         const double k = hold(t, 0.3, 1.3, 1.9, 2.6);
         p.neck({.up = 14 * k}).head({.up = 6 * k, .left = 10 * k, .tilt = 12 * k});
         p.jaw(40 * hold(t, 0.5, 1.3, 1.9, 2.3) + 9 * hold(t, 2.3, 2.45, 2.5, 2.7));
         p.turn("Tongue", -10 * k);
         p.breathe(0.25 * k, 2);
         p.blink(hold(t, 0.7, 1.1, 2, 2.6));
       })},

      {"Happy", clip("Happy", "feel", 2.4, true, [](APose& p, double, double u, const ClipContext& a) {
         carried(p, a);
         const double s = wave(u), l = max(0, s), r = max(0, -s);
         p.x -= 0.05 * s;
         p.y += 0.018 * abs(s);
         p.roll += 1.6 * s;
         p.leg("FL", {.up = 0.13 * l, .flat = 1 - 0.6 * l, .flex = 40 * l}).leg("FR", {.up = 0.13 * r, .flat = 1 - 0.6 * r, .flex = 40 * r});
         sway(p, 7, -30, u, 0.4);
         p.head({.up = 5 * wave(u * 2), .tilt = 14 * wave(u - 0.25)});
         lash(p, [&](double f) { return 7 * wave(u * 2 - 0.5 * f); }, [] { return 2.5; });
         p.jaw(10 + 3 * wave(u * 4));
         p.blink(0.3);
       })},
      {"Scared", clip("Cower", "feel", 2.4, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         const double jit = wave(t * 11);
         p.y -= 0.16;
         p.spine({.arch = 9});
         p.leg("*", {.splay = 6});
         // the head drawn back over its own shoulders and the tail along its side
         p.neck({.up = -34, .left = 34 + 5 * wave(u)}).head({.up = 24 + jit, .left = 22 * wave(u + 0.05) - 10});
         p.x += 0.004 * jit;
         lash(p, [&](double f) { return 7 + 3 * f + 0.4 * jit; }, [] { return -2.0; });
         p.breathe(u * 4);
         p.blink(0.1 + 0.5 * hold(t, 1.2, 1.3, 1.4, 1.6));
       })},
      {"ShakeOff", clip("Shake itself", "feel", 2.2, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         const auto f = [&](double d) { return hold(t, 0.1 + d, 0.35 + d, 1 + d, 1.35 + d) * wave(t * 4 - d * 1.8); };
         const List<Str>& n = p.skel.roles.neck;
         for (size_t i = 0; i < n.size(); i++) { const double d = 0.35 - (0.35 * i) / double(n.size()); p.turn(n[i], 0, 5 * f(d), -4 * f(d)); }
         p.head({.tilt = 24 * f(0)});
         p.turn("Chest", 0, 0, 5 * f(0.4)).turn("Loin", 0, 0, 4 * f(0.5)).hips(0, 0, 5 * f(0.55));
         lash(p, [&](double g) { return 6 * hold(t, 0.6, 0.9, 1.6, 2.1) * wave(t * 3 - 0.7 * g); });
         p.blink(hold(t, 0.1, 0.2, 1.1, 1.3));
       })},
      {"Stretch", clip("Stretch", "feel", 3.6, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         const double f = hold(t, 0.2, 1.3, 1.9, 2.8), g = hold(t, 2.2, 2.7, 2.9, 3.5);
         p.up -= 9 * f;
         p.y -= 0.1 * f;
         p.z -= 0.1 * f;
         p.shift("F", {.ahead = 0.1 * f});
         lay(p, f, [](double v) { return V2{lerp(-4, 8, v), 0}; }, {.up = 2});
         lash(p, [] { return 0.0; }, [&] { return 3 * f - 1.5 * g; });
         p.jaw(20 * hold(t, 0.8, 1.2, 1.7, 2.2));
         p.shift("HR", {.up = 0.08 * g, .ahead = -0.34 * g, .tip = 24 * g});
         p.x += 0.04 * g;
         p.blink(hold(t, 0.8, 1.2, 1.9, 2.4));
       })},

      {"Threaten", clip("Threaten", "fight", 2.8, true, [](APose& p, double, double u, const ClipContext& a) {
         carried(p, a);
         const double s = wave(u);
         // the neck drawn up and back like a snake that has made up its mind, the tail going from side to side
         lay(p, 1, [&](double f) { return V2{lerp(74, 40, f) + 5 * wave(u * 2 - 0.2 * f), 16 * wave(u - 0.25 * f)}; }, {.up = -10, .left = 16 * wave(u - 0.25)});
         p.jaw(24 + 3 * wave(u * 20));
         p.up += 3;
         p.roll += 1.5 * s;
         lash(p, [&](double f) { return 8 * wave(u * 2 - 0.45 * f); }, [] { return 2.5; });
         p.leg("FL", {.up = 0.14 * hold(u, 0.1, 0.2, 0.25, 0.32), .ahead = 0.06 * hold(u, 0.1, 0.22, 0.25, 0.34)});
         p.breathe(u * 3);
         p.blink(0.15);
       })},
      {"Attack", clip("Come down with both forefeet", "fight", 2, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         const double w = hold(t, 0, 0.35, 0.4, 0.7), k = keys(t, {{0.4, 0}, {0.98, 1}, {1.08, 0.98}, {1.32, 0}}), hit = hold(t, 1.28, 1.38, 1.46, 1.95), r = ring(t - 1.34, 3.5, 0.5);
         p.y += -0.08 * w - 0.07 * hit + 0.012 * r;
         tilt(p, 21 * k - 2 * w - 3 * hit);
         p.neck({.up = 8 * k - 12 * hit}).head({.up = -10 * k + 14 * hit + 3 * r});
         p.leg("F", {.up = 0.62 * k, .ahead = 0.1 * k + 0.05 * hit, .flat = 1 - min(1, k * 2), .curl = 30 * k, .flex = 46 * k});
         p.shift("FR", {.up = -0.07 * k});
         p.jaw(24 * hold(t, 0.6, 1, 1.4, 1.7));
         lash(p, [&](double f) { return 1.5 * r * f; }, [&] { return -1.5 * k + 2.5 * hit; });
       }, {.marks = {{"stomp", 1.32}}})},
      {"Hurt", clip("Hit", "fight", 0.9, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         const double k = keys(t, {{0, 0}, {0.12, 1}, {0.32, 0.7}, {0.72, -0.06}, {0.9, 0}});
         p.x -= 0.06 * k;
         p.y -= 0.05 * k;
         p.roll += 4 * k;
         p.spine({.left = 9 * k});
         p.neck({.up = 12 * k, .left = 30 * k}).head({.left = 10 * k, .tilt = 12 * k});
         p.jaw(26 * hold(t, 0, 0.1, 0.28, 0.5));
         lash(p, [&](double f) { return 5 * k * (0.4 + f); });
         p.blink(hold(t, 0, 0.07, 0.3, 0.5));
       })},
      {"Die", clip("Fall and lie dead", "fight", 2.8, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         const double b = hold(t, 0, 0.6, 0.8, 1.3), k = keys(t, {{0.6, 0}, {1.6, 1.02}, {1.8, 0.99}, {1.95, 1}});
         p.y -= 0.24 * b;
         p.neck({.up = 14 * hold(t, 0, 0.5, 0.7, 1.4)});
         gone(p, max(0, k), ramp(t, 1.1, 2.2));
         p.jaw(12 * ramp(t, 0.1, 0.5));
         p.blink(ramp(t, 1.7, 2.2));
       }, {.into = "Dead", .marks = {{"fall", 1.55}}})},
      {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, const ClipContext& a) { carried(p, a); gone(p, 1, 1); p.jaw(12); p.blink(1); })},

      // ---- what only this one does ----
      {"BrowseHigh", clip("Browse in the treetops", "eat", 6, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         // the lips feel for a twig, the head pulls back and strips it, and it chews with its eyes half shut
         const double pull = hold(t, 1.1, 1.4, 1.6, 2.2) + hold(t, 4.1, 4.4, 4.6, 5.2), chew = hold(t, 1.9, 2.3, 3.2, 3.6) + hold(t, 4.9, 5.2, 5.7, 6), l = keys(t, {{0, -16}, {1.5, -16}, {3.2, 18}, {4.6, 18}, {6, -16}});
         lay(p, 1, [&](double f) { return V2{lerp(58, 82, sin(PI * min(1, f * 1.1))) - 26 * f * f + 3 * wave(u * 2 - 0.2 * f) - 5 * pull * f, l * f}; }, {.up = 14 - 16 * pull, .left = l * 1.2, .tilt = 10 * pull * sign(l)});
         p.up += 5;
         p.leg("F", {.ahead = 0.03});
         p.jaw(max(14 * (hold(t, 0.6, 0.95, 1.05, 1.2) + hold(t, 3.6, 3.95, 4.05, 4.2)), chew * (5 + 5 * wave(t * 2))));
         p.turn("Tongue", -9 * (hold(t, 0.6, 0.9, 1, 1.2) + hold(t, 3.6, 3.9, 4, 4.2)));
         lash(p, [&](double f) { return 2.5 * wave(u - 0.4 * f); }, [] { return -0.6; });
         p.blink(max(0.5 * chew, blinks(t, 0.3, 3.5)));
       })},
      {"RearUp", clip("Rear up on its tail", "tricks", 6, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         const double w = hold(t, 0.1, 0.8, 0.9, 1.5), k = keys(t, {{0.9, 0}, {2.3, 1.02}, {2.6, 1}, {4.0, 1}, {4.3, 0.93}, {4.95, 0}}), hit = hold(t, 4.9, 5.0, 5.12, 5.7), r = ring(t - 4.95, 3, 0.6), s = wave((t - 2.4) * 0.6) * hold(t, 2.3, 2.7, 3.6, 4.1);
         p.y += -0.13 * w - 0.1 * hit + 0.015 * r;
         p.z -= 0.1 * w + 0.05 * k;
         tilt(p, -3 * w + 50 * k - 3 * hit);
         // hind legs, tail: three legs of a stool
         p.leg("H", {.out = 0.05 * k, .ahead = 0.12 * k, .toe = 8 * k});
         p.leg("F", {.free = clamp(k * 1.6, 0, 1), .joints = {26 + 10 * s, 44, -44, -26}});
         p.leg("FR", {.joints = {12 - 10 * s, 52, -44, -26}});
         lash(p, [&](double f) { return 2 * s * (0.4 + f); }, [&](double f) { return (-7 + 12 * f) * k + 2 * hit; });
         p.neck({.up = 10 * k - 12 * hit, .left = 14 * s}).head({.up = -34 * k + 12 * hit, .left = 12 * s});
         p.jaw(26 * hold(t, 2.6, 2.9, 3.4, 3.8));
       }, {.marks = {{"up", 2.3}, {"stomp", 4.95}}})},
      {"TailWhip", clip("Crack its tail like a whip", "fight", 2.6, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         // wound up to one side, thrown to the other from the hips, and what goes through it gets faster to the very end
         const double w = hold(t, 0.1, 0.9, 1.0, 1.4), look = hold(t, 0.1, 0.7, 1.5, 2.3);
         const auto at = [&](double f) { return keys(t - 0.26 * f, {{0.9, 0}, {1.25, 1}, {1.55, 0.55}, {2.2, 0}}); };
         p.hips(0, -11 * w + 17 * hold(t, 1.0, 1.22, 1.4, 2.0));
         p.spine({.left = 9 * w - 6 * hold(t, 1.05, 1.25, 1.5, 2.1)});
         lash(p, [&](double f) { return 11 * w * (0.5 + 0.7 * f) - 15 * at(f) * (0.55 + 0.75 * f); }, [&](double f) { return 3 * hold(t, 0.8, 1.2, 1.6, 2.2) * (1 - f); });
         p.neck({.up = -5 * look, .left = 62 * look}).head({.left = 24 * look});
         p.x += 0.05 * w - 0.04 * hold(t, 1.05, 1.25, 1.5, 2.1);
         p.jaw(16 * hold(t, 1.05, 1.25, 1.5, 1.8));
       }, {.marks = {{"crack", 1.52}}})},
      {"NeckSwing", clip("Swing its neck like a boom", "fight", 2.8, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         const double k = hold(t, 0, 0.7, 1.9, 2.7);
         const auto l = [&](double f) { return keys(t - 0.16 * f, {{0, 0}, {0.85, 62}, {0.95, 62}, {1.42, -58}, {1.75, -46}, {2.55, 0}}); };
         lay(p, k, [&](double f) { return V2{lerp(24, 6, f) - 10 * hold(t, 0.9, 1.15, 1.3, 1.7), l(f) * (0.35 + 0.75 * f)}; }, {.up = 2, .left = l(1) * 1.1, .tilt = -l(1) * 0.2});
         const double b = l(0);
         p.x -= 0.0012 * b;
         p.roll += 0.05 * b;
         p.spine({.left = b * 0.12});
         lash(p, [&](double f) { return -0.07 * l(f) * (0.4 + f); });
         p.leg("F", {.out = 0.07 * k});
         p.jaw(18 * hold(t, 0.9, 1.1, 1.4, 1.8));
       }, {.marks = {{"hit", 1.25}}})},
      {"WadeNeckUp", clip("Wade with its neck up", "move", "walk", true, [](APose& p, double, double u, const ClipContext& a) {
         // the water at its shoulders, the feet on the bottom (which is y = 0: so it is of the kind `move`), and the head where the air is
         p.through = true;
         carried(p, a);
         p.y -= 0.02;
         stride(p, a.gaits["walk"].with({.lift = {0.2, 0.18}}), u);
         lay(p, 1, [&](double f) { return V2{lerp(66, 80, sin(PI * f)) - 14 * f + 2 * wave(u * 2 - 0.3 * f), 7 * wave(u - 0.3 * f)}; }, {.up = 4, .left = 5 * wave(u - 0.2)});
         lash(p, [&](double f) { return 6 * wave(u - 0.6 * f); }, [] { return 2.2; });
         p.jaw(4);
         p.blink(0.15);
       }, {.speed = 0.6})},
      {"ShieldYoung", clip("Stand over its young", "tricks", 6, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         // neck and tail bent round to one side until they nearly close, and the head low inside
         p.spine({.left = 14});
         lay(p, 1, [&](double f) { return V2{lerp(26, -52, pow(f, 0.7)) + 3 * wave(u * 2 - 0.2 * f), 34 + 104 * pow(f, 0.8) + 6 * wave(u - 0.2 * f)}; }, {.up = -14 + 5 * wave(u * 2 - 0.3), .left = 160 + 10 * wave(u - 0.25)});
         lash(p, [&](double f) { return 11 + 4 * f + 1.5 * wave(u - 0.4 * f); }, [](double f) { return -1.5 + 1.5 * f; });
         p.x -= 0.03;
         p.breathe(u * 2);
         p.jaw(4 + 3 * hold(t, 2, 2.3, 3, 3.4) * wave(t * 1.5));
         p.look(12 * wave(u * 2));
         p.blink(blinks(t, 0.8, 2.6, 4.9));
       })},
      {"Canter", std::nullopt},
      {"Jump", std::nullopt},
  };
}
/** So much weight has a foot under every corner of it nearly all the time: never a trot, never a leap, only a longer and a quicker walk. */
Named<Gait> gaits() {
  return {
      {"walk", {.time = 1.28, .stride = 1.24, .down = 0.7, .lift = {0.13, 0.11}, .flex = {46, 10}, .curl = 26, .tip = 20, .bob = {.much = 0.014, .times = 2, .at = 0.12}, .sway = 0.05, .roll = 2, .bend = 7, .nod = {.much = 1, .times = 2, .at = 0.05}}},
      {"trot", {.time = 0.96, .stride = 1.5, .down = 0.62, .beats = {{"HL", 0}, {"FL", 0.2}, {"HR", 0.5}, {"FR", 0.7}}, .lift = {0.17, 0.14}, .flex = {55, 14}, .curl = 32, .tip = 26, .carry = -0.015, .bob = {.much = 0.02, .times = 2, .at = 0.14}, .sway = 0.045, .roll = 2.2, .bend = 7, .nod = {.much = 1.5, .times = 2, .at = 0.1}}},
      {"gallop", {.time = 0.7, .stride = 1.86, .down = 0.52, .beats = {{"HL", 0}, {"FL", 0.16}, {"HR", 0.5}, {"FR", 0.66}}, .lift = {0.24, 0.2}, .ahead = {0, 0}, .flex = {64, 18}, .curl = 40, .tip = 32, .carry = -0.06, .bob = {.much = 0.035, .times = 2, .at = 0.18}, .pitch = {.much = 0, .at = 0}, .arch = {.much = 0, .at = 0}, .sway = 0.05, .roll = 3, .bend = 8, .nod = {.much = 2, .times = 2, .at = 0.3}}},
      {"stalk", {.time = 2.3, .stride = 0.96, .down = 0.76, .lift = {0.13, 0.11}, .flex = {40, 8}, .carry = -0.07, .sway = 0.05, .roll = 2, .bend = 5}},
  };
}
OwnClips eggs() {
  return hatching({
      .curl = [](APose& p, double k) {
        p.y -= 0.5 * k;
        p.leg("H", {.ahead = 0.24 * k, .lay = 0.6 * k, .splay = 20 * k}).leg("F", {.ahead = 0.1 * k, .lay = 0.6 * k, .splay = 10 * k});
        p.up += 4 * k;
        p.neck({.up = 176 * k, .left = 30 * k}).head({.up = 26 * k, .left = 20 * k});
      },
      .leap = [](APose& p, double air) {
        for (const LegDef& l : p.skel.legs) {
          LegPose& g = p.legs[l.id];
          g.up += 0.16 * air;
          g.ahead += 0.14 * (l.kind == "fore" ? 1 : -1) * air;
          g.flat = min(g.flat, 1 - air);
          g.flex += 40 * air;
          g.curl += 40 * air;
        }
      },
      .jaw = [](APose& p, double open) { p.jaw(open); },
      .after = [](APose&) {},
  });
}
/** What is small enough leaps as others do. */
AnimalClip hop() {
  const AnimalClip& jump = QUADRUPED()["Jump"];
  return jump.with({.fn = [fn = jump.fn](APose& p, double t, double u, const ClipContext& a) { fn(p, t, u, a); p.y -= 0.04; }});
}

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
void howdah(Kit& k) {
  const V3 body = k.j("Body");
  const double by = body[1], bz = body[2], hips = k.j("Hips")[2], chest = k.j("Chest")[2], R = abs(k.flesh.hit({0, by - 0.03, bz}, {1, 0, 0}, 2, true)->x), mid = lerp(hips, chest, 0.47), L = min(R * 0.86, (chest - hips) * 0.46), W = R * 0.62, t = R * 0.04;
  const auto topAt = [&](double x, double z) { const auto p = k.flesh.hit({x, by - 0.02, z}, {0, 1, 0}, 2, true); return p ? p->y : by; };
  const double fore = topAt(0, mid + L * 0.8), dz = fore - topAt(0, mid - L * 0.8), tip = atan2(dz, L * 1.6) * 0.75;
  const Vec3 ahead(0, sin(tip), cos(tip)), up(0, ahead.z, -ahead.y);
  const double z0 = mid - L * 1.28, z1 = mid + L * 1.22;
  const Sheet pad = k.cover("carpet", backBetween(k, z0, z1), {.reach = R * 1.42, .off = t * 0.6, .thick = t, .rows = 18, .cols = 30, .hem = "fringe", .over = true});
  const int C = int(pad[0].size()) - 1;
  double low = INF;
  for (const auto& q : pad) low = min(low, min(q[0].y, q[C].y));
  clearAway(k, [&](const Vec3& p) { return p.z > z0 - t && p.z < z1 + t && p.y > low; });
  // tassels at its corners and along its hems
  for (int j : {0, C}) for (int i : {0, 3, 6, 9, 12, 15, 18}) { const Vec3& q = pad[min(int(pad.size()) - 1, i)][j]; tassel(k, q, R * 0.2, k.trunkAt(q), "fringe", "canopy"); }
  // its floor lies as high as the back under it comes, on two bolsters
  const Vec3 m0(0, topAt(0, mid), mid);
  const Skin skin = k.trunkAt(m0);
  const SkinAt all = skin;
  double high = 0;
  for (double x : {0.0, 0.5, 1.0}) for (double z : {-1.0, -0.5, 0.0, 0.5, 1.0}) high = max(high, Vec3(x * W, topAt(x * W, mid + z * L), mid + z * L).sub(m0).dot(up));
  const Vec3 o = m0.clone().addScaledVector(up, high + t * 3.2);
  const auto S = [&](double x, double y, double z) { return Vec3(o.clone().addScaledVector(X, x * W).addScaledVector(up, y * R).addScaledVector(ahead, z * L)); };
  const auto M = [&](double x, double y, double z) { return Mat4(Mat4().makeBasis(X, up, ahead).setPosition(S(x, y, z))); };
  const auto slab = [&](std::string_view ch, double x, double y, double z, double w, double h, double d) { box(k.sink(ch), M(x, y, z), {w, h, d}, skin); };
  for (double x : {-0.74, 0.74}) {
    List<Vec3> p;
    Doubles r;
    for (double z : {-1.0, -0.5, 0.0, 0.5, 1.0}) { const Vec3 q = S(x, -0.03, z); const double y = topAt(q.x, q.z) + t; p.push_back(q.clone().setY((q.y + y) / 2)); r.push_back(max(t * 1.5, (q.y - y) / 2 + t)); }
    const Vec3 behind = S(x, 0, -1.05).setY(p[0].y), before = S(x, 0, 1.05).setY(p[4].y);
    k.cord("cushion", listOf<Vec3>(behind, p, before), [&](double f) { const double u = clamp(f * 6 - 1, 0, 3.999); const int i = int(floor(u)); return Girth(lerp(r[i], r[i + 1], u - i) * (f < 0.02 || f > 0.98 ? 0.6 : 1)); }, all, {.cols = 12});
  }
  slab("wood", 0, 0, 0, W * 2.08, R * 0.07, L * 2.08);
  const double H = 0.44, HH = 1.42, b = R * 0.035;
  // walls of wicker, lower where one gets in, a rail round them and posts at the corners
  slab("wicker", 0, H / 2, -1, W * 1.96, H * R, R * 0.06);
  slab("wicker", 0, H * 0.4, 1, W * 1.96, H * R * 0.8, R * 0.06);
  slab("wicker", -1, H * 0.4, 0, R * 0.06, H * R * 0.8, L * 1.96);
  slab("wicker", 1, H * 0.4, -0.62, R * 0.06, H * R * 0.8, L * 0.72);
  slab("wicker", 1, H * 0.4, 0.62, R * 0.06, H * R * 0.8, L * 0.72);
  const auto rail = [&](const List<V3>& q) { k.cord("wood", mapped(q, [&](const V3& e) { return S(e[0], e[1], e[2]); }), b, all, {.cols = 7}); };
  const double y1 = H * 0.82;
  rail({{-1, H + 0.02, -1}, {0, H + 0.05, -1}, {1, H + 0.02, -1}});
  rail({{-1, y1, 1}, {0, y1 + 0.02, 1}, {1, y1, 1}});
  rail({{-1, y1, -1}, {-1, y1, 0}, {-1, y1, 1}});
  rail({{1, y1, -1}, {1, y1, -0.6}, {1, y1, -0.27}});
  rail({{1, y1, 1}, {1, y1, 0.6}, {1, y1, 0.27}});
  for (double z : {-0.27, 0.27}) { rail({{1, 0, z}, {1, 0.2, z}, {1, y1 + 0.02, z}}); k.bead("brass", S(1, y1 + 0.05, z), b * 1.7, skin, {.rows = 6, .cols = 8}); }
  for (double x : {-1, 1}) for (double z : {-1, 1}) {
    rail({{x, -0.05, z}, {x * 1.02, HH * 0.5, z * 1.02}, {x * 1.04, HH, z * 1.04}});
    for (double y : {H * 0.4, H}) hoop(k, "rope", S(x * 1.01, y, z * 1.01), up, b * 1.15, b * 0.5, skin, 10);
  }
  // the roof: cloth over the posts, hanging in scallops, and a knob on it
  constexpr int n = 12;
  const Sheet roof = filled(n + 1, [&](int i) { return filled(n + 1, [&](int j) {
    const double v = (double(i) / n) * 2 - 1, u = (double(j) / n) * 2 - 1, e = max(abs(u), abs(v));
    const bool hang = e > 0.84;
    const double a = abs(u) > abs(v) ? v : u, f = hang ? 1 : e / 0.84;
    const auto out = [&](double w) { return w * (hang ? 1.17 / max(abs(w), 0.84) * (abs(w) > 0.84 ? abs(w) : 1) : 1.36) * (hang && abs(w) <= 0.84 ? 1.16 : 1); };
    return S(out(u), HH + 0.04 + 0.34 * (1 - pow(f, 1.5)) - (hang ? 0.15 + 0.05 * abs(cos(a * PI * 3)) : 0), out(v));
  }); });
  k.cloth("canopy", roof, {.off = 0, .thick = t * 0.4, .even = 0, .hem = "fringe", .skin = [&] { return skin; }, .press = false});
  k.bead("brass", S(0, HH + 0.42, 0), {R * 0.07, R * 0.055, R * 0.07}, skin, {.rows = 7, .cols = 12});
  k.spike("brass", {S(0, HH + 0.42, 0), S(0, HH + 0.52, 0), S(0, HH + 0.66, 0)}, R * 0.035, skin, {.cols = 8});
  // cushions
  const auto soft = [](Vec3& v) { const double m = either(max(abs(v.x), abs(v.y), abs(v.z)), 1); v.multiplyScalar(lerp(1, 1 / m, 0.45)); };
  ball(k.sink("cushion"), M(0, 0.11, -0.3).scale(Vec3(W * 0.86, R * 0.1, L * 0.56)), skin, {.rows = 8, .cols = 18, .warp = soft});
  ball(k.sink("carpet"), M(0, 0.32, -0.8).scale(Vec3(W * 0.8, R * 0.17, L * 0.13)), skin, {.rows = 8, .cols = 18, .warp = soft});
  k.anchor("rider", {.bone = k.skel.names[0], .at = S(0, 0.22, -0.3), .up = up, .ahead = ahead, .r = W * 0.6});
  // two girths, and a ladder down its left side
  for (double z : {mid - L * 0.72, mid + L * 0.74}) {
    const List<RingPoint> s = k.strap("strap", Vec3(0, by - 0.03, z), Z, {.wide = R * 0.13, .thick = t, .off = [&](const Vec3& p) { return p.y > low ? t * 1.7 : t * 0.4; }, .lie = true});
    for (double f : {0.36, 0.64}) { const RingPoint& q = s[int(round(double(s.size()) * f))]; buckle(k, "brass", q, R * 0.17, Vec3().crossVectors(Z, q.n), SkinAt(k.trunkAt(q.p))); }
  }
  const auto side = [&](double y, double z) { const auto p = k.flesh.hit({0, y, z}, {1, 0, 0}, 2, true); return p ? abs(p->x) : R; };
  const double wideY = by - R * 0.3, far = side(wideY, mid);
  const Vec3 from = S(1.03, 0, 0);
  const double drop = from.y - (wideY - R * 0.75);
  const auto at = [&](double f, double z) { const double y = from.y - f * drop, x = side(max(y, wideY), mid); return Vec3(max(lerp(from.x, far, smoothstep(0, 0.35, f)), y < wideY ? far : x) + t * 3.4, y, mid + z * R * 0.17); };
  for (int z : {-1, 1}) k.cord("rope", filled(9, [&](int i) { return at(i / 8.0, z); }), R * 0.022, k.trunkAt, {.cols = 6});
  for (int i = 1; i <= 7; i++) {
    const double f = i / 7.4;
    const Vec3 a = at(f, -1.25), e = at(f, 1.25);
    const Skin on = k.trunkAt(a);
    k.cord("wood", {a, a.clone().lerp(e, 0.5), e}, R * 0.027, SkinAt(on), {.cols = 6});
    for (int z : {-1, 1}) k.bead("rope", at(f, z), R * 0.036, on, {.rows = 5, .cols = 7});
  }
}
void garland(Kit& k) {
  const Backbone line = backbone(k);
  const Body& b = bodyOf(k.skel);
  const double hs = b.hs, turns = 2.7, r = 0.0062 * lerp(0.75, 1.15, b.w);
  const auto at = [&](double u) { const double v = lerp(line.f["Chest"] + 0.03, line.f["Head"] - 0.032, u); const auto q = onHide(k, line.c(v), line.way(v), 110 + u * turns * 360, 1); return q ? *q : Rooted{{line.c(v), Y}, line.way(v)}; };
  constexpr int n = 84, m = 19;
  const List<Rooted> path = filled(n + 1, [&](int i) { return at(double(i) / n); });
  for (int o : {0, 1}) k.cord("vine", mapped(path, [&](const Rooted& q, int i) { return Vec3(q.p.clone().addScaledVector(q.n, r * (0.9 + 0.7 * sin(i * 0.9 + o * PI))).addScaledVector(q.d, r * 0.9 * cos(i * 0.9 + o * PI))); }), r * 0.72, k.skinAt, {.cols = 5});
  const double big = r * 5.4 * lerp(1, hs / 1.18, 0.3);
  for (int i = 0; i < m; i++) {
    const double u = (i + 0.4) / m, z = big * lerp(1.1, 0.72, u) * (0.82 + 0.36 * hash(i * 3.3));
    const Rooted q = at(u), g = at(u + 0.5 / m);
    const Skin skin = k.skinAt(q.p), gs = k.skinAt(g.p);
    const Vec3 along = at(min(1, u + 0.012)).p.sub(q.p).normalize();
    const bool pale = i % 3 == 1;
    bloom(k, q.p.clone().addScaledVector(q.n, r * 1.7), q.n.clone().addScaledVector(along, 0.3 * (hash(i) - 0.5)).normalize(), z, pale ? "pale" : "rose", "heart", skin, pale ? 7 : 6);
    for (int s : {1, -1}) k.lock(g.p.clone().addScaledVector(g.n, r), g.d.clone().multiplyScalar(s).addScaledVector(g.n, 0.55).addScaledVector(along, 0.5), {.len = z * 1.25, .wide = z * 0.36, .thick = 0.16, .flat = along, .skin = SkinAt(gs), .points = 4, .sink = "leaf", .belly = 0.4});
  }
}
void bridle(Kit& k) {
  const Body& b = bodyOf(k.skel);
  const Skull& q = b.skull;
  constexpr int N = 28;
  const Skin a0 = k.on("Head"), a1 = k.on("Jaw");
  const auto on = [&](double low) { Skin s{}; return Skin(skinMix(s, a0, a1, low)); };
  const auto places = [](const List<MuzzlePoint>& line) { return mapped(line, [](const MuzzlePoint& e) { return e.p; }); };
  const double hs = b.hs, r = 0.0042 * hs, zt = q.top.back().z, z = lerp(q.eye[2], zt, 0.42);
  const List<MuzzlePoint> nose = muzzleRing(b, z, r * 0.8, N);
  const auto lips = [&](const Vec3&, double f) { return on(nose[int(round(f * N)) % N].low); };
  sweep(k.sink("rope"), places(nose), r, lips, {.closed = true, .cols = 7});
  sweep(k.sink("red"), places(muzzleRing(b, z - 0.009, r * 0.6, N)), r * 0.7, lips, {.closed = true, .cols = 6});
  // over the crown behind the eyes and under the throat
  const double y0 = b.H(0, -0.02, 0)[1], y1 = b.H(0, -0.06, 0)[1];
  const List<RingPoint> s = k.strap("rope", b.H(0, -0.004, 0.006), Vec3(0, 0.3, 1).normalize(), {.wide = r * 2.1, .thick = r * 1.5, .limbs = true, .round = true, .skin = [&](const Vec3& p) { return on(0.8 * smoothstep(y0, y1, p.y)); }, .lie = true, .of = k.only({"Head", "Jaw"})});
  const double n = double(s.size());
  const Vec3 top = s[0].p;
  const auto over = [&](const Vec3& p) { const Onto e = k.flesh.onto(p); return Vec3(e.p.clone().addScaledVector(e.n, r * 0.9)); };
  const V3 brow = b.H(0, q.top[1].y + q.top[1].up, q.eye[2] - 0.004);
  const auto met = k.flesh.hit({0, brow[1] - 0.02 * hs, brow[2]}, {0, 1, 0});
  const Vec3 front = met ? *met : v3(brow);
  const Vec3 c1 = over(top.clone().lerp(front, 0.5).add(Vec3(0, 0.01, 0))), c2 = over(front.clone().lerp(nose[0].p, 0.5).add(Vec3(0, 0.01, 0)));
  k.cord("rope", {top, c1, front.clone().addScaledVector(Y, r), c2, nose[0].p}, r * 0.85, SkinAt(a0), {.cols = 6});
  const Backbone line = backbone(k);
  const double chest = line.f["Chest"], head = line.f["Head"];
  k.sides([&](int d) {
    const int i = int(round(N * 0.235));
    const Vec3 e = nose[d > 0 ? i : N - i].p, g = s[int(round(n * (d > 0 ? 0.24 : 0.76)))].p;
    const Skin sk = on(0.3), h1 = on(0.2);
    Vec3 m = over(e.clone().lerp(g, 0.5));
    m.y = min(m.y, b.H(0, q.eye[1] - q.eyeR * 1.5, 0)[1]);
    if (const auto l = k.flesh.hit({0, m.y, m.z}, {double(d), 0, 0})) m.x = l->x + d * r;
    k.cord("rope", {e, m, g}, r * 0.85, SkinAt(sk), {.cols = 6});
    for (const Vec3& v : {e, g}) k.bead("knot", v, r * 1.9, sk, {.rows = 6, .cols = 9});
    const Vec3 o = e.clone().add(Vec3(d * r * 1.6, -r * 2.6, 0));
    hoop(k, "brass", o, X, r * 2.3, r * 0.62, sk, 14);
    // the reins lie along the neck and meet over the shoulders
    const Doubles along{0.9, 0.82, 0.74, 0.62, 0.5, 0.38, 0.26, 0.14, 0.03};
    const List<Vec3> path = mapped(along, [&](double u, int j) {
      const double v = lerp(chest + 0.02, head, u);
      const auto h = onHide(k, line.c(v), line.way(v), lerp(0, 86, pow(j / 8.0, 1.15)), d);
      return Vec3((h ? h->p : line.c(v)).clone().addScaledVector(h ? h->n : Y, r * 1.1));
    });
    const Vec3 first = path[0], o1 = o.clone().add(Vec3(0, -r * 1.6, 0));
    const List<Vec3> hang = mapped(Doubles{0.35, 0.7}, [&](double u) { Vec3 v = o1.clone().lerp(first, u); if (const auto l = k.flesh.hit({0, v.y, v.z}, {double(d), 0, 0})) v.x = d * max(abs(v.x), abs(l->x) + r * 1.3); return v; });
    k.cord("rope", listOf<Vec3>(o1, hang, path), r * 0.8, SkinAt([&](const Vec3& p) { return p.z > first.z ? h1 : k.skinAt(p); }), {.cols = 6});
    tassel(k, g.clone().add(Vec3(d * r * 1.5, -r * (1.5 + 3 * 0.4), 0)), r * 8, sk, "brass", "blue");
  });
  const double v = chest + 0.02 + 0.03 * (head - chest);
  if (const auto e = onHide(k, line.c(v), line.way(v), 90)) {
    const Skin skin = k.skinAt(e->p);
    k.bead("knot", e->p.clone().addScaledVector(e->n, r * 1.2), r * 2.4, skin, {.rows = 6, .cols = 10});
    for (int d : {-1, 1}) {
      const Vec3 a = e->p.clone().addScaledVector(e->n, r * 1.5);
      const auto p = onHide(k, line.c(v - 0.012), line.way(v - 0.012), 74, d);
      if (!p) continue;
      const Vec3 z1 = p->p.clone().addScaledVector(p->n, r * 1.4);
      k.cord("rope", {a, a.clone().lerp(z1, 0.5).addScaledVector(e->n, r * 0.8), z1}, r * 0.75, SkinAt(skin), {.cols = 6});
      tassel(k, z1.clone().add(Vec3(d * r, 0, 0)), r * 7, k.skinAt(p->p), "brass", "red");
    }
  }
  tassel(k, front.clone().add(Vec3(0, r * 2.4, r * 2.6)), r * 7.5, a0, "brass", "red");
}
void neckRings(Kit& k) {
  const Backbone line = backbone(k);
  constexpr int n = 9;
  constexpr const char* ch[n] = {"gold", "enamel", "gold", "gold", "red", "gold", "gold", "enamel", "gold"};
  const double a = line.f["Neck2"], z = lerp(line.f["Neck4"], line.f["Neck5"], 0.5), step = line.c(a).distanceTo(line.c(z)) / (n - 1);
  List<RingPoint> s;
  for (int i = n - 1; i >= 0; i--) {
    const double v = lerp(a, z, double(i) / (n - 1));
    s = k.strap(ch[i], line.c(v), line.way(v), {.wide = step * 0.94, .thick = step * 0.42, .round = true, .skin = k.neckAt, .lie = true});
    if (ch[i] == Str("gold") && i % 3 == 0) for (int j = 0; j < 12; j++) { const RingPoint& q = s[size_t(round((j / 12.0) * double(s.size()))) % s.size()]; stud(k, "dark", q, step * 0.2, step * 0.14, k.neckAt(q.p)); }
  }
  const RingPoint& q = s[s.size() >> 1];
  const Skin skin = k.neckAt(q.p);
  const double r = step * 1.25;
  const Vec3 p = clearOf(k, q.p.clone().add(Vec3(0, -r * 0.6, r * 0.2)), r * 1.15);
  hoop(k, "dark", q.p.clone().lerp(p, 0.45), X, r * 0.42, r * 0.12, skin, 10);
  jingle(k, p, r, skin, "gold", "dark");
}

List<WearDef> wardrobe() {
  return {
      {.id = "longneck-howdah", .label = "Howdah", .about = "A wicker room with a roof, cushions and a rope ladder. The view is worth the climb.", .slot = "back",
       .channels = {{"carpet", {.kind = "felt", .color = "#a83a34"}}, {"fringe", {.kind = "braid", .color = "#e6b955"}}, {"wicker", {.kind = "straw", .color = "#c99a56"}}, {"wood", {.kind = "leather", .color = "#6b4226"}}, {"canopy", {.kind = "stripe", .color = "#2f7f86"}}, {"cushion", {.kind = "cloth", .color = "#d9743a"}}, {"rope", {.kind = "braid", .color = "#d8c08a"}}, {"brass", {.kind = "metal", .color = "#c9973f"}}, {"strap", {.kind = "leather", .color = "#4f2d1c"}}},
       .build = howdah},
      {.id = "longneck-garland", .label = "Climbing roses", .about = "Wound round its neck from the shoulders to the ears. It took a whole morning, and it ate the first one.", .slot = "neck",
       .channels = {{"vine", {.kind = "braid", .color = "#4f7a3a"}}, {"leaf", {.kind = "cloth", .color = "#6fa04a"}}, {"rose", {.kind = "cloth", .color = "#e25a6a"}}, {"pale", {.kind = "cloth", .color = "#f7e2c8"}}, {"heart", {.kind = "knit", .color = "#f0b93a"}}},
       .build = garland},
      {.id = "longneck-bridle", .label = "Rope bridle", .about = "Soft rope, three tassels and very long reins. It goes where it likes; the reins are for company.", .slot = "face",
       .channels = {{"rope", {.kind = "braid", .color = "#d9b26a"}}, {"knot", {.kind = "leather", .color = "#6b3a24"}}, {"brass", {.kind = "metal", .color = "#c9973f"}}, {"red", {.kind = "knit", .color = "#c23f36"}}, {"blue", {.kind = "knit", .color = "#2f7f94"}}},
       .build = bridle},
      {.id = "longneck-rings", .label = "Neck rings", .about = "Gold and enamel, one for each year it has carried the bell.", .slot = "neck",
       .channels = {{"gold", {.kind = "metal", .color = "#d8a53c"}}, {"enamel", {.kind = "plastic", .color = "#2f7f94"}}, {"red", {.kind = "plastic", .color = "#b8402f"}}, {"dark", {.kind = "metal", .color = "#5a4324"}}},
       .build = neckRings},
  };
}

SpeciesDef longneck() {
  OwnClips young = eggs();
  young.insert(young.begin(), {"Jump", hop()});
  return {
    .id = "longneck",
    .label = "Longneck",
    .about = "Dinosaurs on four pillars with a neck to fetch the top of a tree and a tail to keep the rest away.",
    .group = "old",
    .plan = "quadruped",
    .scale = 9.5,
    .sliders = {
        {"head", {.label = "Head", .min = 0.7, .max = 2}},
        {"eyes", {.label = "Eyes", .min = 0.8, .max = 1.5}},
        {"neck", {.label = "Neck", .min = 0.45, .max = 1.4}},
        {"rise", {.label = "How upright the neck is", .min = 0.3, .max = 1.55}},
        {"trunk", {.label = "Length", .min = 0.8, .max = 1.25}},
        {"bulk", {.label = "Bulk", .min = 0.65, .max = 1.3}},
        {"legs", {.label = "Legs", .min = 0.6, .max = 1.25}},
        {"shoulders", {.label = "Shoulders over the hips", .min = 0.88, .max = 1.4}},
        {"tail", {.label = "Tail", .min = 0.5, .max = 1.6}},
        {"whip", {.label = "How thin the tail runs out", .min = 0.6, .max = 1.6}},
        {"spines", {.label = "Spines and studs", .min = 0, .max = 1.4}},
        {"claws", {.label = "Thumb claw", .min = 0.4, .max = 1.6}},
    },
    .options = {
        {"nose", {.label = "Nose", .values = {"smooth", "arched"}}},
        {"back", {.label = "Back", .values = {"smooth", "crest", "studs", "forked"}}},
        {"mask", {.label = "Mask", .values = {"none", "band"}}},
        {"egg", {.label = "Egg to hatch from", .values = {"none", "shell"}}},
    },
    .patterns = {"saddled", "banded", "barred", "toothed", "patched", "spotted", "plain"},
    .colors = {{"coat", "#7f9c86"}, {"back", "#4c6f6a"}, {"light", "#b9c79a"}, {"belly", "#efe6c2"}, {"mark", "#33504f"}, {"rim", "#a9c29a"}, {"ink", "#1f2a2c"}, {"foot", "#59685f"}, {"spine", "#d08a4a"}, {"egg", "#dfe6da"}, {"speck", "#6f8a86"}, {"horn", "#b9a684"}, {"eyes", "#c9852e"}, {"mouth", "#a8565a"}, {"throat", "#4a2028"}},
    .breeds = {
        {"longneck", {.label = "Longneck", .about = "As long as three buses and in no more of a hurry."}},
        {"whiptail", {.label = "Whip-tail", .about = "Low, slender and very long; the last third of it is a whip that cracks.", .size = 1.05, .body = {{"neck", 1.12}, {"rise", 0.42}, {"bulk", 0.84}, {"trunk", 1.1}, {"tail", 1.5}, {"whip", 1.6}, {"legs", 0.9}, {"shoulders", 0.94}, {"head", 0.88}, {"spines", 0.9}}, .options = {{"back", "crest"}, {"mask", "band"}}, .pattern = "barred", .colors = {{"coat", "#d49a56"}, {"back", "#9a5b3c"}, {"light", "#ecc98a"}, {"belly", "#f8ebc8"}, {"mark", "#4a3040"}, {"rim", "#f0c27a"}, {"foot", "#8a5f4a"}, {"spine", "#c8452e"}, {"eyes", "#e8b93a"}}}},
        {"highshoulder", {.label = "High-shouldered", .about = "Forelegs like towers, a neck like a crane, and a nose it can be heard with from the next valley.", .size = 1.2, .body = {{"shoulders", 1.32}, {"neck", 1.18}, {"rise", 1.36}, {"legs", 1.05}, {"tail", 0.68}, {"trunk", 0.95}, {"bulk", 0.92}, {"head", 1.02}, {"spines", 0}}, .options = {{"nose", "arched"}}, .pattern = "patched", .colors = {{"coat", "#dfb878"}, {"back", "#b98248"}, {"light", "#edd6a4"}, {"belly", "#f7ecd0"}, {"mark", "#8d4f30"}, {"rim", "#f0dcae"}, {"foot", "#6f4c3a"}, {"spine", "#8d4f30"}, {"eyes", "#5a3a24"}}}},
        {"armoured", {.label = "Armoured", .about = "Shorter in the neck, broad in the beam, with bone set in its hide like cobbles.", .size = 0.62, .body = {{"neck", 0.76}, {"rise", 0.95}, {"bulk", 1.22}, {"legs", 0.84}, {"tail", 0.86}, {"whip", 0.7}, {"head", 1.12}, {"spines", 1.15}}, .options = {{"back", "studs"}}, .pattern = "toothed", .colors = {{"coat", "#b7785a"}, {"back", "#6a4a4c"}, {"light", "#dcab80"}, {"belly", "#f0d9b4"}, {"mark", "#4e3640"}, {"rim", "#e09a62"}, {"foot", "#4c3a3c"}, {"spine", "#d9c39a"}, {"eyes", "#e0a83a"}}}},
        {"spined", {.label = "Spined neck", .about = "Two rows of spines like a pair of combs. Nobody has bitten it in the neck twice.", .size = 0.5, .body = {{"neck", 0.88}, {"rise", 0.9}, {"bulk", 0.86}, {"tail", 1.12}, {"whip", 1.25}, {"legs", 0.96}, {"head", 1.14}, {"spines", 1.15}}, .options = {{"back", "forked"}, {"mask", "band"}}, .pattern = "banded", .colors = {{"coat", "#8a6f9c"}, {"back", "#4f3f68"}, {"light", "#c9a8b8"}, {"belly", "#f0dcd2"}, {"mark", "#2e2444"}, {"rim", "#d99ab0"}, {"foot", "#4a3e54"}, {"spine", "#ee9a3e"}, {"horn", "#f0b860"}, {"eyes", "#f2c43a"}}}},
        {"dwarf", {.label = "Island dwarf", .about = "Big once. Then the sea rose, the island shrank and so did he.", .size = 0.24, .body = {{"neck", 0.72}, {"rise", 1.1}, {"bulk", 1.2}, {"legs", 0.66}, {"tail", 0.72}, {"trunk", 0.9}, {"head", 1.5}, {"eyes", 1.12}, {"spines", 0.8}}, .options = {{"back", "crest"}}, .pattern = "spotted", .colors = {{"coat", "#4fa08a"}, {"back", "#2f6f74"}, {"light", "#a9d29a"}, {"belly", "#f4edc0"}, {"mark", "#e9a23b"}, {"rim", "#2f6f74"}, {"foot", "#2f5358"}, {"spine", "#e4603a"}, {"eyes", "#e4603a"}}, .clips = {{"Jump", hop()}}}},
        {"hatchling", {.label = "Hatchling", .about = "It weighs as much as a dog, and will not for long.", .size = 0.1, .body = {{"neck", 0.62}, {"rise", 1.2}, {"bulk", 0.95}, {"legs", 0.82}, {"tail", 0.62}, {"trunk", 0.86}, {"head", 2}, {"eyes", 1.4}, {"spines", 0}, {"claws", 0.6}}, .options = {{"egg", "shell"}}, .pattern = "saddled", .colors = {{"coat", "#a9c08a"}, {"back", "#6f9a80"}, {"light", "#d6d8a4"}, {"belly", "#f8f0d2"}, {"mark", "#4f7a70"}, {"rim", "#c9d69a"}, {"foot", "#8a9a80"}, {"eyes", "#8a5a2e"}}, .clips = young}},
    },
    .skeleton = skeleton,
    .jawOpen = OPEN,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = EGG_LOOKS(),
    .fine = [](double, double, double z, Kit& k) { return z > k.j("Head")[2] - 0.02 ? 1.9 : 1.0; },
    .manner = {.neck = 0, .head = 0, .tail = 0, .tailRun = 4, .wag = 5, .wagRate = 0.3},
    .gaits = gaits(),
    // (its head is too far off to lunge with, and what it weighs is what it fights with)
    .clips = clips().take(quadruped_clips::fights({"Bite", "Stamp"})),
    .wear = wardrobe(),
  };
}

}  // namespace
}  // namespace fx::animals

namespace fx {
void bring_animals_species_longneck() {
  bring_animals_clips_quadruped();
  bring_animals_dinosaurs();
  animals::registerSpecies(animals::longneck());
}
}  // namespace fx
