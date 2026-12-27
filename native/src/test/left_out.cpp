// What `still` does without (native/CMakeLists.txt): the library's clips, the world and the animals are not linked into it, and
// what the rest calls of them stands here instead, only to say so. What it is asked for needs none of it, and that this is so is
// the point: `still` stays the same program, byte for byte, whatever is done to a clip (scripts/native.ts).
#include "../Flexoid.h"
#include "../animals/figure.h"
#include "../anim/clips.h"
#include "../world/legs.h"
#include "areas.h"

namespace fx {

namespace { [[noreturn]] void leftOut(const char* what) { throw std::logic_error(std::string(what) + " was left out of this program (native/CMakeLists.txt, `still`)"); } }

namespace anim {
const List<Str>& CLIP_NAMES() { leftOut("CLIP_NAMES"); }
const Named<ClipInfo>& CLIP_INFO() { leftOut("CLIP_INFO"); }
List<ClipPlace> placesOf(const ClipName&, const Workplace*) { leftOut("placesOf"); }
}  // namespace anim
namespace world {
void clipsOwn(Object3D*) { leftOut("clipsOwn"); }
void turnBone(Object3D*, const Quat&) { leftOut("turnBone"); }
}  // namespace world
namespace animals {
void writeJson(Json&, const AnimalConfig&) { leftOut("writeJson of an AnimalConfig"); }
AnimalConfig animalConfigOf(const JsonValue&) { leftOut("animalConfigOf"); }
}  // namespace animals

// (nothing plays here and nothing hangs from a hand, unless somebody had a clip made after all)
bool Flexoid::playsOne(bool) const { return current ? leftOut("Flexoid::playsOne"), true : false; }
void Flexoid::rebake() { leftOut("Flexoid::rebake"); }
Str Flexoid::ownKey(const Str&, bool, const anim::Workplace*) { leftOut("Flexoid::ownKey"); }
void Flexoid::stop() { leftOut("Flexoid::stop"); }
void Flexoid::settleWorn() { if (!hung.empty()) leftOut("Flexoid::settleWorn"); }
List<Object3D*> Flexoid::corded() { leftOut("Flexoid::corded"); }
Opt<Figure::Known> Flexoid::known(Object3D*) { leftOut("Flexoid::known"); }
List<Str> Flexoid::animations() { leftOut("Flexoid::animations"); }
List<game::ClipData> Flexoid::clipData(const List<ClipWish>&) { leftOut("Flexoid::clipData"); }

namespace test {
List<Job> area_animals() { leftOut("animals"); }
List<Job> area_chance() { leftOut("chance"); }
List<Job> area_clips() { leftOut("clips"); }
List<Job> area_configs() { leftOut("configs"); }
List<Job> area_definitions() { leftOut("definitions"); }
List<Job> area_export() { leftOut("export"); }
List<Job> area_facets() { leftOut("facets"); }
List<Job> area_hands() { leftOut("hands"); }
List<Job> area_motion() { leftOut("motion"); }
List<Job> area_played() { leftOut("played"); }
List<Job> area_three() { leftOut("three"); }
List<Job> area_words() { leftOut("words"); }
List<Job> area_world() { leftOut("world"); }
}  // namespace test

}  // namespace fx
