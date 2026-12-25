// The packing follows zlib 1.3.1 (© 1995-2024 Jean-loup Gailly and Mark Adler, zlib licence), written anew for the one way it
// is used here: everything there at once, level 9. The choices it makes are zlib's, so that the bytes are.
#include "png.h"

namespace fx {

namespace {

/** The code of each symbol of an alphabet, by how often each is used: zlib's way of making it, since others give codes as short but not the same. */
struct Tree {
  /** How many symbols, the longest code allowed, and the bits that go after a symbol (from `base` on). */
  int symbols, longest, base;
  List<uint8_t> extra;
  /** The same alphabet's fixed code, for its lengths; null where there is none. */
  const Tree* fixed = nullptr;
  std::vector<uint32_t> often;
  std::vector<uint16_t> code, length;
  /** The last symbol that is used. */
  int last = 0;

  Tree(int symbols, int longest, int base, List<uint8_t> extra, const Tree* fixed = nullptr)
      : symbols(symbols), longest(longest), base(base), extra(std::move(extra)), fixed(fixed), often(2 * symbols + 1), code(2 * symbols + 1), length(2 * symbols + 1) {}

  int after(int symbol) const { return symbol >= base && symbol - base < int(extra.size()) ? extra[symbol - base] : 0; }

  /** The codes that go with the lengths: counted up within a length, and written from their other end. */
  void number(const std::array<int, 16>& many) {
    std::array<int, 16> next{};
    for (int bits = 1, c = 0; bits <= 15; bits++) next[bits] = c = (c + many[bits - 1]) << 1;
    for (int n = 0; n <= last; n++) {
      if (!length[n]) continue;
      int c = next[length[n]]++, turned = 0;
      for (int i = 0; i < length[n]; i++, c >>= 1) turned = turned << 1 | (c & 1);
      code[n] = uint16_t(turned);
    }
  }

  /** Makes the code. Gives what the block takes with it, in bits, and with the fixed one (nought where there is none). */
  std::array<int, 2> make() {
    const int room = 2 * symbols + 1;
    std::vector<int> heap(room + 1), dad(room);
    std::vector<uint8_t> depth(room);
    int count = 0, top = room, bits = 0, plain = 0;
    last = -1;
    for (int n = 0; n < symbols; n++) {
      length[n] = 0;
      if (often[n]) heap[++count] = last = n;
    }
    // (two codes at least, even where nothing is said with them)
    while (count < 2) {
      const int n = heap[++count] = last < 2 ? ++last : 0;
      often[n] = 1;
      bits--;
      if (fixed) plain -= fixed->length[n];
    }
    const auto before = [&](int n, int m) { return often[n] < often[m] || (often[n] == often[m] && depth[n] <= depth[m]); };
    const auto sink = [&](int k) {
      const int v = heap[k];
      for (int j = 2 * k; j <= count; j *= 2) {
        if (j < count && before(heap[j + 1], heap[j])) j++;
        if (before(v, heap[j])) break;
        heap[k] = heap[j];
        k = j;
      }
      heap[k] = v;
    };
    for (int n = count / 2; n >= 1; n--) sink(n);
    // the two that are used least are put under one, until one is left; `heap` keeps them behind, the least used last
    int node = symbols;
    do {
      const int n = heap[1];
      heap[1] = heap[count--];
      sink(1);
      const int m = heap[1];
      heap[--top] = n;
      heap[--top] = m;
      often[node] = often[n] + often[m];
      depth[node] = uint8_t(std::max(depth[n], depth[m]) + 1);
      dad[n] = dad[m] = node;
      heap[1] = node++;
      sink(1);
    } while (count >= 2);
    heap[--top] = heap[1];

    std::array<int, 16> many{};
    int over = 0, h = top + 1;
    length[heap[top]] = 0;
    for (; h < room; h++) {
      const int n = heap[h];
      int l = length[dad[n]] + 1;
      if (l > longest) l = longest, over++;
      length[n] = uint16_t(l);
      if (n > last || n >= symbols) continue;
      many[l]++;
      bits += int(often[n]) * (l + after(n));
      if (fixed) plain += int(often[n]) * (fixed->length[n] + after(n));
    }
    if (over) {
      // some are longer than they may be: others are lengthened to make room for them
      do {
        int l = longest - 1;
        while (!many[l]) l--;
        many[l]--;
        many[l + 1] += 2;
        many[longest]--;
        over -= 2;
      } while (over > 0);
      for (int l = longest; l; l--)
        for (int n = many[l]; n;) {
          const int m = heap[--h];
          if (m > last) continue;
          bits += (l - length[m]) * int(often[m]);
          length[m] = uint16_t(l);
          n--;
        }
    }
    number(many);
    return {bits, plain};
  }
};

constexpr int LITERALS = 256, LENGTHS = 29, SAID = LITERALS + 1 + LENGTHS, DISTANCES = 30, END = 256;
const List<uint8_t> LENGTH_BITS = {0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0};
const List<uint8_t> DISTANCE_BITS = {0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13};

/** The codes both sides know without being told, and where each length and each distance starts. */
struct Known {
  Tree said{SAID + 2, 15, LITERALS + 1, LENGTH_BITS}, far{DISTANCES, 15, 0, DISTANCE_BITS};
  std::array<int, LENGTHS> longFrom{};
  std::array<int, DISTANCES> farFrom{};
  std::array<uint8_t, 256> longOf{};
  std::array<uint8_t, 32768> farOf{};
  Known() {
    int at = 0;
    for (int c = 0; c < LENGTHS - 1; c++) for (int n = longFrom[c] = at, end = at += 1 << LENGTH_BITS[c]; n < end; n++) longOf[n] = uint8_t(c);
    // (258, the longest there is, has a symbol of its own)
    longOf[longFrom[LENGTHS - 1] = 255] = LENGTHS - 1;
    at = 0;
    for (int c = 0; c < DISTANCES; c++) for (int n = farFrom[c] = at, end = at += 1 << DISTANCE_BITS[c]; n < end; n++) farOf[n] = uint8_t(c);
    std::array<int, 16> many{};
    for (int n = 0; n < SAID + 2; n++) many[said.length[n] = n < 144 ? 8 : n < 256 ? 9 : n < 280 ? 7 : 8]++;
    said.last = SAID + 1;
    said.number(many);
    for (auto& l : far.length) l = 5;
    many = {};
    many[5] = DISTANCES;
    far.last = DISTANCES - 1;
    far.number(many);
  }
};
const Known& known() { static const Known k; return k; }

class Deflate {
  static constexpr int WINDOW = 32768, SHORTEST = 3, LONGEST = 258, AHEAD = LONGEST + SHORTEST + 1, FAR = WINDOW - AHEAD;
  /** A match of three this far back takes more bits than what it stands for. */
  static constexpr int TOO_FAR = 4096;
  /** How much is said in one block. */
  static constexpr int BLOCK = 16383;

