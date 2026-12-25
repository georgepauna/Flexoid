#include "manner.h"

namespace fx::anim {
namespace {

double unit(double v) { return min(max(v, 0), 1); }

}  // namespace

Manner mannerOf(double stoop, double waist, double belly, double headSize, double height) {
  return {.old = unit(stoop * 1.5), .heavy = unit((waist - 1.05) / 0.4 + belly * 0.6), .young = unit((headSize - 1.08) / 0.24) * unit((1.6 - height) / 0.2)};
}

}  // namespace fx::anim
