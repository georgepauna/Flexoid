#include "keep.h"

#include <mutex>

namespace fx::animals::keeping {

namespace {
/** As many bodies as are remembered: the oldest is let go of. */
constexpr size_t MOST = 160;
struct Store { std::mutex lock; Named<std::shared_ptr<void>> all; };
/** (an animal may be built by one thread and painted again by another) */
Store& store() { static Store s; return s; }
}  // namespace

Str keyOf(std::string_view id, const Traits& t) {
  Str key(id);
  for (const auto& [name, v] : t.body) key += "|" + name + "=" + text(v);
  for (const auto& [name, v] : t.options) key += "|" + name + "=" + v;
  return key + "|" + text(t.toon);
}

void put(const Str& key, std::shared_ptr<void> what) {
  Store& s = store();
  const std::scoped_lock held(s.lock);
  s.all[key] = std::move(what);
  if (s.all.size() > MOST) s.all.erase(s.all.begin());
}

std::shared_ptr<void> get(const Str& key) {
  Store& s = store();
  const std::scoped_lock held(s.lock);
  const auto* what = s.all.find(key);
  return what ? *what : nullptr;
}

}  // namespace fx::animals::keeping
