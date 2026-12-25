#include "hologram.h"

#include "host.h"
#include "userdata.h"

namespace fx {

Hologram::Hologram(const HologramOptions& o) : color(o.color), sheer(o.sheer), own(o.own), glow(o.glow), lines(o.lines), drift(o.drift), flicker(o.flicker), time(o.time) {}

List<std::shared_ptr<Material>> Hologram::materials() const {
  List<std::shared_ptr<Material>> out;
  for (const auto& m : held) if (auto is = m.lock()) out.push_back(std::move(is));
  return out;
}

bool Hologram::holds(const Material* m) const {
  return std::any_of(held.begin(), held.end(), [&](const auto& h) { return h.lock().get() == m && m; });
}

Hologram& Hologram::add(Object3D* what) {
  // (what a change has thrown away since)
  std::erase_if(held, [](const auto& m) { return m.expired(); });
  std::erase_if(shown, [&](const Shown& s) {
    const auto mesh = std::dynamic_pointer_cast<Mesh>(s.object.lock());
    return !mesh || !holds(mesh->material.get());
  });
  what->traverse([&](Object3D* o) {
    const Mesh* mesh = dynamic_cast<const Mesh*>(o);
    if (!mesh || !mesh->material) return;
    if (std::none_of(shown.begin(), shown.end(), [&](const Shown& s) { return s.object.lock().get() == o; })) {
      shown.push_back({o->weak_from_this(), o->castShadow, saidBy(o).noInk});
      o->castShadow = false;
      said(o).noInk = "all";
    }
    if (!holds(mesh->material.get())) held.push_back(mesh->material);
  });
  return *this;
}

void Hologram::back(const Shown& s) {
  const auto o = s.object.lock();
  if (!o) return;
  o->castShadow = s.castShadow;
  said(o.get()).noInk = s.noInk;
  if (const Mesh* mesh = dynamic_cast<const Mesh*>(o.get())) drop(mesh->material.get());
}

Hologram& Hologram::remove(Object3D* what) {
  what->traverse([&](Object3D* o) {
    const auto s = std::find_if(shown.begin(), shown.end(), [&](const Shown& s) { return s.object.lock().get() == o; });
    if (s == shown.end()) return;
    back(*s);
    shown.erase(s);
  });
  return *this;
}

Hologram& Hologram::remove() {
  for (const Shown& s : shown) back(s);
  shown.clear();
  held.clear();
  return *this;
}

void Hologram::drop(const Material* m) {
  std::erase_if(held, [&](const auto& h) { return h.lock().get() == m; });
}

HologramLight Hologram::light() const {
  // (the time is kept small: a shader has not the digits for a game that has been open all day)
  return {color, sheer, own, glow, max(1e-4, lines), drift, flicker, std::fmod(time ? *time : now() / 1000, 3600)};
}

}  // namespace fx
