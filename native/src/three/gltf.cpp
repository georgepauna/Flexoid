#include "gltf.h"

#include "../json.h"
#include "../png.h"

namespace fx::gltf {

namespace {

// WebGL's numbers for the kinds of numbers, of buffers and of ways to look a picture up
constexpr int BYTES = 5121, SHORTS = 5122, WORDS = 5123, WHOLES = 5125, FLOATS = 5126;
constexpr int VERTICES = 34962, INDEX = 34963;
constexpr int LINEAR = 9729, MIPS = 9987, REPEAT = 10497, CLAMP = 33071;

template <class T> constexpr int kindOf = std::is_same_v<T, float> ? FLOATS : std::is_same_v<T, uint8_t> ? BYTES : std::is_same_v<T, int16_t> ? SHORTS : std::is_same_v<T, uint16_t> ? WORDS : WHOLES;
constexpr size_t pad4(size_t n) { return (n + 3) & ~size_t(3); }
const char* typeOf(int size) { return size == 1 ? "SCALAR" : size == 2 ? "VEC2" : size == 3 ? "VEC3" : size == 4 ? "VEC4" : size == 9 ? "MAT3" : "MAT4"; }

/** The normals, each of them as long as a normal is, where one of them is not. */
Opt<Attribute> normalized(const Attribute& normal) {
  const double unit = std::holds_alternative<std::vector<int16_t>>(normal.array) ? 32767 : 1;
  return std::visit([&](const auto& from) -> Opt<Attribute> {
    const auto at = [&](size_t i) { return Vec3(max(from[i] / unit, -1), max(from[i + 1] / unit, -1), max(from[i + 2] / unit, -1)); };
    bool right = true;
    for (size_t i = 0; i < from.size() && right; i += 3) right = !(std::abs((unit == 1 ? Vec3(from[i], from[i + 1], from[i + 2]) : at(i)).length() - 1.0) > 0.0005);
    if (right) return {};
    auto to = from;
    for (size_t i = 0; i < to.size(); i += 3) {
      Vec3 v = unit == 1 ? Vec3(from[i], from[i + 1], from[i + 2]) : at(i);
      if (v.x == 0 && v.y == 0 && v.z == 0) v.x = 1;
      else v.normalize();
      for (int c = 0; c < 3; c++) {
        const double n = c == 0 ? v.x : c == 1 ? v.y : v.z;
        to[i + c] = static_cast<std::decay_t<decltype(to[0])>>(unit == 1 ? n : round(n * unit));
      }
    }
    return Attribute{std::move(to), normal.size, normal.normalized};
  }, normal.array);
}

class Writer {
  const Options& o;
  bool moves;
  Document d;
  std::unordered_map<const Object3D*, int> nodeOf;
  struct Known { Named<int> attributes; Opt<int> index; };
  std::unordered_map<const Shape*, Known> known;
  std::map<std::pair<const Shape*, const Material*>, int> meshes;
  std::map<std::pair<const Material*, bool>, int> materials;
  struct Look { const DataTexture* of; bool x, y; auto operator<=>(const Look&) const = default; };
  std::map<Look, int> textures;
  List<const SkinnedMesh*> skins;
  /** Pictures wait until the material that asks for them is done with its mesh's arrays: they are held here for as long as they are looked up by where they are. */
  List<std::shared_ptr<const void>> kept;

 public:
  Writer(const Options& o, bool moves) : o(o), moves(moves) {}

  Document run(const List<Object3D*>& roots) {
    begin("scenes"), begin("scene");
    for (Object3D* r : roots) if (r->visible) d.scene.push_back(node(r));
    for (const SkinnedMesh* m : skins) skin(*m);
    for (const auto& clip : o.animations) if (!roots.empty()) animation(*clip, *roots[0]);
    return std::move(d);
  }