  const std::vector<uint8_t>& from;
  size_t read = 0;
  std::vector<uint8_t> out{0x78, 0xda};
  /** The last bytes seen and the next ones; a place in it is the last one that had the same hash, and `earlier` the one before that. (Nought is no place.) */
  std::vector<uint8_t> window = std::vector<uint8_t>(2 * WINDOW + 16);
  std::vector<uint16_t> latest = std::vector<uint16_t>(WINDOW), earlier = std::vector<uint16_t>(WINDOW);
  int at = 0, ahead = 0, blockFrom = 0, matchAt = 0;

  struct Symbol { uint16_t back; uint8_t what; };
  List<Symbol> symbols;
  Tree said{SAID, 15, LITERALS + 1, LENGTH_BITS, &known().said}, far{DISTANCES, 15, 0, DISTANCE_BITS, &known().far}, lengths{19, 7, 0, {0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 3, 7}};
  uint64_t held = 0;
  int bits = 0;

 public:
  explicit Deflate(const std::vector<uint8_t>& from) : from(from) { begin(); }

  std::vector<uint8_t> run() {
    int length = SHORTEST - 1;
    bool waiting = false;
    for (;;) {
      if (ahead < AHEAD) fill();
      if (!ahead) break;
      const int last = ahead >= SHORTEST ? insert(at) : 0, before = length, beforeAt = matchAt;
      length = SHORTEST - 1;
      if (last && before < LONGEST && at - last <= FAR) {
        length = longest(last, before);
        if (length == SHORTEST && at - matchAt > TOO_FAR) length = SHORTEST - 1;
      }
      if (before >= SHORTEST && length <= before) {
        // the match found a byte ago is no shorter than the one found here: it is taken
        const int until = at + ahead - SHORTEST;
        const bool full = put(at - 1 - beforeAt, before - SHORTEST);
        ahead -= before - 1;
        for (int n = before - 2; n; n--) if (++at <= until) insert(at);
        waiting = false;
        length = SHORTEST - 1;
        at++;
        if (full) flush(false);
      } else {
        if (waiting && put(0, window[at - 1])) flush(false);
        waiting = true;
        at++;
        ahead--;
      }
    }
    if (waiting) put(0, window[at - 1]);
    flush(true);
    uint32_t a = 1, b = 0;
    for (const uint8_t x : from) a = (a + x) % 65521, b = (b + a) % 65521;
    for (const uint32_t half : {b, a}) out.push_back(uint8_t(half >> 8)), out.push_back(uint8_t(half));
    return std::move(out);
  }

