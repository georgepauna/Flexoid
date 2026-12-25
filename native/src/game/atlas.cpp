#include "atlas.h"

namespace fx::game {

namespace {
/** The companion textures are an eighth of the atlas, so everything is laid out on a grid of 8 pixels. */
constexpr int STEP = 8;
constexpr int PLAIN = 16;
int up(double n) { return static_cast<int>(ceil(n / STEP)) * STEP; }

/** The mean of a patch of a picture in one of its colours, and the darkest in it. */
struct Patch { double mean; int lowest; };
Patch patch(const std::vector<uint8_t>& data, int size, int x0, int x1, int y0, int y1, int c) {
  int sum = 0, lowest = 255, n = 0;
  for (int yy = y0; yy < y1; yy++) for (int xx = x0; xx < x1; xx++) {
    const int v = data[size_t((yy % size) * size + (xx % size)) * 4 + c];
    sum += v;
    if (v < lowest) lowest = v;
    n++;
  }
  return {double(sum) / n, lowest};
}
}  // namespace

SharpAtlas sharpAtlas(const AtlasInput& input, int A) {
  constexpr int G = STEP;
  using Look = AtlasInput::Look;
  // every rectangle with its gutter, tallest first, laid in shelves; tiles shrink until all of it fits
  const auto pack = [&](int r) -> Opt<Named<Rect>> {
    struct Want { Str key; int w, h; };
    List<Want> want;
    for (const auto& t : input.tiles) want.push_back({"t:" + t.key, up((1 + t.extU) * r), up((1 + t.extV) * r)});
    for (const auto& s : input.squares) want.push_back({"s:" + s.key, up(s.side), up(s.side)});
    for (const auto& p : input.plains) want.push_back({"p:" + p.key, PLAIN, PLAIN});
    std::stable_sort(want.begin(), want.end(), [](const Want& a, const Want& b) { return a.h != b.h ? a.h > b.h : a.w != b.w ? a.w > b.w : a.key < b.key; });
    Named<Rect> out;
    // each goes on the first shelf with room for it; a new shelf is as tall as the one that opens it
    struct Shelf { int y, h, x; };
    List<Shelf> shelves;
    int y = 0;
    for (const Want& q : want) {
      const int w = q.w + 2 * G, h = q.h + 2 * G;
      if (w > A) return {};
      auto on = std::find_if(shelves.begin(), shelves.end(), [&](const Shelf& f) { return f.h >= h && f.x + w <= A; });
      if (on == shelves.end()) {
        if (y + h > A) return {};
        on = shelves.insert(shelves.end(), {y, h, 0});
        y += h;
      }
      out[q.key] = {on->x + G, on->y + G, q.w, q.h};
      on->x += w;
    }
    return out;
  };
  int r = 64;
  for (const auto& t : input.tiles) r = max(r, t.size);
  Opt<Named<Rect>> placed = pack(r);
  while (!placed && r > 16) placed = pack(r = static_cast<int>(round(r * 0.94)));
  if (!placed) throw Refused("An atlas of " + std::to_string(A) + " px is too small for this character");

  SharpAtlas out;
  List<uint8_t>& px = out.px;
  // unused ground in a mid tone, so coarse mips do not pull the blocks towards white or black
  px.assign(size_t(A) * A * 4, 200);
  for (size_t i = 3; i < px.size(); i += 4) px[i] = 255;
  const int side = A / STEP;
  List<uint8_t>& made = out.made;
  made.assign(size_t(side) * side * 4, 255);
  if (std::any_of(input.plains.begin(), input.plains.end(), [](const auto& p) { return p.glow.has_value(); })) {
    out.glow.emplace(size_t(side) * side * 4, 0);
    for (size_t i = 3; i < out.glow->size(); i += 4) (*out.glow)[i] = 255;
  }
  const auto mark = [&](const Rect& q, const Look& look, const Opt<V3>& lit) {
    for (int j = (q.y - G) / STEP; j < (q.y + q.h + G) / STEP; j++)
      for (int i = (q.x - G) / STEP; i < (q.x + q.w + G) / STEP; i++) {
        const size_t o = size_t(j * side + i) * 4;
        made[o + 1] = static_cast<uint8_t>(toInt(round(look.rough * 255)));
        made[o + 2] = static_cast<uint8_t>(toInt(round(look.metal * 255)));
        if (out.glow && lit) for (int c = 0; c < 3; c++) (*out.glow)[o + c] = static_cast<uint8_t>(round(min(1.0, max(0.0, (*lit)[c])) * 255));
      }
  };

  for (const auto& t : input.tiles) {
    const Rect q = placed->at("t:" + t.key);
    out.tile[t.key] = q;
    mark(q, t, {});
    // one repeat at the atlas's scale; pen lines are kept from washing out when the tile shrinks
    const int m = r;
    const double f = double(t.size) / m;
    const std::vector<uint8_t>* small = t.data;
    std::vector<uint8_t> shrunk;
    if (m != t.size) {
      shrunk.assign(size_t(m) * m * 4, 0);
      for (int j = 0; j < m; j++)
        for (int i = 0; i < m; i++) {
          const int x0 = static_cast<int>(floor(i * f)), x1 = max(x0 + 1, static_cast<int>(floor((i + 1) * f)));
          const int y0 = static_cast<int>(floor(j * f)), y1 = max(y0 + 1, static_cast<int>(floor((j + 1) * f)));
          for (int c = 0; c < 3; c++) {
            const Patch p = patch(*t.data, t.size, x0, x1, y0, y1, c);
            shrunk[size_t(j * m + i) * 4 + c] = static_cast<uint8_t>(round(0.8 * p.mean + 0.2 * p.lowest));
          }
        }
      small = &shrunk;
    }
    for (int j = -G; j < q.h + G; j++) {
      const int sy = ((j % m) + m) % m;
      for (int i = -G; i < q.w + G; i++) {
        const size_t o = (size_t(q.y + j) * A + q.x + i) * 4, s = size_t(sy * m + (((i % m) + m) % m)) * 4;
        for (int c = 0; c < 3; c++) px[o + c] = (*small)[s + c];
      }
    }
  }
  for (const auto& s : input.squares) {
    const Rect q = placed->at("s:" + s.key);
    out.square[s.key] = q;
    mark(q, s, {});
    // edges smeared into the gutter
    const double f = double(s.size) / s.side;
    for (int j = -G; j < q.h + G; j++)
      for (int i = -G; i < q.w + G; i++) {
        const int cj = min(s.side - 1, max(0, j)), ci = min(s.side - 1, max(0, i));
        const int x0 = static_cast<int>(floor(ci * f)), x1 = max(x0 + 1, static_cast<int>(floor((ci + 1) * f)));
        const int y0 = static_cast<int>(floor(cj * f)), y1 = max(y0 + 1, static_cast<int>(floor((cj + 1) * f)));
        const size_t o = (size_t(q.y + j) * A + q.x + i) * 4;
        for (int c = 0; c < 3; c++) px[o + c] = static_cast<uint8_t>(round(patch(*s.data, s.size, x0, x1, y0, y1, c).mean));
      }
  }
  for (const auto& p : input.plains) {
    const Rect q = placed->at("p:" + p.key);
    out.plain[p.key] = q;
    mark(q, p, p.glow);
    for (int j = -G; j < q.h + G; j++) for (int i = -G; i < q.w + G; i++) {
      const size_t o = (size_t(q.y + j) * A + q.x + i) * 4;
      px[o] = px[o + 1] = px[o + 2] = 255;
    }
  }
  out.side = side;
  out.r = r;
  return out;
}

}  // namespace fx::game