 private:
  void begin(const char* name) { if (!includes(d.order, name)) d.order.push_back(name); }
  int add(const char* list, Str json) {
    begin(list);
    auto& to = d.made[list];
    to.push_back(std::move(json));
    return int(to.size()) - 1;
  }
  static void use(List<Str>& all, const char* extension) { if (!includes(all, extension)) all.push_back(extension); }

  /** Bytes at the end of the buffer, filled up to a multiple of four. */
  int view(const void* from, size_t bytes, Opt<int> target = {}, Opt<int> stride = {}) {
    begin("bufferViews"), begin("buffers");
    const size_t at = d.bytes.size();
    d.bytes.resize(at + pad4(bytes));
    if (bytes) std::memcpy(d.bytes.data() + at, from, bytes);
    d.views.push_back({int(at), int(pad4(bytes)), target, stride});
    return int(d.views.size()) - 1;
  }

  /** `target`: what the numbers are of, vertices or an index; nothing for other lists. Nothing comes of an empty one. */
  template <class T> Opt<int> accessor(const std::vector<T>& all, int size, bool normalized = false, Opt<int> target = {}) {
    const size_t count = all.size() / size;
    if (!count) return {};
    Document::Accessor a;
    a.kind = kindOf<T>, a.count = int(count), a.type = typeOf(size), a.normalized = normalized;
    a.min.assign(size, INF), a.max.assign(size, -INF);
    for (size_t i = 0; i < count * size; i++) {
      double &low = a.min[i % size], &high = a.max[i % size];
      const double v = all[i];
      if (std::isnan(v)) low = high = v;
      else if (v < low) low = v;
      if (v > high) high = v;
    }
    const size_t one = size * sizeof(T), wide = target == VERTICES ? pad4(one) : one;
    if (wide == one) a.view = view(all.data(), count * one, target, target == VERTICES ? Opt<int>(int(wide)) : Opt<int>());
    else {
      // (each vertex begins at a multiple of four)
      std::vector<uint8_t> spread(count * wide);
      for (size_t i = 0; i < count; i++) std::memcpy(spread.data() + i * wide, all.data() + i * size, one);
      a.view = view(spread.data(), spread.size(), target, int(wide));
    }
    begin("accessors");
    d.accessors.push_back(std::move(a));
    return int(d.accessors.size()) - 1;
  }
  Opt<int> accessor(const Attribute& a, int target) {
    return std::visit([&](const auto& all) { return accessor(all, a.size, a.normalized, target); }, a.array);
  }

  /** Whole numbers where glTF by itself has only fractions. */
  void quantized(std::string_view name, const Attribute& a) {
    const bool vector = name == "POSITION" || startsWith(name, "TEXCOORD"), turn = name == "NORMAL" || name == "TANGENT";
    const bool bytes = std::holds_alternative<std::vector<uint8_t>>(a.array), words = std::holds_alternative<std::vector<uint16_t>>(a.array), shorts = std::holds_alternative<std::vector<int16_t>>(a.array);
    if (!(shorts && (vector || (turn && a.normalized))) && !((bytes || words) && (name == "POSITION" || (vector && !a.normalized)))) return;
    use(d.extensionsUsed, "KHR_mesh_quantization");
    use(d.extensionsRequired, "KHR_mesh_quantization");
  }

