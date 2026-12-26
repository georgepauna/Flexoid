#include "export.h"

#include <thread>

#include "anim/fit.h"
#include "extras.h"
#include "facet/file.h"
#include "three/gltf.h"

namespace fx {

namespace {

using gltf::Attribute;
using gltf::Shape;
using Words = std::vector<uint16_t>;
using Bytes = std::vector<uint8_t>;

/** What was changed on the character, to be put back, the last first. */
struct Undo {
  List<Fn<void()>> all;
  void push(Fn<void()> f) { all.push_back(std::move(f)); }
  ~Undo() { for (auto f = all.rbegin(); f != all.rend(); ++f) (*f)(); }
};

/** The first 22 bones: the body. Fingers and the cape come after. */
constexpr int BODY_BONES = Cape1;

bool isCape(int bone) { return startsWith(boneName(Bone(bone)), "Cape"); }
/** A bone of what a hand moves on the body, or of what hangs or turns there. */
bool isHelper(int bone) {
  const Bone b = Bone(bone);
  return includes(HELPER_BONES, b) || includes(CLOTH_BONES, b) || includes(LAP_BONES, b) || includes(HANG_BONES, b) ||
    std::any_of(std::begin(TURN_BONES), std::end(TURN_BONES), [&](const auto& t) { return t[0] == b || t[1] == b; });
}

/** A mesh as it goes into the file, while what it is made of is still being seen to. */
struct Piece {
  const SkinnedMesh* mesh;
  std::shared_ptr<const Shape> shape;
  std::shared_ptr<const Material> material;
  const Floats& floats(const char* name) const { return std::get<Floats>(shape->attributes.at(name).array); }
  int count() const { return mesh->geometry->count(); }
};

/** What two meshes must share to go out as one: everything about their materials but the colour. */
Str sameLook(const Material& m) {
  const auto id = [](const Texture& t) { return std::to_string(reinterpret_cast<uintptr_t>(t.get())); };
  const Str glow = m.emissiveIntensity > 0 && m.emissive.getHex() ? m.emissive.getHexString() : Str();
  return join(List<Str>{m.kind.empty() ? m.name : m.kind, std::to_string(m.wear), id(m.map), id(m.normalMap), text(m.transparent ? m.opacity : 1), m.doubleSide ? "2" : "0", text(m.roughness), text(m.metalness), glow}, " ");
}

/** Four weights as 16-bit fractions that add up to exactly one, as glTF asks of normalized weights. */
void packWeights(const float* w, uint16_t* out) {
  const double sum = either(double(w[0]) + w[1] + w[2] + w[3], 1);
  int left = 65535, most = 0;
  for (int k = 0; k < 4; k++) {
    out[k] = uint16_t(floor((w[k] / sum) * 65535));
    left -= out[k];
    if (w[k] > w[most]) most = k;
  }
  out[most] = uint16_t(out[most] + left);
}

struct Prepared {
  /** What the pieces hang on in the file: a mesh of the scene for each, with no geometry of its own. */
  List<std::shared_ptr<SkinnedMesh>> nodes;
  List<Piece> pieces;
  /** The names of the bones whose tracks are worth writing; none where all of them are. */
  Opt<List<Str>> kept;
};

/**
 * The meshes as the file is to have them, where that is not as they are:
 * merged by material, with quantized attributes, on a skeleton without the
 * finger bones nothing uses. `kept` names the bones whose tracks are worth
 * writing. The character itself is left alone but for unused bones taken out
 * of the hierarchy, which `undo` puts back.
 */
Prepared prepare(Flexoid& flexoid, const List<Piece>& meshes, bool merge, bool quantize, bool prune, Undo& undo) {
  // a surface number for every mesh of the figure, the same in every merged group: skin and face are one
  Named<int> surfaces;
  const auto inkOf = [&](const Str& name) {
    const Str key = name == "body_head" ? "body_skin" : name;
    const int* had = surfaces.find(key);
    const int id = had ? *had : (surfaces[key] = int(surfaces.size()) % 126);
    return uint8_t(id + (name == "body_head" || name == "body_ear" || name == "body_earIn" ? 128 : 0));
  };
  // fingers go when nothing hangs on them; the cape's bones stay in the skeleton whatever is worn,
  // so every file made this way has the same bones and can share clips, and only their tracks go
  // (so do the bones of what a hand moves on the body, a scabbard, a coat's front, and those a long hem hangs on and comes
  // down on a lifted thigh with: a file with a robe and one without have the same skeleton)
  std::array<bool, BONE_COUNT> used{}, moved{};
  for (int i = 0; i < BONE_COUNT; i++) {
    used[i] = !prune || i < BODY_BONES || isCape(i) || isHelper(i);
    // a carry point or a thing that is out as an object rides on its bone without a vertex
    const auto& on = flexoid.bones[i]->children;
    moved[i] = isHelper(i) && std::any_of(on.begin(), on.end(), [](const auto& o) { return !dynamic_cast<const Joint*>(o.get()) && o->visible; });
  }
  bool cape = !prune;
  if (prune) {
    for (const Piece& p : meshes) {
      const Geometry& g = *p.mesh->geometry;
      for (size_t k = 0; k < g.skinWeight.size(); k++) {
        if (!(g.skinWeight[k] > 0)) continue;
        const int b = g.skinIndex[k];
        if (isCape(b)) cape = true;
        used[b] = moved[b] = true;
      }
    }
    // a bone that stays keeps the chain it hangs on
    for (int i = 0; i < BONE_COUNT; i++)
      if (used[i]) for (const Object3D* p = flexoid.bones[i]->parent; p; p = p->parent) if (dynamic_cast<const Joint*>(p)) used[boneOf(p->name)] = true;
  }
  // Quantized positions are fractions of one box round the whole figure; the
  // bind matrices put them back, which every engine honours on a skinned mesh
  // (a transform on the mesh's own node is ignored there).
  Mat4 fold, unfold;
  double unit = 1;
  if (quantize) {
    Box3 box;
    for (const Piece& p : meshes) box.union_(Box3().setFromBufferAttribute(p.mesh->geometry->position));
    const Vec3 half = box.getSize().multiplyScalar(0.5);
    const double side = max(half.x, half.y, half.z) * 1.0001;
    fold.makeScale(side, side, side).setPosition(box.getCenter());
    unit = 1 / side;
    unfold.copy(fold).invert();
  }
  std::array<int, BONE_COUNT> to{};
  List<Joint*> bones;
  List<Mat4> inverses;
  for (int i = 0; i < BONE_COUNT; i++) {
    if (!used[i]) continue;
    to[i] = int(bones.size());
    bones.push_back(flexoid.bones[i]);
    inverses.push_back(flexoid.skeleton->boneInverses[i].clone().multiply(fold));
  }
  const auto skeleton = std::make_shared<Skeleton>(std::move(bones), std::move(inverses));

  Named<List<const Piece*>> groups;
  for (const Piece& p : meshes) groups[merge ? sameLook(*p.material) : p.mesh->name].push_back(&p);
  List<Str> names;
  Prepared out;
  for (const auto& group : groups) {
    const List<const Piece*>& list = group.second;
    const Piece& first = *list[0];
    const bool one = list.size() == 1;
    List<int> at{0};
    for (const Piece* p : list) at.push_back(at.back() + p->count());
    const int n = at.back();
    auto shape = std::make_shared<Shape>();
    // an attribute of the whole group; a mesh on its own keeps what needs no change
    const auto copy = [&](const char* name, int size) {
      const Attribute* had = first.shape->attributes.find(name);
      if (!had) return;
      if (one) { shape->attributes[name] = *had; return; }
      Floats all(size_t(n) * size);
      for (size_t k = 0; k < list.size(); k++)
        if (const Attribute* a = list[k]->shape->attributes.find(name)) std::copy(std::get<Floats>(a->array).begin(), std::get<Floats>(a->array).end(), all.begin() + std::ptrdiff_t(at[k]) * size);
      shape->attributes[name] = {std::move(all), size, false};
    };
    if (quantize) {
      std::vector<int16_t> pos, nor;
      pos.reserve(size_t(n) * 3), nor.reserve(size_t(n) * 3);
      const auto put = [](std::vector<int16_t>& all, Vec3 v) {
        v.multiplyScalar(32767).round();
        for (const double x : {v.x, v.y, v.z}) all.push_back(int16_t(toInt(x)));
      };
      for (const Piece* p : list) {
        const Floats &a = p->floats("POSITION"), &b = p->floats("NORMAL");
        for (int i = 0; i < p->count(); i++) put(pos, Vec3().fromArray(a, i * 3).applyMatrix4(unfold)), put(nor, Vec3().fromArray(b, i * 3).normalize());
      }
      shape->attributes["POSITION"] = {std::move(pos), 3, true};
      shape->attributes["NORMAL"] = {std::move(nor), 3, true};
    } else {
      copy("POSITION", 3);
      copy("NORMAL", 3);
    }
    // the face shapes go with their vertices, in the units of the positions; a mesh of the group without them stays still
    bool turned = false;
    for (const Piece* p : list)
      for (const Shape::Target& t : p->shape->targets) {
        turned = turned || !t.normal.empty();
        if (std::none_of(shape->targets.begin(), shape->targets.end(), [&](const Shape::Target& s) { return s.name == t.name; })) shape->targets.push_back({t.name, Floats(size_t(n) * 3), {}});
      }
    for (Shape::Target& s : shape->targets) {
      // (and which way the skin faces then; what a shape does to its colour glTF has no common way to say)
      if (turned) s.normal.resize(size_t(n) * 3);
      for (size_t k = 0; k < list.size(); k++) {
        const auto& all = list[k]->shape->targets;
        const auto t = std::find_if(all.begin(), all.end(), [&](const Shape::Target& t) { return t.name == s.name; });
        if (t == all.end()) continue;
        for (size_t i = 0; i < t->position.size(); i++) s.position[size_t(at[k]) * 3 + i] = float(t->position[i] * unit);
        std::copy(t->normal.begin(), t->normal.end(), s.normal.begin() + (t->normal.empty() ? 0 : std::ptrdiff_t(at[k]) * 3));
      }
    }
    copy("TEXCOORD_0", 2);
    if (one) copy("TANGENT", 4);
    // what an outline is drawn between: a game build says so itself, merged meshes are told apart here
    if (one) copy("_INKID", 1);
    else {
      Bytes ink(n);
      for (size_t k = 0; k < list.size(); k++) std::fill(ink.begin() + at[k], ink.begin() + at[k + 1], inkOf(list[k]->mesh->name));
      shape->attributes["_INKID"] = {std::move(ink), 1, false};
    }
    if (one) copy("COLOR_0", 3);
    else {
      // the colour of each piece goes into its vertices, over the painted shading; two bytes a channel, for the dark end
      Words col(size_t(n) * 3);
      for (size_t k = 0; k < list.size(); k++) {
        const Color& c = list[k]->material->color;
        const Geometry& g = *list[k]->mesh->geometry;
        const double by[] = {c.r, c.g, c.b};
        for (size_t i = 0; i < size_t(list[k]->count()) * 3; i++) {
          const double shade = !g.color8.empty() ? g.color8[i] / 255.0 : !g.color.empty() ? double(g.color[i]) : 1;
          col[size_t(at[k]) * 3 + i] = uint16_t(round(by[i % 3] * shade * 65535));
        }
      }
      shape->attributes["COLOR_0"] = {std::move(col), 3, true};
    }
    const Attribute& weights = first.shape->attributes.at("WEIGHTS_0");
    const bool fine = std::holds_alternative<Floats>(weights.array), bytes = quantize || !std::holds_alternative<Words>(first.shape->attributes.at("JOINTS_0").array);
    if (fine && quantize) {
      // 16 bits, not 8: a hem a metre from its bones moves a millimetre and more for one part in 255, into the line drawn on it
      Words sw(size_t(n) * 4);
      for (size_t k = 0; k < list.size(); k++) {
        const Floats& w = list[k]->floats("WEIGHTS_0");
        for (size_t i = 0; i < w.size(); i += 4) packWeights(&w[i], &sw[size_t(at[k]) * 4 + i]);
      }
      shape->attributes["WEIGHTS_0"] = {std::move(sw), 4, true};
    } else if (fine) copy("WEIGHTS_0", 4);
    else shape->attributes["WEIGHTS_0"] = weights;
    const auto joints = [&](auto si) {
      std::visit([&](const auto& w) {
        for (size_t k = 0; k < list.size(); k++) {
          const auto& from = list[k]->mesh->geometry->skinIndex;
          const size_t start = size_t(at[k]) * 4;
          for (size_t i = 0; i < from.size(); i++) si[start + i] = static_cast<std::decay_t<decltype(si[0])>>(w[start + i] != 0 ? to[from[i]] : 0);
        }
      }, shape->attributes.at("WEIGHTS_0").array);
      shape->attributes["JOINTS_0"] = {std::move(si), 4, false};
    };
    if (bytes) joints(Bytes(size_t(n) * 4));
    else joints(Words(size_t(n) * 4));
    if (one) shape->index = first.shape->index;
    else {
      std::vector<uint32_t> index;
      for (size_t k = 0; k < list.size(); k++) for (const uint32_t i : list[k]->mesh->geometry->index) index.push_back(i + uint32_t(at[k]));
      if (n > 65535) shape->index = {std::move(index), 1};
      else shape->index = {Words(index.begin(), index.end()), 1};
    }
    std::shared_ptr<const Material> material = first.material;
    Str name = first.mesh->name;
    if (!one) {
      const auto own = std::make_shared<Material>(*material);
      own->color = Color(1, 1, 1);
      own->vertexColors = true;
      name = own->kind.empty() ? "mesh" : own->kind;
      for (int k = 2; includes(names, name); k++) name = own->kind + "_" + std::to_string(k);
      own->name = name;
      material = own;
    }
    names.push_back(name);
    // (what the ink pass is told about a piece goes into the file with it, by its name; merged pieces say it per vertex)
    const auto node = std::make_shared<SkinnedMesh>();
    node->name = name;
    node->userData = one ? first.mesh->userData : nullptr;
    node->bind(skeleton, Mat4());
    out.pieces.push_back({node.get(), shape, material});
    out.nodes.push_back(node);
  }
  for (int i = 0; i < BONE_COUNT; i++) {
    if (used[i]) continue;
    Object3D* parent = flexoid.bones[i]->parent;
    if (!parent) continue;
    auto& among = parent->children;
    const auto place = std::find_if(among.begin(), among.end(), [&](const auto& o) { return o.get() == flexoid.bones[i]; });
    const auto was = place - among.begin();
    undo.push([parent, was, bone = *place] { parent->children.insert(parent->children.begin() + std::min(was, std::ptrdiff_t(parent->children.size())), bone); });
    among.erase(place);
  }
  if (prune) {
    out.kept.emplace();
    for (int i = 0; i < BONE_COUNT; i++) if (used[i] && (cape || !isCape(i)) && (moved[i] || !isHelper(i))) out.kept->push_back(boneName(Bone(i)));
  }
  return out;
}

/** A painted texture at a smaller size: each pixel the mean of the block it stands for. */
Texture shrink(const Texture& tex, int size, bool unit) {
  const int f = int(round(double(tex->width) / size));
  if (tex->data.empty() || f < 2) return tex;
  const int w = tex->width / f, h = tex->height / f;
  auto out = std::make_shared<DataTexture>(*tex);
  out->width = w, out->height = h;
  out->data.assign(size_t(w) * h * 4, 0);
  for (int y = 0; y < h; y++)
    for (int x = 0; x < w; x++) {
      double sum[4] = {};
      for (int j = 0; j < f; j++) for (int i = 0; i < f; i++) for (int c = 0; c < 4; c++) sum[c] += tex->data[((size_t(y) * f + j) * tex->width + size_t(x) * f + i) * 4 + c];
      for (double& s : sum) s /= f * f;
      if (unit) {
        // a normal map: the mean of unit vectors is shorter than one
        const double l = either(hyp(sum[0] - 127.5, sum[1] - 127.5, sum[2] - 127.5), 1);
        for (int c = 0; c < 3; c++) sum[c] = 127.5 + ((sum[c] - 127.5) / l) * 127.5;
      }
      for (int c = 0; c < 4; c++) out->data[(size_t(y) * w + x) * 4 + c] = uint8_t(toInt(round(sum[c])));
    }
  return out;
}

/** Which way a texture runs over a surface, for every vertex, and in a fourth number to which side: three.js's `computeTangents` (MIT: native/src/three/LICENSE). */
Floats tangentsOf(const Geometry& g) {
  const int nv = g.count();
  Floats out(size_t(nv) * 4);
  List<Vec3> tan1(nv), tan2(nv);
  std::vector<bool> used(nv);
  for (size_t j = 0; j + 2 < g.index.size(); j += 3) {
    const uint32_t a = g.index[j], b = g.index[j + 1], c = g.index[j + 2];
    used[a] = used[b] = used[c] = true;
    const Vec3 vA = Vec3().fromArray(g.position, int(a) * 3), vB = Vec3().fromArray(g.position, int(b) * 3).sub(vA), vC = Vec3().fromArray(g.position, int(c) * 3).sub(vA);
    const Vec2 uvA = Vec2().fromArray(g.uv, int(a) * 2), uvB = Vec2().fromArray(g.uv, int(b) * 2).sub(uvA), uvC = Vec2().fromArray(g.uv, int(c) * 2).sub(uvA);
    const double r = 1.0 / (uvB.x * uvC.y - uvC.x * uvB.y);
    // (a triangle that has no area on the texture says nothing)
    if (!std::isfinite(r)) continue;
    const Vec3 sdir = vB.clone().multiplyScalar(uvC.y).addScaledVector(vC, -uvB.y).multiplyScalar(r), tdir = vC.clone().multiplyScalar(uvB.x).addScaledVector(vB, -uvC.x).multiplyScalar(r);
    for (const uint32_t v : {a, b, c}) tan1[v].add(sdir);
    for (const uint32_t v : {a, b, c}) tan2[v].add(tdir);
  }
  for (int v = 0; v < nv; v++) {
    const Vec3 normal = Vec3().fromArray(g.normal, v * 3);
    double w = 0;
    if (used[v]) {
      const Vec3& t = tan1[v];
      const Vec3 along = t.clone().sub(normal.clone().multiplyScalar(normal.dot(t))).normalize();
      w = Vec3().crossVectors(normal, t).dot(tan2[v]) < 0 ? -1 : 1;
      along.toArray(out, v * 4);
      out[size_t(v) * 4 + 3] = float(w);
    }
    // poles have no UV area: give them any unit tangent perpendicular to the normal
    Vec3 t = Vec3().fromArray(out, v * 4);
    if (t.lengthSq() > 0.25 && std::abs(std::abs(w) - 1) < 1e-3 && std::isfinite(t.x + t.y + t.z)) continue;
    t.set(1, 0, 0);
    if (std::abs(normal.x) > 0.9) t.set(0, 1, 0);
    t.addScaledVector(normal, -t.dot(normal)).normalize();
    t.toArray(out, v * 4);
    out[size_t(v) * 4 + 3] = 1;
  }
  return out;
}

/**
 * A shape that moves a few vertices of a mesh (a face, on a character that is one mesh) is written for every
 * vertex of it. Here such accessors become sparse ones, which list only what moves, and the buffer is packed
 * again without the rest.
 */
void sparseShapes(gltf::Document& d) {
  // what each shape moves; it stays as it is where a list would be no smaller
  struct Moves { std::vector<uint32_t> at; Floats by; bool wide = false; };
  std::map<int, Moves> lists;
  List<int> gone;
  for (const int i : d.shapes) {
    const auto& a = d.accessors[i];
    Floats all(size_t(a.count) * 3);
    std::memcpy(all.data(), d.bytes.data() + d.views[*a.view].offset, all.size() * 4);
    Moves m;
    m.wide = a.count > 65535;
    for (int v = 0; v < a.count; v++) if (!(all[v * 3] == 0 && all[v * 3 + 1] == 0 && all[v * 3 + 2] == 0)) m.at.push_back(uint32_t(v));
    // a sparse accessor lists one vertex at least
    if (m.at.empty()) m.at.push_back(0);
    if (m.at.size() * (12 + (m.wide ? 4 : 2)) >= size_t(a.count) * 12) continue;
    for (const uint32_t v : m.at) m.by.insert(m.by.end(), all.begin() + std::ptrdiff_t(v) * 3, all.begin() + std::ptrdiff_t(v) * 3 + 3);
    gone.push_back(*a.view);
    lists.emplace(i, std::move(m));
  }
  if (lists.empty()) return;
  const Bytes bytes = std::move(d.bytes);
  const auto views = std::move(d.views);
  d.bytes.clear(), d.views.clear();
  const auto add = [&](const void* from, size_t length, gltf::Document::View view = {}) {
    d.bytes.resize((d.bytes.size() + 3) & ~size_t(3));
    view.offset = int(d.bytes.size()), view.length = int(length);
    d.bytes.insert(d.bytes.end(), static_cast<const uint8_t*>(from), static_cast<const uint8_t*>(from) + length);
    d.views.push_back(view);
    return int(d.views.size()) - 1;
  };
  std::map<int, int> now;
  for (int i = 0; i < int(views.size()); i++) if (!includes(gone, i)) now[i] = add(bytes.data() + views[i].offset, size_t(views[i].length), views[i]);
  for (int i = 0; i < int(d.accessors.size()); i++) {
    auto& a = d.accessors[i];
    const auto list = lists.find(i);
    if (list == lists.end()) { a.view = now.at(*a.view); continue; }
    const Moves& m = list->second;
    const Words narrow(m.at.begin(), m.at.end());
    const int at = m.wide ? add(m.at.data(), m.at.size() * 4) : add(narrow.data(), narrow.size() * 2);
    a.view.reset();
    a.sparse = {.count = int(m.at.size()), .at = at, .kind = m.wide ? 5125 : 5123, .by = add(m.by.data(), m.by.size() * 4)};
  }
  for (auto& image : d.images) if (image.view) image.view = now.at(*image.view);
  d.bytes.resize((d.bytes.size() + 3) & ~size_t(3));
}

/** The pictures of a game build on its material: they lie in the `GameData`, where a renderer takes them from. */
struct Pictures {
  Texture atlas, made, relief, stuff, glow;
  explicit Pictures(const game::GameData& d) {
    const auto as = [&](const List<uint8_t>& data, const char* name, bool all) {
      auto t = std::make_shared<DataTexture>();
      t->data = data;
      t->width = t->height = all ? d.side : d.small;
      t->name = name;
      t->repeatS = all && !d.sharp, t->repeatT = false;
      return t;
    };
    atlas = as(d.atlas, "flexoid_atlas", true);
    if (d.made) made = as(*d.made, "flexoid_made", false);
    if (d.relief && d.stuff) relief = as(*d.relief, "flexoid_relief", true), stuff = as(*d.stuff, "flexoid_stuff", true);
    if (d.glow) glow = as(*d.glow, "flexoid_glow", false);
  }
};

/** What of a mesh and its material goes into the file, while the export lasts: neither is changed. */
class Dress {
  Flexoid& flexoid;
  const ExportOptions& o;
  std::unordered_map<const Mesh*, gltf::Drawn> drawn;
  std::unordered_map<const Geometry*, std::shared_ptr<const Shape>> shapes;
  std::map<std::pair<const Material*, const game::GameData*>, std::shared_ptr<const Material>> materials;
  std::map<const game::GameData*, Pictures> pictures;
  List<const game::GameData*> builds;
  /** Of a faceted mesh whose triangles have been given corners of their own: its colours, by its geometry, and whether it is a game build's. */
  struct Plain { std::vector<uint16_t> color; int size; bool baked; };
  std::unordered_map<const Geometry*, Plain> plain;
  std::unordered_map<const Material*, std::shared_ptr<Material>> plainly;

