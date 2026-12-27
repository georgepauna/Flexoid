#include "flexoid_view.h"
#include "facet_shaders.h"
#include "flexoid_shaders.h"
#include <future>
#include <map>
#include <tuple>

namespace flexoid {
using flex::Buffer;
using flex::Gpu;
using flex::Image;
using flex::M4;
using flex::V3;

namespace {
constexpr uint32_t NONE = ~0u;
/** A level of flat triangles (`Level::faceted`), which has shaders of its own. */
constexpr int FACETS = 3;
/** Pixels to a metre from which on somebody is drawn at level 0, 1 and 2; and how much further one stays at a level, so that one at the limit does not go to and fro. */
constexpr float FROM[3] = {400, 160, 60}, STAYS = 0.9f;
/** Shapes that are on at once at the most (all 165 expressions need eleven); the shaders have as many, one by one (`EACH_MOVE`, glsl/figures.glsl). */
constexpr size_t MOVES = 12;
/** The most figures of each quality. */
constexpr int PEOPLE[5] = {10, 16, 30, 60, 120};
/** The bones of a figure, and that of a thing. */
constexpr size_t ROWS = 12;

/** As the shaders have them (glsl/figures.glsl). */
struct OneTold { float box[4], laid[4], steps[4]; uint32_t what[4], more[4]; };
struct MoveTold { uint32_t at, turn, tint; float much; };
struct Told3 { float row[3][4]; };
static_assert(sizeof(OneTold) == 80 && sizeof(MoveTold) == 16 && sizeof(Told3) == 48);

/** Three rows of `a` times the three rows (and 0 0 0 1) at `b`. */
Told3 joined(const M4& a, const float* b) {
  Told3 o;
  for (int r = 0; r < 3; r++) for (int c = 0; c < 4; c++) o.row[r][c] = a(r, 0) * b[c] + a(r, 1) * b[4 + c] + a(r, 2) * b[8 + c] + (c == 3 ? a(r, 3) : 0);
  return o;
}
V3 v3(const std::array<double, 3>& a) { return {(float)a[0], (float)a[1], (float)a[2]}; }
/** A point by three rows of four. */
V3 at(const float* m, const V3& p) { return {m[0] * p.x + m[1] * p.y + m[2] * p.z + m[3], m[4] * p.x + m[5] * p.y + m[6] * p.z + m[7], m[8] * p.x + m[9] * p.y + m[10] * p.z + m[11]}; }
/** Whether three rows have a thing the other way round, left for right. */
bool turned(const float* m) { return m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]) < 0; }

/** What one draw needs of a mesh that is on the card. */
struct PieceOn {
  uint32_t first = 0, corners = 0, index = 0, indices = 0;
  bool wide = false;
  float box[4]{}, laid[4]{}, steps[3]{};
  /** Where each of its shapes begins among the offsets, by its number; and the stretch all of them take. */
  std::vector<uint32_t> at, turn, tint;
  uint32_t shapes = 0, shapesMany = 0;
  /** For who is seen without a head (`View::headless`), once there was such a one: the triangles that are left, of the same corners. */
  bool cut = false;
  uint32_t rest = 0, rests = 0;
};
struct ThingOn { std::string id; PieceOn piece; };
struct LevelOn {
  enum { away, asked, there } state = away;
  /** `known`: what a surface is known by beside its colour, as figure.frag counts it (`KNOWN`); or `FACETS`. */
  int level = 0, known = 0;
  uint32_t triangles = 0, numbers = 1;
  std::vector<PieceOn> solid, glass;
  std::vector<ThingOn> things;
  /** Of props: which of `things` each name is (`KindOn::names`), -1 for one this level has not. */
  std::vector<int> named;
  Image atlas, made, glow, relief;
  VkDescriptorPool pool = VK_NULL_HANDLE;
  VkDescriptorSet set = VK_NULL_HANDLE;
  uint64_t bytes = 0, meshBytes = 0, used = 0;
};
struct KindOn {
  /** (Shared with whoever cuts wounds out of its surface meanwhile: what that reads of it never changes.) */
  std::shared_ptr<Person> person = std::make_shared<Person>();
  std::vector<LevelOn> levels;
  float height = 1.75f, reach = 1.5f;
  int paint = 0;
  /** Who it is to be from soon on (`View::change`), and behind them whoever came later still; and whether all that is wanted of them is on the card. */
  std::unique_ptr<KindOn> next;
  bool ready = false;
  /** Of props: how each lies, the names of their meshes, and the box round each. */
  bool props = false;
  std::vector<Placed> lying;
  std::map<std::string, uint32_t> names;
  struct Box { V3 low, high; };
  std::vector<Box> boxes;
};
/** Wounds and bandages (`patched`), for everybody of one kind who has the same: at each level they were seen at, what is drawn of them. */
struct PatchesOn {
  uint32_t kind = 0;
  std::string key;
  std::vector<Patch> all;
  struct At {
    enum { none, asked, cut, there } state = none;
    std::vector<Piece> pieces;
    std::vector<PieceOn> on;
    /** Of each, what is left without the head: kept here until somebody is seen so. */
    std::vector<std::vector<uint32_t>> rest;
    uint64_t bytes = 0;
  };
  std::vector<At> levels;
  /** The same ones on whoever its kind is to be next (`KindOn::next`), and whether these are such. */
  uint32_t after = 0;
  bool early = false;
};
struct OneOn {
  uint32_t kind = 0;
  M4 where;
  float size = 1, open = 1, pixels = 0;
  bool shown = true, posed = false, headless = false;
  int level = 3;
  /** The level it is held at (`View::hold`), or -1. */
  int held = -1;
  uint32_t number = 0;
  Pose pose;
  V3 hips{0, 1, 0};
  // … of this frame
  V3 at;
  float far = 0, reach = 1;
  bool here = false;
  uint32_t bones = NONE, thingBones = NONE, lamps = NONE;
  /** The first number for a surface that none of its own has. */
  uint32_t free = 0;
  /** What its props are drawn from, and what each of `Pose::props` is of that: kind 0 for what is not seen, or is of none. */
  std::vector<uint32_t> packs;
  struct Has { uint32_t kind = 0, name = 0, bones = NONE; bool turned = false; };
  std::vector<Has> has;
  /** How far from `hips` they reach. */
  float wide = 0;
  /** What it wears, if anything; and of this frame, the number of its block and of the first time of its bones, of its things, and of each prop. */
  std::vector<uint8_t> block;
  Wear wear;
  std::vector<float> when;
  uint32_t worn = NONE, times = NONE, thingTimes = NONE;
  std::vector<uint32_t> propTimes;
  /** Its wounds and bandages, and those it had, for until these are there; and of this frame, what is drawn of them, and with which level's picture. */
  uint32_t patches = 0, was = 0;
  const PatchesOn::At* laid = nullptr;
  const LevelOn* laidOf = nullptr;
};
/** How a mesh is drawn: as it is; with what somebody wears, by the smaller shader or the whole one; what has holes, after how near it is, holes and all; one who is seen through, first how near they are and then over all else; a line round it. */
enum class As { plain, few, worn, eaten, depth, through, line, glass, wornGlass };
/** Several instances of one mesh, in one draw. */
struct Call { const LevelOn* level; const PieceOn* piece; uint32_t first, many; int paint; As as = As::plain; uint32_t room = 0; bool headless = false; };
/** Blocks of what is worn are told as uniforms, which a card reads far quicker than a storage buffer: so many bytes of them at once, which every card allows. */
constexpr uint32_t ROOM = 16384;
/** How a figure is drawn; its props are as it is only where that is said. */
As asOf(const OneOn& o) { return o.block.empty() ? As::plain : o.wear.through ? As::through : o.wear.holes ? As::eaten : o.wear.few ? As::few : As::worn; }
bool solidly(As as) { return as == As::few || as == As::worn || as == As::eaten; }
As propsOf(const OneOn& o, bool alone) { return alone || o.wear.props ? asOf(o) : As::plain; }

/** The triangles of a mesh that are left without the head: none has a corner that hangs on it more than on all else, or is of what it has on (`Piece::crown`). */
std::vector<uint32_t> restOf(const Piece& p, const std::vector<double>& head) {
  bool of[256] = {};
  for (const double b : head) if (b >= 0 && b < 256) of[(size_t)b] = true;
  std::vector<uint8_t> gone(p.at.size() / 8);
  for (size_t v = 0; v < gone.size(); v++) {
    const uint16_t* at = &p.at[v * 8];
    int much = 0;
    for (int k = 0; k < 4; k++) if (of[at[4 + k / 2] >> k % 2 * 8 & 255]) much += at[6 + k / 2] >> k % 2 * 8 & 255;
    gone[v] = much > 127;
  }
  for (size_t k = 0; k + 1 < p.crown.size(); k += 2) std::fill_n(gone.begin() + p.crown[k], p.crown[k + 1], (uint8_t)1);
  std::vector<uint32_t> o;
  for (size_t t = 0; t + 2 < p.index.size(); t += 3) if (!gone[p.index[t]] && !gone[p.index[t + 1]] && !gone[p.index[t + 2]]) o.insert(o.end(), &p.index[t], &p.index[t] + 3);
  return o;
}

/** Things by a number that is never given twice. */
template <class T> struct Many {
  std::map<uint32_t, T> all;
  uint32_t next = 1;
  uint32_t add(T t) { all.emplace(next, std::move(t)); return next++; }
  T* find(uint32_t n) { const auto i = all.find(n); return i == all.end() ? nullptr : &i->second; }
};
}  // namespace

struct View::Inside {
  Gpu& gpu;
  flex::Stage& stage;
  flex::Target target;
  ViewOptions options;
  Many<KindOn> kinds;
  Many<OneOn> ones;
  Many<PatchesOn> patches;
  /** Wounds take some milliseconds to be cut, which no frame has to spare: it is done beside, for one after another. */
  struct Cut { std::vector<Piece> pieces; std::vector<std::vector<uint32_t>> rest; };
  struct Cutting { std::future<Cut> done; uint32_t of = 0; size_t level = 0; } cutting;
  /** Whether some may have lost the last who had them. */
  bool healed = false;
  Drawing told;
  uint32_t numbered = 0;

