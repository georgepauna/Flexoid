#include "textures.h"

#include <mutex>

#include "core/math.h"

namespace fx {

// ---- tileable noise ----------------------------------------------------------
double h2(double x, double y, double seed) {
  int32_t n = imul(toInt(x), 374761393) ^ imul(toInt(y), 668265263) ^ imul(toInt(seed), 1274126177);
  n = imul(n ^ static_cast<int32_t>(static_cast<uint32_t>(n) >> 13), 1103515245);
  n ^= static_cast<int32_t>(static_cast<uint32_t>(n) >> 16);
  return static_cast<uint32_t>(n) / 4294967296.0;
}
static int wrapped(int a, int n) { return ((a % n) + n) % n; }
static double sm(double t) { return t * t * (3 - 2 * t); }

// the corners of the cells asked about, per noise (its cells and its seed): drawn once, asked for by every texel of the tile
static std::unordered_map<int64_t, Doubles>& latticesOf() { static thread_local PerThread<std::unordered_map<int64_t, Doubles>> mine; return mine(); }
double noise(double u, double v, int fx, int fy, int seed) {
  std::unordered_map<int64_t, Doubles>& lattices = latticesOf();
  Doubles& at = lattices[fx + 256 * (fy + 256 * static_cast<int64_t>(seed))];
  if (at.empty()) {
    // (whoever asks for noise without making a tile of it does not keep a great many of these)
    if (lattices.size() > 4096) { lattices.clear(); return noise(u, v, fx, fy, seed); }
    at.resize(static_cast<size_t>(fx) * fy);
    for (int y = 0; y < fy; y++) for (int x = 0; x < fx; x++) at[y * fx + x] = h2(x, y, seed);
  }
  const double x = u * fx;
  const double y = v * fy;
  const double ix = floor(x);
  const double iy = floor(y);
  const double tx = sm(x - ix);
  const double ty = sm(y - iy);
  const int cx = static_cast<int>(ix), cy = static_cast<int>(iy);
  const int x0 = wrapped(cx, fx), x1 = wrapped(cx + 1, fx), y0 = wrapped(cy, fy) * fx, y1 = wrapped(cy + 1, fy) * fx;
  const double a = at[y0 + x0], b = at[y0 + x1], c = at[y1 + x0], d = at[y1 + x1];
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}
double fbm(double u, double v, int f, int oct, int seed) {
  double s = 0, a = 0.5, n = 0;
  for (int o = 0; o < oct; o++) {
    s += a * noise(u, v, f, f, seed + o * 17);
    n += a;
    a *= 0.5;
    f *= 2;
  }
  return s / n;
}
V2 cells(double u, double v, int f, int seed) {
  const double x = u * f;
  const double y = v * f;
  const int ix = static_cast<int>(floor(x));
  const int iy = static_cast<int>(floor(y));
  double f1 = 9, f2 = 9;
  for (int dy = -1; dy <= 1; dy++)
    for (int dx = -1; dx <= 1; dx++) {
      const int cx = ix + dx, cy = iy + dy;
      const double px = cx + h2(wrapped(cx, f), wrapped(cy, f), seed);
      const double py = cy + h2(wrapped(cx, f), wrapped(cy, f), seed + 91);
      const double d = sqrt((px - x) * (px - x) + (py - y) * (py - y));
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
  return {f1, f2};
}

// ---- ink ---------------------------------------------------------------------
Floats strokes(double seed, const StrokeSpec& sp, int size) {
  Floats out(static_cast<size_t>(size) * size);
  int k = 0;
  const auto rnd = [&] { return h2(k++, seed, 77); };
  const auto stamp = [&](double x, double y, double r, double a) {
    const int x0 = static_cast<int>(floor(x - r - 1)), x1 = static_cast<int>(ceil(x + r + 1)), y0 = static_cast<int>(floor(y - r - 1)), y1 = static_cast<int>(ceil(y + r + 1));
    for (int yy = y0; yy <= y1; yy++)
      for (int xx = x0; xx <= x1; xx++) {
        const double ex = xx + 0.5 - x, ey = yy + 0.5 - y, d = ex * ex + ey * ey;
        if (d >= (r + 0.6) * (r + 0.6)) continue;
        const double c = a * sat(r + 0.6 - sqrt(d));
        float& at = out[wrapped(yy, size) * size + wrapped(xx, size)];
        if (c > at) at = static_cast<float>(c);
      }
  };
  for (int c = 0; c < sp.n; c++) {
    const double cx = rnd() * size;
    const double cy = rnd() * size;
    const double ang = sp.angle + (rnd() - 0.5) * 2 * sp.spread;
    const double dx = cos(ang), dy = sin(ang);
    const double count = round(lerp(sp.per[0], sp.per[1], rnd()));
    const double base = lerp(sp.len[0], sp.len[1], rnd());
    for (int s = 0; s < count; s++) {
      const double off = (s - (count - 1) / 2) * sp.gap * (0.8 + 0.4 * rnd());
      const double len = base * (0.55 + 0.6 * rnd());
      const double slide = (rnd() - 0.5) * base * 0.35;
      const double bow = sp.bow * len * (rnd() - 0.5) * 2;
      const double w = sp.width * (0.7 + 0.5 * rnd());
      const double a = 0.75 + 0.25 * rnd();
      const double steps = ceil(len * 2);
      for (int i = 0; i <= steps; i++) {
        const double t = i / steps;
        const double along = (t - 0.5) * len + slide;
        const double side = off + bow * sin(PI * t);
        // a pen line: quick to full width, long tapering tail
        const double r = w * pow(sin(PI * pow(t, 0.7)), 0.8);
        stamp(cx + dx * along - dy * side, cy + dy * along + dx * side, r, a);
      }
    }
  }
  return out;
}

double braided(double u, double v) {
  constexpr int N = 14;
  const auto at = [](double x) { return abs((floor(fr(x * 2) * N) + 0.5) / N - 0.5); };
  const double d = at(u) + at(v);
  return max(1 - ss(0.07, 0.1, abs(d - 0.5)), 1 - ss(0.13, 0.16, d));
}

// ---- patterns ------------------------------------------------------------------
namespace {

/** One texel of a pattern: albedo multiplier (grey or rgb). */
struct Texel { double r = 1, g = 1, b = 1; };
struct Pattern {
  std::string_view kind;
  double repeat = 1;
  /** Dark pen strokes and how black they go. */
  Opt<StrokeSpec> ink = {};
  double dark = 0.5;
  /** Light strokes: scuffs, scratches, worn highlights. */
  Opt<StrokeSpec> wear = {};
  double light = 0.2;
  /** The flat painted base under the lines. */
  void (*base)(double u, double v, Texel& o);
};
/**
 * Brushed-on tone: broad patches with a soft but visible edge, the way flat
 * colour laid down by hand pools darker in places. Returns a signed offset.
 */
double wash(double u, double v, int seed, double amount) {
  const double a = fbm(u, v, 2, 3, seed);
  const double b = fbm(u, v, 4, 2, seed + 50);
  return amount * (0.6 * (ss(0.44, 0.56, a) - 0.5) + 0.5 * (b - 0.5));
}
void grey(Texel& o, double a) { o.r = o.g = o.b = a; }
constexpr double UP = PI / 2;

/**
 * The comic look: flat painted colour with soft tonal blotches, hand-drawn
 * hatching and a few worn highlights. No fine weave or grain: lines carry the
 * material instead, as in an inked drawing.
 */
const Pattern PATTERNS[] = {
  {
    .kind = "cloth",
    .repeat = 2,
    // few clusters of long strokes: a patch of hatching reads as shading, scattered ticks read as dirt
    .ink = StrokeSpec{.n = 2, .per = {5, 8}, .len = {70, 150}, .width = 1.3, .angle = UP + 0.5, .spread = 0.35, .gap = 7.5, .bow = 0.05},
    .dark = 0.8,
    .wear = StrokeSpec{.n = 3, .per = {1, 3}, .len = {30, 70}, .width = 1.6, .angle = UP, .spread = 0.7, .gap = 8},
    .light = 0.1,
    .base = [](double u, double v, Texel& o) { grey(o, 0.9 + wash(u, v, 7, 0.13)); },
  },
  {
    .kind = "camo",
    .repeat = 1,
    .ink = StrokeSpec{.n = 2, .per = {4, 7}, .len = {70, 150}, .width = 1.3, .angle = UP + 0.5, .spread = 0.35, .gap = 7.5, .bow = 0.05},
    .dark = 0.8,
    .wear = StrokeSpec{.n = 3, .per = {1, 3}, .len = {30, 70}, .width = 1.6, .angle = UP, .spread = 0.7, .gap = 8},
    .light = 0.1,
    .base = [](double u, double v, Texel& o) {
      // cloth printed to break up a shape: the channel's colour in three tones, big hard-edged blotches of a dark one
      // (gone a little brown) and smaller ones of a pale one over the middle tone
      const double dark = ss(0.555, 0.575, fbm(u, v, 3, 3, 71)), pale = ss(0.6, 0.62, fbm(u, v, 5, 4, 97)) * (1 - dark);
      const double a = 0.8 + wash(u, v, 7, 0.08);
      o.r = a * (1 - 0.5 * dark + 0.22 * pale);
      o.g = a * (1 - 0.53 * dark + 0.2 * pale);
      o.b = a * (1 - 0.6 * dark + 0.06 * pale);
    },
  },
  {
    .kind = "stripe",
    .repeat = 1,
    .ink = StrokeSpec{.n = 2, .per = {4, 7}, .len = {70, 150}, .width = 1.3, .angle = UP + 0.5, .spread = 0.35, .gap = 7.5, .bow = 0.05},
    .dark = 0.8,
    .wear = StrokeSpec{.n = 3, .per = {1, 3}, .len = {30, 70}, .width = 1.6, .angle = UP, .spread = 0.7, .gap = 8},
    .light = 0.1,
    .base = [](double u, double v, Texel& o) {
      // cloth woven in hoops: the channel's colour and a blue-black band of the same width, 5 cm from band to band,
      // their edges a little unsteady as a brush would leave them
      const double f = fr(v * 5 + 0.012 * sin(u * 6 * PI * 2)), band = ss(0.03, 0.06, f) * (1 - ss(0.47, 0.5, f));
      const double a = 0.92 + wash(u, v, 7, 0.1);
      o.r = a * (1 - 0.8 * band);
      o.g = a * (1 - 0.78 * band);
      o.b = a * (1 - 0.7 * band);
    },
  },
  {
    .kind = "check",
    .repeat = 2,
    .ink = StrokeSpec{.n = 2, .per = {4, 7}, .len = {60, 130}, .width = 1.3, .angle = UP + 0.5, .spread = 0.35, .gap = 7.5, .bow = 0.05},
    .dark = 0.7,
    .wear = StrokeSpec{.n = 3, .per = {1, 3}, .len = {30, 70}, .width = 1.6, .angle = UP, .spread = 0.7, .gap = 8},
    .light = 0.1,
    .base = [](double u, double v, Texel& o) {
      // wool woven in checks, 6 cm from one to the next (two to the tile, so that a closed loop of a half tile meets):
      // the channel's colour, a broad dark band along either way of the cloth, darkest where two cross, a thin line of
      // the same down the middle of what is left between them, and a pale thread down the middle of the band
      const auto one = [](double x, double y) {
        const double f = fr(x * 2 + 0.014 * sin(y * 4 * PI * 2));
        const auto at = [&](double c, double w) { return 1 - ss(w - 0.012, w + 0.012, abs(f - c)); };
        return 0.5 * at(0.28, 0.17) - 0.34 * at(0.28, 0.018) + 0.34 * at(0.76, 0.022);
      };
      const double a = 0.96 + wash(u, v, 7, 0.08), d = one(u, v), e = one(v, u);
      o.r = a * (1 - d) * (1 - e);
      o.g = a * (1 - 1.04 * d) * (1 - 1.04 * e);
      o.b = a * (1 - 1.06 * d) * (1 - 1.06 * e);
    },
  },
  {
    .kind = "braid",
    .repeat = 4,
    .ink = StrokeSpec{.n = 2, .per = {2, 4}, .len = {30, 70}, .width = 1.2, .angle = UP + 0.8, .spread = 0.3, .gap = 8},
    .dark = 0.6,
    .wear = StrokeSpec{.n = 3, .per = {1, 3}, .len = {20, 50}, .width = 1.6, .angle = UP, .spread = 0.7, .gap = 8},
    .light = 0.1,
    .base = [](double u, double v, Texel& o) {
      // a band woven on tablets: lozenges 3 cm across with a smaller one in each (two to the tile, so that a closed loop
      // of a half tile meets), in steps of a thread and a half, dark on the channel's colour
      const double a = 0.97 + wash(u, v, 13, 0.06), d = 0.7 * braided(u, v);
      o.r = a * (1 - d);
      o.g = a * (1 - 1.05 * d);
      o.b = a * (1 - 1.08 * d);
    },
  },
  {
    .kind = "denim",
    .repeat = 2,
    .ink = StrokeSpec{.n = 3, .per = {4, 7}, .len = {60, 140}, .width = 1.3, .angle = UP + 0.4, .spread = 0.3, .gap = 7, .bow = 0.05},
    .dark = 0.8,
    .wear = StrokeSpec{.n = 6, .per = {2, 5}, .len = {30, 90}, .width = 2.2, .angle = UP, .spread = 0.3, .gap = 6},
    .light = 0.2,
    .base = [](double u, double v, Texel& o) {
      // faint twill, drawn as broken diagonal dashes
      const double d = fr((u + v) * 40);
      const double twill = ss(0.0, 0.25, d) * (1 - ss(0.25, 0.5, d)) * ss(0.45, 0.6, noise(u, v, 24, 24, 3));
      const double a = 0.88 + wash(u, v, 5, 0.14) + 0.06 * twill;
      o.r = a;
      o.g = a;
      o.b = a * 0.99;
    },
  },
  {
    .kind = "knit",
    .repeat = 2,
    .ink = StrokeSpec{.n = 2, .per = {4, 7}, .len = {60, 130}, .width = 1.25, .angle = UP + 0.5, .spread = 0.35, .gap = 7.5},
    .dark = 0.75,
    .base = [](double u, double v, Texel& o) {
      // ribs drawn as rows of short dark ticks
      const double rib = fr(u * 20);
      const double tick = (1 - ss(0.0, 0.16, abs(rib - 0.5))) * ss(0.25, 0.4, sin(PI * fr(v * 20 + 0.5 * floor(u * 20))));
      grey(o, 0.92 - 0.16 * tick + wash(u, v, 9, 0.1));
    },
  },
  {
    .kind = "leather",
    .repeat = 2,
    .ink = StrokeSpec{.n = 7, .per = {3, 6}, .len = {18, 56}, .width = 1.25, .angle = 0.6, .spread = 1.6, .gap = 5, .bow = 0.1},
    .dark = 0.85,
    .wear = StrokeSpec{.n = 7, .per = {1, 3}, .len = {14, 50}, .width = 1.8, .angle = 0.3, .spread = 1.6, .gap = 6},
    .light = 0.26,
    .base = [](double u, double v, Texel& o) {
      const double a = 0.86 + wash(u, v, 2, 0.2);
      o.r = a;
      o.g = a * 0.985;
      o.b = a * 0.97;
    },
  },
  {
    .kind = "metal",
    .repeat = 2,
    .ink = StrokeSpec{.n = 6, .per = {2, 4}, .len = {20, 80}, .width = 1.1, .angle = 0.4, .spread = 1.6, .gap = 5},
    .dark = 0.85,
    .wear = StrokeSpec{.n = 12, .per = {1, 4}, .len = {20, 120}, .width = 1.3, .angle = 0.2, .spread = 1.6, .gap = 4},
    .light = 0.38,
    .base = [](double u, double v, Texel& o) {
      // dents and grime as soft dark patches
      const double grime = ss(0.55, 0.8, fbm(u, v, 3, 3, 12));
      grey(o, 0.86 - 0.24 * grime + wash(u, v, 4, 0.12));
    },
  },
  {
    .kind = "mail",
    .repeat = 3,
    .ink = StrokeSpec{.n = 3, .per = {3, 5}, .len = {30, 90}, .width = 1.2, .angle = UP + 0.4, .spread = 0.5, .gap = 7},
    .dark = 0.7,
    .base = [](double u, double v, Texel& o) {
      // rows of rings, each row half a ring along from the last: drawn as dark C-shapes with a lit top
      constexpr int n = 18;
      const double row = floor(v * n);
      const double x = fr(u * n + mod(row, 2) * 0.5) - 0.5;
      const double y = fr(v * n) - 0.5;
      const double d = hyp(x, y * 1.15);
      const double ring = 1 - ss(0.06, 0.13, abs(d - 0.34));
      const double lit = ring * ss(0.0, 0.3, -y) * 0.5;
      const double hole = 1 - ss(0.12, 0.24, d);
      grey(o, 0.8 - 0.42 * ring * (1 - lit) - 0.2 * hole + 0.16 * lit + wash(u, v, 61, 0.12));
    },
  },
  {
    .kind = "skin",
    .repeat = 2,
    .ink = StrokeSpec{.n = 3, .per = {3, 5}, .len = {14, 34}, .width = 1.0, .angle = 0.9, .spread = 0.5, .gap = 5},
    .dark = 0.11,
    .base = [](double u, double v, Texel& o) {
      const double m = fbm(u, v, 3, 3, 21);
      o.r = 0.97 + 0.03 * (m - 0.5);
      o.g = 0.96 + 0.05 * (m - 0.5);
      o.b = 0.95 + 0.07 * (m - 0.5);
    },
  },
  {
    .kind = "hair",
    .repeat = 2,
    // the locks are modelled, so the pen only adds a few strands and highlights along them
    .ink = StrokeSpec{.n = 13, .per = {1, 2}, .len = {90, 220}, .width = 2, .angle = UP, .spread = 0.1, .gap = 7, .bow = 0.04},
    .dark = 0.5,
    .wear = StrokeSpec{.n = 16, .per = {1, 3}, .len = {70, 180}, .width = 2.6, .angle = UP, .spread = 0.1, .gap = 7, .bow = 0.04},
    .light = 0.6,
    .base = [](double u, double v, Texel& o) {
      // (strands: broad ones, and fine ones over them)
      grey(o, 0.82 + 0.12 * (noise(u, v, 16, 2, 5) - 0.5) + 0.13 * (noise(u, v, 56, 2, 9) - 0.5));
    },
  },
  {
    .kind = "fur",
    .repeat = 2,
    .ink = StrokeSpec{.n = 40, .per = {1, 3}, .len = {14, 40}, .width = 1.3, .angle = UP, .spread = 0.45, .gap = 5, .bow = 0.1},
    .dark = 0.5,
    .wear = StrokeSpec{.n = 26, .per = {1, 2}, .len = {14, 36}, .width = 1.4, .angle = UP, .spread = 0.45, .gap = 5, .bow = 0.1},
    .light = 0.22,
    .base = [](double u, double v, Texel& o) { grey(o, 0.84 + 0.1 * (fbm(u, v, 4, 2, 15) - 0.5)); },
  },
  {
    .kind = "rubber",
    .repeat = 2,
    .ink = StrokeSpec{.n = 4, .per = {2, 4}, .len = {16, 50}, .width = 1.2, .angle = 0, .spread = 1.6, .gap = 6},
    .dark = 0.8,
    .wear = StrokeSpec{.n = 4, .per = {1, 2}, .len = {14, 40}, .width = 1.4, .angle = 0, .spread = 1.6, .gap = 6},
    .light = 0.16,
    .base = [](double u, double v, Texel& o) { grey(o, 0.9 + wash(u, v, 31, 0.12)); },
  },
  {
    .kind = "felt",
    .repeat = 2,
    .ink = StrokeSpec{.n = 4, .per = {3, 5}, .len = {26, 70}, .width = 1.25, .angle = UP + 0.5, .spread = 0.8, .gap = 7},
    .dark = 0.75,
    .base = [](double u, double v, Texel& o) { grey(o, 0.9 + wash(u, v, 41, 0.12)); },
  },
  {
    .kind = "straw",
    .repeat = 2,
    .ink = StrokeSpec{.n = 9, .per = {2, 4}, .len = {20, 60}, .width = 1.3, .angle = 0, .spread = 0.3, .gap = 6},
    .dark = 0.5,
    .base = [](double u, double v, Texel& o) {
      // plaited bands with a dark line between them
      const double band = fr(v * 16);
      const double line = 1 - ss(0.0, 0.12, min(band, 1 - band));
      const double a = 0.92 - 0.3 * line + 0.08 * (noise(u, v, 32, 16, 6) - 0.5);
      o.r = a;
      o.g = a * 0.98;
      o.b = a * 0.93;
    },
  },
};
const Pattern* patternOf(std::string_view kind) {
  for (const Pattern& p : PATTERNS) if (p.kind == kind) return &p;
  return nullptr;
}

}  // namespace

Texture tex(std::vector<uint8_t> data, bool srgb, int size) {
  const Texture t = std::make_shared<DataTexture>();
  t->data = std::move(data);
  t->width = t->height = size;
  t->srgb = srgb;
  return t;
}

std::vector<uint8_t> normalsFromHeight(const Floats& h, int w, int hgt, double strength, bool wrap) {
  std::vector<uint8_t> out(static_cast<size_t>(w) * hgt * 4);
  const auto at = [&](int x, int y) -> double {
    if (wrap) return h[wrapped(y, hgt) * w + wrapped(x, w)];
    return h[min(hgt - 1, max(0, y)) * w + min(w - 1, max(0, x))];
  };
  for (int y = 0; y < hgt; y++)
    for (int x = 0; x < w; x++) {
      const double dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const double dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const double il = 1 / sqrt(dx * dx + dy * dy + 1);
      const size_t o = static_cast<size_t>(y * w + x) * 4;
      out[o] = static_cast<uint8_t>(round((-dx * il * 0.5 + 0.5) * 255));
      out[o + 1] = static_cast<uint8_t>(round((dy * il * 0.5 + 0.5) * 255));
      out[o + 2] = static_cast<uint8_t>(round((il * 0.5 + 0.5) * 255));
      out[o + 3] = 255;
    }
  return out;
}

uint8_t toSRGB(double x) {
  // a guess, then up to where the next byte begins
  struct Steps {
    std::array<double, 257> starts;
    std::array<uint8_t, 4097> guess;
    Steps() {
      for (int v = 0; v < 257; v++) starts[v] = v < 1 ? -INF : v > 255 ? INF : pow((v - 0.5) / 255, 2.2);
      for (int i = 0; i < 4097; i++) guess[i] = static_cast<uint8_t>(round(255 * pow(max(0.0, i - 0.01) / 4096, 1 / 2.2)));
    }
  };
  static const Steps steps;
  if (!(x > 0)) return 0;
  if (x >= 1) return 255;
  int v = steps.guess[static_cast<int>(x * 4096)];
  while (x >= steps.starts[v + 1]) v++;
  return static_cast<uint8_t>(v);
}

namespace {

bool unworn(std::string_view kind) { return kind == "skin" || kind == "hair" || kind == "eye" || kind == "glass" || kind == "glow"; }

TextureSet drawn(std::string_view kind, const Pattern& p, int level, double hatch) {
  constexpr int n = TILE * TILE;
  std::vector<uint8_t> alb(n * 4);
  const double seed = static_cast<double>(kind.size()) * 131 + kind.front() * 17 + kind.back();
  const Floats ink = p.ink ? strokes(seed, *p.ink) : Floats();
  const Floats worn = p.wear ? strokes(seed + 500, *p.wear) : Floats();
  const bool iron = kind == "metal" || kind == "mail";
  const bool hard = iron || kind == "plastic" || kind == "rubber";
  // use: light scuffs everywhere, long scratches on hard things, loose dark threads on cloth
  Floats scuff, fray;
  if (level) scuff = strokes(seed + 700, hard ? StrokeSpec{.n = 9.0 * level, .per = {1, 3}, .len = {20, 130}, .width = 1.0, .angle = 0.3, .spread = 1.6, .gap = 4} : StrokeSpec{.n = 4.0 * level + 2, .per = {1, 3}, .len = {12, 46}, .width = 1.6, .angle = UP, .spread = 1.2, .gap = 5});
  if (level > 1) fray = strokes(seed + 800, hard ? StrokeSpec{.n = 5.0 * level, .per = {1, 2}, .len = {8, 30}, .width = 1.4, .angle = 0.9, .spread = 1.6, .gap = 4} : StrokeSpec{.n = 7.0 * (level - 1), .per = {2, 4}, .len = {8, 24}, .width = 1.0, .angle = 0, .spread = 1.6, .gap = 4, .bow = 0.2});
  Texel o;
  for (int y = 0; y < TILE; y++)
    for (int x = 0; x < TILE; x++) {
      const double u = (x + 0.5) / TILE, v = (y + 0.5) / TILE;
      p.base(u, v, o);
      const int i = y * TILE + x;
      double up = worn.empty() ? 0 : p.light * worn[i];
      // ink is mixed by eye, not in linear light: otherwise a pen line dries to mid grey
      double down = !ink.empty() && ink[i] ? pow(1 - hatch * p.dark * ink[i], 2.2) : 1;
      double sr = 1, sg = 1, sb = 1;
      if (level) {
        up += (hard ? 0.3 : 0.1 + 0.03 * level) * scuff[i];
        if (!fray.empty() && fray[i]) down *= pow(1 - (hard ? 0.55 : 0.5) * fray[i], 2.2);
        // stains with an edge: brown on cloth, rust on metal
        const double st = ss(0.64 - 0.05 * level, 0.69 - 0.05 * level, fbm(u, v, 3, 3, static_cast<int>(seed) + 900));
        const double sp = level > 1 ? ss(0.7, 0.73, fbm(u, v, 9, 2, static_cast<int>(seed) + 901)) : 0;
        const double a = min(1.0, st + 0.7 * sp) * (iron ? 0.16 + 0.1 * level : 0.07 + 0.045 * level);
        if (iron) {
          sr = 1 - 0.55 * a;
          sg = 1 - 1.05 * a;
          sb = 1 - 1.4 * a;
        } else {
          sr = 1 - 0.8 * a;
          sg = 1 - 0.95 * a;
          sb = 1 - 1.15 * a;
        }
      }
      alb[i * 4] = toSRGB((o.r + up) * down * sr);
      alb[i * 4 + 1] = toSRGB((o.g + up) * down * sg);
      alb[i * 4 + 2] = toSRGB((o.b + up) * down * sb);
      alb[i * 4 + 3] = 255;
    }
  latticesOf().clear();
  TextureSet set{.map = tex(std::move(alb), true), .normalMap = nullptr, .roughnessMap = nullptr, .repeat = p.repeat};
  set.map->name = Str(kind) + "_ink" + (level ? "_" + std::to_string(level) : Str());
  return set;
}

}  // namespace

const TextureSet* getTextures(std::string_view kind, double wear, double hatch) {
  // smooth kinds have no texture of their own, but they do scuff
  static const Pattern SCUFFED{.repeat = 2, .base = [](double, double, Texel& o) { grey(o, 0.97); }};
  if ((kind == "hair" || kind == "fur") && hatch > 0.4) hatch = 1;
  const int level = unworn(kind) ? 0 : static_cast<int>(min(3.0, max(0.0, round(wear))));
  const Pattern* p = patternOf(kind);
  if (!p && level) p = &SCUFFED;
  if (!p) return nullptr;
  Str key(kind);
  if (level) key += ':' + std::to_string(level);
  if (hatch < 1) key += '~' + text(hatch);
  // (each is drawn once, by whoever asks for it first; the others wait for that one alone)
  struct Kept { std::once_flag once; TextureSet set; };
  static std::mutex lock;
  static std::unordered_map<Str, std::unique_ptr<Kept>> CACHE;
  Kept* kept;
  {
    const std::lock_guard hold(lock);
    auto& at = CACHE[key];
    if (!at) at = std::make_unique<Kept>();
    kept = at.get();
  }
  std::call_once(kept->once, [&] { kept->set = drawn(kind, *p, level, hatch); });
  return &kept->set;
}

const std::vector<uint8_t>* hatched(std::string_view name, double hatch) {
  int level = 0;
  if (name.size() > 2 && name.back() >= '0' && name.back() <= '9' && name[name.size() - 2] == '_') {
    level = name.back() - '0';
    name.remove_suffix(2);
  }
  if (!endsWith(name, "_ink") || name.size() < 5) return nullptr;
  const TextureSet* set = getTextures(name.substr(0, name.size() - 4), level, hatch);
  return set ? &set->map->data : nullptr;
}

double uvRepeat(std::string_view kind) {
  const Pattern* p = patternOf(kind);
  return p ? p->repeat : 1;
}

}  // namespace fx
