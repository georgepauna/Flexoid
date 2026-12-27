// Somebody who is changed at random, step after step, by one `Flexoid::Maker`, held byte for byte to who is made anew each time.
//   chain <from> <to> <steps> [levels, as 13] [look]      a chain for each number from <from> up to <to>; an OTHER line for each that differs
// Not part of the build. From native/, once `npm run native` has built the library:
//   g++ -std=c++20 -O2 -Iinclude -Isrc test/chain.cpp build/libflexoid.a -lpthread -o build/bin/chain
#include "Flexoid.h"
#include "config.h"
#include "random.h"
#include "game/pack.h"
#include "parts/types.h"
#include "flexoid.h"
#include <chrono>
#include <cstdio>
#include <random>
using namespace fx;
double clk() { return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
int main(int argc, char** a) {
  flexoid::start(); flexoid::facetPicture();
  const std::string levels = argc > 4 ? a[4] : "13", look = argc > 5 ? a[5] : "";
  List<game::GameOptions> how;
  for (char l : levels) { game::GameOptions o; o.lod = l - '0'; o.face = true; how.push_back(o); }
  int bad = 0, all = 0; double t1 = 0, t2 = 0;
  for (int seed = atoi(a[1]); seed < atoi(a[2]); seed++) {
    std::mt19937 rng(seed * 77 + 5);
    const auto any = [&](int n) { return int(rng() % unsigned(n)); };
    FlexoidConfig c = randomConfig(seed);
    const char* looks[] = {"inked", "faceted", "realistic", "cartoon", "semirealistic"};
    c.style = StyleOption(Str(look.empty() ? looks[seed % 5] : look));
    List<FlexoidConfig> was{c};
    const bool allOut = any(3) > 0;
    Flexoid::Maker maker(how, {}, allOut ? Flexoid::ALL_OUT : Flexoid::Out{}, {"Walk"});
    for (int k = 0; k <= atoi(a[3]); k++) {
      std::string did = "first";
      if (k) {
        const FlexoidConfig o = randomConfig(seed * 100 + k);
        const auto part = [&](const Str& s) { c.parts[s] = o.parts.has(s) ? o.parts.at(s) : PartChoice(); did += " " + s; };
        switch (any(15)) {
          case 0: did = "colours"; c.colors = o.colors; break;
          case 1: did = "a skin"; c.colors["skin"] = o.colors.has("skin") ? o.colors.at("skin") : "#5a7387"; break;
          case 2: did = "part"; part("hair"); break;
          case 3: did = "part"; part("beard"); break;
          case 4: did = "face"; c.face = o.face; break;
          case 5: did = "features"; c.body = randomFace(seed * 100 + k); break;
          case 6: did = "body"; c.body = o.body; break;
          case 7: { const char* w[] = {"pristine", "worn", "ragged", "torn"}; did = "condition"; c.condition = Str(w[any(4)]); break; }
          case 8: { did = "condition of"; for (auto& [s, p] : c.parts) if (p && any(3) == 0) { const char* w[] = {"pristine", "worn", "ragged", "torn"}; p.sel->condition = Str(w[any(4)]), p.plain = false, did += " " + s; } break; }
          case 9: { did = "colour of"; for (auto& [s, p] : c.parts) if (p && any(3) == 0) p.sel->colors["main"] = any(2) ? "#7a5a2c" : "#8d9299", p.plain = false, did += " " + s; break; }
          case 10: case 11: { did = "part"; const Str s(parts::SLOTS[any(int(std::size(parts::SLOTS)))]); part(s); break; }
          case 12: did = "hand"; c.leftHanded = !c.leftHanded; break;
          case 13: did = "back"; c = was[any(int(was.size()))]; break;
          case 14: if (look.empty() && any(2)) did = "style", c.style = StyleOption(Str(looks[any(5)])); else did = "all another", c = o, c.style = was[0].style; break;
        }
        was.push_back(c);
      }
      std::string e1, e2; std::vector<uint8_t> p, q;
      double t = clk();
      try { p = game::packGame(maker.make(c)); } catch (const std::exception& e) { e1 = e.what(); }
      t1 += clk() - t, t = clk();
      try { q = game::packGame(Flexoid::gameData(c, how, {}, allOut ? Flexoid::ALL_OUT : Flexoid::Out{}, {"Walk"})); } catch (const std::exception& e) { e2 = e.what(); }
      t2 += clk() - t, all++;
      if (p != q || e1 != e2) printf("OTHER %d.%d %s (%zu %zu) %s | %s\n", seed, k, did.c_str(), p.size(), q.size(), e1.c_str(), e2.c_str()), bad++;
      fflush(stdout);
    }
  }
  printf("%d of %d are others; %.0f ms a make in a chain, %.0f anew\n", bad, all, t1 / all, t2 / all);
  return bad != 0;
}