 private:
  void begin() {
    symbols.clear();
    for (Tree* t : {&said, &far, &lengths}) std::fill(t->often.begin(), t->often.end(), 0);
    said.often[END] = 1;
  }

  /** The next bytes come into the window; what lies too far back goes out of it. */
  void fill() {
    do {
      int room = 2 * WINDOW - ahead - at;
      if (at >= WINDOW + FAR) {
        std::copy(window.begin() + WINDOW, window.begin() + 2 * WINDOW - room, window.begin());
        matchAt -= WINDOW, at -= WINDOW, blockFrom -= WINDOW;
        for (auto* list : {&latest, &earlier}) for (uint16_t& p : *list) p = p >= WINDOW ? p - WINDOW : 0;
        room += WINDOW;
      }
      if (read == from.size()) return;
      const int n = int(std::min(size_t(room), from.size() - read));
      std::copy_n(from.begin() + std::ptrdiff_t(read), n, window.begin() + at + ahead);
      read += n;
      ahead += n;
    } while (ahead < AHEAD && read < from.size());
  }

  /** The place is remembered by the four bytes that are there; gives the last one before it that had their hash. */
  int insert(int p) {
    const uint32_t four = uint32_t(window[p]) | uint32_t(window[p + 1]) << 8 | uint32_t(window[p + 2]) << 16 | uint32_t(window[p + 3]) << 24;
    uint16_t& l = latest[(four * 66521 + 66521) >> 16 & (WINDOW - 1)];
    const int had = l;
    earlier[p & (WINDOW - 1)] = l;
    l = uint16_t(p);
    return had;
  }

  /** The longest match for what is here among those of its hash, if it is longer than `best`; it is at `matchAt`. */
  int longest(int p, int best) {
    const uint8_t* here = window.data() + at;
    const int limit = at > FAR ? at - FAR : 0, enough = std::min(LONGEST, ahead);
    int tries = best >= 32 ? 1024 : 4096;
    do {
      const uint8_t* there = window.data() + p;
      if (there[best] != here[best] || there[best - 1] != here[best - 1] || there[0] != here[0] || there[1] != here[1]) continue;
      int n = 2;
      while (n < LONGEST && there[n] == here[n]) n++;
      if (n <= best) continue;
      matchAt = p;
      best = n;
      if (n >= enough) break;
    } while ((p = earlier[p & (WINDOW - 1)]) > limit && --tries);
    return std::min(best, ahead);
  }

  /** A byte (`back` 0), or a match so far back and so long, less three. True when the block is full. */
  bool put(int back, int what) {
    symbols.push_back({uint16_t(back), uint8_t(what)});
    if (back) said.often[known().longOf[what] + LITERALS + 1]++, far.often[known().farOf[back - 1]]++;
    else said.often[what]++;
    return symbols.size() == BLOCK;
  }

  void send(int value, int n) {
    held |= uint64_t(value) << bits;
    for (bits += n; bits >= 8; bits -= 8, held >>= 8) out.push_back(uint8_t(held));
  }
  void send(const Tree& t, int symbol) { send(t.code[symbol], t.length[symbol]); }
  void whole() { if (bits) send(0, 8 - bits); }

  /** The lengths of a code, with a word for several that are the same: `told(symbol, the number after it, its bits)`. */
  template <class F> static void tell(const Tree& t, F&& told) {
    for (int n = 0, before = -1; n <= t.last;) {
      const int l = t.length[n], most = !l ? 138 : l == before ? 6 : 7, least = !l || l == before ? 3 : 4;
      int count = 1;
      while (count < most && n + count <= t.last && t.length[n + count] == l) count++;
      n += count;
      if (count < least) while (count--) told(l, 0, 0);
      else if (l) {
        if (l != before) told(l, 0, 0), count--;
        told(16, count - 3, 2);
      } else if (count <= 10) told(17, count - 3, 3);
      else told(18, count - 11, 7);
      before = l;
    }
  }