  flex::Store corners, shorts, longs, shapes;
  VkDescriptorSetLayout ownLayout = VK_NULL_HANDLE, picturesLayout = VK_NULL_HANDLE;
  std::vector<Gpu::Bound> picturesBound;
  VkDescriptorPool ownPool = VK_NULL_HANDLE;
  std::vector<VkDescriptorSet> own;
  VkPipelineLayout layout = VK_NULL_HANDLE, shadeLayout = VK_NULL_HANDLE;
  VkPipeline solid[3][3]{}, facetPipe = VK_NULL_HANDLE, glassPipe = VK_NULL_HANDLE, panePipe = VK_NULL_HANDLE, shadePipe = VK_NULL_HANDLE;
  // (of who wears something, where the game does that at all)
  VkDescriptorSetLayout wornLayout = VK_NULL_HANDLE;
  VkDescriptorPool wornPool = VK_NULL_HANDLE;
  std::vector<VkDescriptorSet> wornSets;
  VkPipeline few[3][3]{}, worn[3][3]{}, eaten[3][3]{}, through[3][3]{}, wornGlass = VK_NULL_HANDLE, depthPipe = VK_NULL_HANDLE, linePipe = VK_NULL_HANDLE, cutPipe = VK_NULL_HANDLE;
  VkPipeline facetFew = VK_NULL_HANDLE, facetWorn = VK_NULL_HANDLE, facetEaten = VK_NULL_HANDLE, facetThrough = VK_NULL_HANDLE, paneWorn = VK_NULL_HANDLE;
  VkImageView pictureView = VK_NULL_HANDLE;
  VkSampler pictureSampler = VK_NULL_HANDLE;
  VkSampler strips = VK_NULL_HANDLE, blocks = VK_NULL_HANDLE, plain = VK_NULL_HANDLE;
  /** `net`: the one picture all flat triangles are painted from (`facetPicture`), there from the first of them on. */
  Image nothing, net;
  bool blank = false;

  /** What is written anew in every frame, for each frame that may be on its way: who is drawn, their bones, their faces. */
  struct Fresh { Buffer ones, bones, moves; VkBuffer shapes = VK_NULL_HANDLE; Buffer blocks, times; bool pictured = false; };
  std::vector<Fresh> fresh;
  std::vector<OneTold> oneTold;
  std::vector<Told3> boneTold;
  std::vector<MoveTold> moveTold;
  std::vector<uint8_t> blockTold;
  uint32_t wearers = 0;
  std::vector<std::array<float, 4>> timeTold;
  std::vector<Call> calls, panes, shades[4];

  Inside(Gpu& g, flex::Stage& s, const flex::Target& t, const ViewOptions& o)
      : gpu(g), stage(s), target(t), options(o), corners(g, VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, {16, 16}), shorts(g, VK_BUFFER_USAGE_INDEX_BUFFER_BIT, {2}), longs(g, VK_BUFFER_USAGE_INDEX_BUFFER_BIT, {4}), shapes(g, VK_BUFFER_USAGE_STORAGE_BUFFER_BIT, {8}) {
    const uint32_t slots = std::max(1u, g.host.slots);
    std::vector<Gpu::Bound> bs;
    for (uint32_t i = 0; i < 4; i++) bs.push_back({i, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, VK_SHADER_STAGE_VERTEX_BIT}), picturesBound.push_back({i, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, VK_SHADER_STAGE_FRAGMENT_BIT});
    ownLayout = g.layout(bs), picturesLayout = g.layout(picturesBound);
    own.resize(slots), fresh.resize(slots), ownPool = g.sets(ownLayout, bs, slots, own.data());
    if (o.surface) {
      // (a header of theirs that lists fewer fills the first of the places, each with another's shader)
      if (!o.surface->lineInk.bytes) throw flex::Refused("the shaders with a surface were made for an older view: make them again with shaders.mjs --surface");
      if (o.surfaceBytes % 16 || o.surfaceBytes > ROOM) throw flex::Refused("a block of what is worn has a multiple of 16 bytes, and at most 16384");
      const std::vector<Gpu::Bound> ws{{0, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER_DYNAMIC, VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT}, {1, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, VK_SHADER_STAGE_FRAGMENT_BIT}, {2, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, VK_SHADER_STAGE_VERTEX_BIT}};
      wornLayout = g.layout(ws), wornSets.resize(slots), wornPool = g.sets(wornLayout, ws, slots, wornSets.data());
      layout = g.pipes({s.layout, ownLayout, picturesLayout, wornLayout}), shadeLayout = g.pipes({s.layout, ownLayout, picturesLayout, wornLayout}, 64, VK_SHADER_STAGE_VERTEX_BIT);
    } else layout = g.pipes({s.layout, ownLayout, picturesLayout}), shadeLayout = g.pipes({s.layout, ownLayout}, 64, VK_SHADER_STAGE_VERTEX_BIT);
    flex::ImageWish w;
    w.format = VK_FORMAT_R8G8B8A8_UNORM, nothing = g.image(w);
    makePipes();
  }
  ~Inside() {
    for (auto& [n, p] : patches.all) drop(p);
    for (auto& [n, k] : kinds.all) drop(k);
    dropPipes();
    for (Fresh& f : fresh) for (Buffer* b : {&f.ones, &f.bones, &f.moves, &f.blocks, &f.times}) gpu.dropLater(*b);
    gpu.dropLater(nothing), gpu.dropLater(net);
    gpu.later([g = &gpu, layouts = std::array{layout, shadeLayout}, sets = std::array{ownLayout, picturesLayout, wornLayout}, pools = std::array{ownPool, wornPool}] {
      const VkDevice d = g->host.device;
      for (VkPipelineLayout x : layouts) g->vk.DestroyPipelineLayout(d, x, nullptr);
      for (VkDescriptorPool x : pools) if (x) g->vk.DestroyDescriptorPool(d, x, nullptr);
      for (VkDescriptorSetLayout x : sets) if (x) g->vk.DestroyDescriptorSetLayout(d, x, nullptr);
    });
  }

