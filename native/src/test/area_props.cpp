// Every prop, piece by piece.
#include "../props/index.h"
#include "areas.h"

namespace fx::test {

List<Job> area_props() {
  List<Job> out;
  for (const Str& id : props::PROP_IDS())
    out.push_back({{id}, [id] {
      List<std::pair<Str, Str>> of;
      for (const props::PropPiece& p : props::propPieces(id)) {
        Pieces all;
        of.push_back({(p.part.empty() ? "" : p.part + "/") + p.channel, geometry(all, p.geometry).hash()});
      }
      return List<Str>{line(id, of)};
    }});
  return out;
}

}  // namespace fx::test