  /** The arrays a mesh of a game build was made of, and the build they are of. */
  struct Baked { const game::GameArrays* arrays = nullptr; const game::GameData* of = nullptr; bool glass = false; };
  Baked bakedOf(const Mesh& m) const {
    if (const auto& own = flexoid.gameBuild(); own && dynamic_cast<const SkinnedMesh*>(&m)) {
      if (m.name == GAME_MESHES[0]) return {&own->opaque, own.get()};
      if (m.name == GAME_MESHES[1] && own->glass) return {&*own->glass, own.get(), true};
      if (m.name == GAME_MESHES[2] && own->face) return {&*own->face, own.get()};
    }
    if (m.geometry->hasColor()) return {};
    const Geometry& g = *m.geometry;
    // a thing goes by its name in a pack of props (its parts by theirs), and else by what it looks like
    for (const bool named : {true, false})
      for (const game::GameData* d : builds) {
        if (!d->things) continue;
        for (const game::GameThing& t : *d->things) {
          Str name = t.id;
          std::replace(name.begin(), name.end(), '/', '_');
          if (t.arrays.vertices() == g.count() && t.arrays.index == g.index && (named ? name == m.name : t.arrays.position == g.position)) return {&t.arrays, d};
        }
      }
    return {};
  }

  std::shared_ptr<const Shape> shape(const Mesh& m, const game::GameArrays* baked, bool tangents) {
    auto& had = shapes[m.geometry.get()];
    if (had) return had;
    const Geometry& g = *m.geometry;
    auto s = std::make_shared<Shape>(gltf::shapeOf(g));
    // hairs on a sheet get a place on the hair's tile (what only a renderer of this library reads stays out of a file)
    if (!g.flow.empty()) {
      Floats& at = std::get<Floats>(s->attributes["TEXCOORD_0"].array);
      const double k = (0.0011 / UV_UNIT) * m.material->uvRepeat;
      for (size_t i = 0; i < at.size(); i += 2) if (at[i] >= HAIRS - 4) at[i] = float(std::fmod((at[i] - HAIRS) * k, 64));
    }
    if (const auto own = plain.find(&g); own != plain.end()) {
      s->attributes["COLOR_0"] = {own->second.color, own->second.size, true};
      if (own->second.baked && !g.skinIndex.empty()) {
        Bytes sw;
        for (const float w : g.skinWeight) sw.push_back(uint8_t(round(w * 255.0)));
        s->attributes["JOINTS_0"] = {Bytes(g.skinIndex.begin(), g.skinIndex.end()), 4, false}, s->attributes["WEIGHTS_0"] = {std::move(sw), 4, true};
      }
    }
    if (baked) {
      // its colours, and what it hangs on in the bytes it was baked in
      std::erase_if(s->attributes, [](const auto& a) { return a.first == "JOINTS_0" || a.first == "WEIGHTS_0"; });
      s->attributes["COLOR_0"] = {baked->color, int(baked->color.size()) / max(1, baked->vertices()), true};
      if (!baked->skinIndex.empty()) s->attributes["JOINTS_0"] = {baked->skinIndex, 4, false}, s->attributes["WEIGHTS_0"] = {baked->skinWeight, 4, true};
      // (a shape that turns nothing says so, as three.js wants one for each)
      if (baked->turns) for (Shape::Target& t : s->targets) t.normal.resize(t.position.size());
    }
    // Normal-mapped meshes get explicit tangents for the export (and the matching
    // green-channel sign), so importers do not have to derive a tangent space.
    if (tangents && !g.index.empty()) s->attributes["TANGENT"] = {tangentsOf(g), 4, false};
    return had = std::move(s);
  }