  // ---- pipelines
  void dropPipes() {
    std::vector<VkPipeline> old;
    for (auto* all : {&solid, &few, &worn, &eaten, &through}) for (auto& a : *all) for (VkPipeline& p : a) old.push_back(p), p = VK_NULL_HANDLE;
    for (VkPipeline* p : {&glassPipe, &shadePipe, &wornGlass, &depthPipe, &linePipe, &cutPipe, &facetPipe, &panePipe, &facetFew, &facetWorn, &facetEaten, &facetThrough, &paneWorn}) old.push_back(*p), *p = VK_NULL_HANDLE;
    for (Fresh& f : fresh) f.pictured = false;
    gpu.later([g = &gpu, old, samplers = std::array{strips, blocks, plain}] {
      for (VkPipeline p : old) if (p) g->vk.DestroyPipeline(g->host.device, p, nullptr);
      for (VkSampler s : samplers) if (s) g->vk.DestroySampler(g->host.device, s, nullptr);
    });
    strips = blocks = plain = VK_NULL_HANDLE;
  }
  /** Every pipeline there will ever be, so that none is made while a game is played. */
  void makePipes() {
    dropPipes();
    const flex::Quality& q = stage.quality();
    struct Says { VkBool32 shadows, straight; int32_t taps, known, paint; VkBool32 sheen; int32_t samples; } says[3][3];
    const VkSpecializationMapEntry in[7] = {{0, 0, 4}, {1, 4, 4}, {2, 8, 4}, {10, 12, 4}, {11, 16, 4}, {12, 20, 4}, {13, 24, 4}};
    VkSpecializationInfo info[3][3];
    for (int k = 0; k < 3; k++) for (int p = 0; p < 3; p++) says[k][p] = {stage.maps() > 0, target.straight, q.taps, k, p, q.texture > 128, (int32_t)target.samples}, info[k][p] = {7, in, sizeof(Says), &says[k][p]};
    VkShaderModule corner = gpu.shader(SPV(figure_vert)), shadow = gpu.shader(SPV(shade_vert)), body = target.ink ? gpu.shader(SPV(figure_ink_frag)) : gpu.shader(SPV(figure_frag)), pane = target.ink ? gpu.shader(SPV(glass_ink_frag)) : gpu.shader(SPV(glass_frag));
    const VkShaderModule facets = gpu.shader(SPV(facet_vert)), flat = target.ink ? gpu.shader(SPV(facet_ink_frag)) : gpu.shader(SPV(facet_frag)), clear = target.ink ? gpu.shader(SPV(pane_ink_frag)) : gpu.shader(SPV(pane_frag));
    flex::Pipe p;
    p.layout = layout, p.pass = target.pass, p.subpass = target.subpass, p.samples = target.samples, p.vertex = corner, p.cull = VK_CULL_MODE_NONE;
    p.runs = {{0, 16, VK_VERTEX_INPUT_RATE_VERTEX}, {1, 16, VK_VERTEX_INPUT_RATE_VERTEX}};
    p.inputs = {{0, 0, VK_FORMAT_R16G16B16A16_UINT, 0}, {1, 0, VK_FORMAT_R8G8B8A8_UINT, 8}, {2, 0, VK_FORMAT_R8G8B8A8_UNORM, 12}, {3, 1, VK_FORMAT_R16G16B16A16_UNORM, 0}, {4, 1, VK_FORMAT_R16G16B16A16_UNORM, 8}};
    const size_t pictures = target.ink ? 2 : 1;
    const flex::Pipe start = p;
    p.fragment = body, p.blends.assign(pictures, flex::Pipe::solid());
    for (int k = 0; k < 3; k++) for (int c = 0; c < 3; c++) p.fragmentSays = &info[k][c], solid[k][c] = p.make(gpu);
    p.fragment = pane, p.fragmentSays = &info[0][0], p.writes = false, p.blends = flex::Pipe::through(gpu, target.ink), glassPipe = p.make(gpu);
    p.vertex = facets, p.fragment = clear, panePipe = p.make(gpu);
    p.fragment = flat, p.writes = true, p.blends.assign(pictures, flex::Pipe::solid()), facetPipe = p.make(gpu);
    p.layout = shadeLayout, p.pass = stage.shadePass, p.subpass = 0, p.samples = VK_SAMPLE_COUNT_1_BIT, p.vertex = shadow, p.fragment = VK_NULL_HANDLE, p.fragmentSays = nullptr, p.writes = true, p.blends.clear(), p.biased = p.clamps = true;
    p.runs.resize(1), p.inputs.resize(3), shadePipe = p.make(gpu);
    std::vector<VkShaderModule> modules{corner, shadow, body, pane, facets, flat, clear};
    if (const SurfaceShaders* s = options.surface) {
      const auto module = [&](const Code& c) { return modules.emplace_back(gpu.shader(c.words, c.bytes)); };
      const VkShaderModule cut = module(s->cut);
      p.vertex = module(s->shade), p.fragment = cut, cutPipe = p.make(gpu);
      const VkShaderModule corner_ = module(s->figure);
      p = start, p.vertex = corner_;
      const VkShaderModule small = module(target.ink ? s->fewInk : s->few), whole = module(target.ink ? s->solidInk : s->solid);
      const auto blended = flex::Pipe::through(gpu, target.ink);
      for (int k = 0; k < 3; k++) for (int c = 0; c < 3; c++) {
        p.fragmentSays = &info[k][c], p.blends.assign(pictures, flex::Pipe::solid()), p.writes = true;
        p.fragment = small, few[k][c] = p.make(gpu), p.fragment = whole, worn[k][c] = p.make(gpu);
        // (over what the holes were left out of already: a shader that throws points away itself has every hidden one painted too)
        p.nearer = VK_COMPARE_OP_EQUAL, p.writes = false, eaten[k][c] = p.make(gpu), p.blends = blended, through[k][c] = p.make(gpu), p.nearer = start.nearer;
      }
      p.fragmentSays = &info[0][0], p.fragment = module(target.ink ? s->glassInk : s->glass), wornGlass = p.make(gpu);
      // (and all of that of flat triangles. How near they are, their holes, their shadow and their line are as anybody's)
      const VkShaderModule face = module(s->facet);
      p.vertex = face, p.fragment = module(target.ink ? s->paneInk : s->pane), paneWorn = p.make(gpu);
      p.blends.assign(pictures, flex::Pipe::solid()), p.writes = true, p.fragment = module(target.ink ? s->facetFewInk : s->facetFew), facetFew = p.make(gpu);
      p.fragment = module(target.ink ? s->facetSolidInk : s->facetSolid), facetWorn = p.make(gpu);
      p.nearer = VK_COMPARE_OP_EQUAL, p.writes = false, facetEaten = p.make(gpu), p.blends = blended, facetThrough = p.make(gpu), p.nearer = start.nearer;
      p.vertex = corner_;
      p.fragment = cut, p.writes = true, p.blends.assign(pictures, flex::Pipe::solid(0)), depthPipe = p.make(gpu);
      p.vertex = module(s->hull), p.fragment = module(target.ink ? s->lineInk : s->line), p.blends.assign(pictures, flex::Pipe::solid()), linePipe = p.make(gpu);
    }
    for (VkShaderModule m : modules) gpu.vk.DestroyShaderModule(gpu.host.device, m, nullptr);
    // (an atlas of strips goes round from left to right and ends above and below)
    VkSamplerCreateInfo i{VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO};
    i.magFilter = i.minFilter = VK_FILTER_LINEAR, i.mipmapMode = VK_SAMPLER_MIPMAP_MODE_LINEAR, i.addressModeU = VK_SAMPLER_ADDRESS_MODE_REPEAT, i.addressModeV = i.addressModeW = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE, i.maxLod = VK_LOD_CLAMP_NONE;
    if (q.aniso > 1 && gpu.host.features.samplerAnisotropy) i.anisotropyEnable = VK_TRUE, i.maxAnisotropy = std::min((float)q.aniso, gpu.card.limits.maxSamplerAnisotropy);
    flex::check(gpu.vk.CreateSampler(gpu.host.device, &i, nullptr, &strips), "a sampler");
    blocks = gpu.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE, (float)q.aniso), plain = gpu.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE);
    for (auto& [n, k] : kinds.all) for (size_t l = 0; l < k.levels.size(); l++) if (k.levels[l].state == LevelOn::there) bind(k.levels[l], k.person->levels[l]);
  }
  /** The set of a level's pictures: a new one, for a frame on its way may still read the old. */
  void bind(LevelOn& l, const Level& from) {
    if (l.pool) gpu.later([g = &gpu, p = l.pool] { g->vk.DestroyDescriptorPool(g->host.device, p, nullptr); });
    l.pool = gpu.sets(picturesLayout, picturesBound, 1, &l.set);
    const VkSampler at = from.blocks ? blocks : strips;
    // (what is of flat triangles has the paint where others have their atlas)
    if (l.known == FACETS) gpu.bind(l.set, 0, plain, net.view);
    else gpu.bind(l.set, 0, at, l.atlas.view);
    gpu.bind(l.set, 1, l.known == 2 ? at : plain, l.made ? l.made.view : nothing.view), gpu.bind(l.set, 2, plain, l.glow ? l.glow.view : nothing.view), gpu.bind(l.set, 3, at, l.relief ? l.relief.view : nothing.view);
  }

  // ---- people
  /** Has the paint of flat triangles drawn as the first of them comes, if the game has not asked for it before: not in the frame that sends them. */
  static void paint(const std::vector<Level>& levels) { for (const Level& l : levels) if (l.faceted) return void(facetPicture()); }
  Kind add(Person p) { return kinds.add(kindOf(std::move(p))); }
  static KindOn kindOf(Person p) {
    paint(p.levels);
    KindOn k;
    k.height = (float)p.height, k.reach = (float)p.reach, k.paint = p.surface == "painted" ? 1 : p.surface == "flat" ? 2 : 0;
    std::sort(p.levels.begin(), p.levels.end(), [](const Level& a, const Level& b) { return a.level < b.level; });
    for (const Level& l : p.levels) {
      LevelOn on;
      on.level = (int)l.level, k.levels.push_back(std::move(on));
      // (what is worn at the hip may stand out further than any limb)
      for (const Thing& t : l.things) k.reach = std::max(k.reach, (float)p.reach + 0.5f * flex::length(v3(t.piece.max) - v3(t.piece.min)));
    }
    k.person = std::make_shared<Person>(std::move(p));
    return k;
  }
  /** Whoever is on the way already is still seen before this one (else nobody would be, where they come quicker than they are sent); of those who wait behind that one, only the last. */
  bool change(Kind n, Person p) {
    KindOn* k = kinds.find(n);
    if (!k || k->props || p.levels.empty()) return false;
    auto next = std::make_unique<KindOn>(kindOf(std::move(p)));
    if (k->next) k->next->next = std::move(next);
    else k->next = std::move(next), follow(n, *k);
    return true;
  }
  /** The wounds of a kind, for who it is to be next as well. */
  void follow(Kind n, KindOn& k) {
    k.ready = false;
    std::vector<uint32_t> mine;
    for (const auto& [i, p] : patches.all) if (p.kind == n && !p.early) mine.push_back(i);
    for (const uint32_t i : mine) follow(k, i);
  }
  void follow(KindOn& k, uint32_t which) {
    if (!k.next || k.next->person->joints.empty()) return;
    const PatchesOn& of = *patches.find(which);
    PatchesOn p;
    p.kind = of.kind, p.key = of.key, p.all = of.all, p.early = true, p.levels.resize(k.next->levels.size());
    const uint32_t after = patches.add(std::move(p));
    patches.find(which)->after = after, k.ready = false;
  }
  /** Those of whom all is there that is wanted are who their kinds are from now on. (At the start of a frame, before anybody is laid out: what the last one drew from goes when the card is done with it.) */
  void turn() {
    for (auto& [n, k] : kinds.all) {
      if (!k.next || !k.ready) continue;
      for (auto& [i, o] : ones.all) if (o.kind == n) { const PatchesOn* p = patches.find(o.patches); o.patches = p ? p->after : 0, o.was = 0; }
      for (auto i = patches.all.begin(); i != patches.all.end();) {
        if (i->second.kind == n && !i->second.early) { drop(i->second), i = patches.all.erase(i); continue; }
        if (i->second.kind == n) i->second.early = false;
        ++i;
      }
      std::unique_ptr<KindOn> next = std::move(k.next);
      drop(k), k = std::move(*next), healed = true, stage.touch();
      if (k.next) follow(n, k);
    }
  }
  /** Whether what is seen of a kind could be drawn from who it is to be next. */
  bool readyOf(Kind n, KindOn& k, const std::vector<OneOn*>& seen) {
    if (std::none_of(ones.all.begin(), ones.all.end(), [&](const auto& o) { return o.second.kind == n; })) return true;
    if (std::none_of(k.levels.begin(), k.levels.end(), [](const LevelOn& l) { return l.state == LevelOn::there; })) return true;
    if (k.next->levels.back().state != LevelOn::there) return false;
    return std::all_of(seen.begin(), seen.end(), [&](const OneOn* o) {
      if (o->kind != n) return true;
      const size_t l = fit(*k.next, *o);
      const PatchesOn *p = patches.find(o->patches), *after = p ? patches.find(p->after) : nullptr;
      return k.next->levels[l].state == LevelOn::there && (!after || after->levels[l].state == PatchesOn::At::there);
    });
  }
  Kind add(Props p) {
    paint(p.levels);
    KindOn k;
    k.props = true, k.height = k.reach = 0, k.lying = std::move(p.lying);
    std::sort(p.levels.begin(), p.levels.end(), [](const Level& a, const Level& b) { return a.level < b.level; });
    for (const Level& l : p.levels) {
      LevelOn on;
      on.level = (int)l.level, k.levels.push_back(std::move(on));
      for (const Thing& t : l.things) {
        const auto [i, first] = k.names.emplace(t.id, (uint32_t)k.boxes.size());
        if (first) k.boxes.push_back({v3(t.piece.min), v3(t.piece.max)});
      }
    }
    k.person->levels = std::move(p.levels);
    return kinds.add(std::move(k));
  }
  /** Finds what each of a figure's props is drawn from, and how far they reach: of a rope, wherever its bones have it. */
  void sort(OneOn& o) {
    o.has.assign(o.pose.props.size(), {});
    const bool alone = kinds.find(o.kind)->props;
    V3 low{1e9f, 1e9f, 1e9f}, high{-1e9f, -1e9f, -1e9f};
    o.wide = 0;
    const auto take = [&](const V3& p, float round) {
      if (alone) low = {std::min(low.x, p.x - round), std::min(low.y, p.y - round), std::min(low.z, p.z - round)}, high = {std::max(high.x, p.x + round), std::max(high.y, p.y + round), std::max(high.z, p.z + round)};
      else o.wide = std::max(o.wide, flex::length(p - o.hips) + round);
    };
    for (size_t i = 0; i < o.has.size(); i++) {
      const Placed& t = o.pose.props[i];
      if (!t.shown || t.at.size() < ROWS) continue;
      for (size_t n = o.packs.size(); n-- > 0;) {
        const KindOn* k = kinds.find(o.packs[n]);
        const auto f = k->names.find(t.id);
        if (f == k->names.end()) continue;
        o.has[i] = {o.packs[n], f->second, NONE, turned(t.at.data())};
        const KindOn::Box& b = k->boxes[f->second];
        const size_t bones = t.at.size() / ROWS;
        if (bones == 1) for (int c = 0; c < 8; c++) take(at(t.at.data(), {c & 1 ? b.high.x : b.low.x, c & 2 ? b.high.y : b.low.y, c & 4 ? b.high.z : b.low.z}), 0);
        else {
          const float round = std::max({-b.low.x, b.high.x, -b.low.y, b.high.y});
          for (size_t j = 0; j < bones; j++) take(at(&t.at[j * ROWS], {0, 0, b.high.z * std::min(1.0f, (float)j / (float)(bones - 2))}), round);
        }
        break;
      }
    }
    if (alone && high.x >= low.x) o.hips = (low + high) * 0.5f, o.wide = flex::length(high - low) * 0.5f;
  }
  void give(PieceOn& p) {
    corners.give(p.first, p.corners), (p.wide ? longs : shorts).give(p.index, p.indices), shapes.give(p.shapes, p.shapesMany);
    (p.wide ? longs : shorts).give(p.rest, p.rests);
  }
  void drop(PatchesOn& p) {
    for (PatchesOn::At& l : p.levels) for (PieceOn& x : l.on) give(x);
  }
  void drop(LevelOn& l) {
    if (l.state == LevelOn::there) {
      for (PieceOn& p : l.solid) give(p);
      for (PieceOn& p : l.glass) give(p);
      for (ThingOn& t : l.things) give(t.piece);
      gpu.dropLater(l.atlas), gpu.dropLater(l.made), gpu.dropLater(l.glow), gpu.dropLater(l.relief);
      if (l.pool) gpu.later([g = &gpu, p = l.pool] { g->vk.DestroyDescriptorPool(g->host.device, p, nullptr); });
    }
    const int level = l.level;
    l = LevelOn{}, l.level = level;
  }
  void drop(KindOn& k) {
    for (LevelOn& l : k.levels) drop(l);
    if (k.next) drop(*k.next);
  }
  void forget(Kind n) {
    KindOn* k = kinds.find(n);
    if (!k) return;
    for (auto i = patches.all.begin(); i != patches.all.end();) if (i->second.kind == n) drop(i->second), i = patches.all.erase(i); else ++i;
    drop(*k);
    for (auto& [i, o] : ones.all) if (o.kind != n && std::erase(o.packs, n)) sort(o);
    for (auto i = ones.all.begin(); i != ones.all.end();) i = i->second.kind == n ? ones.all.erase(i) : std::next(i);
    kinds.all.erase(n), stage.touch();
  }

  // ---- onto the card
  uint32_t send(VkCommandBuffer cmd, const std::vector<uint32_t>& index, bool wide) {
    const uint32_t n = (uint32_t)index.size(), at = (wide ? longs : shorts).take(cmd, n);
    if (wide) return longs.put(cmd, at, index.data(), n), at;
    const std::vector<uint16_t> s(index.begin(), index.end());
    return shorts.put(cmd, at, s.data(), n), at;
  }
  /** What is left of a mesh without the head. */
  void rest(VkCommandBuffer cmd, PieceOn& o, const std::vector<uint32_t>& left) {
    o.cut = true, o.rests = (uint32_t)left.size();
    if (o.rests) o.rest = send(cmd, left, o.wide);
  }
  /** Has what is drawn of who is seen without a head be there, once for each level they are seen at. Whether anything was sent. */
  bool behead(VkCommandBuffer cmd, const std::vector<OneOn*>& seen) {
    bool sent = false;
    for (OneOn* o : seen) {
      if (!o->headless) continue;
      KindOn& k = *kinds.find(o->kind);
      if (const LevelOn* there = thereOf(k, fit(k, *o))) {
        LevelOn& l = k.levels[size_t(there - k.levels.data())];
        size_t solid = 0, glass = 0;
        for (const Piece& p : k.person->levels[size_t(there - k.levels.data())].pieces) {
          if (p.index.empty()) continue;
          PieceOn& x = p.kind == "glass" ? l.glass[glass++] : l.solid[solid++];
          if (!x.cut) rest(cmd, x, restOf(p, k.person->head)), l.meshBytes += x.rests * (x.wide ? 4 : 2), sent = true;
        }
      }
      if (o->laid) for (PatchesOn* p : {patches.find(o->patches), patches.find(o->was)}) if (p) for (PatchesOn::At& l : p->levels) if (&l == o->laid) {
        for (size_t i = 0; i < l.on.size(); i++) if (!l.on[i].cut) rest(cmd, l.on[i], l.rest[i]), l.bytes += l.on[i].rests * (l.on[i].wide ? 4 : 2), sent = true;
      }
    }
    return sent;
  }
  PieceOn send(VkCommandBuffer cmd, const Piece& p) {
    PieceOn o;
    o.corners = (uint32_t)p.vertices, o.indices = (uint32_t)p.index.size(), o.wide = o.corners > 65536;
    o.first = corners.take(cmd, o.corners), corners.put(cmd, o.first, p.at.data(), o.corners, 0), corners.put(cmd, o.first, p.look.data(), o.corners, 1);
    o.index = send(cmd, p.index, o.wide);
    for (int i = 0; i < 3; i++) o.box[i] = (float)p.min[i];
    o.box[3] = (float)p.step;
    for (int i = 0; i < 2; i++) o.laid[i] = (float)p.atlasMin[i], o.laid[2 + i] = (float)p.atlasStep[i];
    if (p.shapes) {
      const Shapes& s = *p.shapes;
      o.steps[0] = (float)s.step, o.steps[1] = (float)s.turnStep, o.steps[2] = (float)s.tintStep;
      o.shapesMany = (uint32_t)((s.at.size() + s.turn.size() + s.tint.size()) / 4);
      if (o.shapesMany) o.shapes = shapes.take(cmd, o.shapesMany);
      uint32_t next = o.shapes;
      const auto lay = [&](const std::vector<double>& of, const std::vector<int16_t>& from, std::vector<uint32_t>& to) {
        shapes.put(cmd, next, from.data(), (uint32_t)(from.size() / 4));
        for (double k : of) { if (to.size() <= (size_t)k) to.resize((size_t)k + 1, NONE); to[(size_t)k] = next, next += o.corners; }
      };
      lay(s.of, s.at, o.at), lay(s.turns, s.turn, o.turn), lay(s.tints, s.tint, o.tint);
    }
    return o;
  }
  /** A picture with every smaller size of it, which the card makes itself; `from` lies in a buffer. */
  Image picture(VkCommandBuffer cmd, VkBuffer from, VkDeviceSize offset, uint32_t side, bool srgb, bool sizes, uint32_t high = 0) {
    if (!high) high = side;
    flex::ImageWish w;
    w.format = srgb ? VK_FORMAT_R8G8B8A8_SRGB : VK_FORMAT_R8G8B8A8_UNORM, w.width = side, w.height = high;
    if (sizes) while (side >> w.levels) w.levels++;
    w.usage = VK_IMAGE_USAGE_SAMPLED_BIT | VK_IMAGE_USAGE_TRANSFER_DST_BIT | (sizes ? VK_IMAGE_USAGE_TRANSFER_SRC_BIT : 0);
    Image o = gpu.image(w);
    const VkPipelineStageFlags copies = VK_PIPELINE_STAGE_TRANSFER_BIT;
    gpu.turn(cmd, o.image, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, 0, copies, VK_ACCESS_TRANSFER_WRITE_BIT);
    const VkBufferImageCopy c{offset, 0, 0, {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1}, {}, {side, high, 1}};
    gpu.vk.CmdCopyBufferToImage(cmd, from, o.image, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1, &c);
    for (uint32_t l = 1; l < w.levels; l++) {
      gpu.turn(cmd, o.image, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, copies, VK_ACCESS_TRANSFER_WRITE_BIT, copies, VK_ACCESS_TRANSFER_READ_BIT, VK_IMAGE_ASPECT_COLOR_BIT, l - 1, 1);
      VkImageBlit b{};
      const auto at = [&](uint32_t n) { return VkOffset3D{(int32_t)std::max(1u, side >> n), (int32_t)std::max(1u, high >> n), 1}; };
      b.srcSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, l - 1, 0, 1}, b.dstSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, l, 0, 1}, b.srcOffsets[1] = at(l - 1), b.dstOffsets[1] = at(l);
      gpu.vk.CmdBlitImage(cmd, o.image, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, o.image, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1, &b, VK_FILTER_LINEAR);
    }
    const VkPipelineStageFlags reads = VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT;
    if (w.levels > 1) gpu.turn(cmd, o.image, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL, copies, VK_ACCESS_TRANSFER_READ_BIT, reads, VK_ACCESS_SHADER_READ_BIT, VK_IMAGE_ASPECT_COLOR_BIT, 0, w.levels - 1);
    gpu.turn(cmd, o.image, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL, copies, VK_ACCESS_TRANSFER_WRITE_BIT, reads, VK_ACCESS_SHADER_READ_BIT, VK_IMAGE_ASPECT_COLOR_BIT, w.levels - 1, 1);
    return o;
  }
  static uint64_t weight(const Piece& p) { return p.at.size() * 2 + p.look.size() * 2 + p.index.size() * 2 + (p.shapes ? (p.shapes->at.size() + p.shapes->turn.size() + p.shapes->tint.size()) * 2 : 0); }
  static uint64_t weight(const Level& l) {
    uint64_t n = l.atlas.size() + l.made.size() + l.glow.size() + l.relief.size() + l.stuff.size();
    for (const Piece& p : l.pieces) n += weight(p);
    for (const Thing& t : l.things) n += weight(t.piece);
    return n;
  }
  void send(VkCommandBuffer cmd, KindOn& k, size_t n) {
    LevelOn& o = k.levels[n];
    const Level& l = k.person->levels[n];
    for (const Piece& p : l.pieces) {
      if (p.index.empty()) continue;
      (p.kind == "glass" ? o.glass : o.solid).push_back(send(cmd, p));
      if (p.kind != "glass") for (size_t i = 7; i < p.look.size(); i += 8) if (p.look[i] < 128) o.numbers = std::max(o.numbers, p.look[i] + 1u);
    }
    o.named.assign(k.names.size(), -1);
    for (const Thing& t : l.things) {
      if (t.piece.index.empty()) continue;
      if (k.props) o.named[k.names.at(t.id)] = (int)o.things.size();
      o.things.push_back({t.id, send(cmd, t.piece)});
    }
    o.triangles = (uint32_t)l.triangles, o.known = l.faceted ? FACETS : !l.relief.empty() && !l.stuff.empty() ? 2 : !l.made.empty() ? 1 : 0;
    // (the pictures go by a buffer of their own: the largest are sixteen megabytes, and what the frames share would stay as large)
    const uint32_t side = (uint32_t)l.side, small = (uint32_t)l.small;
    const std::vector<uint8_t>*from[4] = {&l.atlas, o.known == 2 ? &l.stuff : &l.made, &l.glow, &l.relief};
    VkDeviceSize at[4], all = 0;
    for (int i = 0; i < 4; i++) at[i] = all, all += (from[i]->size() + 15) / 16 * 16;
    Buffer s = gpu.buffer(all, VK_BUFFER_USAGE_TRANSFER_SRC_BIT, flex::Where::sent);
    for (int i = 0; i < 4; i++) if (!from[i]->empty()) std::memcpy(s.memory.at + at[i], from[i]->data(), from[i]->size());
    o.atlas = picture(cmd, s.buffer, at[0], side, true, true);
    if (o.known == 1 || o.known == 2) o.made = picture(cmd, s.buffer, at[1], o.known == 2 ? side : small, false, o.known == 2);
    if (!l.glow.empty()) o.glow = picture(cmd, s.buffer, at[2], small, true, false);
    if (o.known == 2) o.relief = picture(cmd, s.buffer, at[3], side, false, true);
    gpu.dropLater(s);
    for (const Image* i : {&o.atlas, &o.made, &o.glow, &o.relief}) o.bytes += i->memory.size;
    o.meshBytes = weight(l) - l.atlas.size() - l.made.size() - l.glow.size() - l.relief.size() - l.stuff.size();
    if (l.faceted && !net) {
      const std::vector<uint8_t> all = *facetPicture();
      Buffer s = gpu.buffer(all.size(), VK_BUFFER_USAGE_TRANSFER_SRC_BIT, flex::Where::sent);
      std::memcpy(s.memory.at, all.data(), all.size());
      net = picture(cmd, s.buffer, 0, 512, false, true, 256), gpu.dropLater(s);
    }
    o.state = LevelOn::there, bind(o, l);
    if (n + 1 == k.levels.size()) {
      // (the coarsest stays on the card for good, and need not lie here as well: but for the meshes, which wounds are cut out of)
      Level& x = k.person->levels[n];
      for (std::vector<uint8_t>* all : {&x.atlas, &x.made, &x.glow, &x.relief, &x.stuff}) std::vector<uint8_t>().swap(*all);
      if (k.person->joints.empty()) std::vector<Piece>().swap(x.pieces), std::vector<Thing>().swap(x.things);
    }
  }

  // ---- wounds and bandages
  bool patch(OneOn& o, std::vector<Patch> all) {
    KindOn& k = *kinds.find(o.kind);
    if (k.person->joints.empty()) return false;
    uint32_t mine = 0;
    if (!all.empty()) {
      std::string key;
      for (const Patch& p : all) key += json(p);
      for (const auto& [n, p] : patches.all) if (p.kind == o.kind && !p.early && p.key == key) mine = n;
      if (!mine) {
        PatchesOn p;
        p.kind = o.kind, p.key = std::move(key), p.all = std::move(all), p.levels.resize(k.levels.size());
        mine = patches.add(std::move(p)), follow(k, mine);
      }
    }
    if (mine == o.patches) return true;
    // (of two changes before the first is there, it goes on having what is seen)
    const PatchesOn* now = patches.find(o.patches);
    if (now && std::any_of(now->levels.begin(), now->levels.end(), [](const PatchesOn::At& l) { return l.state == PatchesOn::At::there; })) o.was = o.patches;
    if (!mine) o.was = 0;
    return o.patches = mine, healed = true;
  }
  /** What is there of some patches, at this level or the nearest: coarser ones stand off further, and are better on a finer surface than the other way round. */
  const PatchesOn::At* laidOf(KindOn& k, uint32_t which, size_t n, const LevelOn*& of) {
    PatchesOn* p = patches.find(which);
    if (!p) return nullptr;
    const auto take = [&](size_t i) { return p->levels[i].state == PatchesOn::At::there && k.levels[i].state == LevelOn::there ? (k.levels[i].used = stage.frames(), of = &k.levels[i], &p->levels[i]) : nullptr; };
    for (size_t i = n; i < p->levels.size(); i++) if (const auto* a = take(i)) return a;
    for (size_t i = n; i-- > 0;) if (const auto* a = take(i)) return a;
    return nullptr;
  }
  /** Takes what was cut, has the next cut, and finds what is drawn on each who is seen, the nearest first. Whether anything was sent. */
  bool lay(VkCommandBuffer cmd, const std::vector<OneOn*>& seen) {
    if (patches.all.empty() && !cutting.done.valid()) return false;
    bool sent = false;
    if (cutting.done.valid() && cutting.done.wait_for(std::chrono::seconds(0)) == std::future_status::ready) {
      Cut made = cutting.done.get();
      if (PatchesOn* p = patches.find(cutting.of)) p->levels[cutting.level].pieces = std::move(made.pieces), p->levels[cutting.level].rest = std::move(made.rest), p->levels[cutting.level].state = PatchesOn::At::cut;
    }
    if (healed) {
      healed = false;
      for (auto i = patches.all.begin(); i != patches.all.end();) {
        const uint32_t n = i->first;
        // (what comes after another has a higher number, and goes in the same round when that has gone)
        if (std::any_of(ones.all.begin(), ones.all.end(), [&](const auto& o) { return o.second.patches == n || o.second.was == n; }) || std::any_of(patches.all.begin(), i, [&](const auto& p) { return p.second.after == n; })) ++i;
        else drop(i->second), i = patches.all.erase(i);
      }
    }
    /** Has them cut out of a level, and sent once they are; whether they are there. */
    const auto cut = [&](uint32_t which, const KindOn& k, size_t n) {
      PatchesOn& p = *patches.find(which);
      PatchesOn::At& l = p.levels[n];
      if (l.state == PatchesOn::At::none && !cutting.done.valid()) {
        l.state = PatchesOn::At::asked, cutting.of = which, cutting.level = n;
        cutting.done = std::async(std::launch::async, [who = k.person, level = k.person->levels[n].level, all = p.all] {
          Answer<Patched> a = patched(*who, level, all);
          Cut c;
          if (a) c.pieces = std::move(a->pieces);
          for (const Piece& p : c.pieces) c.rest.push_back(restOf(p, who->head));
          return c;
        });
      }
      if (l.state == PatchesOn::At::cut) {
        for (const Piece& x : l.pieces) l.on.push_back(send(cmd, x)), l.bytes += weight(x), sent = true;
        l.pieces.clear(), l.state = PatchesOn::At::there;
      }
      if (l.state != PatchesOn::At::there) told.laying++;
    };
    for (OneOn* o : seen) {
      o->laid = nullptr;
      PatchesOn* p = patches.find(o->patches);
      if (!p) continue;
      KindOn& k = *kinds.find(o->kind);
      if (p->after) cut(p->after, *k.next, fit(*k.next, *o));
      const LevelOn* drawn = thereOf(k, fit(k, *o));
      if (!drawn) continue;
      const size_t n = size_t(drawn - k.levels.data());
      cut(o->patches, k, n);
      o->laid = laidOf(k, o->patches, n, o->laidOf);
      if (o->laid) { if (o->was) o->was = 0, healed = true; }
      else o->laid = laidOf(k, o->was, n, o->laidOf);
    }
    for (const auto& [n, p] : patches.all) for (const PatchesOn::At& l : p.levels) told.meshes += l.bytes;
    return sent;
  }

  // ---- a frame
  /** The finest level that this quality has room for: an atlas is at most four times as wide as its surfaces, and 2048. */
  bool allowed(const KindOn& k, size_t n) const { return k.person->levels[n].side <= std::min(4 * stage.quality().texture, 2048) || n + 1 == k.levels.size(); }
  /** The coarsest level that is as fine as is wanted of somebody, but no finer than `most`; as far as the quality allows it, unless they are held at theirs. */
  size_t fit(const KindOn& k, const OneOn& o, int most = 0) const {
    const int wanted = std::max(most, o.held < 0 ? o.level : o.held);
    size_t n = k.levels.size() - 1;
    while (n && k.levels[n].level > wanted && (o.held >= 0 || allowed(k, n - 1))) n--;
    return n;
  }
  /** What is there of it: that level, else the nearest coarser one, else a finer. */
  const LevelOn* thereOf(KindOn& k, size_t n) {
    for (size_t i = n; i < k.levels.size(); i++) if (k.levels[i].state == LevelOn::there) return k.levels[i].used = stage.frames(), &k.levels[i];
    for (size_t i = n; i-- > 0;) if (k.levels[i].state == LevelOn::there) return k.levels[i].used = stage.frames(), &k.levels[i];
    return nullptr;
  }
  uint32_t lampsOf(const OneOn& o) const {
    const auto& all = stage.lamps();
    uint32_t which[4] = {255, 255, 255, 255};
    float much[4] = {};
    for (size_t i = 0; i < std::min<size_t>(all.size(), 255); i++) {
      const float d = std::max(0.0f, flex::length(all[i].at - o.at) - 0.5f * o.reach);
      if (d >= all[i].reach) continue;
      const float m = (all[i].color.x + all[i].color.y + all[i].color.z) / (0.32f + d * d * 0.55f);
      for (int k = 0; k < 4; k++) if (m > much[k]) { for (int j = 3; j > k; j--) which[j] = which[j - 1], much[j] = much[j - 1]; which[k] = (uint32_t)i, much[k] = m; break; }
    }
    return which[0] | which[1] << 8 | which[2] << 16 | which[3] << 24;
  }
  /** The bones of a figure and of its things, told once a frame, for the picture and every shadow map. */
  void tellBones(OneOn& o) {
    if (o.bones != NONE) return;
    o.bones = (uint32_t)boneTold.size() * 3;
    static const float still[12] = {1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0};
    const size_t n = o.posed ? o.pose.bones.size() / ROWS : 256;
    for (size_t i = 0; i < n; i++) boneTold.push_back(joined(o.where, o.posed ? &o.pose.bones[i * ROWS] : still));
    o.thingBones = (uint32_t)boneTold.size() * 3;
    if (o.posed) for (const Placed& t : o.pose.things) boneTold.push_back(joined(o.where, t.at.data()));
    for (size_t i = 0; i < o.has.size(); i++) {
      if (!o.has[i].kind) continue;
      o.has[i].bones = (uint32_t)boneTold.size() * 3;
      for (size_t j = 0; j + ROWS <= o.pose.props[i].at.size(); j += ROWS) boneTold.push_back(joined(o.where, &o.pose.props[i].at[j]));
    }
    if (!o.block.empty()) tellWorn(o, kinds.find(o.kind)->props ? 0 : n);
  }
  /** What it wears, and when: how the time goes over what hangs on each of the bones that were told. */
  void tellWorn(OneOn& o, size_t bones) {
    const uint32_t many = ROOM / (uint32_t)o.block.size(), at = wearers / many * ROOM + wearers % many * (uint32_t)o.block.size();
    o.worn = wearers++, blockTold.resize(at + o.block.size()), std::memcpy(&blockTold[at], o.block.data(), o.block.size());
    o.times = o.thingTimes = NONE, o.propTimes.assign(o.has.size(), NONE);
    if (o.when.size() < 4) return;
    size_t next = 0;
    // (what has none is come to with the ground under the figure, which is where the first bone is)
    const auto time = [&]() -> std::array<float, 4> { if (next + 4 > o.when.size()) return {0, 0, 0, o.when[3]}; const float* t = &o.when[next]; return next += 4, std::array<float, 4>{t[0], t[1], t[2], t[3]}; };
    o.times = (uint32_t)timeTold.size();
    for (size_t i = 0; i < bones; i++) timeTold.push_back(time());
    o.thingTimes = (uint32_t)timeTold.size();
    if (bones && o.posed) for (size_t i = 0; i < o.pose.things.size(); i++) timeTold.push_back(time());
    for (size_t i = 0; i < o.has.size(); i++) o.propTimes[i] = (uint32_t)timeTold.size(), timeTold.insert(timeTold.end(), o.pose.props[i].at.size() / ROWS, time());
  }
  /** `surface`: the number of its first surface. `shapes`: how much there is of each of the shapes it has. */
  void tell(const OneOn& o, const PieceOn& p, uint32_t bones, uint32_t times, uint32_t surface, const std::vector<float>* shapes, bool turned) {
    OneTold t{};
    std::memcpy(t.box, p.box, 16), std::memcpy(t.laid, p.laid, 16), std::memcpy(t.steps, p.steps, 12), t.steps[3] = o.open;
    t.what[0] = bones, t.what[1] = 0, t.what[2] = p.first, t.what[3] = surface, t.more[0] = o.lamps, t.more[1] = turned, t.more[2] = o.worn == NONE ? 0 : o.worn % (ROOM / (uint32_t)o.block.size()), t.more[3] = times;
    if (shapes && !p.at.empty()) {
      const uint32_t first = (uint32_t)moveTold.size();
      for (size_t i = 0; i < std::min(p.at.size(), shapes->size()); i++) {
        const float much = (*shapes)[i];
        if (std::fabs(much) < 0.002f || p.at[i] == NONE) continue;
        moveTold.push_back({p.at[i], i < p.turn.size() ? p.turn[i] : NONE, i < p.tint.size() ? p.tint[i] : NONE, much});
      }
      if (moveTold.size() - first > MOVES) {
        // (more than there is room for: those that say most)
        std::partial_sort(moveTold.begin() + first, moveTold.begin() + first + MOVES, moveTold.end(), [](const MoveTold& a, const MoveTold& b) { return std::fabs(a.much) > std::fabs(b.much); });
        moveTold.resize(first + MOVES);
      }
      t.what[1] = first | (uint32_t)(moveTold.size() - first) << 24;
    }
    oneTold.push_back(t);
  }
  /** In which of the rooms its block lies, for as many as go into one. */
  static uint32_t roomOf(const OneOn& o) { return o.worn == NONE ? 0 : o.worn / (ROOM / (uint32_t)o.block.size()); }
  /** Everything of some figures of one kind at one level, all drawn alike and their blocks in one room: a call for each mesh, however many wear it. */
  void lay(std::vector<Call>& to, std::vector<Call>* glass, const KindOn& k, const LevelOn& l, const std::vector<OneOn*>& all, bool looks, As as, bool headless = false) {
    // (from a start of its own, so far on that none of its numbers comes round to the first: then a coat over a shirt has the higher everywhere)
    const auto start = [&](const OneOn& o) { return o.number % (l.numbers < 128 ? 129 - l.numbers : 1); };
    const auto face = [&](const OneOn& o) { return looks ? &o.pose.face : nullptr; };
    for (OneOn* o : all) o->free = start(*o) + l.numbers + (o->patches ? 1 : 0);
    const auto call = [&](std::vector<Call>& into, const PieceOn& p, uint32_t first, As as, bool headless = false) { if (oneTold.size() > first) into.push_back({&l, &p, first, (uint32_t)oneTold.size() - first, k.paint, as, roomOf(*all[0]), headless}); };
    for (const PieceOn& p : l.solid) { const uint32_t f = (uint32_t)oneTold.size(); for (const OneOn* o : all) tell(*o, p, o->bones, o->times, start(*o), face(*o), false); call(to, p, f, as, headless); }
    // (wounds and bandages have the picture of the level they were cut out of, and throw no shadow of their own)
    if (looks) for (size_t i = 0; i < all.size(); i++) {
      const PatchesOn::At* const mine = all[i]->laid;
      if (!mine || std::any_of(all.begin(), all.begin() + (ptrdiff_t)i, [&](const OneOn* o) { return o->laid == mine; })) continue;
      for (const PieceOn& p : mine->on) {
        const uint32_t f = (uint32_t)oneTold.size();
        for (const OneOn* o : all) if (o->laid == mine) tell(*o, p, o->bones, o->times, start(*o), face(*o), false);
        to.push_back({all[i]->laidOf, &p, f, (uint32_t)oneTold.size() - f, k.paint, as, roomOf(*all[0]), headless});
      }
    }
    for (const ThingOn& t : l.things) {
      const uint32_t f = (uint32_t)oneTold.size();
      for (const OneOn* o : all) if (o->posed) for (size_t i = 0; i < o->pose.things.size(); i++) if (o->pose.things[i].shown && o->pose.things[i].id == t.id) tell(*o, t.piece, o->thingBones + (uint32_t)i * 3, o->thingTimes == NONE ? NONE : o->thingTimes + (uint32_t)i, start(*o), nullptr, turned(o->pose.things[i].at.data()));
      call(to, t.piece, f, as);
    }
    if (glass) for (const OneOn* o : all) for (const PieceOn& p : l.glass) { const uint32_t f = (uint32_t)oneTold.size(); tell(*o, p, o->bones, o->times, start(*o), face(*o), false); call(*glass, p, f, as == As::plain ? As::glass : As::wornGlass, headless); }
  }
  /** The props that some have, each at the level that `which` says: a call for each mesh, however many have it. They take the light as whoever has them does. */
  template <class Which> void layProps(std::vector<Call>& to, const std::vector<OneOn*>& who, const Which& which, bool shade) {
    struct Item { const LevelOn* level; const PieceOn* piece; int paint; As as; uint32_t room; std::vector<std::pair<const OneOn*, size_t>> all; };
    std::vector<Item> items;
    for (OneOn* o : who) {
      const int paint = kinds.find(o->kind)->paint;
      As as = propsOf(*o, kinds.find(o->kind)->props);
      if (shade) as = as != As::plain && o->wear.holes ? As::eaten : As::plain;
      for (size_t i = 0; i < o->has.size(); i++) {
        if (!o->has[i].kind) continue;
        KindOn& k = *kinds.find(o->has[i].kind);
        const LevelOn* l = thereOf(k, which(*o, k));
        const int n = l ? l->named[o->has[i].name] : -1;
        if (n < 0) continue;
        tellBones(*o);
        const uint32_t room = as == As::plain ? 0 : roomOf(*o);
        const PieceOn* p = &l->things[(size_t)n].piece;
        auto x = std::find_if(items.begin(), items.end(), [&](const Item& a) { return a.piece == p && a.paint == paint && a.as == as && a.room == room; });
        if (x == items.end()) items.push_back({l, p, paint, as, room, {}}), x = items.end() - 1;
        x->all.push_back({o, i});
      }
    }
    for (const Item& x : items) {
      const uint32_t first = (uint32_t)oneTold.size();
      for (const auto& [o, i] : x.all) tell(*o, *x.piece, o->has[i].bones, o->worn == NONE ? NONE : o->propTimes[i], (o->free + (uint32_t)i) % 128, &o->pose.props[i].shapes, o->has[i].turned);
      to.push_back({x.level, x.piece, first, (uint32_t)oneTold.size() - first, x.paint, x.as, x.room});
    }
  }
  /** What is not seen through: of what has holes how near it is first, and a line round it all. */
  static void laySolid(std::vector<Call>& to, const std::vector<Call>& mine, bool line) {
    for (Call c : mine) if (c.as == As::eaten) c.as = As::depth, to.push_back(c);
    to.insert(to.end(), mine.begin(), mine.end());
    if (line) for (Call c : mine) if (solidly(c.as)) c.as = As::line, to.push_back(c);
  }
  /** Somebody who is seen through: how near they are, a line, the figure itself and its glass. All of it goes among the panes, which are drawn from the last to the first. */
  void layThrough(std::vector<Call>& glass, const OneOn& o, std::vector<Call> mine) {
    glass.insert(glass.end(), mine.rbegin(), mine.rend());
    for (const As as : {As::line, As::depth}) if (as == As::depth || o.wear.line) for (Call c : mine) c.as = as, glass.push_back(c);
  }

  void prepare(VkCommandBuffer cmd) {
    const flex::Quality& q = stage.quality();
    const flex::Frame& f = stage.frame;
    if (!blank) {
      gpu.turn(cmd, nothing.image, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, 0, VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, VK_ACCESS_SHADER_READ_BIT);
      shapes.take(cmd, 2), blank = true;
    }
    turn();
    told = {}, calls.clear(), panes.clear(), oneTold.clear(), boneTold.clear(), moveTold.clear(), blockTold.clear(), timeTold.clear(), wearers = 0;
    for (auto& s : shades) s.clear();

    // who is seen, and how large
    const float tall = std::fabs(f.projection.m[5]) * f.height * 0.5f;
    const bool flat = f.projection.m[15] == 1;
    std::vector<OneOn*> seen, cast, apart, apartSeen;
    for (auto& [n, o] : ones.all) {
      const KindOn& k = *kinds.find(o.kind);
      (k.props ? told.apart : told.figures)++, o.here = false, o.bones = o.worn = NONE, o.pixels = 0;
      if (!o.shown || k.levels.empty() || (k.props && !o.wide)) continue;
      o.at = o.where.at(o.hips), o.reach = std::max(k.reach, o.wide) * o.size, o.far = std::max(0.05f, flex::length(o.at - stage.eye));
      const float metre = tall / (flat ? 1 : o.far), high = (k.props ? 2 * o.wide : k.height) * o.size * metre;
      // (a cup goes when it is a few pixels: how small somebody may be is said of a whole figure)
      if ((o.held < 0 && high < (k.props ? q.least * 0.25f : q.least)) || o.far - o.reach > q.reach) continue;
      if (stage.seen.ball(o.at, o.reach)) {
        o.pixels = high, (k.props ? apartSeen : seen).push_back(&o), o.here = k.props;
        const float m = metre * o.size * q.closer;
        int level = 3;
        for (int l = 2; l >= 0; l--) if (m >= FROM[l] * (o.level <= l ? STAYS : 1)) level = l;
        o.level = level;
      } else o.level = 3;
      (k.props ? apart : cast).push_back(&o);
    }
    const auto larger = [](const OneOn* a, const OneOn* b) { return a->far < b->far; };
    std::sort(seen.begin(), seen.end(), larger), std::sort(cast.begin(), cast.end(), larger);
    int quality = 2;
    for (int i = 0; i < 5; i++) if (flex::QUALITIES[i].texture <= q.texture && flex::QUALITIES[i].least >= q.least) quality = i;
    const size_t most = (size_t)std::max(1, options.people > 0 ? options.people : PEOPLE[quality]);
    // (who is held at a level is never the one that is left out)
    if (seen.size() > most) std::stable_partition(seen.begin(), seen.end(), [](const OneOn* o) { return o->held >= 0; });
    if (seen.size() > most) { for (size_t i = most; i < seen.size(); i++) seen[i]->pixels = 0; seen.resize(most), std::sort(seen.begin(), seen.end(), larger); }
    for (OneOn* o : seen) o->here = true;
    // (whom nobody sees still throws a shadow into the picture; but nobody does who was left out of it)
    std::erase_if(cast, [&](const OneOn* o) { return !o->here && stage.seen.ball(o->at, o->reach); });
    if (cast.size() > most * 2) cast.resize(most * 2);

    // what they are to be drawn from is sent, the coarsest of everybody first
    struct Wanted { KindOn* kind; size_t level; int rank; };
    std::vector<Wanted> wanted;
    const auto want = [&](KindOn& k, size_t n, int rank) { if (k.levels[n].state == LevelOn::away) k.levels[n].state = LevelOn::asked, wanted.push_back({&k, n, rank}); };
    for (OneOn* o : cast) { KindOn& k = *kinds.find(o->kind); want(k, k.levels.size() - 1, -1); }
    // (who is held at a level has it before they are seen, and for as long as they are held)
    for (auto& [n, o] : ones.all) if (o.held >= 0) {
      const auto keep = [&](uint32_t kind) {
        KindOn* k = kinds.find(kind);
        if (!k || k->levels.empty()) return;
        const size_t l = fit(*k, o);
        want(*k, l, 0), k->levels[l].used = stage.frames();
      };
      keep(o.kind);
      for (const OneOn::Has& h : o.has) if (h.kind) keep(h.kind);
    }
    for (size_t i = 0; i < seen.size(); i++) { KindOn& k = *kinds.find(seen[i]->kind); want(k, fit(k, *seen[i]), (int)i); if (k.next) want(*k.next, fit(*k.next, *seen[i]), (int)i); }
    for (auto& [n, k] : kinds.all) if (k.next) want(*k.next, k.next->levels.size() - 1, -1);
    const auto wantProps = [&](const std::vector<OneOn*>& who, bool finest) {
      for (size_t i = 0; i < who.size(); i++) for (const OneOn::Has& h : who[i]->has) if (h.kind) { KindOn& k = *kinds.find(h.kind); want(k, finest ? fit(k, *who[i]) : k.levels.size() - 1, finest ? (int)i : -1); }
    };
    wantProps(cast, false), wantProps(apart, false), wantProps(seen, true), wantProps(apartSeen, true);
    for (auto& [n, k] : kinds.all) if (!k.levels.empty()) want(k, k.levels.size() - 1, 1 << 20);
    std::stable_sort(wanted.begin(), wanted.end(), [](const Wanted& a, const Wanted& b) { return a.rank < b.rank; });
    uint64_t sent = 0;
    for (const Wanted& w : wanted) {
      const uint64_t n = weight(w.kind->person->levels[w.level]);
      if (sent && sent + n > options.sent) { w.kind->levels[w.level].state = LevelOn::away, told.coming++; continue; }
      sent += n, send(cmd, *w.kind, w.level), w.kind->levels[w.level].used = stage.frames();
    }
    const bool laid = lay(cmd, seen), cut = behead(cmd, seen);
    if (laid || cut || sent) gpu.barrier(cmd, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_ACCESS_TRANSFER_WRITE_BIT, VK_PIPELINE_STAGE_VERTEX_INPUT_BIT | VK_PIPELINE_STAGE_VERTEX_SHADER_BIT, VK_ACCESS_VERTEX_ATTRIBUTE_READ_BIT | VK_ACCESS_INDEX_READ_BIT | VK_ACCESS_SHADER_READ_BIT);

    for (auto& [n, k] : kinds.all) if (k.next) k.ready = readyOf(n, k, seen);

    // who is drawn from what: the nearest first, all of one kind and level together
    struct Group { KindOn* kind; const LevelOn* level; std::vector<OneOn*> all; };
    const auto grouped = [&](const std::vector<OneOn*>& who, auto level) {
      std::vector<Group> gs;
      for (OneOn* o : who) {
        KindOn& k = *kinds.find(o->kind);
        const LevelOn* l = level(*o, k);
        if (!l) continue;
        tellBones(*o);
        auto g = std::find_if(gs.begin(), gs.end(), [&](const Group& x) { return x.level == l; });
        if (g == gs.end()) gs.push_back({&k, l, {}}), g = gs.end() - 1;
        g->all.push_back(o);
      }
      return gs;
    };
    for (OneOn* o : seen) o->lamps = lampsOf(*o);
    for (OneOn* o : apartSeen) o->lamps = lampsOf(*o), o->free = o->number % 128;
    for (const Group& g : grouped(seen, [&](OneOn& o, KindOn& k) { return thereOf(k, fit(k, o)); })) {
      // (a line is a draw more of each mesh, and is for those who have one)
      std::map<std::tuple<As, bool, uint32_t, bool>, std::vector<OneOn*>> alike;
      std::vector<OneOn*> through;
      for (OneOn* o : g.all) { const As a = asOf(*o); if (a == As::through) through.push_back(o); else alike[{a, a != As::plain && o->wear.line, roomOf(*o), o->headless}].push_back(o); }
      for (const auto& [how, all] : alike) { std::vector<Call> mine; lay(mine, &panes, *g.kind, *g.level, all, true, std::get<0>(how), std::get<3>(how)); laySolid(calls, mine, std::get<1>(how)); }
      for (OneOn* o : through) { std::vector<Call> mine; lay(mine, &panes, *g.kind, *g.level, {o}, true, As::through, o->headless), layThrough(panes, *o, std::move(mine)); }
      told.seen += (uint32_t)g.all.size(), told.at[std::clamp(g.level->level, 0, 3)] += (uint32_t)g.all.size();
    }
    const auto near_ = [&](const OneOn& o, const KindOn& k) { return fit(k, o); };
    for (const std::vector<OneOn*>* all : {&seen, &apartSeen}) {
      // (each who has a line round their props or is seen through with them, by themselves)
      std::vector<OneOn*> plain;
      for (OneOn* o : *all) {
        const As as = propsOf(*o, all == &apartSeen);
        if (as == As::plain || (solidly(as) && !o->wear.line)) { plain.push_back(o); continue; }
        std::vector<Call> mine;
        layProps(mine, {o}, near_, false);
        if (as == As::through) layThrough(panes, *o, std::move(mine));
        else laySolid(calls, mine, true);
      }
      std::vector<Call> mine;
      layProps(mine, plain, near_, false), laySolid(calls, mine, false);
    }
    told.apartSeen = (uint32_t)apartSeen.size();
    // (what is seen through is laid over what is behind it: from far to near)
    std::reverse(panes.begin(), panes.end());
    for (int m = 0; m < stage.maps(); m++) if (stage.due(m)) {
      std::vector<OneOn*> in;
      for (OneOn* o : cast) if (stage.shade(m).seen.ball(o->at, o->reach)) in.push_back(o);
      // (the nearest map is so fine that a coarse figure would lie in the shade of itself)
      for (const Group& g : grouped(in, [&](OneOn& o, KindOn& k) { return thereOf(k, m || !o.here ? k.levels.size() - 1 : fit(k, o, 1)); })) {
        std::map<std::pair<bool, uint32_t>, std::vector<OneOn*>> alike;
        for (OneOn* o : g.all) { const bool holed = !o->block.empty() && o->wear.holes; alike[{holed, holed ? roomOf(*o) : 0}].push_back(o); }
        for (const auto& [how, all] : alike) lay(shades[m], nullptr, *g.kind, *g.level, all, false, how.first ? As::eaten : As::plain);
      }
      for (OneOn* o : apart) if (stage.shade(m).seen.ball(o->at, o->reach)) in.push_back(o);
      layProps(shades[m], in, [&](const OneOn& o, const KindOn& k) { return m || !o.here ? k.levels.size() - 1 : fit(k, o, 1); }, true);
    }

    // fine levels that nobody was seen at for a while make room
    for (auto& [n, k] : kinds.all) for (const KindOn* x = &k; x; x = x->next.get()) for (const LevelOn& l : x->levels) told.meshes += l.meshBytes, told.pictures += l.bytes;
    while (told.meshes + told.pictures > options.held) {
      LevelOn* old = nullptr;
      for (auto& [n, k] : kinds.all) for (size_t i = 0; i + 1 < k.levels.size(); i++) if (LevelOn& l = k.levels[i]; l.state == LevelOn::there && l.used + 120 < stage.frames() && (!old || l.used < old->used)) old = &l;
      if (!old) break;
      told.meshes -= old->meshBytes, told.pictures -= old->bytes, drop(*old);
    }

    // what the shaders are told
    Fresh& now = fresh[stage.slot()];
    const auto write = [&](Buffer& b, VkDescriptorSet set, uint32_t at, const void* from, size_t size) {
      if (!b || b.size < size) {
        gpu.dropLater(b), b = gpu.buffer(std::max<VkDeviceSize>(size + size / 2, 4096), VK_BUFFER_USAGE_STORAGE_BUFFER_BIT, flex::Where::sent);
        gpu.bind(set, at, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, b.buffer);
      }
      if (size) std::memcpy(b.memory.at, from, size);
    };
    const VkDescriptorSet mine = own[stage.slot()];
    write(now.ones, mine, 0, oneTold.data(), oneTold.size() * sizeof(OneTold)), write(now.bones, mine, 1, boneTold.data(), boneTold.size() * sizeof(Told3)), write(now.moves, mine, 2, moveTold.data(), moveTold.size() * sizeof(MoveTold));
    if (options.surface) {
      const VkDescriptorSet theirs = wornSets[stage.slot()];
      if (const size_t size = blockTold.size(); !now.blocks || now.blocks.size < size) {
        gpu.dropLater(now.blocks), now.blocks = gpu.buffer((size / ROOM + 1) * ROOM, VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, flex::Where::sent);
        gpu.bind(theirs, 0, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER_DYNAMIC, now.blocks.buffer, 0, ROOM);
      }
      if (!blockTold.empty()) std::memcpy(now.blocks.memory.at, blockTold.data(), blockTold.size());
      write(now.times, theirs, 2, timeTold.data(), timeTold.size() * 16);
      if (!now.pictured) now.pictured = true, gpu.bind(theirs, 1, pictureView ? pictureSampler : plain, pictureView ? pictureView : nothing.view);
    }
    if (now.shapes != shapes.buffer()) now.shapes = shapes.buffer(), gpu.bind(own[stage.slot()], 3, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, now.shapes);
  }

  VkPipeline pipeOf(const Call& c) const {
    const bool flat = c.level->known == FACETS;
    switch (c.as) {
      case As::few: return flat ? facetFew : few[c.level->known][c.paint];
      case As::eaten: return flat ? facetEaten : eaten[c.level->known][c.paint];
      case As::worn: return flat ? facetWorn : worn[c.level->known][c.paint];
      case As::through: return flat ? facetThrough : through[c.level->known][c.paint];
      case As::depth: return depthPipe;
      case As::line: return linePipe;
      case As::glass: return flat ? panePipe : glassPipe;
      case As::wornGlass: return flat ? paneWorn : wornGlass;
      default: return flat ? facetPipe : solid[c.level->known][c.paint];
    }
  }
  void record(VkCommandBuffer cmd, const std::vector<Call>& of, uint32_t& draws, uint32_t& triangles, bool pictures) {
    if (of.empty()) return;
    const auto& vk = gpu.vk;
    const VkBuffer runs[2] = {corners.buffer(0), corners.buffer(1)};
    const VkDeviceSize zero[2] = {0, 0};
    vk.CmdBindVertexBuffers(cmd, 0, pictures ? 2 : 1, runs, zero);
    VkPipeline bound = VK_NULL_HANDLE;
    VkDescriptorSet set = VK_NULL_HANDLE;
    int wide = -1;
    uint32_t room = NONE;
    for (const Call& c : of) {
      const uint32_t index = c.headless ? c.piece->rest : c.piece->index, indices = c.headless ? c.piece->rests : c.piece->indices;
      if (!indices) continue;
      const VkPipeline p = pictures ? pipeOf(c) : c.as == As::plain ? shadePipe : cutPipe;
      if (p != bound) vk.CmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, bound = p);
      if (c.as != As::plain && c.as != As::glass && c.room != room) { const uint32_t at = (room = c.room) * ROOM; vk.CmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pictures ? layout : shadeLayout, 3, 1, &wornSets[stage.slot()], 1, &at); }
      if (pictures && c.level->set != set) vk.CmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 2, 1, &(set = c.level->set), 0, nullptr);
      if ((int)c.piece->wide != wide) wide = c.piece->wide, vk.CmdBindIndexBuffer(cmd, wide ? longs.buffer() : shorts.buffer(), 0, wide ? VK_INDEX_TYPE_UINT32 : VK_INDEX_TYPE_UINT16);
      vk.CmdDrawIndexed(cmd, indices, c.many, index, (int32_t)c.piece->first, c.first);
      draws++, triangles += indices / 3 * c.many;
    }
  }
  void sets(VkCommandBuffer cmd, VkPipelineLayout l) {
    const VkDescriptorSet s[2] = {stage.set(), own[stage.slot()]};
    gpu.vk.CmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, l, 0, 2, s, 0, nullptr);
  }
};

