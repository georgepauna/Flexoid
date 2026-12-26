#include "materials.h"

#include "real.h"

namespace fx {

Str bareNails(std::string_view skin) {
  static const Color NAIL_BARE("#f4d3c8");
  return "#" + Color(skin).lerp(NAIL_BARE, 0.42).getHexString();
}

/** Painted, matte surfaces: the comic look comes from the inked textures and the outlines, so the lighting model stays simple and exports as plain glTF PBR. */
struct Look { std::string_view kind; double roughness, metalness; };
static constexpr Look LOOK[] = {
  {"cloth", 0.95, 0},
  {"camo", 0.95, 0},
  {"stripe", 0.95, 0},
  {"check", 1, 0},
  {"braid", 1, 0},
  {"denim", 0.95, 0},
  {"knit", 1, 0},
  {"felt", 1, 0},
  {"straw", 0.9, 0},
  {"leather", 0.7, 0},
  {"rubber", 0.85, 0},
  {"metal", 0.5, 0.55},
  {"mail", 0.58, 0.45},
  {"skin", 0.8, 0},
  {"hair", 0.7, 0},
  {"fur", 1, 0},
  {"glass", 0.12, 0.1},
  {"plastic", 0.45, 0},
  // matte: the catch-light is painted on, and a glossy ball turns white seen from the side
  {"eye", 0.8, 0},
  {"glow", 0.4, 0},
};

Color weathered(std::string_view color, std::string_view kind, double level) {
  static const Color DUST("#8f8069"), RUST("#6b4630");
  Color c(color);
  const int l = static_cast<int>(min(3.0, max(0.0, round(level))));
  if (!l || kind == "skin" || kind == "hair" || kind == "eye") return c;
  const double luma = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const Color grey(luma, luma, luma);
  if (kind == "metal" || kind == "mail") return c.lerp(grey, V4{0, 0.1, 0.2, 0.3}[l]).lerp(RUST, V4{0, 0.1, 0.24, 0.38}[l]).multiplyScalar(V4{1, 0.93, 0.84, 0.75}[l]);
  if (kind == "glow") return c.lerp(grey, V4{0, 0.05, 0.15, 0.3}[l]).multiplyScalar(V4{1, 0.9, 0.7, 0.45}[l]);
  const double k = kind == "leather" || kind == "rubber" || kind == "plastic" || kind == "glass" ? 0.65 : 1;
  return c.lerp(grey, k * V4{0, 0.14, 0.28, 0.4}[l]).lerp(DUST, k * V4{0, 0.07, 0.16, 0.25}[l]).multiplyScalar(V4{1, 0.97, 0.92, 0.86}[l]);
}

std::shared_ptr<Material> makeMaterial(std::string_view name, std::string_view kind, std::string_view color, const MaterialOptions& o) {
  const Look* look = &LOOK[0];
  for (const Look& l : LOOK) if (l.kind == kind) look = &l;
  const int wear = static_cast<int>(min(3.0, max(0.0, round(o.wear))));
  const auto m = std::make_shared<Material>();
  m->name = name;
  m->color = weathered(color, kind, wear);
  m->roughness = look->roughness;
  m->metalness = look->metalness;
  m->doubleSide = !(kind == "skin" || kind == "eye");
  const SurfaceKind how = surfaceKind(o.surface);
  const double real = photoOf(o.surface);
  const bool grain = real > 0, drawn = how == SurfaceKind::painted || how == SurfaceKind::flat;
  // (hatching gives way in steps, so that a crowd shares a few tiles)
  // (a cartoon has no grain, only what is a pattern or a stain)
  const bool plain = how == SurfaceKind::faceted || (how == SurfaceKind::flat && !wear && kind != "stripe" && kind != "check" && kind != "camo" && kind != "mail");
  const TextureSet* tx = !o.textures || plain ? nullptr : grain ? realTextures(kind, wear) : getTextures(kind, wear, drawn ? (kind == "hair" || kind == "fur" ? 0.6 : 0) : 1 - round(realOf(o.surface) * 4) / 4);
  if (tx) m->map = tx->map;
  if (tx && tx->normalMap) {
    m->normalMap = tx->normalMap;
    m->normalScale.set(1, -1);
    m->roughnessMap = m->metalnessMap = tx->roughnessMap;
    m->roughness = kind == "skin" ? 0.56 : 1;
    m->metalness = kind == "metal" || kind == "mail" ? 1 : 0;
  }
  if (kind == "glass" && o.opacity < 1) {
    m->transparent = true;
    // drawn once, both faces together: a renderer that draws a pane's back and front apart sets it up anew for each, every frame
    m->forceSinglePass = true;
    // dusty glass lets less through
    m->opacity = min(1.0, o.opacity + 0.06 * wear);
    m->depthWrite = false;
  }
  if (kind == "glow") {
    m->emissive = weathered(color, kind, wear);
    m->emissiveIntensity = 1.4 * V4{1, 0.85, 0.55, 0.3}[wear];
  }
  if (drawn && kind != "glass" && kind != "glow") m->shading = how == SurfaceKind::flat ? Shading::flat : Shading::painted;
  // (what a facet is made of is told by its colour and its tone, not by a gleam)
  if (how == SurfaceKind::faceted) {
    m->shading = Shading::facet;
    if (kind != "glass") m->roughness = 1, m->metalness = 0;
  }
  if (grain && kind == "skin") m->shading = Shading::skin, m->shadowBothSides = true;
  if (grain && kind == "hair") m->shading = Shading::hair, m->alphaToCoverage = true, m->flows = true;
  // painted shading is baked into the vertex colours (see paintShading); smooth, shiny and lit kinds stay clean
  const double paint = kind == "eye" || kind == "glass" || kind == "glow" ? 0 : kind == "plastic" ? 0.6 : 1;
  if (paint > 0) m->vertexColors = true;
  // (light does by itself most of what the paint is there to say)
  m->paint = paint * (how == SurfaceKind::flat ? 0.3 : 1 - 0.6 * real);
  m->kind = kind;
  m->wear = wear;
  m->uvRepeat = tx ? tx->repeat : fx::uvRepeat(kind);
  return m;
}

}  // namespace fx