  std::shared_ptr<const Material> material(const Mesh& m, const Baked& baked) {
    auto& had = materials[{m.material.get(), baked.of}];
    if (had) return had;
    const bool face = !flexoid.gameOptions() && m.name == "body_head" && m.parent == flexoid.object.get() && m.material->normalMap;
    if (!baked.of && !face && !m.material->normalMap) return had = m.material;
    auto own = std::make_shared<Material>(*m.material);
    if (baked.of && !baked.glass) {
      const Pictures& p = pictures.try_emplace(baked.of, *baked.of).first->second;
      own->map = p.atlas;
      if (p.made) own->roughnessMap = own->metalnessMap = p.made;
      if (p.relief) own->normalMap = p.relief, own->normalScale = {1, -1}, own->roughnessMap = own->metalnessMap = p.stuff;
      own->emissiveMap = p.glow;
    }
    if (face) {
      if (o.faceResolution && own->map) own->map = shrink(own->map, *o.faceResolution, false);
      own->normalMap = !o.faceNormalMap ? nullptr : o.faceResolution ? shrink(own->normalMap, *o.faceResolution, true) : own->normalMap;
    }
    if (o.tangents && own->normalMap) own->normalScale.y = std::abs(own->normalScale.y);
    return had = std::move(own);
  }

