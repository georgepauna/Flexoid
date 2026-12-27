// Draws people without a window, writes the picture and says how long it took: what the renderer is looked at with, on a desk
// and on a phone. `view out.png [--quality medium] [--size 1600x900] [--who Knight,anyone/7,@mine.json]… [--crowd 60] [--levels 1,2,3] [--level 2]
// [--clip Walk] [--props] [--prefer longbow] [--take sword,shield] [--lay cup,whip] [--set banner,bucket] [--dye banner/main=#7a1f2a] [--wind 5,90] [--face smile] [--after 0.6] [--look x,y,z] [--turn 0.4] [--eye x,y,z --at x,y,z] [--fov 30] [--hour 12] [--lamp] [--plain] [--direct]
// [--line 1.1] [--outline 2] [--hollows 0.6] [--close 8] [--style cartoon] [--check] [--frames 60] [--card 0]
// [--gesture FireCrossbow] [--go 1.4] [--slope 20 | --steps 0.18,0.3] [--aim 0,35 | --aim x,y,z] [--watch x,y,z] [--reach R,x,y,z]`
// `--props` plays the clip with what it was drawn with, `--prefer` with other props that do as well; `--take` puts one into the right hand
// and one into the left (`sword~1;sword~2`: the first of them has the one, the next the other, each dyed by that name), `--lay` lays some on the ground before them, `--set` stands some upright to their left, as one is left that was set down;
// `--wind` blows so many metres a second, to so many degrees left of +Z, and moves what cloth they carry; `--dye` colours a prop.
// `--who @mine.json` draws the configuration in that file.
// `--level` draws them at that level, however large they are in the picture; `--hold 0` holds them at one whatever the quality (`View::hold`), `--hold 0/3` the first three. `--direct` leaves out the finish and has the look's colours
// all the same; `--plain` shows light as three.js does.
// `--scorch 3` has everybody but the first wear what scorch.glsl does to a surface, so many seconds after it began at their left;
// `--eaten 0.5` eats holes into them, `--sheer 0.7` has them seen through, `--ring 0.008` lays a line round them, `--held` takes in what they hold and what lies there.
// `--hurt whole,hurt,badly/bleeds,bandage/thigh` has the first of them whole, the next hurt and so on, round and round.
// `--state badly` has animals be as badly off as that, `--struck 90` flinch from a blow that came a tenth of a second ago, so many degrees from their
// left (`--struck 90/0.8`: so many seconds ago); `--shapes` draws what of them can be hit over the picture, with the point to aim at and the one to hang a bar over.
// `--gesture` lays another clip over the arms. `--go` has them walk or run at so many metres a second, the camera along with them;
// `--slope` has the ground go up along +Z, `--steps` by a flight of steps so high and so deep (up or down), and their feet go onto it.
// `--aim` turns what they send off by degrees to the left and up, or at a point; `--watch` turns their heads to one, `--reach` brings a hand to one.
// Points are metres from where the middle one of them has got to.
// `--who animal/sheep/ram` is an animal, by its kind and, if it matters, its breed: it takes `--clip`, or what `--does Eat,Walk` has for it, each
// of the animals the next, and `--watch`; `animal/deer/stripped` has been skinned; `--apart 1.6` has all of them stand so many metres from one another.
// `--headless` draws them without their heads, and `--eyes 60` is what the middle one of them sees, looking so many degrees down.
// `--story Walk:0.6,flinch/90:0.5,Walk:0.4` is a strip: the first of `--who` over and over, each a tenth of a second (`--every`) further on in that,
// `--cells` of them side by side and moved as far as the clip goes. `Clip:seconds:pace` plays it at another pace, `flinch/90` has an animal struck from
// there and go on, `is/badly` be that badly off. It says how far any bone gets in one sixtieth of a second in each part of it, and as each comes in.
// `--who Knight*2,animal/boar*5` is a crowd of two and five that goes on, with nobody left out of the picture; `--meanwhile animal/horse` has one more made
// on a thread of its own while the frames go by, puts it down before them, and says how long the frames were before that, during it, and as it came.
// `--mirror top:shirt,bottom:trousers` is one person in these who is changed while they are looked at: ten skins, ten colours of hair, eight of eyes, ten faces and
// sixteen cuts of hair, each asked for `--pace 100` milliseconds after the one before or as soon as that is seen. It says how long each took to be made and to be
// seen, and how long the frames were; who it was in the end is written beside the picture (`out.png.json`), to be drawn anew with `--who @out.png.json`.
#include "../flex/flex_finish.h"
#include "../flexoid_view.h"
#include "scorch.h"
#include "shaders.h"
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <mutex>
#include <string>
#include <atomic>
#include <thread>
#ifdef _WIN32
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#else
#include <dlfcn.h>
#endif
using namespace flex;
using Clock = std::chrono::steady_clock;
static double ms(Clock::time_point a, Clock::time_point b = Clock::now()) { return std::chrono::duration<double, std::milli>(b - a).count(); }

static void png(const char* name, const uint8_t* rgba, uint32_t w, uint32_t h) {
  FILE* f = std::fopen(name, "wb");
  if (!f) { std::fprintf(stderr, "%s cannot be written\n", name); std::exit(1); }
  static uint32_t T[256];
  for (uint32_t i = 0; i < 256; i++) { uint32_t c = i; for (int k = 0; k < 8; k++) c = c & 1 ? 0xedb88320u ^ c >> 1 : c >> 1; T[i] = c; }
  const auto part = [&](const char* id, const std::vector<uint8_t>& d) {
    const auto four = [&](uint32_t v) { for (int s = 24; s >= 0; s -= 8) std::fputc(v >> s & 255, f); };
    uint32_t c = ~0u;
    four((uint32_t)d.size());
    for (int i = 0; i < 4; i++) c = T[(c ^ (uint8_t)id[i]) & 255] ^ c >> 8;
    for (uint8_t b : d) c = T[(c ^ b) & 255] ^ c >> 8;
    std::fwrite(id, 1, 4, f), std::fwrite(d.data(), 1, d.size(), f), four(~c);
  };
  std::fwrite("\x89PNG\r\n\x1a\n", 1, 8, f);
  part("IHDR", {(uint8_t)(w >> 24), (uint8_t)(w >> 16), (uint8_t)(w >> 8), (uint8_t)w, (uint8_t)(h >> 24), (uint8_t)(h >> 16), (uint8_t)(h >> 8), (uint8_t)h, 8, 2, 0, 0, 0});
  std::vector<uint8_t> raw, z{0x78, 1};
  for (uint32_t y = 0; y < h; y++) { raw.push_back(0); for (uint32_t x = 0; x < w; x++) for (int c = 0; c < 3; c++) raw.push_back(rgba[(y * w + x) * 4 + c]); }
  uint32_t a = 1, b = 0;
  for (uint8_t v : raw) a = (a + v) % 65521, b = (b + a) % 65521;
  for (size_t i = 0; i < raw.size(); i += 65535) {
    const uint32_t n = (uint32_t)std::min<size_t>(65535, raw.size() - i);
    for (uint8_t v : {(uint8_t)(i + n == raw.size()), (uint8_t)n, (uint8_t)(n >> 8), (uint8_t)~n, (uint8_t)(~n >> 8)}) z.push_back(v);
    z.insert(z.end(), raw.begin() + (ptrdiff_t)i, raw.begin() + (ptrdiff_t)(i + n));
  }
  for (uint32_t v : {b, a}) z.push_back((uint8_t)(v >> 8)), z.push_back((uint8_t)v);
  part("IDAT", z), part("IEND", {}), std::fclose(f);
}

/** The sky at some hours, as demo/light.ts has it: top, low and ground, how much light it sheds, the sun and its power, how high it stands, which way round, exposure. */
struct Hour { float at; uint32_t top, low, ground; float sky; uint32_t sun; float power, high, round, exposure; };
static const Hour HOURS[] = {{0, 0x101c46, 0x3a5080, 0x222a38, 0.8f, 0xa9c0ff, 1.1f, 1.5f, 0.5f, 1.45f}, {5.2f, 0x101c46, 0x3a5080, 0x222a38, 0.8f, 0xa9c0ff, 1.1f, 1.5f, 0.5f, 1.45f}, {6.4f, 0x3b5590, 0xf2a883, 0x4a4238, 0.6f, 0xffa777, 1.6f, 0.32f, 2.6f, 1.15f}, {8.5f, 0x5f93d6, 0xf0e6d4, 0x7d745c, 0.95f, 0xffdfb4, 3.9f, 1, 0, 1.08f}, {16.4f, 0x5f93d6, 0xf0e6d4, 0x7d745c, 0.95f, 0xffdfb4, 3.9f, 1, 0, 1.08f}, {18.2f, 0x3a4f8c, 0xf09a62, 0x4c4034, 0.62f, 0xff8f4e, 1.9f, 0.3f, -0.5f, 1.15f}, {19.3f, 0x1c3068, 0x80708e, 0x22222e, 0.6f, 0x8fa4e6, 0.5f, 0.9f, 0.5f, 1.25f}, {20.6f, 0x101c46, 0x3a5080, 0x222a38, 0.8f, 0xa9c0ff, 1.1f, 1.5f, 0.5f, 1.45f}, {24, 0x101c46, 0x3a5080, 0x222a38, 0.8f, 0xa9c0ff, 1.1f, 1.5f, 0.5f, 1.45f}};
static float linear(float s) { return s <= 0.04045f ? s / 12.92f : std::pow((s + 0.055f) / 1.055f, 2.4f); }
static V3 css(uint32_t c) { return {linear((c >> 16 & 255) / 255.0f), linear((c >> 8 & 255) / 255.0f), linear((c & 255) / 255.0f)}; }
static V3 mix(V3 a, V3 b, float t) { return a * (1 - t) + b * t; }

