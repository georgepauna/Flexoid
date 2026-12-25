#include "firstperson.h"

#include "../anim/clips.h"
#include "../anim/view.h"
#include "../core/math.h"
#include "../props/gundata.h"
#include "../props/index.h"
#include "../userdata.h"
#include "../works.h"

namespace fx::world {

namespace {

const Vec3 ONE(1, 1, 1);
const Quat ABOUT(0, 1, 0, 0);

/** How far into the sights a clip is, a share `u` of its way through: 0 for one that is not in them. */
double sightedAt(const Str& clip, double u) {
  if (clip == "ViewAim") return smoothstep(0, 1, u);
  if (clip == "ViewUnaim") return 1 - smoothstep(0, 1, u);
  return clip == "ViewFireAim" || clip == "ViewRackAim" ? 1 : 0;
}
bool during(const List<V2>& spans, double t) {
  return std::any_of(spans.begin(), spans.end(), [&](const V2& s) { return t >= s[0] && t < s[1]; });
}

}  // namespace

void workGun(Object3D* gun, const List<anim::GunWork>& works, double t, Object3D* grip, bool empty) {
  const UserData& about = saidBy(gun);
  const Str id = about.prop;
  const double s = about.mirrored ? -1 : 1;
  const auto workOf = [&](std::string_view part) {
    const auto w = std::find_if(works.begin(), works.end(), [&](const anim::GunWork& x) { return x.part == part; });
    return w == works.end() ? nullptr : &*w;
  };
  const props::Gun* data = props::GUNS().find(id);
  for (const auto& part : props::propParts(gun)) {
    const Str& name = part.first;
    Object3D* node = part.second;
    const props::PropMove& mv = *saidBy(node).moves;
    const anim::GunWork* w = workOf(name);
    const bool moves = w && !w->keys.empty(), locked = empty && name == "bolt" && data && data->moves.has("magazine");
    // (a pump gun's bolt goes with its pump and not with the shot)
    const bool alone = name == "bolt" && id == "pumpgun" && !workOf("handle");
    double k = moves && !alone ? keyed(w->keys, t) : 0;
    if (locked && !(moves && w->keys[0][1] == 1)) {
      const auto back = [&] {
        const auto at = std::find_if(w->keys.begin(), w->keys.end(), [](const V2& key) { return key[1] == 1; });
        return at == w->keys.end() ? 0 : (*at)[0];
      };
      if (!moves || t >= back()) k = 1;
    }
    const V3 slide = mv.slide.value_or(V3{}), turn = mv.turn.value_or(V3{});
    constexpr double D = PI / 180;
    node->position.set(mv.at[0] + slide[0] * k, mv.at[1] + slide[1] * k, mv.at[2] + slide[2] * k);
    node->quaternion.setFromEuler({turn[0] * D * k, turn[1] * D * k, turn[2] * D * k});
    const bool held = w && during(w->held, t);
    node->visible = held || (!mv.loose && !(w && during(w->gone, t)));
    if (!held || !grip) continue;
    // where the hand has it: as it lies on the gun, seen from where that hand would be on it there
    anim::Frame3 f = anim::handOn(id, std::string_view(name));
    f.p.x *= s;
    if (s < 0) f.q.set(f.q.x, -f.q.y, -f.q.z, f.q.w);
    grip->updateWorldMatrix(true, false);
    gun->updateWorldMatrix(true, false);
    const Mat4 at = gun->matrixWorld.clone().invert().multiply(grip->matrixWorld).multiply(Mat4().compose(f.p, f.q, ONE).invert()).multiply(Mat4().compose(Vec3(mv.at), Quat(), ONE));
    Vec3 scale;
    at.decompose(node->position, node->quaternion, scale);
    node->scale = ONE;
  }
}

FirstPerson::FirstPerson(Flexoid& arms) : arms(arms) {
  object->name = "FirstPerson";
  object->add(arms.object);
  place();
}

std::shared_ptr<Object3D> FirstPerson::take(std::shared_ptr<Object3D> next) {
  const std::shared_ptr<Object3D> had = gun;
  const Hand hand = arms.isLeftHanded() ? Hand::L : Hand::R;
  if (had) arms.release(hand);
  gun = std::move(next);
  if (gun) {
    const Str id = saidBy(gun.get()).prop;
    if (!props::GUNS().has(id)) throw Refused("Not a gun with parts that move: " + (id.empty() ? gun->name : id));
    arms.armed(id);
    arms.hold(gun.get(), hand, {.fingers = Fingers::open});
  }
  settle(0);
  return had;
}

ActionPtr FirstPerson::play(const Str& name, const PlayOptions& opts, std::shared_ptr<Object3D> handled) {
  drop();
  PlayOptions how = opts;
  if (!how.fade) how.fade = name.starts_with("View") ? 0.08 : 0.2;
  const bool mirror = opts.mirror.value_or(arms.isLeftHanded());
  how.mirror = mirror;
  const ActionPtr action = arms.play(name, how);
  now = {name, mirror};
  if (handled) {
    const Hand drawn = name == "ViewThrow" ? Hand::L : Hand::R;
    const Opt<anim::HandUse>& use = anim::CLIP_INFO().at(name).hands[drawn];
    thing = {std::move(handled), mirror ? other(drawn) : drawn, use ? use->from.value_or(0) : 0, use ? use->to.value_or(INF) : INF};
  }
  settle(action->time);
  return action;
}

void FirstPerson::update(double dt) {
  arms.update(dt);
  settle(time());
}

/** Everything where the clip has it `t` seconds in: the hands are posed, the parts, the thing and the camera follow. */
void FirstPerson::settle(double t) {
  // (copies: whoever hears that a thing has left may play the next clip there and then)
  const Str name = now ? now->name : Str();
  const anim::ClipInfo* info = now ? &anim::CLIP_INFO().at(name) : nullptr;
  static const List<anim::GunWork> none;
  const List<anim::GunWork>& works = info ? info->works : none;
  if (gun) {
    // (a clip whose first hand has something else: the gun is away meanwhile)
    gun->visible = !info || !info->hands.R || props::GUNS().has(info->hands.R->prop);
    workGun(gun.get(), works, t, arms.grips[now && now->mirror ? Hand::R : Hand::L], empty);
  }
  // (what was let go still does what the clip has it do: the lever that flies off, the switch the other hand throws)
  if (thing && thing->done) workGun(thing->object.get(), works, t);
  if (thing && !thing->done) {
    Object3D* node = arms.grips[thing->hand];
    const std::shared_ptr<Object3D> it = thing->object;
    if (t >= thing->from && t < thing->to) {
      if (it->parent != node) {
        it->position.set(0, 0, 0);
        it->quaternion.identity();
        node->add(it);
      }
      workGun(it.get(), works, t);
    } else if (t >= thing->to) {
      thing->done = true;
      if (it->parent == node) {
        object->updateWorldMatrix(true, true);
        const Mat4 at = it->matrixWorld;
        it->removeFromParent();
        if (onLeave) onLeave(it, at, name);
      }
    }
  }
  place(info ? sightedAt(name, t / info->duration) : 0);
}

/** The eyes onto the camera; and as far as the clip is in the sights, the sight line onto its axis. */
void FirstPerson::place(double sighted) {
  Object3D& body = *arms.object;
  // a camera looks along its -Z and a character faces its own +Z
  const Vec3 eye = arms.eyePoint(false);
  body.quaternion = ABOUT;
  body.position.set(eye.x, -eye.y, eye.z);
  const props::Gun* spots = gun ? props::GUNS().find(saidBy(gun.get()).prop) : nullptr;
  if (!spots || sighted <= 0) return;
  object->updateWorldMatrix(true, true);
  const Mat4 m = object->matrixWorld.clone().invert().multiply(gun->matrixWorld);
  const Vec3 way = Vec3(0, 0, 1).transformDirection(m);
  const Quat q = Quat().slerp(Quat().setFromUnitVectors(way, {0, 0, -1}), sighted);
  const Vec3 at = Vec3(spots->eye).applyMatrix4(m).applyQuaternion(q);
  body.quaternion.premultiply(q);
  body.position.applyQuaternion(q);
  body.position.x -= at.x * sighted;
  body.position.y -= at.y * sighted;
}

void FirstPerson::drop() {
  if (thing && !thing->done && thing->object->parent == arms.grips[thing->hand]) thing->object->removeFromParent();
  thing.reset();
}

void FirstPerson::dispose() {
  drop();
  take({});
  arms.object->removeFromParent();
  object->removeFromParent();
}

}  // namespace fx::world
