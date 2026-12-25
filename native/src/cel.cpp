#include "cel.h"

namespace fx {

Material& celled(Material& m, Shading how) {
  m.shading = how;
  return m;
}

}  // namespace fx
