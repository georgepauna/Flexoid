// Every clip, for the usual body and for a child.
#include "../Flexoid.h"
#include "../game/pack.h"
#include "areas.h"

namespace fx::test {

List<Job> area_clips() {
  List<Job> out;
  for (const char* who : {"usual", "child"}) {
    // (one body for all of its clips, made when the first is asked for)
    const auto body = std::make_shared<std::unique_ptr<Flexoid>>();
    for (const Str& clip : clipNames()) {
      const Str name = Str(who) + " " + clip;
      out.push_back({{name}, [=] {
        if (!*body) {
          FlexoidConfig config;
          if (Str(who) == "child") config.age = "child";
          *body = std::make_unique<Flexoid>(config, Flexoid::Options{.faceResolution = 64});
        }
        const game::ClipData c = (*body)->clipData({clip})[0];
        const Str tracks = join(c.tracks);
        const Doubles keys = doubles(c.keys);
        return List<Str>{line(name, {{"tracks", hash({tracks})}, {"keys", hash({keys})}, {"times", hash({c.times})}, {"values", hash({c.values})}})};
      }});
    }
  }
  return out;
}

}  // namespace fx::test
