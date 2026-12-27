#include "stripped.h"

#include <unordered_set>

namespace fx::animals {

namespace {
using Names = std::unordered_set<std::string_view>;
/** The forms of a body (`Spot.part`) the hide comes off; a leg down to the wrist or the hock. */
const Names LIMBS{"foreleg", "hindleg", "arm", "leg", "thigh", "shin"}, BODY{"trunk", "neck", "hump", "blade", "shoulder", "haunch", "breast", "dewlap", "mane", "udder", "teat", "pad"};
/** Feathers that lie on the body of a griffin and go with its hide; of a plucked bird only the arm itself stays, under whatever name. */
const Names PLUMES{"body", "hackle", "fluff", "saddle", "collar", "ruff", "ruffle", "bustle", "breast"}, WING{"wing", "arm"};

/** What stands between the first `~` and the next. */
std::string_view kindOf(std::string_view on) { return on.substr(1, on.find('~', 1) - 1); }

/** How far the hide is off at a place on a form, 0 to 1. */
double off(const Kit& k, Bare how, std::string_view part, double x, double y, double z) {
  if (BODY.contains(part)) return 1;
  if (how == Bare::plucked) return part == "thigh" || part == "flipper" ? 1 : 0;
  if (!LIMBS.contains(part)) return 0;
  // (over the wrist or the hock, whichever leg it is: the one that is nearer in z)
  const LegDef *fore = nullptr, *hind = nullptr;
  for (const LegDef& l : k.skel.legs) {
    if (!fore && l.kind == "fore") fore = &l;
    if (!hind && l.kind == "hind") hind = &l;
  }
  if (!fore || !hind) return 1;
  const auto end = [&](const LegDef& l, int n) { return k.j(l.bones[l.bones.size() - n]); };
  const LegDef& leg = std::abs(z - end(*fore, 1)[2]) < std::abs(z - end(*hind, 1)[2]) ? *fore : *hind;
  const V3 low = end(leg, 1), up = end(leg, 2);
  return edge(y + (noise(x, y, z, 0.05, 41) - 0.5) * 0.05, low[1] + 0.22 * (up[1] - low[1]), 0.012);
}

/** The numbers of the corners that stay, `w` to each. */
template <class T> void keep(List<T>& a, const List<char>& gone, int w) {
  size_t n = 0;
  for (size_t i = 0; i < a.size(); i++) if (!gone[i / w]) a[n++] = a[i];
  a.resize(n);
}
/** A sink without some of its corners, and its tags where they are now. */
List<Kit::Tag> without(Sink& s, const List<char>& gone, const List<Kit::Tag>& tags) {
  const int n = s.count();
  List<int> to(n + 1);
  int left = 0;
  for (int i = 0; i < n; i++) to[i] = left, left += 1 - gone[i];
  to[n] = left;
  List<int> idx;
  for (size_t i = 0; i < s.idx.size(); i += 3) if (!gone[s.idx[i]] && !gone[s.idx[i + 1]] && !gone[s.idx[i + 2]]) for (int e = 0; e < 3; e++) idx.push_back(to[s.idx[i + e]]);
  s.idx = std::move(idx);
  // the grids that stay, and what is said of them by their number
  List<int> grid, number;
  for (size_t g = 0; g < s.grids.size(); g += 3) {
    if (gone[s.grids[g]]) { number.push_back(-1); continue; }
    number.push_back(int(grid.size() / 3));
    grid.push_back(to[s.grids[g]]), grid.push_back(s.grids[g + 1]), grid.push_back(s.grids[g + 2]);
  }
  const auto of = [&](const List<int>& a, int w) {
    List<int> out;
    for (size_t i = 0; i < a.size(); i += w) if (number[a[i]] >= 0) { out.push_back(number[a[i]]); for (int e = 1; e < w; e++) out.push_back(a[i + e]); }
    return out;
  };
  s.grids = grid, s.frame = of(s.frame, 3), s.pockets = of(s.pockets, 4);
  keep(s.pos, gone, 3), keep(s.nor, gone, 3), keep(s.uv, gone, 2), keep(s.si, gone, 4), keep(s.sw, gone, 4);
  List<Kit::Tag> out;
  for (Kit::Tag t : tags) if (to[t.to] > to[t.from]) t.from = to[t.from], t.to = to[t.to], out.push_back(std::move(t));
  return out;
}
}  // namespace

Bare strippedAs(const SpeciesDef& d) {
  return d.plan == "bird" ? Bare::plucked : (d.plan == "quadruped" || d.plan == "bat" || d.plan == "serpent") && d.id != "snail" ? Bare::skinned : Bare::no;
}

void underneath(const SpeciesDef& d, Traits& t) {
  for (const auto& [k, v] : d.under.body) t.body[k] = v;
  for (const auto& [k, v] : d.under.options) t.options[k] = v;
}

const Rec<Str>& STRIPPED() {
  static const Rec<Str> all{{"flesh", "#a4443a"}, {"fat", "#ead2b4"}, {"sinew", "#d9b3a8"}, {"plucked", "#edbf9f"}};
  return all;
}

void strip(Kit& k, Bare how) {
  const auto goes = [&](const Sink& s, const Kit::Tag& t) {
    const std::string_view on = t.on;
    if (on == "lid" || startsWith(on, "ear")) return false;
    const Vec3 at = t.at ? Vec3(t.at) : Vec3(s.pos[t.from * 3], s.pos[t.from * 3 + 1], s.pos[t.from * 3 + 2]);
    const Weighed w = k.flesh.weigh(at.x, at.y, at.z);
    const std::string_view part = w.form ? std::string_view(w.form->part) : std::string_view();
    if (startsWith(on, "~") || startsWith(on, "=")) {
      const std::string_view kind = on[0] == '=' ? "body" : kindOf(on);
      if (WING.contains(kind)) return false;
      if (how == Bare::plucked) return part != "head" || !(PLUMES.contains(kind) || kind == "head" || kind == "crest");
      return PLUMES.contains(kind) && off(k, how, part, at.x, at.y, at.z) > 0.5;
    }
    return isHair(on) && off(k, how, part, at.x, at.y, at.z) > 0.5;
  };
  List<Str> names;
  for (const Kit::Tag& t : k.tags) if (!includes(names, t.sink)) names.push_back(t.sink);
  for (const Str& name : names) {
    const auto* there = k.mesh.sinks.find(name);
    if (!there) continue;
    Sink& s = **there;
    List<char> gone(s.count(), 0);
    for (const Kit::Tag& t : k.tags) if (t.sink == name && goes(s, t)) std::fill(gone.begin() + t.from, gone.begin() + t.to, char(1));
    // (a grid goes as a whole: with its first corner)
    for (size_t g = 0; g < s.grids.size(); g += 3) std::fill_n(gone.begin() + s.grids[g], s.grids[g + 1] * s.grids[g + 2], char(gone[s.grids[g]]));
    if (!includes(gone, char(1))) continue;
    List<Kit::Tag> rest, own;
    for (Kit::Tag& t : k.tags) (t.sink == name ? own : rest).push_back(std::move(t));
    for (Kit::Tag& t : without(s, gone, own)) rest.push_back(std::move(t));
    k.tags = std::move(rest);
  }
}

double bareAt(const Spot& p, const Kit& k, Bare how) {
  return p.on.empty() ? off(k, how, p.part, p.x, p.y, p.z) : how == Bare::plucked && startsWith(p.on, "~") && WING.contains(kindOf(p.on)) ? 1 : 0;
}

BareColors bareColors(const Rec<RGB>& c) {
  const auto of = [&](std::string_view n) { const RGB* own = c.find(n); return own ? *own : rgb(*STRIPPED().find(n)); };
  return {of("flesh"), of("fat"), of("sinew"), of("plucked")};
}

void barePaint(Spot& p, Bare how, double w, const BareColors& c) {
  if (how == Bare::plucked) {
    // bare skin with the pits the quills left, in rows, and flushed where it is thin
    const double d = cells(p.x, p.y, p.z, 0.02, 5, 0.35).d;
    p.mix(c.plucked, w).tone(1 - 0.1 * w * cloud(p.x, p.y, p.z, 0.12, 3)).mix({0.72, 0.36, 0.3}, w * 0.22 * p.under(-10, 60));
    p.tone(1 - 0.28 * w * (1 - edge(d, 0.24, 0.12)));
    return;
  }
  // flesh in long muscles, with their sheaths between them; fat over the back and under the belly; the edge of the hide is pale
  // (over 0, and not only other than it: where a coat has no way of its own (`along` NaN) there is no stroke either)
  const double lines = strokes(p, 0.16, 0.02, 0.6, 21), thin = lines > 0 ? lines : 0, sheath = 1 - edge(std::abs(noise(p.x, p.y, p.z, 0.13, 33) - 0.5), 0.016, 0.02), thick = edge(cloud(p.x, p.y, p.z, 0.16, 17) + 0.2 * std::abs(sin((p.round * PI) / 180)), 0.66, 0.05);
  p.mix(c.flesh, w).tone(1 - w * (0.24 * thin)).mix(c.sinew, w * 0.4 * sheath).mix(c.fat, w * 0.85 * thick).mix(c.fat, 4 * w * (1 - w) * 0.8);
}

}  // namespace fx::animals