View::View(Gpu& gpu, flex::Stage& stage, const flex::Target& target, const ViewOptions& options) : in(std::make_unique<Inside>(gpu, stage, target, options)) {}
View::~View() = default;
void View::target(const flex::Target& t) { in->target = t, in->makePipes(); }
View::Kind View::add(Person p) { return in->add(std::move(p)); }
bool View::change(Kind k, Person p) { return in->change(k, std::move(p)); }
bool View::changing(Kind k) const { const KindOn* x = in->kinds.find(k); return x && x->next && (!x->ready || x->next->next); }
void View::forget(Kind k) { in->forget(k); }
View::Kind View::add(Props p) { return in->add(std::move(p)); }
View::One View::stand(Kind k, const std::string& key, const M4& where) {
  const KindOn* bag = in->kinds.find(k);
  if (!bag || !bag->props || !bag->names.count(key)) return 0;
  OneOn o;
  o.kind = k, o.packs = {k}, o.posed = true, o.number = in->numbered += 47;
  for (const Placed& p : bag->lying) if (p.id == key || p.id.compare(0, key.size() + 1, key + "/") == 0) o.pose.props.push_back(p);
  in->sort(o);
  const One n = in->ones.add(std::move(o));
  return move(n, where), n;
}
void View::props(One n, Kind props) {
  OneOn* o = in->ones.find(n);
  const KindOn* k = in->kinds.find(props);
  if (!o || !k || !k->props) return;
  std::erase(o->packs, props), o->packs.push_back(props), in->sort(*o);
}
View::One View::stand(Kind k, const M4& where) {
  if (!in->kinds.find(k) || in->kinds.find(k)->props) return 0;
  OneOn o;
  // (two who stand side by side begin far from one another)
  o.kind = k, o.number = in->numbered += 47;
  const One n = in->ones.add(std::move(o));
  return move(n, where), n;
}
void View::move(One n, const M4& where) { if (OneOn* o = in->ones.find(n)) o->where = where, o->size = flex::length({where.m[0], where.m[1], where.m[2]}); }
void View::remove(One n) { in->ones.all.erase(n), in->healed = true; }
void View::show(One n, bool shown) { if (OneOn* o = in->ones.find(n)) o->shown = shown; }
void View::pose(One n, const Pose& p) { if (OneOn* o = in->ones.find(n)) o->pose = p, o->hips = v3(p.hips), o->posed = !p.bones.empty() || in->kinds.find(o->kind)->props, in->sort(*o); }
void View::hold(One n, int level) { if (OneOn* o = in->ones.find(n)) o->held = level < 0 ? -1 : std::min(level, 3); }
bool View::ready(One n) const {
  const OneOn* o = in->ones.find(n);
  if (!o) return false;
  const auto there = [&](uint32_t kind) { const KindOn* k = in->kinds.find(kind); return k && !k->levels.empty() && k->levels[in->fit(*k, *o)].state == LevelOn::there; };
  return there(o->kind) && std::all_of(o->has.begin(), o->has.end(), [&](const OneOn::Has& h) { return !h.kind || there(h.kind); });
}
void View::headless(One n, bool on) { if (OneOn* o = in->ones.find(n)) o->headless = on; }
void View::open(One n, float much) { if (OneOn* o = in->ones.find(n)) o->open = much; }
void View::wear(One n, const void* block, const Wear& how, const std::vector<float>& when) {
  OneOn* o = in->ones.find(n);
  if (!o || !in->options.surface || !in->options.surfaceBytes) return;
  if (!block) o->block.clear(), o->when.clear();
  else o->block.assign((const uint8_t*)block, (const uint8_t*)block + in->options.surfaceBytes), o->when = when, o->wear = how;
}
void View::picture(VkImageView view, VkSampler sampler) {
  in->pictureView = view, in->pictureSampler = sampler;
  for (auto& f : in->fresh) f.pictured = false;
}
bool View::patch(One n, std::vector<Patch> all) { OneOn* o = in->ones.find(n); return o && in->patch(*o, std::move(all)); }
float View::seen(One n) const { const OneOn* o = in->ones.find(n); return o ? o->pixels : 0; }
void View::prepare(VkCommandBuffer cmd) { in->prepare(cmd); }
void View::shade(VkCommandBuffer cmd, int k) {
  if (in->shades[k].empty()) return;
  in->sets(cmd, in->shadeLayout);
  in->gpu.vk.CmdPushConstants(cmd, in->shadeLayout, VK_SHADER_STAGE_VERTEX_BIT, 0, 64, in->stage.shade(k).clip.m), in->gpu.vk.CmdSetDepthBias(cmd, -1.5f, 0, -1.75f);
  in->record(cmd, in->shades[k], in->told.shadeDraws, in->told.shadeTriangles, false);
}
void View::draw(VkCommandBuffer cmd) { in->sets(cmd, in->layout), in->record(cmd, in->calls, in->told.draws, in->told.triangles, true); }
void View::glass(VkCommandBuffer cmd) { if (!in->panes.empty()) in->sets(cmd, in->layout), in->record(cmd, in->panes, in->told.draws, in->told.triangles, true); }
const Drawing& View::drawing() const { return in->told; }

}  // namespace flexoid