  int texture(const Texture& map, bool flipX = false, bool flipY = false) {
    const Look look{map.get(), flipX, flipY};
    if (const auto was = textures.find(look); was != textures.end()) return was->second;
    kept.push_back(map);
    begin("textures"), begin("images");
    const std::vector<uint8_t>* pixels = &map->data;
    std::vector<uint8_t> flipped;
    if (flipX || flipY) {
      flipped = map->data;
      for (size_t i = 0; i < flipped.size(); i += 4) {
        if (flipX) flipped[i] = uint8_t(255 - flipped[i]);
        if (flipY) flipped[i + 1] = uint8_t(255 - flipped[i + 1]);
      }
      pixels = &flipped;
    }
    const std::vector<uint8_t> png = encodePNG(*pixels, map->width, map->height);
    Document::Picture image;
    if (o.inText) image.uri = "data:image/png;base64," + base64(png);
    else image.view = view(png.data(), png.size());
    d.images.push_back(std::move(image));
    const int source = int(d.images.size()) - 1;
    Json s, t;
    s.open().field("magFilter", LINEAR).field("minFilter", includes(o.single, map.get()) ? LINEAR : MIPS);
    s.field("wrapS", map->repeatS ? REPEAT : CLAMP).field("wrapT", map->repeatT ? REPEAT : CLAMP).close();
    t.open().field("sampler", add("samplers", s.out)).field("source", source);
    if (!map->name.empty()) t.field("name", map->name);
    return textures[look] = add("textures", t.close().out);
  }

  int material(const std::shared_ptr<const Material>& of, bool tangents) {
    const Material& m = *of;
    const std::pair key{of.get(), m.normalMap && tangents};
    if (const auto was = materials.find(key); was != materials.end()) return was->second;
    kept.push_back(of);
    begin("materials");
    Json j;
    j.open().key("pbrMetallicRoughness").open();
    if (!(m.color.r == 1 && m.color.g == 1 && m.color.b == 1 && m.opacity == 1)) j.field("baseColorFactor", V4{m.color.r, m.color.g, m.color.b, m.opacity});
    j.field("metallicFactor", m.metalness).field("roughnessFactor", m.roughness);
    const auto map = [&](const char* name, int index, double scale = 1) {
      j.key(name).open().field("index", index).field("texCoord", 0);
      if (scale != 1) j.field("scale", scale);
      j.close();
    };
    if (m.roughnessMap) map("metallicRoughnessTexture", texture(m.roughnessMap));
    if (m.map) map("baseColorTexture", texture(m.map));
    j.close();
    if (max(m.emissive.r, m.emissive.g, m.emissive.b) > 0) j.field("emissiveFactor", V3{m.emissive.r, m.emissive.g, m.emissive.b});
    if (m.emissiveMap) map("emissiveTexture", texture(m.emissiveMap));
    // glTF has one strength for both ways and no sign: a sign goes into the picture, and so does the other way round green is without tangents
    if (m.normalMap) map("normalTexture", texture(m.normalMap, m.normalScale.x < 0, tangents ? m.normalScale.y < 0 : m.normalScale.y > 0), std::abs(m.normalScale.x));
    if (m.transparent) j.field("alphaMode", "BLEND");
    else if (m.alphaTest > 0) j.field("alphaMode", "MASK").field("alphaCutoff", m.alphaTest);
    if (m.doubleSide) j.field("doubleSided", true);
    if (!m.name.empty()) j.field("name", m.name);
    if (const Str said = o.material ? o.material(m) : Str(); !said.empty()) j.key("extras").raw(said);
    if (m.emissiveIntensity != 1) {
      j.key("extensions").open().key("KHR_materials_emissive_strength").open().field("emissiveStrength", m.emissiveIntensity).close().close();
      use(d.extensionsUsed, "KHR_materials_emissive_strength");
    }
    return materials[key] = add("materials", j.close().out);
  }

