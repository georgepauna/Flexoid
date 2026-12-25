// JavaScript's own functions, over numbers from near nothing to a few thousand: where these differ nothing else can agree.
#include "areas.h"

namespace fx::test {

namespace {
/** (as `rng` of random.ts, which brings half the library along) */
struct Chance {
  uint32_t a = 1;
  double operator()() {
    a += 0x6d2b79f5;
    uint32_t t = a;
    t = (t ^ t >> 15) * (t | 1);
    t ^= t + (t ^ t >> 7) * (t | 61);
    return (t ^ t >> 14) / 4294967296.0;
  }
};
struct Inputs { Doubles x, y, unit; };
Inputs draw() {
  // (the numbers themselves by multiplying alone, or they would differ first)
  const int N = 200000;
  Chance r;
  const auto to = [&](const Doubles& sizes) {
    Doubles out(N);
    for (double& v : out) {
      const double at = r() - 0.5;
      v = at * sizes[int(floor(r() * double(sizes.size())))];
    }
    return out;
  };
  Inputs in;
  in.x = to({1e-4, 1e-2, 1, 8, 100, 2000});
  in.y = to({0.1, 1, 6, 30});
  in.unit.resize(N);
  for (double& u : in.unit) u = r() * 2 - 1;
  return in;
}
}  // namespace

List<Job> area_maths() {
  static const Inputs in = draw();
  using F = double (*)(double, double, double);
  static const std::pair<const char*, F> of[] = {
    {"sin", [](double x, double, double) { return sin(x); }},
    {"cos", [](double x, double, double) { return cos(x); }},
    {"tan", [](double x, double, double) { return tan(x); }},
    {"asin", [](double, double, double u) { return asin(u); }},
    {"acos", [](double, double, double u) { return acos(u); }},
    {"atan", [](double x, double, double) { return atan(x); }},
    {"atan2", [](double x, double y, double) { return atan2(x, y); }},
    {"exp", [](double, double y, double) { return exp(y); }},
    {"log", [](double x, double, double) { return log(abs(x)); }},
    {"pow", [](double x, double y, double) { return pow(abs(x), y); }},
    {"cbrt", [](double x, double, double) { return cbrt(x); }},
    {"tanh", [](double x, double, double) { return tanh(x); }},
    {"sqrt", [](double x, double, double) { return sqrt(abs(x)); }},
    {"hypot2", [](double x, double y, double) { return hypot(x, y); }},
    {"hypot3", [](double x, double y, double u) { return hypot(x, y, u); }},
    {"round", [](double x, double, double) { return round(x); }},
    {"fround", [](double x, double, double) { return fround(x); }},
  };
  List<Job> jobs{{{"inputs"}, [] { return List<Str>{line("inputs", {{"x", hash({in.x})}, {"y", hash({in.y})}, {"u", hash({in.unit})}})}; }}};
  for (const auto& [name, f] : of) jobs.push_back({{name}, [name = Str(name), f = f] {
    Doubles out(in.x.size());
    for (size_t i = 0; i < out.size(); i++) out[i] = f(in.x[i], in.y[i], in.unit[i]);
    return List<Str>{line(name, {{"out", hash({out})}})};
  }});
  return jobs;
}

}  // namespace fx::test