  void block(const Tree& words, const Tree& backs) {
    const Known& k = known();
    for (const Symbol& s : symbols) {
      if (!s.back) { send(words, s.what); continue; }
      const int l = k.longOf[s.what], d = k.farOf[s.back - 1];
      send(words, l + LITERALS + 1);
      send(s.what - k.longFrom[l], LENGTH_BITS[l]);
      send(backs, d);
      send(s.back - 1 - k.farFrom[d], DISTANCE_BITS[d]);
    }
    send(words, END);
  }

  /** What was said so far goes out as a block, in the shortest of the three ways: as it is, in the fixed code, or in one of its own. */
  void flush(bool last) {
    static constexpr int ORDER[] = {16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15};
    const auto [words, plainWords] = said.make();
    const auto [backs, plainBacks] = far.make();
    for (const Tree* t : {&said, &far}) tell(*t, [&](int symbol, int, int) { lengths.often[symbol]++; });
    int many = 19;
    const int told = lengths.make()[0];
    while (many > 4 && !lengths.length[ORDER[many - 1]]) many--;
    // (in bytes, with the three bits every block begins with; the fixed one where they are as long)
    const int own = (words + backs + told + 3 * many + 14 + 3 + 7) >> 3, plain = (plainWords + plainBacks + 3 + 7) >> 3, raw = at - blockFrom;
    if (raw + 4 <= std::min(own, plain) && blockFrom >= 0) {
      send(last, 3);
      whole();
      for (const int n : {raw, ~raw}) out.push_back(uint8_t(n)), out.push_back(uint8_t(n >> 8));
      out.insert(out.end(), window.begin() + blockFrom, window.begin() + at);
    } else if (plain <= own) {
      send(2 + last, 3);
      block(known().said, known().far);
    } else {
      send(4 + last, 3);
      send(said.last - 256, 5);
      send(far.last, 5);
      send(many - 4, 4);
      for (int i = 0; i < many; i++) send(lengths.length[ORDER[i]], 3);
      for (const Tree* t : {&said, &far}) tell(*t, [&](int symbol, int after, int n) { send(lengths, symbol), send(after, n); });
      block(said, far);
    }
    if (last) whole();
    begin();
    blockFrom = at;
  }
};

uint32_t crc32(const uint8_t* p, size_t n) {
  static const auto CRC = [] {
    std::array<uint32_t, 256> t{};
    for (uint32_t i = 0; i < 256; i++) {
      uint32_t c = i;
      for (int k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >> 1) : c >> 1;
      t[i] = c;
    }
    return t;
  }();
  uint32_t c = 0xffffffff;
  while (n--) c = CRC[(c ^ *p++) & 0xff] ^ (c >> 8);
  return ~c;
}

void put32(std::vector<uint8_t>& to, uint32_t n) { for (int s = 24; s >= 0; s -= 8) to.push_back(uint8_t(n >> s)); }
void chunk(std::vector<uint8_t>& to, const char* type, const std::vector<uint8_t>& data) {
  put32(to, uint32_t(data.size()));
  const size_t at = to.size();
  to.insert(to.end(), type, type + 4);
  to.insert(to.end(), data.begin(), data.end());
  put32(to, crc32(to.data() + at, to.size() - at));
}

}  // namespace

std::vector<uint8_t> deflate(const std::vector<uint8_t>& raw) { return Deflate(raw).run(); }

std::vector<uint8_t> encodePNG(const std::vector<uint8_t>& rgba, int width, int height) {
  bool opaque = true;
  for (size_t i = 3; i < rgba.size() && opaque; i += 4) opaque = rgba[i] == 255;
  const int bpp = opaque ? 3 : 4;
  std::vector<uint8_t> raw;
  raw.reserve((size_t(width) * bpp + 1) * height);
  for (int y = 0; y < height; y++) {
    raw.push_back(0);
    const uint8_t* p = rgba.data() + size_t(y) * width * 4;
    for (int x = 0; x < width; x++, p += 4) raw.insert(raw.end(), p, p + bpp);
  }
  std::vector<uint8_t> png{137, 80, 78, 71, 13, 10, 26, 10}, head;
  put32(head, uint32_t(width));
  put32(head, uint32_t(height));
  head.insert(head.end(), {8, uint8_t(opaque ? 2 : 6), 0, 0, 0});
  chunk(png, "IHDR", head);
  chunk(png, "IDAT", deflate(raw));
  chunk(png, "IEND", {});
  return png;
}

}  // namespace fx
