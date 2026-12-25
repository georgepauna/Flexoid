// Threads that move a figure, build animals and end, a hundred and more of them: what a thread keeps for itself has broken
// the heap before (kept.h), and then this ends with an error instead of a 0.
#include "../../include/flexoid.h"
#include "../animals/Animal.h"
#include <atomic>
#include <cstdio>
#include <thread>

int main() {
  flexoid::Making how;
  how.levels = {3};
  const auto knight = flexoid::make(*flexoid::preset("Knight"), how);
  if (!knight) return std::printf("%s\n", knight.why.c_str()), 2;
  std::atomic<int> well = 0;
  for (int round = 0; round < 20; round++) {
    std::vector<std::thread> all;
    for (int t = 0; t < 6; t++) all.emplace_back([&, t] {
      // (each of these keeps something of its own: joints and feathers, a leg's parts, what an arm is asked for, the hands)
      static constexpr const char* KINDS[]{"spider", "parrot", "lizard", "crab", "owl", "beetle"};
      const fx::animals::Animal pet(fx::animals::AnimalConfig{.species = KINDS[t], .detail = 0.15});
      const auto figure = flexoid::Figure::make(knight->kept);
      if (!figure) return;
      figure->play(t % 2 ? "Walk" : "Wave");
      for (int i = 0; i < 5; i++) figure->update(0.05);
      well += figure->pose()->bones.size() > 0;
    });
    for (auto& t : all) t.join();
  }
  std::printf("%d of 120 threads moved a figure and ended\n", int(well));
  return well == 120 ? 0 : 1;
}