static VKAPI_ATTR VkBool32 VKAPI_CALL says(VkDebugUtilsMessageSeverityFlagBitsEXT, VkDebugUtilsMessageTypeFlagsEXT, const VkDebugUtilsMessengerCallbackDataEXT* d, void* n) {
  if (++*(int*)n <= 12) std::fprintf(stderr, "%s\n", d->pMessage);
  return VK_FALSE;
}

/** What a game has for its land: a slope up along +Z (its tangent), or a flight of steps up that way, so high and so deep. */
struct Land {
  float steep = 0, rise = 0, deep = 0;
  /** How high the ground is at a place. */
  double at(double z) const { return deep > 0 ? rise * std::floor(z / deep) : steep * z; }
  /** How high somebody is moved who goes over it evenly: over a flight up the line through the middles of its treads. */
  double along(double z) const { return deep > 0 ? rise * (z / deep - 0.5) : steep * z; }
};

static std::vector<std::string> parts(const std::string& s, char by = ',', bool all = false) { std::vector<std::string> o; for (size_t a = 0; a <= s.size();) { const size_t e = std::min(s.find(by, a), s.size()); if (e > a || all) o.push_back(s.substr(a, e - a)); a = e + 1; } return o; }

/** The block that scorch.glsl reads. */
struct Scorch { float how[4], line[4]; };
/** Where the skin on each bone lies on the average, in the figure as it was made: near enough to where the bone is. */
static std::vector<V3> middles(const flexoid::Person& p) {
  std::vector<V3> at;
  std::vector<float> much;
  for (const flexoid::Piece& x : p.levels.back().pieces) for (size_t i = 0; i + 7 < x.at.size(); i += 8) for (int k = 0; k < 4; k++) {
    const auto byte = [&](size_t n) { return (size_t)(x.at[i + 4 + n / 2] >> (n % 2 * 8) & 255); };
    const size_t bone = byte((size_t)k);
    const float w = (float)byte(4 + (size_t)k);
    if (at.size() <= bone) at.resize(bone + 1), much.resize(bone + 1);
    at[bone] = at[bone] + V3{(float)(x.min[0] + x.at[i] * x.step), (float)(x.min[1] + x.at[i + 1] * x.step), (float)(x.min[2] + x.at[i + 2] * x.step)} * w, much[bone] += w;
  }
  for (size_t i = 0; i < at.size(); i++) at[i] = much[i] > 0 ? at[i] * (1 / much[i]) : at[0];
  return at;
}
/** How the time goes over what hangs on each bone, as `View::wear` takes it: from when its middle is come to and what lies a hand's breadth to each side of that. `when` is asked of places as they are now. */
template <class F> static std::vector<float> slopes(const std::vector<V3>& middles, const std::vector<float>& bones, F&& when) {
  std::vector<float> o;
  for (size_t b = 0; b < bones.size() / 12; b++) {
    const V3 p = middles[std::min(b, middles.size() - 1)];
    const float* m = &bones[b * 12];
    const auto at = [&](V3 off) { const V3 q = p + off; return (float)when(V3{m[0] * q.x + m[1] * q.y + m[2] * q.z + m[3], m[4] * q.x + m[5] * q.y + m[6] * q.z + m[7], m[8] * q.x + m[9] * q.y + m[10] * q.z + m[11]}); };
    const float h = 0.08f, x0 = at({-h, 0, 0}), x1 = at({h, 0, 0}), y0 = at({0, -h, 0}), y1 = at({0, h, 0}), z0 = at({0, 0, -h}), z1 = at({0, 0, h});
    const V3 by = V3{x1 - x0, y1 - y0, z1 - z0} * (0.5f / h);
    o.insert(o.end(), {by.x, by.y, by.z, (x0 + x1 + y0 + y1 + z0 + z1) / 6 - (by.x * p.x + by.y * p.y + by.z * p.z)});
  }
  return o;
}

/** A part of a story (`--story`): a clip and how long, or something that befalls an animal. */
struct Part { std::string what; double seconds = 1, pace = 1; };
/** Somebody taken so many seconds into a story, a sixtieth at a time as a game would: where that brings them from where they stood, and the most any bone moves in a step of each part, in it and as it comes in. */
template <class Who> static bool tell(const std::vector<Part>& story, double until, const std::vector<flexoid::ClipOf>& clips, const std::vector<V3>& middles, float turn, const Who& who, V3& at, std::vector<std::array<double, 2>>& jumps) {
  std::vector<V3> was;
  double t = 0, pace = 1;
  for (const Part& p : story) {
    if (t >= until - 1e-6) break;
    if (const size_t cut = p.what.find('/'); cut == std::string::npos) {
      pace = p.pace;
      if (const auto played = who.play(p.what, {.speed = p.pace}); !played) { std::fprintf(stderr, "%s\n", played.why.c_str()); return false; }
    } else if constexpr (std::is_same_v<Who, flexoid::Animal>) {
      if (p.what.starts_with("flinch/")) who.flinch(std::atof(p.what.c_str() + cut + 1));
      else who.condition(p.what.substr(cut + 1));
    }
    std::array<double, 2> most{};
    for (int k = 0, n = (int)std::lround(p.seconds * 60); k < n && t < until - 1e-6; k++, t += 1 / 60.0) {
      std::string now = p.what;
      if constexpr (std::is_same_v<Who, flexoid::Animal>) now = *who.playing();
      if (const auto c = std::find_if(clips.begin(), clips.end(), [&](const flexoid::ClipOf& c) { return c.name == now; }); c != clips.end() && (c->travels <= 0 || *who.time() < c->travels)) {
        const float way = turn + (float)(c->heading * 3.14159265 / 180);
        at = at + V3{std::sin(way), 0, std::cos(way)} * (float)(c->speed * pace / 60);
      }
      who.update(1 / 60.0);
      const flexoid::Pose pose = *who.pose();
      std::vector<V3> is;
      for (size_t b = 0; b < pose.bones.size() / 12; b++) {
        const V3 q = middles[std::min(b, middles.size() - 1)];
        const float* m = &pose.bones[b * 12];
        is.push_back({m[0] * q.x + m[1] * q.y + m[2] * q.z + m[3], m[4] * q.x + m[5] * q.y + m[6] * q.z + m[7], m[8] * q.x + m[9] * q.y + m[10] * q.z + m[11]});
        if (!was.empty()) most[k == 0] = std::max(most[k == 0], (double)length(is[b] - was[b]));
      }
      was = std::move(is);
    }
    jumps.push_back(most);
  }
  return true;
}

