// What somebody else knows of an object of the scene, for as long as that object is there: a `WeakMap<Object3D, T>` in
// TypeScript. (What an object says of itself is its `userData`.) It goes by the object and not by its address alone, which
// another object may have by then. Several threads may ask at once, each for objects of its own.
#pragma once
#include <mutex>

#include "scene.h"

namespace fx {

template <class T> class WeakMap {
  struct Entry { std::weak_ptr<const Object3D> of; T value; };
  std::unordered_map<const Object3D*, Entry> all;
  std::mutex door;
  /** At how many entries those whose object is gone are next thrown out. */
  size_t full = 64;

 public:
  /** What is known of an object, or null. It stays in its place until it is erased. */
  T* find(const Object3D* o) {
    const std::lock_guard lock(door);
    const auto e = all.find(o);
    return e == all.end() || e->second.of.expired() ? nullptr : &e->second.value;
  }
  /** The same, made where there is nothing. */
  T& operator[](const Object3D* o) {
    const std::lock_guard lock(door);
    const auto e = all.find(o);
    if (e != all.end() && !e->second.of.expired()) return e->second.value;
    if (all.size() >= full) std::erase_if(all, [](const auto& known) { return known.second.of.expired(); }), full = 2 * all.size() + 64;
    return (all[o] = Entry{o->weak_from_this(), T()}).value;
  }
  void erase(const Object3D* o) {
    const std::lock_guard lock(door);
    all.erase(o);
  }
};

}  // namespace fx