  Opt<int> mesh(const Mesh& m) {
    const Drawn is = o.drawn(m);
    const Shape& s = *is.shape;
    const std::pair key{is.shape.get(), is.material.get()};
    if (const auto was = meshes.find(key); was != meshes.end()) return was->second;
    kept.push_back(is.shape);
    Known& k = known[is.shape.get()];
    if (k.attributes.empty())
      for (const auto& [name, a] : s.attributes) {
        const Opt<Attribute> right = name == "NORMAL" ? normalized(a) : Opt<Attribute>();
        const Opt<int> at = accessor(right ? *right : a, VERTICES);
        if (!at) continue;
        if (name[0] != '_') quantized(name, a);
        k.attributes[name] = *at;
      }
    if (k.attributes.empty()) return {};
    Json targets, primitive;
    targets.openList();
    for (const Shape::Target& t : s.targets) {
      targets.open();
      const auto moved = [&](const char* name, const Floats& by) {
        if (by.empty()) return;
        const int at = *accessor(by, 3, false, VERTICES);
        d.shapes.push_back(at);
        targets.field(name, at);
      };
      moved("POSITION", t.position), moved("NORMAL", t.normal);
      targets.close();
    }
    targets.closeList();
    primitive.open().field("mode", 4).field("attributes", k.attributes);
    if (!s.said.empty()) primitive.key("extras").raw(s.said);
    if (!s.targets.empty()) primitive.key("targets").raw(targets.out);
    if (!k.index) k.index = accessor(s.index, INDEX);
    primitive.field("indices", k.index);
    primitive.field("material", material(is.material, s.attributes.has("TANGENT"))).close();
    Json j;
    j.open();
    if (!s.targets.empty()) {
      const auto& now = m.morphTargetInfluences;
      Doubles weights(s.targets.size());
      for (size_t i = 0; i < weights.size() && i < now.size(); i++) weights[i] = now[i];
      List<Str> names;
      for (const Shape::Target& t : s.targets) names.push_back(t.name);
      j.field("weights", weights).key("extras").open().field("targetNames", names).close();
    }
    j.key("primitives").openList().raw(primitive.out).closeList().close();
    return meshes[key] = add("meshes", j.out);
  }

  int node(Object3D* object) {
    begin("nodes");
    Json j;
    j.open();
    const Vec3 &p = object->position, &s = object->scale;
    const Quat& q = object->quaternion;
    if (moves) {
      // only these can be moved by a clip, and not a matrix
      if (!(q.x == 0 && q.y == 0 && q.z == 0 && q.w == 1)) j.field("rotation", V4{q.x, q.y, q.z, q.w});
      if (!(p.x == 0 && p.y == 0 && p.z == 0)) j.field("translation", V3{p.x, p.y, p.z});
      if (!(s.x == 1 && s.y == 1 && s.z == 1)) j.field("scale", V3{s.x, s.y, s.z});
    } else {
      object->updateMatrix();
      const auto& e = object->matrix.elements;
      bool still = true;
      for (int i = 0; i < 16; i++) still = still && e[i] == (i % 5 ? 0 : 1);
      if (!still) j.field("matrix", e);
    }
    if (!object->name.empty()) j.field("name", object->name);
    if (const Str said = o.node ? o.node(*object) : Str(); !said.empty()) j.key("extras").raw(said);
    if (const Mesh* m = dynamic_cast<const Mesh*>(object)) {
      j.field("mesh", mesh(*m));
      if (const auto* skinned = dynamic_cast<const SkinnedMesh*>(m)) skins.push_back(skinned);
    }
    const int index = int(d.nodes.size());
    d.nodes.push_back({j.out, {}, {}});
    nodeOf[object] = index;
    for (const auto& child : object->children) {
      if (!child->visible) continue;
      const int at = node(child.get());
      d.nodes[index].children.push_back(at);
    }
    return index;
  }

  void skin(const SkinnedMesh& m) {
    if (!m.skeleton || m.skeleton->bones.empty()) return;
    const Skeleton& of = *m.skeleton;
    Floats back;
    back.reserve(of.bones.size() * 16);
    Json joints;
    joints.openList();
    for (size_t i = 0; i < of.bones.size(); i++) {
      // (a bone that is not in the file is a null in the list, as three.js has it)
      const auto at = nodeOf.find(of.bones[i]);
      if (at == nodeOf.end()) joints.null();
      else joints.value(at->second);
      const Mat4 inverse = of.boneInverses[i].clone().multiply(m.bindMatrix);
      for (const double e : inverse.elements) back.push_back(float(e));
    }
    joints.closeList();
    begin("skins");
    Json j;
    j.open().field("inverseBindMatrices", accessor(back, 16)).key("joints").raw(joints.out);
    if (const auto root = nodeOf.find(of.bones[0]); root != nodeOf.end()) j.field("skeleton", root->second);
    d.nodes[nodeOf.at(&m)].skin = add("skins", j.close().out);
  }

