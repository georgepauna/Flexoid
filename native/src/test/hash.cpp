#include "hash.h"

#include <cstdio>
#include <cstdlib>

namespace fx::test {

namespace {
constexpr uint32_t K[64] = {
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
};

class Sha256 {
  std::array<uint32_t, 8> h{0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19};
  uint8_t block[64];
  size_t held = 0;
  uint64_t total = 0;

  void take(const uint8_t* p) {
    const auto turn = [](uint32_t x, int n) { return x >> n | x << (32 - n); };
    uint32_t w[64];
    for (int i = 0; i < 16; i++) w[i] = uint32_t(p[i * 4]) << 24 | uint32_t(p[i * 4 + 1]) << 16 | uint32_t(p[i * 4 + 2]) << 8 | p[i * 4 + 3];
    for (int i = 16; i < 64; i++) w[i] = w[i - 16] + (turn(w[i - 15], 7) ^ turn(w[i - 15], 18) ^ w[i - 15] >> 3) + w[i - 7] + (turn(w[i - 2], 17) ^ turn(w[i - 2], 19) ^ w[i - 2] >> 10);
    auto [a, b, c, d, e, f, g, last] = h;
    for (int i = 0; i < 64; i++) {
      const uint32_t t1 = last + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i];
      const uint32_t t2 = (turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c));
      last = g, g = f, f = e, e = d + t1, d = c, c = b, b = a, a = t1 + t2;
    }
    const uint32_t now[8] = {a, b, c, d, e, f, g, last};
    for (int i = 0; i < 8; i++) h[i] += now[i];
  }

 public:
  void update(const void* data, size_t n) {
    const auto* p = static_cast<const uint8_t*>(data);
    total += n;
    if (held) {
      const size_t some = std::min(n, 64 - held);
      std::copy(p, p + some, block + held);
      held += some, p += some, n -= some;
      if (held < 64) return;
      take(block), held = 0;
    }
    for (; n >= 64; p += 64, n -= 64) take(p);
    std::copy(p, p + n, block);
    held = n;
  }
  Str hex(int digits) {
    const uint64_t bits = total * 8;
    const uint8_t one = 0x80, none = 0;
    update(&one, 1);
    while (held != 56) update(&none, 1);
    uint8_t size[8];
    for (int i = 0; i < 8; i++) size[i] = uint8_t(bits >> (56 - i * 8));
    update(size, 8);
    Str out;
    for (const uint32_t v : h) {
      char s[12];
      std::snprintf(s, sizeof s, "%08x", static_cast<unsigned>(v));
      out += s;
    }
    return out.substr(0, digits);
  }
};
}  // namespace

Str hash(const List<Data>& all) {
  Sha256 h;
  for (const Data& d : all) h.update(d.at, d.bytes);
  const Str hex = h.hex(12);
  static const char* const dump = std::getenv("FLEX_DUMP");
  if (dump && *dump) for (size_t i = 0; i < all.size(); i++) {
    const Str name = Str(dump) + "/" + hex + "." + std::to_string(i) + "." + all[i].kind + ".bin";
    if (FILE* f = std::fopen(name.c_str(), "wb")) {
      if (all[i].bytes) std::fwrite(all[i].at, 1, all[i].bytes, f);
      std::fclose(f);
    }
  }
  return hex;
}

}  // namespace fx::test