 public:
  Dress(Flexoid& flexoid, const ExportOptions& o) : flexoid(flexoid), o(o) {
    if (const auto& own = flexoid.gameBuild()) builds.push_back(own.get());
    builds.insert(builds.end(), o.lent.begin(), o.lent.end());
  }

  /** A faceted figure's triangles say what they are to this library's own renderer: in a file each has it on all its corners. For as long as the export lasts, that is the mesh's own geometry. */
  void part(Mesh& m, Undo& undo) {
    const Baked baked = bakedOf(m);
    Opt<facet::ForFile> as = facet::facetForFile(*m.geometry, *m.material, baked.arrays);
    if (!as) return;
    std::shared_ptr<Material>& one = plainly[m.material.get()];
    if (!one || baked.glass) one = as->material;
    undo.push([&m, geometry = m.geometry, material = m.material] { m.geometry = geometry, m.material = material; });
    plain[as->geometry.get()] = {std::move(as->color), as->size, baked.arrays != nullptr};
    m.geometry = as->geometry, m.material = one;
  }

  const gltf::Drawn& of(const Mesh& m) {
    gltf::Drawn& is = drawn[&m];
    if (!is.shape) {
      const Baked baked = plain.count(m.geometry.get()) ? Baked() : bakedOf(m);
      is.material = material(m, baked);
      is.shape = shape(m, baked.arrays, o.tangents && is.material->normalMap);
    }
    return is;
  }
  void set(const Piece& p) { drawn[p.mesh] = {p.shape, p.material}; }
  /** The pictures without smaller copies of themselves: what a spot is made of lies in blocks, with nothing between them. */
  List<const DataTexture*> single() const {
    List<const DataTexture*> out;
    for (const auto& [d, p] : pictures) out.push_back(p.made.get()), out.push_back(p.glow.get());
    return out;
  }
};

}  // namespace

std::vector<uint8_t> exportGLTF(Flexoid& flexoid, const ExportOptions& options) {
  List<ClipPtr> clips;
  List<Str> names;
  if (options.animations) names = *options.animations;
  else for (const Str& n : Flexoid::animations()) if (n != "TPose") names.push_back(n);
  for (const Str& n : names) clips.push_back(flexoid.getClip(n));
  clips.insert(clips.end(), options.extraClips.begin(), options.extraClips.end());

  if (options.face) {
    flexoid.expression();
    // a game build is made again with its face shapes, which a worker takes a moment over
    const Later<bool> there = flexoid.ready();
    while (!there.done()) turn(), std::this_thread::yield();
    if (there.error()) throw Refused(*there.error());
  }
  // Export from the rest pose and with a still face, then put the live pose back.
  Undo undo;
  undo.push([o = flexoid.object.get()] { o->updateMatrixWorld(true); });
  for (Joint* b : flexoid.bones) undo.push([b, p = b->position, q = b->quaternion, s = b->scale] { b->position = p, b->quaternion = q, b->scale = s; });
  Object3D& root = *flexoid.object;
  flexoid.resetPose();
  root.updateMatrixWorld(true);
  root.traverse([&](Object3D* o) {
    Mesh* m = dynamic_cast<Mesh*>(o);
    if (!m || m->morphTargetInfluences.empty()) return;
    undo.push([m, shown = m->morphTargetInfluences] { m->morphTargetInfluences = shown; });
    std::fill(m->morphTargetInfluences.begin(), m->morphTargetInfluences.end(), 0);
  });

  Dress dress(flexoid, options);
  root.traverse([&](Object3D* o) { if (Mesh* m = dynamic_cast<Mesh*>(o); m && m->visible) dress.part(*m, undo); });
  List<Piece> skinned;
  for (const auto& child : root.children) {
    const auto* m = dynamic_cast<const SkinnedMesh*>(child.get());
    if (!m || !m->visible) continue;
    const gltf::Drawn& is = dress.of(*m);
    skinned.push_back({m, is.shape, is.material});
  }
  const Opt<game::GameSettings> game = flexoid.gameOptions();
  const bool prune = orElse(options.bones, Str(game && game->bones == "few" ? "used" : "all")) == "used", merge = options.merge && !game;
  Prepared ready;
  List<Object3D*> nodes{flexoid.bones[Root]};
  if (merge || options.quantize || prune) {
    ready = prepare(flexoid, skinned, merge, options.quantize, prune, undo);
    skinned = ready.pieces;
  }
  if (!options.inkIds)
    for (Piece& p : skinned) {
      if (!p.shape->attributes.has("_INKID")) continue;
      auto bare = std::make_shared<Shape>(*p.shape);
      std::erase_if(bare->attributes, [](const auto& a) { return a.first == "_INKID"; });
      p.shape = bare;
    }
  for (const Piece& p : skinned) dress.set(p);
  // a file of clips to share holds nothing of one outfit: no place to keep things, nothing in a hand
  if (options.skeletonOnly) {
    const auto hide = [&](Object3D* o) {
      if (!o->visible) return;
      o->visible = false;
      undo.push([o] { o->visible = true; });
    };
    for (const auto& [id, c] : flexoid.carry) hide(c.node);
    for (const Hand h : SIDES) for (const auto& o : flexoid.grips[h]->children) hide(o.get());
  } else {
    for (const Piece& p : skinned) nodes.push_back(const_cast<SkinnedMesh*>(p.mesh));
    for (const auto& o : root.children) if (o.get() != flexoid.bones[Root] && !dynamic_cast<const SkinnedMesh*>(o.get())) nodes.push_back(o.get());
  }
  if (ready.kept) {
    List<Str>& kept = *ready.kept;
    // a file of clips to share serves characters with a cape too, and whatever they hang at the hip or on the back
    if (options.skeletonOnly) for (int i = 0; i < BONE_COUNT; i++) if ((isCape(i) || isHelper(i)) && !includes(kept, boneName(Bone(i)))) kept.push_back(boneName(Bone(i)));
    // the grip points turn with their hands' tools, and what a clip says of itself (its moments, its seat) goes with it
    for (const Hand h : SIDES) kept.push_back(gripName(h));
    for (ClipPtr& c : clips) {
      auto own = std::make_shared<AnimationClip>(*c);
      std::erase_if(own->tracks, [&](const KeyframeTrack& t) { return !includes(kept, t.name.substr(0, t.name.find('.'))); });
      c = own;
    }
  }
  // what a game needs to share clips between bodies (see exportClips)
  const Str stance = extrasOf(flexoid.stance());
  // (skeleton first, then the meshes, all as scene roots: the layout Blender and game engines expect)
  gltf::Options o{
    .drawn = [&](const Mesh& m) { return dress.of(m); },
    .node = [&](const Object3D& object) { return &object == flexoid.bones[Root] ? stance : extrasOf(object); },
    .material = [](const Material& m) { return extrasOf(m); },
    .clip = [](const AnimationClip& c) { return extrasOf(c); },
    .animations = std::move(clips),
    .inText = !options.binary,
  };
  // (what is in a hand or on a carry point is looked at before anything is written, so that its pictures are known)
  for (Object3D* n : nodes) n->traverse([&](Object3D* at) { if (const Mesh* m = dynamic_cast<const Mesh*>(at)) dress.of(*m); });
  o.single = dress.single();
  gltf::Document file = gltf::write(nodes, o);
  if (!options.binary) return bytesOf(file.text());
  if (options.sparse) sparseShapes(file);
  return file.glb();
}

std::vector<uint8_t> exportGLB(Flexoid& flexoid, ExportOptions options) {
  options.binary = true;
  return exportGLTF(flexoid, options);
}

std::vector<uint8_t> exportClips(Flexoid& flexoid, const ExportClipsOptions& options) {
  return exportGLTF(flexoid, {.animations = options.animations, .extraClips = options.extraClips, .tangents = false, .bones = options.bones, .skeletonOnly = true});
}

}  // namespace fx
