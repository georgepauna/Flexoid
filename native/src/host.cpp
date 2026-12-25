#include "host.h"

#include <atomic>
#include <mutex>

namespace fx {

// (a figure may be made on any thread: no two of them get the same seed, and all go by one clock)
static std::atomic<int64_t> seed = 1;
static std::atomic<double> clock_ = 0;

void shake(double n) { seed = static_cast<int64_t>(either(mod(abs(floor(n)), 2147483646), 0)) + 1; }

int anySeed() {
  int64_t was = seed, next;
  do next = (was * 48271) % 2147483647;
  while (!seed.compare_exchange_weak(was, next));
  return static_cast<int>(next);
}

void setClock(double ms) { clock_ = ms; }
double now() { return clock_; }

static thread_local PerThread<List<std::function<void()>>> first, then;
void soon(std::function<void()> f) { first().push_back(std::move(f)); }
void nextTurn(std::function<void()> f) { then().push_back(std::move(f)); }

/** What waits for whoever was calling to be done, and what that puts off in its turn. */
static void settle() {
  while (!first().empty()) for (const auto& f : std::exchange(first(), {})) f();
}
void turn() {
  settle();
  // (what these put off for a later turn is not done in this one)
  for (const auto& f : std::exchange(then(), {})) f(), settle();
}

static std::mutex complaining;
static List<Str> wrong;
void complain(Str what) {
  const std::lock_guard lock(complaining);
  wrong.push_back(std::move(what));
}
List<Str> complaints() {
  const std::lock_guard lock(complaining);
  return std::exchange(wrong, {});
}

std::vector<uint8_t> bytesOf(std::string_view text) { return {text.begin(), text.end()}; }
Str textOf(const std::vector<uint8_t>& bytes) { return {bytes.begin(), bytes.end()}; }

}  // namespace fx
