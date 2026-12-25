#include "clash.h"

namespace fx::parts {

const List<Clash>& CLASHES() {
  static const List<Clash> all{
    {{"hat", "closed"}, {"mask", "rigid"}, 'b', "a closed helmet leaves no room for a rigid mask"},
    {{"hat", "sealed"}, {"beard", "long"}, 'b', "a long beard hangs out through a sealed helmet"},
    {{"mask", "eyes"}, {"glasses", ""}, 'b', "the mask has eye pieces of its own"},
    {{"mask", "wrap"}, {"beard", "jaw"}, 'b', "a beard pokes through cloth wrapped round the jaw"},
    {{"mask", "drape"}, {"beard", "wide"}, 'b', "a beard on the cheeks pokes out at the sides of a veil"},
    {{"shoulders", ""}, {"harness", "shoulder"}, 'b', "both sit on the same shoulder"},
  };
  return all;
}

namespace {
bool on(const Named<const PartDef*>& worn, const ClashSide& side) {
  const auto* p = worn.find(side.slot);
  return p && *p && (side.tag.empty() || (*p)->tagged(side.tag));
}
}  // namespace

List<FoundClash> findClashes(const Named<const PartDef*>& worn) {
  List<FoundClash> out;
  Named<const PartDef*> left = worn;
  for (const Clash& clash : CLASHES()) {
    if (!on(left, clash.a) || !on(left, clash.b)) continue;
    const Str drop = clash.drop == 'a' ? clash.a.slot : clash.b.slot;
    out.push_back({&clash, drop, clash.drop == 'a' ? clash.b.slot : clash.a.slot});
    left[drop] = nullptr;
  }
  return out;
}

}  // namespace fx::parts
