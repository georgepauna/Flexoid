#include "bust.h"

#include "math.h"

namespace fx {

static constexpr double HANG = 1.45;

std::shared_ptr<Bust> makeBust(double size, double hipY, double half) {
  auto bust = std::make_shared<Bust>();
  Bust& b = *bust;
  b.size = size;
  b.depth = 0.068 * pow(size, 0.8);
  b.apexX = 0.51 * half;
  // fuller ones sit a little lower and reach further down
  b.apexY = hipY + 0.352 - 0.018 * size;
  // (out to the side they run round onto the ribs under the arm)
  b.wide = 0.46 * half + 0.012 * size;
  b.up = 0.1 + 0.01 * size;
  b.down = 0.052 + 0.014 * size;
  // towards the middle the skin stops short of it, the fuller the closer; a sheet is held up most of the way across,
  // and hangs a little way down from the fullest point before it is back on the ribs
  b.inSkin = min(b.wide * (0.84 + 0.16 * size), b.apexX - 0.012);
  b.inCloth = 2.1 * b.apexX;
  b.foldY = b.apexY - b.down;
  return bust;
}

double Bust::form(double x, double y, bool bare) const {
  // rounded across the middle, where the two sides of what spans it meet
  const double dx = hyp(x, 0.012) - apexX;
  const double u = dx / (dx > 0 ? wide : bare ? inSkin : inCloth);
  const double v = (y - apexY) / (y > apexY ? up : bare ? down : down * HANG);
  const double q = u * u + v * v;
  if (q >= 1) return 0;
  // a long slope down from the collarbone and a round underside with a fold below it, which eases out towards the
  // middle: there the form runs into the chest without an edge
  const double a = q > 1e-9 ? v / sqrt(q) : 0;
  const double b = u < 0 && q > 1e-9 ? (u * u) / q : 0;
  const double under = bare ? (u < 0 ? -0.5 * a * a : -0.5) : 0.1;
  return depth * pow(1 - q, 1.25 + 0.7 * b + (a > 0 ? 0.35 : under) * a * a);
}

// they point a little apart and, the fuller the more, down
Vec3 Bust::dir(double x) const { return Vec3(0.24 * tanh(x / (0.5 * apexX)), -(0.06 + 0.14 * size), 1).normalize(); }

// cloth lies between the skin and the sheet
double Bust::height(double x, double y, Opt<double> how) {
  // a sheet reaches everywhere the skin does: where it is flat, how a thing lies makes no difference
  const double sheet = form(x, y, false);
  if (!sheet) return 0;
  if (!how) {
    asked = true;
    how = span;
  }
  return *how >= 1 ? sheet : *how <= 0 ? form(x, y, true) : lerp(form(x, y, true), sheet, *how);
}

void Bust::lift(Vec3& p, Opt<double> how, const Vec3& at) {
  const double h = height(at.x, at.y, how) * smoothstep(0, 0.05, at.z);
  if (h > 0) p.addScaledVector(dir(at.x), h);
}

}  // namespace fx