  void animation(const AnimationClip& clip, Object3D& root) {
    begin("animations");
    Json samplers, channels;
    samplers.openList(), channels.openList();
    int count = 0;
    for (const KeyframeTrack& t : clip.tracks) {
      const size_t dot = t.name.rfind('.');
      if (dot == Str::npos || t.times.empty()) continue;
      const Str property = t.name.substr(dot + 1);
      const char* path = property == "position" ? "translation" : property == "quaternion" ? "rotation" : property == "scale" ? "scale" : nullptr;
      Object3D* moved = root.getObjectByName(std::string_view(t.name).substr(0, dot));
      if (!moved || !path) continue;
      samplers.open().field("input", accessor(t.times, 1)).field("output", accessor(t.values, t.getValueSize())).field("interpolation", "LINEAR").close();
      channels.open().field("sampler", count++).key("target").open();
      if (const auto at = nodeOf.find(moved); at != nodeOf.end()) channels.field("node", at->second);
      channels.field("path", path).close().close();
    }
    Json j;
    j.open().field("name", clip.name.empty() ? "clip_" + std::to_string(d.made["animations"].size()) : clip.name);
    j.key("samplers").raw(samplers.closeList().out).key("channels").raw(channels.closeList().out);
    if (const Str said = o.clip ? o.clip(clip) : Str(); !said.empty()) j.key("extras").raw(said);
    add("animations", j.close().out);
  }

