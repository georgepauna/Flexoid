#include "base.h"

#include <charconv>

namespace fx {

Str text(double x) {
  if (x != x) return "NaN";
  if (x == 0) return "0";
  if (std::isinf(x)) return x > 0 ? "Infinity" : "-Infinity";
  // the fewest digits that give the number back, and where its point is
  char raw[32];
  const auto end = std::to_chars(raw, raw + sizeof raw, fx::abs(x), std::chars_format::scientific).ptr;
  const std::string_view s(raw, end - raw);
  const size_t e = s.find('e');
  Str digits(1, s[0]);
  if (e > 2) digits += s.substr(2, e - 2);
  int exponent = 0;
  std::from_chars(s.data() + e + (s[e + 1] == '+' ? 2 : 1), s.data() + s.size(), exponent);
  const int k = static_cast<int>(digits.size()), n = exponent + 1;
  Str out = x < 0 ? "-" : "";
  if (k <= n && n <= 21) return out + digits + Str(n - k, '0');
  if (0 < n && n <= 21) return out + digits.substr(0, n) + "." + digits.substr(n);
  if (-6 < n && n <= 0) return out + "0." + Str(-n, '0') + digits;
  out += digits[0];
  if (k > 1) out += "." + digits.substr(1);
  return out + (exponent < 0 ? "e-" : "e+") + std::to_string(exponent < 0 ? -exponent : exponent);
}

}  // namespace fx
