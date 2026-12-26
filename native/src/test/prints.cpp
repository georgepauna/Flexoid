// Prints the fingerprints of what the C++ makes: prints <area> [share] [shares] [regex of names]
// Each line comes after the number of its job, as `scripts/dev/fingerprints.ts --share` writes them; native/port.py holds the
// two against each other.
#include <cstdio>
#include <cstdlib>
#include <regex>

#include "areas.h"

namespace fx {
/** Has every leaf bring its things, in the order of leaves.txt: written by native/port.py as it links. */
void bringAll();
}  // namespace fx

namespace fx::test {

Str line(const Str& name, const List<std::pair<Str, Str>>& of) {
  Str out = name;
  for (const auto& [what, hash] : of) out += " " + what + ":" + hash;
  return out;
}

Pieces& geometry(Pieces& to, const Geometry& g) {
  const auto some = [&](const auto& a) { if (!a.empty()) to.add(a); };
  if (!g.color8.empty()) to.add(g.color8);
  else some(g.color);
  some(g.flow);
  some(g.inkId);
  some(g.normal);
  some(g.position);
  some(g.shade);
  some(g.skinIndex);
  some(g.skinWeight);
  some(g.uv);
  return to.index(g.index, g.wide);
}

namespace {
using Area = List<Job> (*)();
const std::pair<const char*, Area> AREAS[] = {
  {"maths", area_maths},
  {"configs", area_configs},
  {"tiles", area_tiles},
  {"people", area_people},
  {"chance", area_chance},
  {"parts", area_parts},
  {"clips", area_clips},
  {"props", area_props},
  {"animals", area_animals},
  {"deep", area_deep},
  {"world", area_world},
  {"export", area_export},
  {"motion", area_motion},
  {"hands", area_hands},
  {"words", area_words},
  {"definitions", area_definitions},
  {"three", area_three},
  {"played", area_played},
  {"facets", area_facets},
};

int run(const Str& area, int share, int shares, const Str& match) {
  Area jobs = nullptr;
  for (const auto& [name, of] : AREAS) if (area == name) jobs = of;
  if (!jobs) {
    std::fprintf(stderr, "no area \"%s\" in this program; there are:", area.c_str());
    for (const auto& [name, of] : AREAS) std::fprintf(stderr, " %s", name);
    std::fprintf(stderr, "\n");
    return 2;
  }
  int bad = 0, nth = 0, number = -1;
  try { bringAll(); } catch (const std::exception& e) { std::fprintf(stderr, "bringAll: %s\n", e.what()), bad = 1; }
  const std::regex wanted(match), hashes(R"( \S+:[0-9a-f]{12})");
  const auto want = [&](const Str& name) { return match.empty() || std::regex_search(name, wanted); };
  Named<List<Str>> failed;
  List<Job> all;
  try { all = jobs(); } catch (const std::exception& e) { return std::fprintf(stderr, "what there is in %s: %s\n", area.c_str(), e.what()), 1; }
  for (const Job& job : all) {
    number++;
    if (std::none_of(job.names.begin(), job.names.end(), want) || nth++ % shares != share) continue;
    try {
      for (const Str& l : job.make()) {
        std::smatch at;
        if (want(std::regex_search(l, at, hashes) ? l.substr(0, at.position()) : l)) std::printf("%d\t%s\n", number, l.c_str());
      }
    } catch (const std::exception& e) {
      failed[e.what()].push_back(job.names.empty() ? "?" : job.names[0]);
      bad = 1;
    }
    // (nobody listens any more: whoever asked has been stopped)
    if (std::fflush(stdout)) return 3;
  }
  // (what stops many lines is said once)
  for (const auto& [why, of] : failed) std::fprintf(stderr, "%s\n  stops %d: %s%s\n", why.c_str(), int(of.size()), join(List<Str>(of.begin(), of.begin() + min(4, int(of.size()))), ", ").c_str(), of.size() > 4 ? " ..." : "");
  return bad;
}
}  // namespace

}  // namespace fx::test

int main(int argc, char** argv) {
  if (argc < 2) return std::fprintf(stderr, "prints <area> [share] [shares] [regex of names]\n"), 2;
  return fx::test::run(argv[1], argc > 2 ? std::atoi(argv[2]) : 0, argc > 3 ? std::atoi(argv[3]) : 1, argc > 4 ? argv[4] : "");
}
