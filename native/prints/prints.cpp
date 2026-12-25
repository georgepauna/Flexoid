// The lines of tests/fingerprints/<area>.txt as the C++ makes them, each after the number of its job: prints <area> [part] [parts]
// (scripts/dev/fingerprints.ts --by asks it, native/prints.ts is what it asks)
#include "gen.h"
#include <chrono>
#include <cstdio>
#include <cstdlib>
int main(int n, char** a) {
  const std::string area = n > 1 ? a[1] : "configs";
  const int part = n > 2 ? std::atoi(a[2]) : 0, parts = n > 3 ? std::atoi(a[3]) : 1;
  const auto from = std::chrono::steady_clock::now();
  bool stopped = false;
  js::within([&] {
    try {
      gen::init();
      const js::V name = js::str(area);
      const int count = (int)gen::native_prints_count(name);
      for (int i = part; i < count; i += parts) {
        try { const std::string s = js::utf8(gen::native_prints_lines(name, i)); for (size_t at = 0; at < s.size();) { size_t e = s.find('\n', at); if (e == std::string::npos) e = s.size(); std::printf("%d\t%s\n", i, s.substr(at, e - at).c_str()); at = e + 1; } }
        catch (const js::Thrown& t) { std::printf("%d\tstopped: %s\n", i, js::utf8(js::ptr(js::toStr(t.v))).c_str()); }
        std::fflush(stdout);
      }
    } catch (const js::Thrown& t) { std::fprintf(stderr, "stopped: %s\n", js::utf8(js::ptr(js::toStr(t.v))).c_str()), stopped = true; }
  });
  if (stopped) return 2;
  std::fprintf(stderr, "%s %d of %d: %.1f s\n", area.c_str(), part, parts, std::chrono::duration<double>(std::chrono::steady_clock::now() - from).count());
  return 0;  // (what stopped has said so in its line, and that is not the line of the file)
}
