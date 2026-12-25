#include "real.h"

#include <mutex>

/**
 * Tiles for the realistic end of the style dial: what a material is made of, thread by thread and pore by pore, as
 * colour, normals and roughness. Made as the inked ones are (textures.h): plain arithmetic, one set a kind and wear
 * level, shared by everything of that kind and tinted by the material's colour.
 *
 * Heights are in millimetres, so a thread stands as high as a thread does.
 */
namespace fx {
namespace {

constexpr int SIZE = 512;

struct Grain {
  double r = 1, g = 1, b = 1;
  /** Height, mm. */
  double h = 0;
  /** 0 a mirror, 1 chalk. */
  double rough = 0.9;
  double metal = 0;
};
struct Weave {
  std::string_view kind;
  /** Tiles per UV unit of 0.25 m, even: 4, 2 or (a printed pattern) 1. */
  int repeat = 1;
  /** How high it wrinkles by itself, mm: such a kind gets one tile a UV unit, with the weave in it `repeat` times over. */
  double drape = 0;
  void (*at)(double u, double v, Grain& o);
};
void grey(Grain& o, double a) { o.r = o.g = o.b = a; }
/** The rise of something round across its width, -0.5 … 0.5. */
double arch(double x) { return sqrt(max(0.0, 1 - 4 * x * x)); }
int wrapped(double a, int n) { return ((static_cast<int>(a) % n) + n) % n; }

/** Height 0..1 of a place on a weave, and which of the two threads lies on top there. */
struct Thread { double h; bool warp; };
/** A plain weave of `n` threads a tile, each going over one and under the next. */
template <class Over> Thread woven(double u, double v, int n, const Over& over) {
  // (no thread is laid quite straight)
  const double x = u * n + 0.35 * (noise(u, v, 9, 24, 31) - 0.5), y = v * n + 0.35 * (noise(u, v, 24, 9, 37) - 0.5);
  const double a = fr(x) - 0.5, b = fr(y) - 0.5;
  const bool warp = over(wrapped(floor(x), n), wrapped(floor(y), n));
  // (over the other thread it is a barrel, and it dives at either end)
  return {warp ? arch(a) * (0.55 + 0.45 * cos(PI * b)) : arch(b) * (0.55 + 0.45 * cos(PI * a)), warp};
}
/** Threads that are thicker and darker here and there, along both ways of the cloth. */
double slub(double u, double v, int seed) { return 0.5 * (noise(u, v, 96, 5, seed) - 0.5) + 0.5 * (noise(u, v, 5, 96, seed + 7) - 0.5); }

double plain(double u, double v, Grain& o, int n = 64) {
  const Thread w = woven(u, v, n, [](int x, int y) { return ((x + y) & 1) == 0; });
  o.h = 0.11 * w.h + 0.05 * slub(u, v, 3);
  o.rough = 0.94;
  return 0.82 + 0.13 * w.h + 0.09 * slub(u, v, 3) + 0.03 * (fbm(u, v, 3, 3, 7) - 0.5);
}

const Weave WEAVES[] = {
  {.kind = "cloth", .repeat = 4, .drape = 3.4, .at = [](double u, double v, Grain& o) { grey(o, plain(u, v, o)); }},
  {
    .kind = "camo",
    .repeat = 1,
    .drape = 3.2,
    .at = [](double u, double v, Grain& o) {
      const double a = plain(fr(u * 4), fr(v * 4), o);
      const double dark = ss(0.55, 0.572, fbm(u, v, 3, 3, 71)), pale = ss(0.6, 0.618, fbm(u, v, 5, 4, 97)) * (1 - dark);
      o.r = a * 0.9 * (1 - 0.5 * dark + 0.14 * pale), o.g = a * 0.9 * (1 - 0.53 * dark + 0.12 * pale), o.b = a * 0.9 * (1 - 0.6 * dark + 0.03 * pale);
    },
  },
  {
    .kind = "stripe",
    .repeat = 1,
    .drape = 3,
    .at = [](double u, double v, Grain& o) {
      const double a = plain(fr(u * 4), fr(v * 4), o), f = fr(v * 5), band = ss(0.02, 0.035, f) * (1 - ss(0.485, 0.5, f));
      o.r = a * (1 - 0.8 * band), o.g = a * (1 - 0.78 * band), o.b = a * (1 - 0.7 * band);
    },
  },
  {
    .kind = "check",
    .repeat = 1,
    .drape = 2.6,
    .at = [](double u, double v, Grain& o) {
      // a two-and-two twill of thick wool: a thread is dark or not by which of the bands it lies in, and what shows is
      // the thread that lies on top, so that a crossing of two bands is solid and the rest of a band half and half
      const Thread w = woven(u, v, 200, [](int x, int y) { return ((x + y) & 3) < 2; });
      const double f = fr((w.warp ? u : v) * 4), dark = f > 0.11 && f < 0.45 && !(f > 0.262 && f < 0.298) ? 0.62 : f > 0.738 && f < 0.782 ? 0.5 : 0;
      const double fibre = noise(u, v, 220, 60, 33) - 0.5;
      o.h = 0.1 * w.h + 0.07 * fibre;
      o.rough = 0.98;
      const double a = 0.84 + 0.12 * w.h + 0.08 * fibre + 0.04 * (fbm(u, v, 3, 3, 7) - 0.5);
      o.r = a * (1 - dark), o.g = a * (1 - 1.04 * dark), o.b = a * (1 - 1.07 * dark);
    },
  },
  {
    .kind = "braid",
    .repeat = 4,
    .drape = 0.8,
    .at = [](double u, double v, Grain& o) {
      // cords laid side by side, each a run of slanting stitches; the pattern is two threads changing places
      constexpr int n = 40;
      const double x = u * n + 0.2 * (noise(u, v, 9, 24, 31) - 0.5), cord = 1 - pow(abs(2 * fr(x) - 1), 2.4), slant = (toInt(floor(x)) & 1) ? 1 : -1;
      const double st = 1 - pow(abs(2 * fr(v * 60 + slant * 0.6 * fr(x)) - 1), 3), dark = 0.62 * braided(u, v), fibre = noise(u, v, 180, 60, 33) - 0.5;
      o.h = 0.1 * cord * (0.55 + 0.45 * st) + 0.03 * fibre;
      o.rough = 0.92;
      const double a = 0.8 + 0.14 * cord * (0.5 + 0.5 * st) + 0.06 * fibre;
      o.r = a * (1 - dark), o.g = a * (1 - 1.04 * dark), o.b = a * (1 - 1.07 * dark);
    },
  },
  {
    .kind = "denim",
    .repeat = 4,
    .drape = 3,
    .at = [](double u, double v, Grain& o) {
      // three over and one under, a step along at every thread: the white weft shows as fine slanting rows
      const Thread w = woven(u, v, 64, [](int x, int y) { return ((x + y) & 3) != 0; });
      const double streak = noise(u, v, 80, 3, 5) - 0.5;
      o.h = 0.13 * w.h + 0.05 * streak;
      o.rough = 0.92;
      const double a = (w.warp ? 0.62 + 0.16 * w.h : 0.93) + 0.14 * streak + 0.06 * (fbm(u, v, 3, 3, 5) - 0.5);
      o.r = a, o.g = a, o.b = a;
    },
  },
  {
    .kind = "knit",
    .repeat = 4,
    .drape = 1.8,
    .at = [](double u, double v, Grain& o) {
      // two legs to a stitch, leaning together: rows of small Vs
      constexpr int n = 22;
      const double x = fr(u * n) - 0.5, leg = abs(x), y = fr(v * n * 1.3 + leg * 1.25), bulge = arch((leg - 0.25) * 1.9) * (0.45 + 0.55 * sin(PI * y));
      const double fibre = noise(u, v, 180, 60, 9) - 0.5;
      o.h = 0.55 * bulge + 0.05 * fibre;
      o.rough = 0.98;
      grey(o, 0.58 + 0.36 * bulge + 0.08 * fibre);
    },
  },
  {
    .kind = "felt",
    .repeat = 4,
    .drape = 1.6,
    .at = [](double u, double v, Grain& o) {
      const double f = 0.5 * noise(u, v, 200, 60, 41) + 0.5 * noise(u, v, 60, 200, 43);
      o.h = 0.14 * f + 0.1 * fbm(u, v, 12, 3, 45);
      o.rough = 1;
      grey(o, 0.84 + 0.2 * (f - 0.5) + 0.05 * (fbm(u, v, 4, 3, 47) - 0.5));
    },
  },
  {
    .kind = "leather",
    .repeat = 2,
    .drape = 1.9,
    .at = [](double u, double v, Grain& o) {
      // grain: plates of a millimetre or two with creases between them, larger ones run together
      const V2 small = cells(u + 0.012 * (fbm(u, v, 8, 2, 3) - 0.5), v + 0.012 * (fbm(u, v, 8, 2, 13) - 0.5), 72, 2);
      const double fine = ss(0.02, 0.28, small[1] - small[0]);
      const V2 large = cells(u + 0.05 * (fbm(u, v, 4, 3, 23) - 0.5), v + 0.05 * (fbm(u, v, 4, 3, 33) - 0.5), 9, 12);
      const double fold = ss(0, 0.09, large[1] - large[0]), wear = fbm(u, v, 3, 4, 2);
      o.h = 0.07 * fine + 0.1 * fold;
      o.rough = 0.6 - 0.14 * wear + 0.12 * (1 - fine);
      const double a = 0.86 + 0.06 * fine + 0.05 * (fold - 1) + 0.14 * (wear - 0.5);
      o.r = a, o.g = a * 0.985, o.b = a * 0.97;
    },
  },
  {
    .kind = "metal",
    .repeat = 2,
    .at = [](double u, double v, Grain& o) {
      const double dent = fbm(u, v, 5, 3, 12), haze = fbm(u, v, 3, 4, 4), brush = noise(u, v, 6, 220, 8) - 0.5;
      o.h = 0.22 * dent + 0.004 * brush;
      o.rough = 0.36 + 0.24 * (haze - 0.5) + 0.08 * brush;
      o.metal = 1;
      grey(o, 0.94 + 0.08 * (haze - 0.5) - 0.1 * ss(0.62, 0.8, fbm(u, v, 6, 3, 19)));
    },
  },
  {
    .kind = "mail",
    .repeat = 4,
    .at = [](double u, double v, Grain& o) {
      // rings of 7 mm, each row half a ring along from the last and lying a little over it
      constexpr int n = 12;
      const double row = floor(v * n), x = fr(u * n + mod(row, 2) * 0.5) - 0.5, y = fr(v * n) - 0.5;
      const auto ring = [](double dx, double dy) { const double d = sqrt(dx * dx + dy * dy * 0.8); return arch((d - 0.42) / 0.26) * (0.75 - 0.5 * dy); };
      const double h = max(ring(x, y), ring(x - 0.5, y - 1), ring(x + 0.5, y - 1), ring(x - 0.5, y + 1), ring(x + 0.5, y + 1));
      o.h = 0.9 * h;
      o.rough = 0.42;
      o.metal = h > 0.05 ? 1 : 0;
      grey(o, h > 0.02 ? 0.55 + 0.45 * h : 0.1);
    },
  },
  {
    .kind = "skin",
    .repeat = 4,
    .at = [](double u, double v, Grain& o) {
      const double s = skinGrain(u, v), m = fbm(u, v, 4, 4, 21) - 0.5, spot = ss(0.7, 0.86, noise(u, v, 40, 40, 25)) * ss(0.45, 0.7, noise(u, v, 7, 7, 27));
      o.h = 0.05 * s;
      o.rough = 1;
      const double a = 0.965 + 0.02 * (s - 0.7);
      o.r = a + 0.05 * m, o.g = a - 0.04 + 0.09 * m - 0.03 * spot, o.b = a - 0.022 + 0.11 * m - 0.045 * spot;
    },
  },
  {
    .kind = "hair",
    .repeat = 4,
    .at = [](double u, double v, Grain& o) {
      // single hairs, in small bundles that part and close along the way
      const double w = u + 0.006 * (noise(u, v, 12, 3, 61) - 0.5), one = noise(w, v, 210, 2, 9), bunch = noise(w, v, 46, 2, 5), tuft = noise(w, v, 14, 2, 15);
      o.h = 0.1 * one + 0.24 * bunch;
      o.rough = 0.5 + 0.2 * (1 - one);
      grey(o, 0.5 + 0.3 * one * (0.5 + 0.5 * bunch) + 0.2 * bunch + 0.1 * (tuft - 0.5));
    },
  },
  {
    .kind = "fur",
    .repeat = 2,
    .at = [](double u, double v, Grain& o) {
      const double lean = 0.03 * (fbm(u, v, 5, 2, 63) - 0.5), one = noise(u + lean, v, 200, 14, 9), tuft = noise(u + 2 * lean, v, 34, 9, 5);
      o.h = 0.3 * one + 0.9 * tuft;
      o.rough = 0.95;
      grey(o, 0.42 + 0.3 * one + 0.36 * tuft);
    },
  },
  {
    .kind = "rubber",
    .repeat = 2,
    .at = [](double u, double v, Grain& o) {
      const double g = noise(u, v, 200, 200, 31);
      o.h = 0.012 * g + 0.04 * fbm(u, v, 5, 2, 35);
      o.rough = 0.7 + 0.12 * (fbm(u, v, 4, 3, 33) - 0.5);
      grey(o, 0.93 + 0.05 * (fbm(u, v, 3, 3, 37) - 0.5));
    },
  },
  {
    .kind = "plastic",
    .repeat = 2,
    .at = [](double u, double v, Grain& o) {
      o.h = 0.01 * noise(u, v, 170, 170, 51);
      o.rough = 0.42 + 0.16 * (fbm(u, v, 4, 4, 53) - 0.5);
      grey(o, 0.97);
    },
  },
  {
    .kind = "straw",
    .repeat = 2,
    .at = [](double u, double v, Grain& o) {
      // plaited: flat straws over and under each other on the slant, in bands sewn one to the next
      const double band = fr(v * 12), k = floor(v * 12), x = u * 28 + mod(k, 2) * 0.5;
      const bool up = band < 0.5;
      const double s = fr(up ? x + band : x - band);
      const double straw = arch(s - 0.5) * arch((band - 0.5) * 0.98), fibre = noise(u, v, 200, 50, 6) - 0.5;
      o.h = 0.6 * straw + 0.04 * fibre;
      o.rough = 0.72;
      const double a = 0.55 + 0.4 * straw + 0.12 * fibre + 0.08 * (h2(floor(x), k, 6) - 0.5);
      o.r = a, o.g = a * 0.97, o.b = a * 0.9;
    },
  },
};

}  // namespace

double skinGrain(double u, double v) {
  const V2 c = cells(u + 0.01 * (fbm(u, v, 10, 2, 3) - 0.5), v + 0.01 * (fbm(u, v, 10, 2, 13) - 0.5), 76, 21);
  return ss(0.02, 0.4, c[1] - c[0]) - 0.5 * (1 - ss(0.05, 0.2, c[0])) * ss(0.5, 0.8, noise(u, v, 60, 60, 29));
}

namespace {

/** Soft ridges that wander, meet and run out, 0..1, with smooth cloth between them: how a cloth lies that has been worn for an hour. */
double wrinkle(double u, double v, int seed) {
  const double wu = u + 0.09 * (noise(u, v, 3, 2, seed) - 0.5) * 2, wv = v + 0.09 * (noise(u, v, 2, 3, seed + 1) - 0.5) * 2;
  const auto crest = [](double n, double k) { return pow(1 - min(1.0, abs(n - 0.5) * k), 2); };
  const double lengthy = crest(noise(wu, wv, 3, 5, seed + 2), 2.1) * ss(0.3, 0.7, noise(u, v, 4, 4, seed + 3));
  const double brief = crest(noise(wu, wv, 7, 9, seed + 4), 2) * ss(0.45, 0.8, noise(u, v, 5, 4, seed + 5));
  return 0.62 * lengthy + 0.22 * brief + 0.3 * noise(wu, wv, 3, 4, seed + 6);
}

bool clean(std::string_view kind) { return kind == "skin" || kind == "hair" || kind == "eye" || kind == "glass" || kind == "glow"; }

/** How much each of four points in a row counts for a place `t` of the way from the second to the third, smoothly from one to the next. */
struct Cubic {
  double a, b, c, d;
  explicit Cubic(double t) : a(pow(1 - t, 3)), b(3 * pow(t, 3) - 6 * t * t + 4), c(-3 * pow(t, 3) + 3 * t * t + 3 * t + 1), d(pow(t, 3)) {}
  double operator()(double p, double q, double r, double s) const { return (a * p + b * q + c * r + d * s) / 6; }
};

TextureSet made(std::string_view kind, const Weave& p, int level) {
  const int F = p.drape ? 1024 : SIZE, D = p.drape ? F / p.repeat : F, n = D * D;
  std::vector<uint8_t> alb(static_cast<size_t>(n) * 4), orm(static_cast<size_t>(n) * 4);
  Floats H(n);
  const bool iron = kind == "metal" || kind == "mail", hard = iron || kind == "plastic" || kind == "rubber" || kind == "leather";
  const int seed = static_cast<int>(kind.size()) * 131 + kind.front() * 17;
  const bool metal = kind == "metal";
  // use: scratches in what is hard, threads pulled in what is woven
  Floats marks;
  if (level || metal) marks = strokes(seed + 700, hard ? StrokeSpec{.n = (metal ? 10.0 : 2.0) + 12 * level, .per = {1, 3}, .len = {30, 260}, .width = 0.7, .angle = 0.3, .spread = 1.6, .gap = 9} : StrokeSpec{.n = 7.0 * level, .per = {1, 4}, .len = {16, 70}, .width = 1.1, .angle = PI / 2, .spread = 1.6, .gap = 5, .bow = 0.2}, D);
  Grain o;
  for (int y = 0, i = 0; y < D; y++)
    for (int x = 0; x < D; x++, i++) {
      const double u = (x + 0.5) / D, v = (y + 0.5) / D;
      o.metal = 0;
      p.at(u, v, o);
      if (!marks.empty() && marks[i]) {
        const double m = marks[i];
        o.h -= (hard ? 0.035 : -0.06) * m;
        o.rough += (iron ? 0.12 : 0) * m;
        const double k = iron ? 1 + 0.06 * m : hard ? 1 + 0.16 * m : 1 + 0.1 * m;
        o.r *= k, o.g *= k, o.b *= k;
      }
      if (level) {
        // dirt gathers in patches with a soft edge, and in what lies deep; iron rusts there
        const double a = sat(ss(0.62 - 0.07 * level, 0.78 - 0.05 * level, fbm(u, v, 3, 5, seed + 900)) + 0.6 * ss(0.68, 0.75, fbm(u, v, 9, 3, seed + 901))) * (iron ? 0.24 * level : 0.05 + 0.07 * level);
        if (iron) {
          o.r *= 1 - 0.5 * a, o.g *= 1 - 0.78 * a, o.b *= 1 - 0.92 * a;
          o.metal *= 1 - a, o.rough = o.rough + (0.95 - o.rough) * a, o.h += 0.08 * a * noise(u, v, 120, 120, 77);
        } else o.r *= 1 - 0.75 * a, o.g *= 1 - 0.9 * a, o.b *= 1 - 1.05 * a, o.rough += (0.96 - o.rough) * a;
      }
      H[i] = static_cast<float>(o.h);
      const int q = i * 4;
      alb[q] = toSRGB(o.r), alb[q + 1] = toSRGB(o.g), alb[q + 2] = toSRGB(o.b), alb[q + 3] = 255;
      orm[q] = 255, orm[q + 1] = static_cast<uint8_t>(round(255 * sat(o.rough))), orm[q + 2] = static_cast<uint8_t>(round(255 * sat(o.metal))), orm[q + 3] = 255;
    }
  std::vector<uint8_t> map, rough;
  Floats high;
  int side = D;
  if (p.drape) {
    // the wrinkles on a coarse lattice, read smoothly between its points, with the weave laid over them; they lie
    // darker between the ridges, and more of them the longer a thing has been worn
    constexpr int L = 256;
    Floats W(L * L);
    const double amp = p.drape * (1 + 0.15 * level);
    for (int y = 0; y < L; y++) for (int x = 0; x < L; x++) W[y * L + x] = static_cast<float>(wrinkle(double(x) / L, double(y) / L, seed + 40));
    high.resize(static_cast<size_t>(F) * F), side = SIZE;
    const double step = double(L) / F;
    Floats rows(static_cast<size_t>(F) * L);
    for (int x = 0; x < F; x++) {
      const double g = x * step;
      const int k = static_cast<int>(floor(g));
      const Cubic cub(g - k);
      for (int y = 0; y < L; y++) {
        const auto at = [&](int q) -> double { return W[y * L + ((k + q + L) & (L - 1))]; };
        rows[y * F + x] = static_cast<float>(cub(at(-1), at(0), at(1), at(2)));
      }
    }
    Floats soft(static_cast<size_t>(F) * F);
    for (int y = 0; y < F; y++) {
      const double g = y * step;
      const int k = static_cast<int>(floor(g)), a = ((k - 1 + L) & (L - 1)) * F, b = (k & (L - 1)) * F, c = ((k + 1) & (L - 1)) * F, d = ((k + 2) & (L - 1)) * F;
      const Cubic cub(g - k);
      for (int x = 0; x < F; x++) {
        const double w = cub(rows[a + x], rows[b + x], rows[c + x], rows[d + x]);
        soft[y * F + x] = static_cast<float>(w);
        high[y * F + x] = static_cast<float>(amp * w + H[(y % D) * D + (x % D)]);
      }
    }
    // colour and roughness at half that
    map.resize(SIZE * SIZE * 4), rough.resize(SIZE * SIZE * 4);
    for (int y = 0, q = 0; y < SIZE; y++) for (int x = 0; x < SIZE; x++, q += 4) {
      const double w = 1 - 0.06 * (1 - min(1.0, 1.7 * soft[2 * y * F + 2 * x]));
      const int a = ((2 * y) % D) * D, b = ((2 * y + 1) % D) * D, x0 = (2 * x) % D, x1 = (2 * x + 1) % D;
      for (int c = 0; c < 4; c++) {
        const auto mean = [&](const std::vector<uint8_t>& s) { return (s[(a + x0) * 4 + c] + s[(a + x1) * 4 + c] + s[(b + x0) * 4 + c] + s[(b + x1) * 4 + c]) / 4.0; };
        map[q + c] = c < 3 ? static_cast<uint8_t>(mean(alb) * w) : 255;
        rough[q + c] = static_cast<uint8_t>(mean(orm));
      }
    }
  } else map = std::move(alb), rough = std::move(orm), high = std::move(H);
  const double repeat = p.drape ? 1 : p.repeat;
  TextureSet set{
    .map = tex(std::move(map), true, side),
    // (a slope is a height over a way, both in millimetres; the way is from the texel before to the one after)
    .normalMap = tex(normalsFromHeight(high, F, F, F / (2 * (250 / repeat))), false, F),
    .roughnessMap = tex(std::move(rough), false, side),
    .repeat = repeat,
  };
  set.map->name = "real_" + Str(kind) + (level ? "_" + std::to_string(level) : Str());
  set.normalMap->name = set.map->name + "_normal";
  set.roughnessMap->name = set.map->name + "_rough";
  return set;
}

}  // namespace

const TextureSet* realTextures(std::string_view kind, double wear) {
  const int level = clean(kind) ? 0 : static_cast<int>(min(3.0, max(0.0, round(wear))));
  const Weave* p = nullptr;
  for (const Weave& w : WEAVES) if (w.kind == kind) p = &w;
  if (!p) return nullptr;
  // (each is made once, by whoever asks for it first; the others wait for that one alone)
  struct Kept { std::once_flag once; TextureSet set; };
  static std::array<std::array<Kept, 4>, std::size(WEAVES)> cache;
  Kept& kept = cache[p - WEAVES][level];
  std::call_once(kept.once, [&] { kept.set = made(kind, *p, level); });
  return &kept.set;
}

}  // namespace fx
