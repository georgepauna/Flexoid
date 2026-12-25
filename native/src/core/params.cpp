#include "params.h"

namespace fx {

static double BodyParams::*fieldOf(std::string_view key) {
  for (const ParamSpec& spec : BODY_PARAMS) if (spec.key == key) return spec.field;
  throw Refused("no slider by the name " + Str(key));
}

double& BodyParams::operator[](std::string_view key) { return this->*fieldOf(key); }
double BodyParams::operator[](std::string_view key) const { return this->*fieldOf(key); }

BodyParams::operator Named<double>() const {
  Named<double> all;
  for (const ParamSpec& spec : BODY_PARAMS) all.emplace_back(Str(spec.key), this->*spec.field);
  return all;
}

V2 sliderRange(const ParamSpec& spec, bool caricature) { return caricature && spec.wide ? *spec.wide : V2{spec.min, spec.max}; }

BodyParams resolveBody(const SomeBody& p, const BodyParams& base, bool caricature) {
  BodyParams out = base;
  for (const ParamSpec& spec : BODY_PARAMS) {
    const double* v = p.find(spec.key);
    const auto [min, max] = sliderRange(spec, caricature);
    if (v && std::isfinite(*v)) out.*spec.field = fx::min(max, fx::max(min, *v));
  }
  return out;
}

}  // namespace fx