int main(int argc, char** argv) {
  std::string out = argc > 1 ? argv[1] : "view.png", quality = "medium", clip = "Idle", face, style;
  uint32_t W = 1600, H = 900, which = ~0u;
  int frames = 60, crowd = 0, level = -1, hold = -1, holds = 1 << 20;
  float hour = 12, fov = 30, after = 0.5f, turn = 0, close = 0;
  Scorch scorch{{-100, 9, 0, 0}, {1, 0.6f, 0.1f, 0}};
  flexoid::Wear wear;
  bool wears = false;
  bool with = false, lamp = false, validate = false, shapes = false, looked = false, plain = false, direct = false, looks = false;
  Look look;
  V3 eye, at, to;
  std::vector<std::string> who, prefer, lay, sets, dyes, does, hurt;
  flexoid::Wind wind;
  std::string state;
  std::optional<double> struck;
  double ago = 0.1;
  std::vector<size_t> many;
  std::string meanwhile;
  std::vector<std::vector<std::string>> takes;
  std::vector<std::string> worn;
  bool mirror = false;
  double pace = 100;
  float apart = 1.1f;
  std::vector<Part> story;
  int cells = 12;
  double every = 0.1;
  std::string gesture;
  double go = -1;
  Land land;
  std::vector<double> aim, watch;
  bool headless = false;
  float eyes = -90;
  std::vector<std::pair<std::string, V3>> reach;
  const auto numbers = [](const std::string& s) { std::vector<double> o; for (const auto& x : parts(s)) o.push_back(std::atof(x.c_str())); return o; };
  std::vector<double> levels;
  for (int i = 2; i < argc; i++) {
    const std::string k = argv[i];
    const char* v = i + 1 < argc ? argv[i + 1] : "";
    if (k == "--check") { validate = true; continue; }
    if (k == "--shapes") { shapes = true; continue; }
    if (k == "--lamp") { lamp = true; continue; }
    if (k == "--props") { with = true; continue; }
    if (k == "--plain") { plain = true; continue; }
    if (k == "--direct") { direct = true; continue; }
    if (k == "--held") { wear.props = true; continue; }
    if (k == "--headless") { headless = true; continue; }
    i++;
    if (k == "--quality") quality = v;
    else if (k == "--size") std::sscanf(v, "%ux%u", &W, &H);
    else if (k == "--frames") frames = std::atoi(v);
    else if (k == "--hour") hour = (float)std::atof(v);
    else if (k == "--fov") fov = (float)std::atof(v);
    else if (k == "--line") look.line = (float)std::atof(v);
    else if (k == "--outline") look.outline = (float)std::atof(v);
    else if (k == "--hollows") look.hollows = (float)std::atof(v);
    else if (k == "--bloom") look.bloom = (float)std::atof(v);
    else if (k == "--opens") look.opens = (float)std::atof(v);
    else if (k == "--close") close = (float)std::atof(v);
    else if (k == "--crowd") crowd = std::atoi(v);
    else if (k == "--level") level = std::atoi(v);
    else if (k == "--hold") std::sscanf(v, "%d/%d", &hold, &holds);
    else if (k == "--clip") clip = v;
    else if (k == "--face") face = v;
    else if (k == "--style") style = v;
    else if (k == "--after") after = (float)std::atof(v);
    else if (k == "--scorch") scorch.how[0] = (float)std::atof(v), wears = true;
    else if (k == "--eaten") scorch.how[2] = (float)std::atof(v), wear.holes = wears = true;
    else if (k == "--sheer") scorch.how[3] = (float)std::atof(v), wear.through = wears = true;
    else if (k == "--ring") scorch.line[3] = (float)std::atof(v), wear.line = wears = true;
    else if (k == "--eyes") eyes = (float)std::atof(v);
    else if (k == "--turn") turn = (float)std::atof(v);
    else if (k == "--card") which = (uint32_t)std::atoi(v);
    else if (k == "--look") std::sscanf(v, "%f,%f,%f", &to.x, &to.y, &to.z), looks = true;
    else if (k == "--eye") std::sscanf(v, "%f,%f,%f", &eye.x, &eye.y, &eye.z), looked = true;
    else if (k == "--at") std::sscanf(v, "%f,%f,%f", &at.x, &at.y, &at.z);
    else if (k == "--who") { for (const auto& s : parts(v)) who.push_back(s); }
    else if (k == "--prefer") prefer = parts(v), with = true;
    else if (k == "--hurt") hurt = parts(v);
    else if (k == "--state") state = v;
    else if (k == "--struck") { struck = std::atof(v); if (const auto p = parts(v, '/'); p.size() > 1) ago = std::atof(p[1].c_str()); }
    else if (k == "--take") { for (const auto& s : parts(v, ';')) takes.push_back(parts(s, ',', true)); }
    else if (k == "--lay") lay = parts(v);
    else if (k == "--set") sets = parts(v);
    else if (k == "--dye") dyes = parts(v);
    else if (k == "--wind") { const auto n = numbers(v); wind = {.speed = n.empty() ? 1 : n[0], .heading = n.size() > 1 ? n[1] : 0}; }
    else if (k == "--does") does = parts(v);
    else if (k == "--meanwhile") meanwhile = v;
    else if (k == "--mirror") worn = parts(v), mirror = true;
    else if (k == "--pace") pace = std::atof(v);
    else if (k == "--apart") apart = (float)std::atof(v);
    else if (k == "--gesture") gesture = v;
    else if (k == "--cells") cells = std::max(1, std::atoi(v));
    else if (k == "--every") every = std::atof(v);
    else if (k == "--story") { for (const auto& s : parts(v)) { const auto p = parts(s, ':'); story.push_back({p[0], p.size() > 1 ? std::atof(p[1].c_str()) : 1, p.size() > 2 ? std::atof(p[2].c_str()) : 1}); } }
    else if (k == "--go") go = std::atof(v);
    else if (k == "--slope") land.steep = std::tan((float)std::atof(v) * 3.14159265f / 180);
    else if (k == "--steps") std::sscanf(v, "%f,%f", &land.rise, &land.deep);
    else if (k == "--aim") aim = numbers(v);
    else if (k == "--watch") watch = numbers(v);
    else if (k == "--reach") { const auto n = numbers(std::string(v).substr(std::min<size_t>(2, std::strlen(v)))); if (n.size() == 3) reach.push_back({std::string(v, 1), {(float)n[0], (float)n[1], (float)n[2]}}); }
    else if (k == "--levels") { for (const auto& s : parts(v)) levels.push_back(std::atof(s.c_str())); }
    else { std::fprintf(stderr, "what is %s?\n", k.c_str()); return 2; }
  }
  if (hold == 0 && levels.empty()) levels = {0, 1, 2, 3};
  if ((!aim.empty() && aim.size() < 2) || (!watch.empty() && watch.size() != 3)) { std::fprintf(stderr, "--aim takes two angles or a point, --watch a point\n"); return 2; }
  if (who.empty()) who = {"Knight"};
  // (how many of each: then who stands where is mixed, and always the same way)
  std::vector<size_t> roster;
  for (std::string& w : who) { const size_t star = w.find('*'); many.push_back(star == w.npos ? 0 : (size_t)std::max(1, std::atoi(w.c_str() + star + 1))); if (star != w.npos) w.resize(star); }
  if (std::any_of(many.begin(), many.end(), [](size_t n) { return n > 0; })) {
    for (size_t k = 0; k < who.size(); k++) for (size_t i = 0; i < std::max<size_t>(1, many[k]); i++) roster.push_back(k);
    for (size_t i = roster.size(); i > 1; i--) std::swap(roster[i - 1], roster[(i * 7919 + 13) % i]);
    crowd = (int)roster.size();
  }

  // ---- a device, as a game would make it
#ifdef _WIN32
  const auto get = (PFN_vkGetInstanceProcAddr)(void*)GetProcAddress(LoadLibraryA("vulkan-1.dll"), "vkGetInstanceProcAddr");
#else
  const auto get = (PFN_vkGetInstanceProcAddr)dlsym(dlopen("libvulkan.so", RTLD_NOW), "vkGetInstanceProcAddr");
#endif
  VkApplicationInfo app{VK_STRUCTURE_TYPE_APPLICATION_INFO};
  app.apiVersion = VK_API_VERSION_1_1;
  VkInstanceCreateInfo ii{VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO};
  const char *layer = "VK_LAYER_KHRONOS_validation", *debug = VK_EXT_DEBUG_UTILS_EXTENSION_NAME;
  const VkValidationFeatureEnableEXT more[] = {VK_VALIDATION_FEATURE_ENABLE_SYNCHRONIZATION_VALIDATION_EXT};
  VkValidationFeaturesEXT vf{VK_STRUCTURE_TYPE_VALIDATION_FEATURES_EXT};
  vf.enabledValidationFeatureCount = 1, vf.pEnabledValidationFeatures = more;
  ii.pApplicationInfo = &app;
  if (validate) ii.pNext = &vf, ii.enabledLayerCount = 1, ii.ppEnabledLayerNames = &layer, ii.enabledExtensionCount = 1, ii.ppEnabledExtensionNames = &debug;
  VkInstance instance;
  check(((PFN_vkCreateInstance)get(nullptr, "vkCreateInstance"))(&ii, nullptr, &instance), "an instance");
#define I(n) const auto n = (PFN_##n)get(instance, #n)
  I(vkEnumeratePhysicalDevices); I(vkGetPhysicalDeviceProperties); I(vkGetPhysicalDeviceFeatures); I(vkCreateDevice); I(vkGetDeviceProcAddr);
  int wrong = 0;
  if (validate) {
    VkDebugUtilsMessengerCreateInfoEXT m{VK_STRUCTURE_TYPE_DEBUG_UTILS_MESSENGER_CREATE_INFO_EXT};
    m.messageSeverity = VK_DEBUG_UTILS_MESSAGE_SEVERITY_WARNING_BIT_EXT | VK_DEBUG_UTILS_MESSAGE_SEVERITY_ERROR_BIT_EXT, m.messageType = VK_DEBUG_UTILS_MESSAGE_TYPE_VALIDATION_BIT_EXT | VK_DEBUG_UTILS_MESSAGE_TYPE_PERFORMANCE_BIT_EXT, m.pfnUserCallback = says, m.pUserData = &wrong;
    VkDebugUtilsMessengerEXT x;
    I(vkCreateDebugUtilsMessengerEXT);
    vkCreateDebugUtilsMessengerEXT(instance, &m, nullptr, &x);
  }
  uint32_t n = 8;
  VkPhysicalDevice cards[8];
  vkEnumeratePhysicalDevices(instance, &n, cards);
  uint32_t best = 0;
  for (uint32_t i = 0; i < n; i++) { VkPhysicalDeviceProperties p; vkGetPhysicalDeviceProperties(cards[i], &p); if (p.deviceType == VK_PHYSICAL_DEVICE_TYPE_DISCRETE_GPU) best = i; }
  if (which < n) best = which;
  VkPhysicalDeviceFeatures has, use{};
  vkGetPhysicalDeviceFeatures(cards[best], &has);
  use.samplerAnisotropy = has.samplerAnisotropy, use.multiDrawIndirect = has.multiDrawIndirect, use.drawIndirectFirstInstance = has.drawIndirectFirstInstance, use.depthClamp = has.depthClamp, use.independentBlend = has.independentBlend, use.textureCompressionBC = has.textureCompressionBC, use.textureCompressionETC2 = has.textureCompressionETC2, use.textureCompressionASTC_LDR = has.textureCompressionASTC_LDR;
  const float one = 1;
  VkDeviceQueueCreateInfo qi{VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO};
  qi.queueCount = 1, qi.pQueuePriorities = &one;
  VkDeviceCreateInfo di{VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO};
  di.queueCreateInfoCount = 1, di.pQueueCreateInfos = &qi, di.pEnabledFeatures = &use;
  Host host;
  check(vkCreateDevice(cards[best], &di, nullptr, &host.device), "a device");
  host.instance = instance, host.card = cards[best], host.get = get, host.features = use;
#define D(n) const auto n = (PFN_##n)vkGetDeviceProcAddr(host.device, #n)
  D(vkGetDeviceQueue); D(vkCreateCommandPool); D(vkAllocateCommandBuffers); D(vkBeginCommandBuffer); D(vkEndCommandBuffer); D(vkQueueSubmit); D(vkCreateFence); D(vkWaitForFences); D(vkResetFences); D(vkDeviceWaitIdle); D(vkCreateQueryPool); D(vkCmdResetQueryPool); D(vkCmdWriteTimestamp); D(vkGetQueryPoolResults); D(vkCmdCopyImageToBuffer);
  VkQueue queue;
  vkGetDeviceQueue(host.device, 0, 0, &queue);

  Quality q = qualityOf(levelOf(quality.c_str()));
  if (plain || direct) q.finish = false;
  {
  Gpu gpu(host);
  Stage stage(gpu, q);
  // ---- the picture: four samples a pixel, brought together into one that is read back
  VkAttachmentDescription a[3]{};
  const VkFormat COLOR = VK_FORMAT_R8G8B8A8_SRGB, DEPTH = VK_FORMAT_D32_SFLOAT;
  // (with a finish the many samples are the finish's, and this pass is only what a game shows)
  const bool finished = !plain && !direct && Finish::wanted(q, look);
  const VkSampleCountFlagBits S = (VkSampleCountFlagBits)q.samples;
  a[0].format = a[2].format = COLOR, a[1].format = DEPTH, a[0].samples = a[1].samples = S, a[2].samples = VK_SAMPLE_COUNT_1_BIT;
  for (auto& x : a) x.loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR, x.storeOp = VK_ATTACHMENT_STORE_OP_DONT_CARE, x.stencilLoadOp = VK_ATTACHMENT_LOAD_OP_DONT_CARE, x.stencilStoreOp = VK_ATTACHMENT_STORE_OP_DONT_CARE, x.finalLayout = VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL;
  a[1].finalLayout = VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL, a[2].loadOp = VK_ATTACHMENT_LOAD_OP_DONT_CARE, a[2].storeOp = VK_ATTACHMENT_STORE_OP_STORE, a[2].finalLayout = VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL;
  const VkAttachmentReference c0{0, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL}, c1{1, VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL}, c2{2, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL};
  VkSubpassDescription sub{};
  sub.pipelineBindPoint = VK_PIPELINE_BIND_POINT_GRAPHICS, sub.colorAttachmentCount = 1, sub.pColorAttachments = &c0, sub.pDepthStencilAttachment = &c1, sub.pResolveAttachments = &c2;
  VkSubpassDependency dep[2]{};
  const VkPipelineStageFlags into = VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT | VK_PIPELINE_STAGE_EARLY_FRAGMENT_TESTS_BIT | VK_PIPELINE_STAGE_LATE_FRAGMENT_TESTS_BIT;
  const VkAccessFlags wrote = VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT | VK_ACCESS_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT;
  dep[0] = {VK_SUBPASS_EXTERNAL, 0, into | VK_PIPELINE_STAGE_TRANSFER_BIT, into, wrote | VK_ACCESS_TRANSFER_READ_BIT, wrote | VK_ACCESS_COLOR_ATTACHMENT_READ_BIT | VK_ACCESS_DEPTH_STENCIL_ATTACHMENT_READ_BIT, 0};
  dep[1] = {0, VK_SUBPASS_EXTERNAL, VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT, VK_ACCESS_TRANSFER_READ_BIT, 0};
  VkRenderPassCreateInfo pi{VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO};
  pi.attachmentCount = 3, pi.pAttachments = a, pi.subpassCount = 1, pi.pSubpasses = &sub, pi.dependencyCount = 2, pi.pDependencies = dep;
  VkRenderPass pass;
  check(gpu.vk.CreateRenderPass(host.device, &pi, nullptr, &pass), "a pass");
  ImageWish w;
  w.width = W, w.height = H, w.format = COLOR, w.samples = S, w.usage = VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSIENT_ATTACHMENT_BIT;
  Image many = gpu.image(w, Where::within);
  w.format = DEPTH, w.usage = VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSIENT_ATTACHMENT_BIT, w.aspect = VK_IMAGE_ASPECT_DEPTH_BIT;
  Image depth = gpu.image(w, Where::within);
  w.format = COLOR, w.samples = VK_SAMPLE_COUNT_1_BIT, w.usage = VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT, w.aspect = VK_IMAGE_ASPECT_COLOR_BIT;
  Image picture = gpu.image(w);
  const VkImageView views[3] = {many.view, depth.view, picture.view};
  VkFramebufferCreateInfo fi{VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO};
  fi.renderPass = pass, fi.attachmentCount = 3, fi.pAttachments = views, fi.width = W, fi.height = H, fi.layers = 1;
  VkFramebuffer frame;
  check(gpu.vk.CreateFramebuffer(host.device, &fi, nullptr, &frame), "a framebuffer");
  Buffer back = gpu.buffer((VkDeviceSize)W * H * 4, VK_BUFFER_USAGE_TRANSFER_DST_BIT, Where::sent);

  VkRenderPass shown = VK_NULL_HANDLE;
  VkFramebuffer shownInto = VK_NULL_HANDLE;
  std::unique_ptr<Finish> finish;
  if (finished) {
    VkAttachmentDescription o = a[2];
    const VkAttachmentReference c{0, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL};
    VkSubpassDescription s{};
    s.pipelineBindPoint = VK_PIPELINE_BIND_POINT_GRAPHICS, s.colorAttachmentCount = 1, s.pColorAttachments = &c;
    VkRenderPassCreateInfo i = pi;
    i.attachmentCount = 1, i.pAttachments = &o, i.pSubpasses = &s;
    check(gpu.vk.CreateRenderPass(host.device, &i, nullptr, &shown), "a pass to show");
    VkFramebufferCreateInfo k = fi;
    k.renderPass = shown, k.attachmentCount = 1, k.pAttachments = &picture.view;
    check(gpu.vk.CreateFramebuffer(host.device, &k, nullptr, &shownInto), "a framebuffer");
    finish = std::make_unique<Finish>(stage, look, W, H, Target{shown, 0, VK_SAMPLE_COUNT_1_BIT}, COLOR);
  }
  const Target target = finished ? finish->target() : Target{pass, 0, S};
  // ---- the sky and the ground of this program
  VkPipelineLayout own = gpu.pipes({stage.layout}, 48, VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT);
  const VkBool32 straight[2] = {stage.maps() > 0, target.straight};
  const VkSpecializationMapEntry in[2] = {{0, 0, 4}, {1, 4, 4}};
  const VkSpecializationInfo si{2, in, 8, straight};
  Pipe p;
  p.layout = own, p.pass = target.pass, p.samples = S, p.cull = VK_CULL_MODE_NONE, p.fragmentSays = &si, p.blends.assign(target.ink ? 2 : 1, Pipe::solid());
  p.vertex = gpu.shader(SPV(sky_vert)), p.fragment = target.ink ? gpu.shader(SPV(sky_ink_frag)) : gpu.shader(SPV(sky_frag)), p.writes = false;
  const VkPipeline skyPipe = p.make(gpu);
  p.vertex = gpu.shader(SPV(ground_vert)), p.fragment = target.ink ? gpu.shader(SPV(ground_ink_frag)) : gpu.shader(SPV(ground_frag)), p.writes = true, p.topology = VK_PRIMITIVE_TOPOLOGY_TRIANGLE_STRIP;
  const VkPipeline groundPipe = p.make(gpu);

  // ---- who is changed at a mirror, one thing after another
  struct Changed { int what; std::string config; };
  std::vector<Changed> changes;
  if (mirror) {
    std::string clothes, skin = "#e0ac7e", tint = "#3a2a1e", eyes = "#4a6b8a", features = "\"jaw\":1", look_ = "\"mouth\":\"neutral\"", cut = "short";
    for (const std::string& w : worn) if (const auto of = parts(w, ':'); of.size() == 2) clothes += "\"" + of[0] + "\":\"" + of[1] + "\",";
    const auto now = [&](int what) {
      changes.push_back({what, "{\"parts\":{" + clothes + "\"hair\":\"" + cut + "\"},\"colors\":{\"skin\":\"" + skin + "\",\"hair\":\"" + tint + "\",\"eyes\":\"" + eyes + "\"},\"body\":{" + features + "},\"face\":{" + look_ + "}}"});
    };
    now(-1);
    for (const char* c : {"#f6d3b3", "#efc19a", "#d99e6c", "#c98f68", "#a86f48", "#8a5636", "#6b4028", "#4f2e1e", "#7a9a5a", "#5a7387"}) skin = c, now(0);
    for (const char* c : {"#14100e", "#5a3a22", "#8a5a30", "#c08a48", "#e8cf90", "#a83a20", "#d8d4cc", "#30508a", "#2f7a4a", "#b04a8a"}) tint = c, now(1);
    for (const char* c : {"#2a1a10", "#5a3a20", "#6a8a4a", "#3a7a6a", "#7a9ab8", "#9a9a9a", "#c08a20", "#8a3a8a"}) eyes = c, now(2);
    const char* const brows[] = {"soft", "thin", "thick", "angry", "worried"};
    const char* const lids[] = {"round", "tall", "sleepy", "narrow"};
    for (int i = 0; i < 10; i++) {
      char b[160], l[120];
      std::snprintf(b, sizeof b, "\"jaw\":%.2f,\"noseSize\":%.2f,\"noseLength\":%.2f", 0.85 + 0.03 * ((i * 7) % 10), 0.8 + 0.05 * ((i * 3) % 10), 0.85 + 0.04 * i), std::snprintf(l, sizeof l, "\"brows\":\"%s\",\"eyes\":\"%s\"", brows[i % 5], lids[i % 4]);
      features = b, look_ = l, now(3);
    }
    for (const char* c : {"buzz", "tousled", "quiff", "spiky", "mohawk", "afro", "ponytail", "bun", "pigtails", "braid", "bob", "long", "undercut", "curls", "locs", "sidepart"}) cut = c, now(4);
    if (!style.empty()) for (Changed& c : changes) c.config.insert(1, "\"style\":\"" + style + "\",");
    who = {changes[0].config}, crowd = 0;
    if (FILE* f = std::fopen((out + ".json").c_str(), "wb")) std::fputs(changes.back().config.c_str(), f), std::fclose(f);
  }

  // ---- people, each on a thread of its own
  const auto t0 = Clock::now();
  std::vector<std::pair<std::string, flexoid::Person>> made(who.size());
  {
    std::mutex m;
    std::vector<std::thread> ts;
    size_t next = 0;
    for (unsigned i = 0; i < std::min<size_t>(who.size(), std::max(1u, std::thread::hardware_concurrency() / 2)); i++) ts.emplace_back([&] {
      for (;;) {
        size_t k;
        { std::lock_guard<std::mutex> l(m); if (next == who.size()) break; k = next++; }
        if (const auto word = parts(who[k], '/'); word[0] == "animal" && word.size() > 1) {
          std::string c = "{\"species\":\"" + word[1] + "\"" + (word.back() == "stripped" ? ",\"stripped\":true" : "") + (word.size() > 2 && word[2] != "stripped" ? ",\"breed\":\"" + word[2] + "\"" : "") + (style.empty() ? "" : ",\"style\":\"" + style + "\"") + "}";
          flexoid::Making how;
          how.levels = levels;
          auto p = flexoid::makeAnimal(c, how);
          if (p) made[k] = {who[k], std::move(*p)};
          else std::fprintf(stderr, "%s: %s\n", who[k].c_str(), p.why.c_str());
          continue;
        }
        std::string c;
        if (who[k][0] == '@') {
          FILE* f = std::fopen(who[k].c_str() + 1, "rb");
          if (!f) { std::fprintf(stderr, "%s cannot be read\n", who[k].c_str() + 1); continue; }
          for (int b; (b = std::fgetc(f)) != EOF;) c += (char)b;
          std::fclose(f);
          c.erase(0, c.find('{'));
        } else if (who[k][0] == '{') c = who[k];
        else {
          const auto config = !who[k].compare(0, 7, "anyone/") ? flexoid::anyone(std::atof(who[k].c_str() + 7)) : flexoid::preset(who[k]);
          if (!config) { std::fprintf(stderr, "%s\n", config.why.c_str()); continue; }
          c = *config;
        }
        if (!style.empty() && !mirror) c.insert(1, "\"style\":\"" + style + "\"" + (c == "{}" ? "" : ","));
        flexoid::Making how;
        how.levels = levels, how.clips = {clip};
        for (const Part& p : story) how.clips.push_back(p.what);
        if (!gesture.empty()) how.clips.push_back(gesture);
        if (go >= 0) for (const std::string& name : *flexoid::gaits()) how.clips.push_back(name);
        auto p = flexoid::make(c, how);
        if (p) made[k] = {who[k], std::move(*p)};
        else std::fprintf(stderr, "%s: %s\n", who[k].c_str(), p.why.c_str());
      }
      flexoid::leave();
    });
    for (auto& t : ts) t.join();
  }
  if (!roster.empty() && std::any_of(made.begin(), made.end(), [](const auto& p) { return p.second.levels.empty(); })) return 1;
  std::erase_if(made, [](const auto& p) { return p.second.levels.empty(); });
  if (made.empty()) return 1;
  std::printf("%zu people made in %.0f ms\n", made.size(), ms(t0));
  // ---- props: what the clip was drawn with, and what is asked for
  flexoid::Props things;
  {
    std::vector<flexoid::Prop> of;
    const auto add = [&](const std::string& id) { if (std::none_of(of.begin(), of.end(), [&](const flexoid::Prop& p) { return p.key == id; })) of.push_back({.id = id.substr(0, id.find('~')), .key = id}); };
    for (const auto* l : {&prefer, &lay, &sets}) for (const std::string& id : *l) add(id);
    for (const auto& l : takes) for (const std::string& id : l) if (!id.empty()) add(id);
    if (with) for (const flexoid::ClipOf& c : *flexoid::clips()) if (c.name == clip || c.name == gesture) for (const std::string& id : c.props) add(id);
    // (a colour as banner/main=#7a1f2a)
    for (const std::string& s : dyes) {
      const size_t a = s.find('/'), b = s.find('=');
      if (a == std::string::npos || b == std::string::npos || b < a) { std::fprintf(stderr, "a colour of a prop is told as banner/main=#7a1f2a\n"); return 2; }
      for (flexoid::Prop& p : of) if (p.key == s.substr(0, a)) p.colors.push_back({s.substr(a + 1, b - a - 1), s.substr(b + 1)});
    }
    if (!of.empty()) {
      const auto t = Clock::now();
      flexoid::Making how;
      how.levels = levels, how.atlas = 1024;
      if (!style.empty()) how.style = style;
      auto p = flexoid::makeProps(of, how);
      if (!p) { std::fprintf(stderr, "%s\n", p.why.c_str()); return 1; }
      things = std::move(*p);
      std::printf("%zu props made in %.0f ms, %zu bytes kept\n", of.size(), ms(t), things.kept.size());
    }
  }
  std::vector<double> cpu[3], card, shades;
  flexoid::Drawing d;
  {
    const auto t1 = Clock::now();
    flexoid::ViewOptions options;
    if (!roster.empty()) options.people = (int)roster.size() + 1;
    if (!story.empty()) options.people = std::max(options.people, cells + 1);
    if (wears) options.surface = &flexoid::SURFACED, options.surfaceBytes = sizeof(Scorch);
    flexoid::View people(gpu, stage, target, options);
    std::printf("pipelines %.0f ms\n", ms(t1));
    struct Stands {
      flexoid::View::One one;
      flexoid::Figure figure;
      flexoid::Animal animal;
      V3 at;
      flexoid::Pose pose() const { return animal ? *animal.pose() : *figure.pose(); }
    };
    const bool uneven = land.steep != 0 || land.deep > 0;
    // where somebody stands who has come to `at`, along the ground, and how a game moves them on: as fast as their feet go
    const auto placed = [&](V3 at) { return V3{at.x, uneven ? (float)land.along(at.z) : at.y, at.z}; };
    const auto step = [&](const Stands& x, V3& at) {
      if (x.animal) { x.animal.update(1 / 60.0); return; }
      const flexoid::Figure& f = x.figure;
      if (go >= 0) { const float way = (float)(f.going()->speed / 60); at = at + V3{std::sin(turn), 0, std::cos(turn)} * way; }
      if (uneven) { const V3 p = placed(at); f.place({p.x, p.y, p.z}, turn * 180 / 3.14159265); }
      f.update(1 / 60.0);
    };
    std::vector<Stands> all;
    const auto wounded = [&](size_t i) {
      if (hurt.empty()) return true;
      const auto how = parts(hurt[i % hurt.size()], '/');
      if (how[0] == "bandage" && how.size() > 1) people.patch(all.back().one, {{.what = how[0], .where = how[1]}});
      else if (const auto has = flexoid::wounds(how[0], how.size() > 1, (double)i + 1); has) people.patch(all.back().one, *has);
      else { std::fprintf(stderr, "%s\n", has.why.c_str()); return false; }
      return true;
    };
    std::vector<flexoid::View::Kind> kinds;
    std::vector<std::vector<uint8_t>> kept;
    std::vector<std::vector<V3>> bones;
    std::vector<std::string> names;
    size_t animals = 0;
    float high = 0;
    for (auto& [name, p] : made) names.push_back(name), high = std::max(high, (float)p.height), kept.push_back(p.kept), bones.push_back(middles(p)), kinds.push_back(people.add(std::move(p)));
    const std::vector<uint8_t> bagKept = things.kept;
    const auto standing = things.standing;
    const flexoid::View::Kind bag = things.levels.empty() ? 0 : people.add(std::move(things));
    const size_t n = !story.empty() ? (size_t)cells : crowd ? (size_t)crowd : kinds.size();
    const int across = crowd ? std::max(1, (int)std::ceil(std::sqrt(n * 1.8))) : (int)n;
    for (size_t i = 0; i < n; i++) {
      const size_t kind = !story.empty() ? 0 : roster.empty() ? i % kinds.size() : roster[i];
      const V3 where{((int)i % across - (across - 1) / 2.0f) * apart, 0, -(float)((int)i / across) * 1.45f * apart};
      if (names[kind].starts_with("animal/")) {
        const auto a = flexoid::Animal::make(kept[kind]);
        if (!a) { std::fprintf(stderr, "%s\n", a.why.c_str()); return 1; }
        if (!story.empty()) {
          V3 now = where;
          std::vector<std::array<double, 2>> jumps;
          if (!state.empty()) a->condition(state);
          if (!tell(story, (double)i * every, *a->clips(), bones[kind], turn, *a, now, jumps)) return 1;
          all.push_back({people.stand(kinds[kind], stood(now, turn)), {}, *a, now});
          if (!wounded(i)) return 1;
          if (i + 1 == n) for (size_t k = 0; k < jumps.size(); k++) std::printf("%s: a bone gets %.1f cm in a step at the most, %.1f as it comes in\n", story[k].what.c_str(), 100 * jumps[k][0], 100 * jumps[k][1]);
          continue;
        }
        flexoid::AnimalPlaying how;
        how.at = crowd ? i * 0.13 : 0;
        // (in a crowd of several kinds each does what it can of what is asked, and the rest go on with the clip of all)
        std::string doing = does.empty() ? clip : does[animals++ % does.size()];
        if (!roster.empty()) if (const auto has = a->clips(); std::none_of(has->begin(), has->end(), [&](const auto& c) { return c.name == doing; })) doing = clip;
        if (const auto played = a->play(doing, how); !played) { std::fprintf(stderr, "%s\n", played.why.c_str()); return 1; }
        if (!watch.empty()) { const double x = watch[0] - where.x, z = watch[2] - where.z; a->watch({x * std::cos(turn) - z * std::sin(turn), watch[1], x * std::sin(turn) + z * std::cos(turn)}); }
        if (!state.empty()) if (const auto is = a->condition(state); !is) { std::fprintf(stderr, "%s\n", is.why.c_str()); return 1; }
        for (int j = 0, n = (int)(after * 60); j < n; j++) { if (struck && n - j == (int)std::lround(ago * 60)) a->flinch(*struck); a->update(1 / 60.0); }
        all.push_back({people.stand(kinds[kind], stood(where, turn)), {}, *a, where});
        if (!wounded(i)) return 1;
        if (wears) people.wear(all.back().one, &scorch, wear, slopes(bones[kind], all.back().pose().bones, [&](V3 p) { return (0.6f - p.z) * 2.5f; }));
        continue;
      }
      auto f = flexoid::Figure::make(kept[kind], (double)i + 1);
      if (!f) { std::fprintf(stderr, "%s\n", f.why.c_str()); return 1; }
      if (!story.empty()) {
        V3 now = where;
        std::vector<std::array<double, 2>> jumps;
        if (!tell(story, (double)i * every, *flexoid::clips(), bones[kind], turn, *f, now, jumps)) return 1;
        all.push_back({people.stand(kinds[kind], stood(now, turn)), *f, {}, now});
        if (!wounded(i)) return 1;
        if (i + 1 == n) for (size_t k = 0; k < jumps.size(); k++) std::printf("%s: a bone gets %.1f cm in a step at the most, %.1f as it comes in\n", story[k].what.c_str(), 100 * jumps[k][0], 100 * jumps[k][1]);
        continue;
      }
      flexoid::Playing how;
      how.at = crowd ? i * 0.13 : 0;
      if (with) how.props = true, how.prefer = prefer;
      if (bag) f->bring(bagKept);
      const auto played = f->play(clip, how);
      if (!played) { std::fprintf(stderr, "%s\n", played.why.c_str()); return 1; }
      const std::vector<std::string> take = takes.empty() ? std::vector<std::string>{} : takes[i % takes.size()];
      for (size_t j = 0; j < take.size() && j < 2; j++) if (take[j].empty()) continue; else if (const auto had = f->take(take[j], j ? "L" : "R"); !had) { std::fprintf(stderr, "%s\n", had.why.c_str()); return 1; }
      if (!face.empty()) f->express(face, 1, true);
      // (a point as somebody sees it who stands at `where` and is turned)
      const auto own = [&](double x, double y, double z) { x -= where.x, z -= where.z; return std::array<double, 3>{x * std::cos(turn) - z * std::sin(turn), y, x * std::sin(turn) + z * std::cos(turn)}; };
      if (looks) f->lookAt(own(to.x, to.y, to.z));
      f->wind(wind);
      if (go >= 0) f->go(go);
      if (!gesture.empty()) {
        flexoid::Gesturing g;
        if (with) g.props = true, g.prefer = prefer;
        if (const auto on = f->gesture(gesture, g); !on) { std::fprintf(stderr, "%s\n", on.why.c_str()); return 1; }
      }
      if (uneven) f->ground([&land](double, double z, double) { return land.at(z); });
      if (aim.size() == 2) f->aim(aim[0], aim[1]);
      else if (aim.size() > 2) f->aimAt(own(aim[0], aim[1], aim[2]));
      if (!watch.empty()) f->watch(own(watch[0], watch[1], watch[2]));
      for (const auto& [hand, p] : reach) if (const auto has = f->reach(hand, own(p.x, p.y, p.z)); !has) { std::fprintf(stderr, "%s\n", has.why.c_str()); return 1; }
      // (as it stands so many seconds on, which is what the picture shows)
      V3 now = where;
      all.push_back({0, *f, {}, now});
      for (int j = 0; j < (int)(after * 60); j++) step(all.back(), now);
      all.back().at = now, all.back().one = people.stand(kinds[kind], stood(placed(now), turn));
      if (bag) people.props(all.back().one, bag);
      if (!wounded(i)) return 1;
      if (wears && (i || n == 1)) {
        const flexoid::Pose now = all.back().pose();
        std::vector<V3> where_;
        for (size_t b = 0; b < now.bones.size() / 12; b++) {
          const V3 p = bones[kind][std::min(b, bones[kind].size() - 1)];
          const float* m = &now.bones[b * 12];
          where_.push_back({m[0] * p.x + m[1] * p.y + m[2] * p.z + m[3], m[4] * p.x + m[5] * p.y + m[6] * p.z + m[7], m[8] * p.x + m[9] * p.y + m[10] * p.z + m[11]});
        }
        const V3 from = *std::max_element(where_.begin(), where_.end(), [](const V3& a, const V3& b) { return a.x < b.x; });
        people.wear(all.back().one, &scorch, wear, slopes(bones[kind], now.bones, [&](V3 p) { return length(p - from) * 2.5f; }));
      }
    }
    for (size_t i = 0; i < lay.size(); i++) {
      const auto one = people.stand(bag, lay[i], stood({((float)i - (float)(lay.size() - 1) / 2.0f) * 0.6f, 0.05f, 0.9f}, 1.2f));
      if (wears && wear.props) people.wear(one, &scorch, wear);
    }
    // (in the ground or on it, to the figures' left, in the wind)
    for (size_t i = 0; i < sets.size(); i++) {
      const auto one = people.stand(bag, sets[i], stood({0.75f + (float)i * 0.6f, 0, 0.2f}, turn));
      if (const auto as = flexoid::alone(standing, sets[i], {wind.speed, wind.heading - turn * 180 / 3.14159265}, after)) people.pose(one, *as);
    }
    if (!looked) { const float wide = std::max(across * apart, high * 1.15f * W / H); at = {0, high * 0.52f, 0}, eye = at + V3{0, high * (crowd ? 0.9f : 0.06f), wide / 2 / std::tan(fov * 3.14159265f / 360) / ((float)W / H) + 0.3f}; }
    // (the camera has come along with the one in the middle)
    const size_t middle = std::min<size_t>((size_t)(across - 1) / 2, all.size() - 1);
    const V3 came = placed(all[middle].at) - V3{((float)middle - (across - 1) / 2.0f) * apart, 0, 0};
    if (go >= 0 || uneven) eye = eye + came, at = at + came;
    if (eyes > -90) {
      const auto e = all[middle].pose().eye;
      const float down = eyes * 3.14159265f / 180, x = (float)e[0], z = (float)e[2];
      eye = placed(all[middle].at) + V3{x * std::cos(turn) + z * std::sin(turn), (float)e[1], z * std::cos(turn) - x * std::sin(turn)};
      at = eye + V3{std::sin(turn) * std::cos(down), -std::sin(down), std::cos(turn) * std::cos(down)} * 0.7f;
    }
    if (level >= 0) {
      const float metre[4] = {520, 230, 95, 45}, now = H / 2.0f / std::tan(fov * 3.14159265f / 360) / length(eye - at);
      q.closer = metre[level] / now, stage.quality(q);
    }
    Hour a0 = HOURS[0], b0 = HOURS[1];
    for (size_t i = 1; i < std::size(HOURS); i++) if (HOURS[i].at > hour || i + 1 == std::size(HOURS)) { a0 = HOURS[i - 1], b0 = HOURS[i]; break; }
    if (hold >= 0) for (size_t i = 0; i < std::min(all.size(), (size_t)holds); i++) people.hold(all[i].one, hold);
    if (headless) for (const Stands& x : all) people.headless(x.one, true);
    const float t = (hour - a0.at) / (b0.at - a0.at), sky = a0.sky + (b0.sky - a0.sky) * t;
    const V3 top = mix(css(a0.top), css(b0.top), t), low = mix(css(a0.low), css(b0.low), t), under = mix(css(a0.ground), css(b0.ground), t);
    Frame f;
    f.width = (float)W, f.height = (float)H, f.near_ = 0.06f, f.far_ = q.reach, f.view = looking(eye, at), f.projection = lens(fov * 3.14159265f / 180, (float)W / (float)H, f.near_, f.far_), f.close = close;
    const float round = std::atan2(0.9f, 1.3f) + a0.round + (b0.round - a0.round) * t, off = std::hypot(0.9f, 1.3f);
    f.sunTo = normal({off * std::sin(round), 1.8f * (a0.high + (b0.high - a0.high) * t), off * std::cos(round)}), f.sun = mix(css(a0.sun), css(b0.sun), t) * (a0.power + (b0.power - a0.power) * t);
    f.sky = skyOf([&](V3 way) { return (way.y >= 0 ? mix(low, top, std::pow(way.y, 0.55f)) : mix(low, under, std::min(1.0f, -way.y * 6))) * sky; });
    f.fog = f.glow = low, f.thick = 0.0009f, f.exposure = a0.exposure + (b0.exposure - a0.exposure) * t;
    if (plain) f.tone = Tone::aces;
    else f.look = &look;
    const Lamp torch{{at.x + 0.8f, at.y + 0.5f, at.z + 0.9f}, 9, {9, 5.2f, 2.2f}, 0.2f, true};
    if (lamp) f.lamps = &torch, f.lampCount = 1;

    // ---- frames, two on their way at once
    VkCommandPoolCreateInfo ci{VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO};
    ci.flags = VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT;
    VkCommandPool cp;
    vkCreateCommandPool(host.device, &ci, nullptr, &cp);
    VkCommandBufferAllocateInfo ai{VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO};
    ai.commandPool = cp, ai.commandBufferCount = 2;
    VkCommandBuffer cmds[2];
    vkAllocateCommandBuffers(host.device, &ai, cmds);
    VkFence fences[2];
    VkFenceCreateInfo fc{VK_STRUCTURE_TYPE_FENCE_CREATE_INFO};
    fc.flags = VK_FENCE_CREATE_SIGNALED_BIT;
    for (auto& x : fences) vkCreateFence(host.device, &fc, nullptr, &x);
    VkQueryPoolCreateInfo qp{VK_STRUCTURE_TYPE_QUERY_POOL_CREATE_INFO};
    qp.queryType = VK_QUERY_TYPE_TIMESTAMP, qp.queryCount = 8;
    VkQueryPool times;
    vkCreateQueryPool(host.device, &qp, nullptr, &times);
    int left = frames, count = 0;
    double ready = 0;
    // (one more, made meanwhile: a third of the frames before it, all it takes, and a third after it has come)
    std::vector<double> whole[3], busy[3];
    std::thread maker;
    // (4: somebody is being changed)
    std::atomic<int> stage_{mirror ? 4 : meanwhile.empty() ? 3 : 0};
    // (the one at the mirror: what is asked for, a thread that makes it, and what each kind of change took: to be made, to be seen since it was asked for, and what taking it over cost this thread)
    struct Took { std::vector<double> made, read, seen, over; } tookOf[5];
    std::vector<double> usual, during;
    std::thread changer;
    std::atomic<int> at_{0};
    size_t next = 0;
    int gaps = 0;
    flexoid::Person other;
    std::vector<uint8_t> otherKept;
    flexoid::Figure warm;
    bool sending = false;
    double madeIn = 0, readIn = 0;
    Clock::time_point askedAt = Clock::now(), lastFrame = Clock::now();
    if (mirror) {
      changer = std::thread([&] {
        flexoid::Making how;
        how.levels = levels, how.clips = {clip};
        const flexoid::Maker maker(how);
        // (what a game does as its mirror is come to: whoever stands there is made once by the one who is to change them)
        (void)maker.make(changes[0].config);
        at_ = 1;
        for (;;) {
          while (at_ == 1) std::this_thread::sleep_for(std::chrono::microseconds(200));
          if (at_ == 9) break;
          const auto t = Clock::now();
          auto p = maker.make(changes[next].config);
          madeIn = ms(t);
          if (!p) { std::fprintf(stderr, "%s\n", p.why.c_str()); std::exit(1); }
          other = std::move(*p), otherKept = other.kept;
          // (read here, so that the figure which takes it over need not)
          const auto r = Clock::now();
          warm = *flexoid::Figure::make(otherKept), readIn = ms(r), at_ = 3;
          while (at_ == 3) std::this_thread::sleep_for(std::chrono::microseconds(200));
        }
        flexoid::leave();
      });
    }
    flexoid::Person more;
    Stands comes;
    double added[3]{};
    double took = 0;
    int since = 0;
    for (; left > 0; count++) {
      const uint32_t s = (uint32_t)count % 2;
      vkWaitForFences(host.device, 1, &fences[s], VK_TRUE, ~0ull), vkResetFences(host.device, 1, &fences[s]);
      if (left < frames - 2) { uint64_t v[3]; if (vkGetQueryPoolResults(host.device, times, s * 4, 3, sizeof v, v, 8, VK_QUERY_RESULT_64_BIT) == VK_SUCCESS) card.push_back((double)(v[2] - v[0]) * gpu.card.limits.timestampPeriod / 1e6), shades.push_back((double)(v[1] - v[0]) * gpu.card.limits.timestampPeriod / 1e6); }
      VkCommandBuffer cmd = cmds[s];
      VkCommandBufferBeginInfo bi{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO};
      vkBeginCommandBuffer(cmd, &bi), vkCmdResetQueryPool(cmd, times, s * 4, 4);
      gpu.begin(s);
      f.slot = s, f.time = count / 60.0;
      // (one figure alone is held still, so that the picture is the same whatever the card; a crowd goes on, for the time it takes)
      const auto p0 = Clock::now();
      if (stage_ == 0 && left < frames && ++since > frames / 3) {
        stage_ = 1;
        maker = std::thread([&] {
          const auto t = Clock::now();
          const auto word = parts(meanwhile, '/');
          auto p = word[0] == "animal" ? flexoid::makeAnimal("{\"species\":\"" + word[1] + "\"}") : flexoid::make(*flexoid::preset(meanwhile));
          if (p) more = std::move(*p);
          // (the first figure of somebody reads what was kept, which is work for this thread too)
          if (!more.kept.empty()) { if (word[0] == "animal") comes.animal = *flexoid::Animal::make(more.kept), comes.animal.play("Walk"); else comes.figure = *flexoid::Figure::make(more.kept), comes.figure.play("Walk"); }
          took = ms(t), stage_ = 2;
        });
      } else if (stage_ == 2) {
        maker.join(), stage_ = 3, since = 0;
        if (more.levels.empty()) { std::fprintf(stderr, "there is no %s\n", meanwhile.c_str()); return 1; }
        const auto t = Clock::now();
        comes.at = {0, 0, 1.6f}, comes.one = people.stand(people.add(std::move(more)), stood(comes.at, turn)), all.push_back(comes);
        added[0] = ms(t);
      }
      const int part = meanwhile.empty() ? -1 : stage_ == 3 ? 2 : stage_ >= 1 ? 1 : 0;
      for (Stands& x : all) if (crowd) step(x, x.at), people.move(x.one, stood(placed(x.at), turn)), people.pose(x.one, x.pose());
      else if (!count) people.pose(x.one, x.pose());
      bool shown_ = false, busyNow = false;
      if (mirror && stage_ == 4 && left < frames) {
        busyNow = next > 0;
        if (at_ == 1 && next > 0 && !sending && next + 1 >= changes.size()) at_ = 9, changer.join(), stage_ = 3;
        else if (at_ == 1 && !sending && (!next ? usual.size() >= 60 : ms(askedAt) >= pace)) next++, askedAt = Clock::now(), at_ = 2;
        else if (at_ == 3 && !sending) { const auto t = Clock::now(); people.change(kinds[0], std::move(other)), sending = true; tookOf[changes[next].what].over.push_back(ms(t)); }
        else if (sending && !people.changing(kinds[0])) {
          const auto t = Clock::now();
          if (const auto done = all[0].figure.change(otherKept); !done) { std::fprintf(stderr, "%s\n", done.why.c_str()); return 1; }
          people.pose(all[0].one, all[0].pose());
          tookOf[changes[next].what].over.back() += ms(t), shown_ = true;
        }
      }
      const auto c0t = Clock::now();
      stage.begin(cmd, f), people.prepare(cmd);
      const auto c1t = Clock::now();
      vkCmdWriteTimestamp(cmd, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, times, s * 4);
      for (int k = 0; k < stage.maps(); k++) if (stage.due(k)) stage.shadeBegin(cmd, k), people.shade(cmd, k), stage.shadeEnd(cmd, k);
      vkCmdWriteTimestamp(cmd, VK_PIPELINE_STAGE_BOTTOM_OF_PIPE_BIT, times, s * 4 + 1);
      VkClearValue clear[3]{};
      VkRenderPassBeginInfo rb{VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO};
      rb.renderPass = pass, rb.framebuffer = frame, rb.renderArea = {{0, 0}, {W, H}}, rb.clearValueCount = 3, rb.pClearValues = clear;
      if (finished) finish->begin(cmd);
      else gpu.vk.CmdBeginRenderPass(cmd, &rb, VK_SUBPASS_CONTENTS_INLINE);
      const VkViewport vp{0, 0, (float)W, (float)H, 0, 1};
      const VkRect2D sc{{0, 0}, {W, H}};
      gpu.vk.CmdSetViewport(cmd, 0, 1, &vp), gpu.vk.CmdSetScissor(cmd, 0, 1, &sc);
      people.draw(cmd);
      const VkDescriptorSet set = stage.set();
      gpu.vk.CmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, own, 0, 1, &set, 0, nullptr);
      const V3 grass = css(0x7c8c50);
      const float g[8] = {grass.x, grass.y, grass.z, 0, land.steep, land.rise, land.deep, across * 0.55f + 0.25f}, sk[12] = {top.x, top.y, top.z, 0, low.x, low.y, low.z, 0, under.x, under.y, under.z, 0};
      gpu.vk.CmdPushConstants(cmd, own, VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT, 0, 32, g), gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, groundPipe), gpu.vk.CmdDraw(cmd, 4, land.deep > 0 ? 512 : 1, 0, 0);
      gpu.vk.CmdPushConstants(cmd, own, VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT, 0, 48, sk), gpu.vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, skyPipe), gpu.vk.CmdDraw(cmd, 3, 1, 0, 0);
      people.glass(cmd);
      if (finished) {
        finish->end(cmd);
        rb.renderPass = shown, rb.framebuffer = shownInto, rb.clearValueCount = 0;
        gpu.vk.CmdBeginRenderPass(cmd, &rb, VK_SUBPASS_CONTENTS_INLINE), gpu.vk.CmdSetViewport(cmd, 0, 1, &vp), gpu.vk.CmdSetScissor(cmd, 0, 1, &sc);
        finish->draw(cmd);
      }
      gpu.vk.CmdEndRenderPass(cmd);
      vkCmdWriteTimestamp(cmd, VK_PIPELINE_STAGE_BOTTOM_OF_PIPE_BIT, times, s * 4 + 2);
      if (left == 1) {
        const VkBufferImageCopy c{0, 0, 0, {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1}, {}, {W, H, 1}};
        gpu.barrier(cmd, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_ACCESS_TRANSFER_WRITE_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_ACCESS_TRANSFER_WRITE_BIT);
        vkCmdCopyImageToBuffer(cmd, picture.image, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, back.buffer, 1, &c);
        gpu.barrier(cmd, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_ACCESS_TRANSFER_WRITE_BIT, VK_PIPELINE_STAGE_HOST_BIT, VK_ACCESS_HOST_READ_BIT);
      }
      vkEndCommandBuffer(cmd);
      if (part == 2 && since < 3) since++, added[1] = std::max(added[1], ms(c0t, c1t)), added[2] = std::max(added[2], ms(c1t));
      if (part >= 0 && left < frames) whole[part].push_back(ms(p0)), busy[part].push_back(card.empty() ? 0 : card.back());
      if (left < frames) cpu[0].push_back(ms(p0, c0t)), cpu[1].push_back(ms(c0t, c1t)), cpu[2].push_back(ms(c1t));
      VkSubmitInfo su{VK_STRUCTURE_TYPE_SUBMIT_INFO};
      su.commandBufferCount = 1, su.pCommandBuffers = &cmd;
      check(vkQueueSubmit(queue, 1, &su, fences[s]), "a frame");
      d = people.drawing();
      if (mirror && left < frames && stage_ == 4) {
        (busyNow ? during : usual).push_back(ms(lastFrame)), gaps += d.seen != all.size();
        if (shown_) { Took& t = tookOf[changes[next].what]; t.seen.push_back(ms(askedAt)), t.made.push_back(madeIn), t.read.push_back(readIn), sending = false, at_ = 1; }
      }
      lastFrame = Clock::now();
      if (!d.coming && !d.laying) { if (left == frames) ready = ms(t1); if (left == frames || stage_ == 3) left--; }
      else if (ms(t1) > 60000) { std::fprintf(stderr, "it never got ready\n"); return 1; }
    }
    check(vkDeviceWaitIdle(host.device), "waiting");
    const auto mid = [](std::vector<double> v) { if (v.empty()) return 0.0; std::sort(v.begin(), v.end()); return v[v.size() / 2]; };
    std::printf("%s, %s, %ux%u: all there after %.0f ms and %d frames\n", gpu.card.deviceName, quality.c_str(), W, H, ready, count - frames);
    std::printf("card %.3f ms (shadows %.3f), processor %.3f ms to pose, %.3f to look round and %.3f to record\n", mid(card), mid(shades), mid(cpu[0]), mid(cpu[1]), mid(cpu[2]));
    std::printf("%u figures, %u seen (%u at level 0, %u at 1, %u at 2, %u at 3); %u draws of %u triangles, for shadows %u of %u; meshes %.1f MB, pictures %.1f MB, all of it %.1f MB in %.1f\n", d.figures, d.seen, d.at[0], d.at[1], d.at[2], d.at[3], d.draws, d.triangles, d.shadeDraws, d.shadeTriangles, d.meshes / 1048576.0, d.pictures / 1048576.0, gpu.inUse() / 1048576.0, gpu.taken() / 1048576.0);
    if (!meanwhile.empty()) {
      const char* when[] = {"before it", "while it was made", "as it came and after"};
      std::printf("%s, made in %.0f ms on a thread of its own; the processor's part of a frame, the usual one and the longest:", meanwhile.c_str(), took);
      for (int i = 0; i < 3; i++) std::printf("%s %s %.2f and %.2f ms (card %.2f and %.2f, %zu frames)", i ? ";" : "", when[i], mid(whole[i]), whole[i].empty() ? 0 : *std::max_element(whole[i].begin(), whole[i].end()), mid(busy[i]), busy[i].empty() ? 0 : *std::max_element(busy[i].begin(), busy[i].end()), whole[i].size());
      std::printf("\nas it came: %.2f ms to put it there, %.2f to look round and send it, %.2f to record\n", added[0], added[1], added[2]);
    }
    if (mirror) {
      const auto most = [](const std::vector<double>& v) { return v.empty() ? 0 : *std::max_element(v.begin(), v.end()); };
      const char* const what[] = {"skin", "colour of hair", "colour of eyes", "face", "cut of hair"};
      std::printf("one who is changed, each the usual one and the longest, in ms:\n");
      for (int i = 0; i < 5; i++) { const Took& t = tookOf[i]; std::printf("  %-15s %2zu  made %7.1f %7.1f  read %5.1f %5.1f  taken over %5.2f %5.2f  seen after %7.1f %7.1f\n", what[i], t.seen.size(), mid(t.made), most(t.made), mid(t.read), most(t.read), mid(t.over), most(t.over), mid(t.seen), most(t.seen)); }
      std::printf("  from frame to frame %.2f and %.2f before it, %.2f and %.2f meanwhile (%zu frames, %d without anybody)\n", mid(usual), most(usual), mid(during), most(during), during.size(), gaps);
    }
    if (d.apart) std::printf("%u of %u props that nobody has are seen\n", d.apartSeen, d.apart);
    // (each a line round where it is seen, as a game would read it: its two ends through the matrix of its bone)
    if (shapes) for (const Stands& x : all) if (x.animal) {
      const flexoid::Pose now = x.pose();
      const flexoid::AnimalBody body = *x.animal.body();
      const V3 ahead = normal(at - eye), right = normal(cross(ahead, {0, 1, 0})), up = cross(right, ahead);
      const float lens_ = H / 2.0f / std::tan(fov * 3.14159265f / 360);
      const auto seen = [&](V3 p) {
        const V3 d = V3{p.x * std::cos(turn) + p.z * std::sin(turn), p.y, p.z * std::cos(turn) - p.x * std::sin(turn)} + x.at - eye;
        const float deep = dot(d, ahead);
        return V3{W / 2.0f + dot(d, right) / deep * lens_, H / 2.0f - dot(d, up) / deep * lens_, lens_ / deep};
      };
      const auto moved = [&](int b, const std::array<double, 3>& p) {
        const float* m = &now.bones[size_t(b) * 12];
        const auto row = [&](int r) { return float(m[r * 4] * p[0] + m[r * 4 + 1] * p[1] + m[r * 4 + 2] * p[2] + m[r * 4 + 3]); };
        return V3{row(0), row(1), row(2)};
      };
      const auto draw = [&](V3 a, V3 b, float r, std::array<uint8_t, 3> c) {
        const int x0 = std::max(0, (int)(std::min(a.x - r * a.z, b.x - r * b.z) - 2)), x1 = std::min((int)W - 1, (int)(std::max(a.x + r * a.z, b.x + r * b.z) + 2));
        const int y0 = std::max(0, (int)(std::min(a.y - r * a.z, b.y - r * b.z) - 2)), y1 = std::min((int)H - 1, (int)(std::max(a.y + r * a.z, b.y + r * b.z) + 2));
        for (int py = y0; py <= y1; py++) for (int px = x0; px <= x1; px++) {
          float off = 1e9f;
          for (int k = 0; k <= 16; k++) { const float t = k / 16.0f, z = a.z + (b.z - a.z) * t; off = std::min(off, std::hypot(px - a.x - (b.x - a.x) * t, py - a.y - (b.y - a.y) * t) - r * z); }
          if (std::fabs(off) < 1.1f) for (int k = 0; k < 3; k++) ((uint8_t*)back.memory.at)[((size_t)py * W + px) * 4 + k] = c[k];
        }
      };
      for (const flexoid::HitShape& s : body.shapes) {
        const std::array<uint8_t, 3> c = s.name == "head" ? std::array<uint8_t, 3>{230, 40, 40} : s.name == "neck" ? std::array<uint8_t, 3>{240, 140, 20} : s.name == "body" ? std::array<uint8_t, 3>{30, 90, 230} : s.name == "legs" ? std::array<uint8_t, 3>{20, 150, 60} : std::array<uint8_t, 3>{150, 40, 190};
        draw(seen(moved(s.index, s.from)), seen(moved(s.index, s.to)), (float)s.radius, c);
      }
      const float dot_ = (float)body.height * 0.02f;
      for (const flexoid::Placed& p : now.places) if (p.id == "aim") { const V3 q = seen({p.at[3], p.at[7], p.at[11]}); draw(q, q, dot_, {0, 0, 0}), draw(q, q, dot_ * 2.5f, {0, 0, 0}); }
      const V3 bar = seen({(float)now.hips[0], (float)(now.hips[1] + body.bar), (float)now.hips[2]});
      const float wide = (float)body.length * 0.2f * bar.z;
      draw({bar.x - wide, bar.y, bar.z}, {bar.x + wide, bar.y, bar.z}, dot_, {200, 0, 0});
    }
    png(out.c_str(), back.memory.at, W, H);
  }
  }
  if (validate) std::printf("%d complaints of the validation layer\n", wrong);
  return wrong ? 3 : 0;
}