 public:
  static Str base64(const std::vector<uint8_t>& bytes) {
    static constexpr char DIGITS[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    Str out;
    out.reserve((bytes.size() + 2) / 3 * 4);
    for (size_t i = 0; i < bytes.size(); i += 3) {
      const size_t left = bytes.size() - i;
      const uint32_t n = uint32_t(bytes[i]) << 16 | (left > 1 ? uint32_t(bytes[i + 1]) << 8 : 0) | (left > 2 ? uint32_t(bytes[i + 2]) : 0);
      out += DIGITS[n >> 18];
      out += DIGITS[n >> 12 & 63];
      out += left > 1 ? DIGITS[n >> 6 & 63] : '=';
      out += left > 2 ? DIGITS[n & 63] : '=';
    }
    return out;
  }
};

}  // namespace

int Attribute::count() const { return std::visit([&](const auto& a) { return int(a.size()) / size; }, array); }

Shape shapeOf(const Geometry& g) {
  Shape s;
  const auto put = [&](const char* name, const auto& all, int size, bool normalized = false) { if (!all.empty()) s.attributes[name] = {all, size, normalized}; };
  put("POSITION", g.position, 3);
  put("NORMAL", g.normal, 3);
  put("TEXCOORD_0", g.uv, 2);
  put("_INKID", g.inkId, 1);
  if (!g.color8.empty()) put("COLOR_0", g.color8, 3, true);
  else put("COLOR_0", g.color, 3);
  put("JOINTS_0", g.skinIndex, 4);
  put("WEIGHTS_0", g.skinWeight, 4);
  if (g.wide) s.index = {g.index, 1};
  else s.index = {std::vector<uint16_t>(g.index.begin(), g.index.end()), 1};
  // (one without a name goes by its number)
  for (const Morph& m : g.morphs) s.targets.push_back({m.name.empty() ? std::to_string(s.targets.size()) : m.name, m.position, m.normal});
  if (g.userData.ownShade || g.userData.bareSkin) {
    Json j;
    j.open();
    if (g.userData.ownShade) j.field("ownShade", true);
    if (g.userData.bareSkin) j.field("bareSkin", true);
    s.said = j.close().out;
  }
  return s;
}

Str Document::json(bool withBuffer) const {
  Json j;
  j.open().key("asset").raw(R"({"version":"2.0","generator":"THREE.GLTFExporter r187"})");
  for (const Str& name : order) {
    j.key(name);
    if (name == "scenes") {
      j.openList().open().field("name", "AuxScene");
      if (!scene.empty()) j.field("nodes", scene);
      j.close().closeList();
    } else if (name == "scene") j.value(0);
    else if (name == "nodes") {
      j.openList();
      for (const Node& n : nodes) {
        // (written but for its end, which is what came after it)
        Str one = n.said;
        const auto field = [&](const Str& text) { one += (one.size() > 1 ? "," : "") + text; };
        if (!n.children.empty()) field("\"children\":" + stringify(n.children));
        if (n.skin) field("\"skin\":" + std::to_string(*n.skin));
        j.raw(one + "}");
      }
      j.closeList();
    } else if (name == "bufferViews") {
      j.openList();
      for (const View& v : views) j.open().field("buffer", 0).field("byteOffset", v.offset).field("byteLength", v.length).field("target", v.target).field("byteStride", v.stride).close();
      j.closeList();
    } else if (name == "buffers") {
      j.openList().open().field("byteLength", double(bytes.size()));
      if (withBuffer) j.field("uri", "data:application/octet-stream;base64," + Writer::base64(bytes));
      j.close().closeList();
    } else if (name == "accessors") {
      j.openList();
      for (const Accessor& a : accessors) {
        j.open().field("bufferView", a.view).field("componentType", a.kind).field("count", a.count).field("max", a.max).field("min", a.min).field("type", a.type);
        if (a.normalized) j.field("normalized", true);
        if (a.sparse) {
          j.key("sparse").open().field("count", a.sparse->count);
          j.key("indices").open().field("bufferView", a.sparse->at).field("componentType", a.sparse->kind).close();
          j.key("values").open().field("bufferView", a.sparse->by).close().close();
        }
        j.close();
      }
      j.closeList();
    } else if (name == "images") {
      j.openList();
      for (const Picture& p : images) {
        j.open().field("mimeType", "image/png").field("bufferView", p.view);
        if (!p.uri.empty()) j.field("uri", p.uri);
        j.close();
      }
      j.closeList();
    } else {
      j.openList();
      if (const List<Str>* all = made.find(name)) for (const Str& one : *all) j.raw(one);
      j.closeList();
    }
  }
  if (!extensionsUsed.empty()) j.field("extensionsUsed", extensionsUsed);
  if (!extensionsRequired.empty()) j.field("extensionsRequired", extensionsRequired);
  return j.close().out;
}

std::vector<uint8_t> Document::glb() const {
  const Str text = json(false);
  const size_t head = pad4(text.size()), body = pad4(bytes.size());
  std::vector<uint8_t> out;
  out.reserve(28 + head + body);
  const auto put = [&](uint32_t n) { for (int i = 0; i < 4; i++) out.push_back(uint8_t(n >> (8 * i))); };
  put(0x46546c67), put(2), put(uint32_t(28 + head + body));
  put(uint32_t(head)), put(0x4e4f534a);
  out.insert(out.end(), text.begin(), text.end());
  out.resize(20 + head, ' ');
  put(uint32_t(body)), put(0x004e4942);
  out.insert(out.end(), bytes.begin(), bytes.end());
  out.resize(28 + head + body);
  return out;
}

Document write(const List<Object3D*>& roots, const Options& options) {
  // (with several roots three.js is given a list of clips for each of them, and takes that for clips)
  return Writer(options, roots.size() > 1 || !options.animations.empty()).run(roots);
}

}  // namespace fx::gltf
