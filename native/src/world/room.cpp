#include "room.h"

#include "../core/math.h"

namespace fx::world {

Passing meeting(const Room& a, const Room& b, double ahead) {
  Passing out;
  const double sum = a.radius + b.radius;
  const Vec3 d(b.at.x - a.at.x, 0, b.at.z - a.at.z), v(b.going.x - a.going.x, 0, b.going.z - a.going.z);
  const double dist = d.length(), vv = v.lengthSq();
  // one above the other (on a deck, in the air over a head) is no meeting
  const bool apart = a.at.y > b.at.y + b.height || b.at.y > a.at.y + a.height;
  out.closing = dist > 1e-6 ? max(0, -d.dot(v) / dist) : 0;
  out.t = vv > 1e-6 ? min(max(-d.dot(v) / vv, 0), ahead) : 0;
  out.side = d.clone().addScaledVector(v, out.t);
  out.miss = out.side.length();
  // dead centre there is no side to it: each keeps to its own left of the way they close
  if (out.miss < 1e-5) out.side.set(v.z, 0, -v.x);
  if (out.side.lengthSq() < 1e-10) out.side = d;
  if (out.side.lengthSq() < 1e-10) out.side.set(1, 0, 0);
  out.side.normalize();
  out.normal = dist > 1e-6 ? d.clone().divideScalar(dist) : out.side;
  out.touching = !apart && dist < sum + 0.02;
  out.overlap = apart ? 0 : min(max(1 - out.miss / sum, 0), 1);
  // two that are not closing do not meet, however near: they stand together, or one follows the other
  const bool meets = out.overlap > 0 && (out.closing > 0.12 || (out.touching && vv > 0.01 && out.closing > 0.02));
  out.kind = !meets ? Meeting::clear : out.overlap < MEETS.brush ? Meeting::brush : out.overlap < MEETS.bump ? Meeting::slide : Meeting::bump;
  return out;
}

namespace {

double weigh(const Met& m) { return m.room.mass * (m.planted ? 4 : 1); }
/** `a`'s share of a push between two: the heavier gives less, and what cannot be moved gives nothing. */
double share(const Met& a, const Met& b) {
  const double ma = weigh(a), mb = weigh(b);
  return !std::isfinite(ma) ? 0 : !std::isfinite(mb) ? 1 : mb / (ma + mb);
}
bool over(const Room& a, const Room& b) { return a.at.y > b.at.y + b.height || b.at.y > a.at.y + a.height; }

}  // namespace

std::shared_ptr<Met> Rooms::add(Room& room, void* who) {
  const auto m = std::make_shared<Met>(room, who);
  m->id = next++;
  all.push_back(m);
  return m;
}
void Rooms::remove(const Met* m) {
  const auto at = std::find_if(all.begin(), all.end(), [&](const auto& o) { return o.get() == m; });
  if (at != all.end()) all.erase(at);
}

void Rooms::update(double dt) {
  for (const auto& m : all) {
    m->push.set(0, 0, 0);
    m->shove.set(0, 0, 0);
    m->pivot = 0;
    m->events.clear();
    m->want = {};
  }
  const size_t count = all.size();
  for (size_t i = 0; i < count; i++) {
    for (size_t j = i + 1; j < count; j++) {
      Met &a = *all[i], &b = *all[j];
      if (a.away || b.away) continue;
      const Passing p = meeting(a.room, b.room, ahead);
      const std::pair key{a.id, b.id};
      const auto known = pairs.find(key);
      if (p.kind == Meeting::clear) {
        // a meeting is over once they have been clear of each other a while: then the next one is told again
        if (known != pairs.end() && (known->second.apart += dt) > 0.4) pairs.erase(known);
        continue;
      }
      Pair& pair = known != pairs.end() ? known->second : pairs[key] = {.kind = p.kind};
      pair.apart = 0;
      // a meeting is the worst it has looked like being: one that was made room for is a slide all the same
      if (!pair.told && p.kind > pair.kind) pair.kind = p.kind;
      const Meeting kind = pair.kind;
      const bool near = p.touching || p.t < 0.3;
      const double sa = share(a, b), sb = share(b, a);
      struct Half { Met &me, &other; double way, mine; };
      const std::array<Half, 2> halves{Half{a, b, 1, sa}, Half{b, a, -1, sb}};
      for (const Half& half : halves) {
        Met& me = half.me;
        const Vec3 n = p.normal.clone().multiplyScalar(half.way), s = p.side.clone().multiplyScalar(half.way);
        const double speed = hyp(me.room.going.x, me.room.going.z);
        // which side of it the other passes on, and whether it is in front: by the way it faces, or the way it goes
        const Opt<double> yaw = me.yaw ? me.yaw : speed > 0.05 ? Opt<double>(atan2(me.room.going.x, me.room.going.z)) : Opt<double>();
        const double left = !yaw ? 0 : either(sign(s.x * cos(*yaw) - s.z * sin(*yaw)), 1);
        const double front = !yaw ? 0 : n.x * sin(*yaw) + n.z * cos(*yaw);
        if (kind != Meeting::bump && yaw && front > -0.5) {
          // the shoulder on the other's side goes back and the body leans away from it: more the nearer, and the more there is in the way
          const double much = min(1, p.overlap / MEETS.bump + 0.35) * (near ? 1 : max(0, 1 - (p.t - 0.3) / 0.3));
          me.want.turn += left * 24 * much;
          me.want.lean -= left * 7 * much;
        }
        if (kind == Meeting::slide) {
          // aside, so that by the time they are level most of the room is there: each its share, and only what goes makes way
          if (speed > 0.2 && p.t > 0) me.push.addScaledVector(s, -min(((a.room.radius + b.room.radius) * p.overlap * 0.7) / max(p.t, 0.12), 1.4) * half.mine * dt);
          if (near) me.want.slow = min(me.want.slow, 1 - 0.35 * p.overlap);
          // and round each other: turned a little away from the one in the way
          if (near && speed > 0.2 && front > 0) me.pivot -= left * 0.9 * p.overlap * dt;
        }
        // a bump stops what is going at the other; to get on, it goes round
        if (kind == Meeting::bump && p.touching && speed > 0.05 && front > 0.3) me.want.slow = 0;
      }
      // told once: as they touch, or as they come level without
      if (!pair.told && (p.touching || p.t < 0.05)) {
        pair.told = true;
        for (const Half& half : halves) {
          Met &me = half.me, &other = half.other;
          const Vec3 n = p.normal.clone().multiplyScalar(half.way);
          // what a bump does to each is the other's doing by its share of the weight: past what stops it, it is shoved back
          // (one that stands its ground is moved less by it, and feels it no less)
          const double part = other.room.mass / (me.room.mass + other.room.mass), given = std::isfinite(part) ? part : 1;
          const double jolt = kind == Meeting::bump ? p.closing * given : kind == Meeting::slide ? p.closing * given * 0.35 : 0;
          if (kind == Meeting::bump) me.shove.addScaledVector(n, -max(0, p.closing * half.mine - max(0, me.room.going.dot(n))) * 0.8);
          const double yaw = me.yaw ? *me.yaw : atan2(me.room.going.x, me.room.going.z);
          const double left = n.x * cos(yaw) - n.z * sin(yaw);
          const Bone bone = kind == Meeting::bump && abs(left) < 0.5 ? Chest : left > 0 ? LeftShoulder : RightShoulder;
          const Vec3 at = me.room.at.clone().addScaledVector(n, me.room.radius).setY(me.room.at.y + me.room.height * 0.75);
          const Vec3 normal = n.clone().negate();
          me.events.push_back({.kind = kind, .with = &other, .speed = p.closing, .at = at, .normal = n,
            .contact = {.bone = bone, .at = at, .normal = normal, .blow = Contact::Blow{normal, jolt, other.room.mass}, .by = other.who ? other.who : &other}});
        }
      }
    }
  }
  // and whatever else, no two in the same place: a few rounds, so a third between two finds its room too
  for (int round = 0; round < 4; round++) {
    bool moved = false;
    for (size_t i = 0; i < count; i++) {
      for (size_t j = i + 1; j < count; j++) {
        Met &a = *all[i], &b = *all[j];
        if (a.away || b.away || over(a.room, b.room)) continue;
        Vec3 g(b.room.at.x + b.push.x - a.room.at.x - a.push.x, 0, b.room.at.z + b.push.z - a.room.at.z - a.push.z);
        const double dist = g.length(), into = a.room.radius + b.room.radius - dist;
        // a hair's overlap is left: two that stand touching are not shuffled about
        if (into < 0.0008) continue;
        if (dist < 1e-6) g.set(1, 0, 0);
        else g.divideScalar(dist);
        const double sa = share(a, b), sb = share(b, a), k = sa + sb > 0 ? into / (sa + sb) : 0;
        a.push.addScaledVector(g, -k * sa);
        b.push.addScaledVector(g, k * sb);
        moved = true;
      }
    }
    if (!moved) break;
  }
  const double ease = 1 - exp(-dt / 0.07);
  for (const auto& one : all) {
    Met& m = *one;
    m.turn += (max(-30, min(30, m.want.turn)) - m.turn) * ease;
    m.lean += (max(-9, min(9, m.want.lean)) - m.lean) * ease;
    // stopped at once, let go again gently
    m.slow = m.want.slow < m.slow ? m.want.slow + (m.slow - m.want.slow) * exp(-dt / 0.03) : m.slow + (m.want.slow - m.slow) * (1 - exp(-dt / 0.15));
    if (abs(m.turn) < 0.01) m.turn = 0;
    if (abs(m.lean) < 0.01) m.lean = 0;
  }
}

Vec3 steer(const Room& me, const List<const Room*>& others, const Vec3& want, double care, double ahead) {
  const double speed = hyp(want.x, want.z);
  if (speed < 0.05 || care <= 0) return want;
  Room self = me;
  self.going = want;
  const Vec3 left(want.z / speed, 0, -want.x / speed);
  double aside = 0, hold = 1;
  for (const Room* o : others) {
    const Passing p = meeting(self, *o, ahead);
    if (p.closing < 0.1 || over(me, *o)) continue;
    const double sum = me.radius + o->radius, room = sum * (0.45 + 0.75 * care);
    // the side of the way the other will be on when they are level: go to the other one
    const double side = p.side.dot(left) >= 0 ? 1 : -1;
    const double need = room - p.miss;
    if (need <= 0) continue;
    aside -= side * (need / max(p.t, 0.1));
    // no time left to get round: slower, and it is a slide or a bump
    if (p.t < 0.35 && p.overlap > MEETS.brush) hold = min(hold, 0.45 + 0.55 * (p.t / 0.35));
  }
  // it bends its way, it does not run to get round: right up against someone that is all but sideways
  aside = max(-0.97, min(0.97, aside / speed));
  return want.clone().multiplyScalar(sqrt(1 - aside * aside) * hold).addScaledVector(left, aside * speed * hold);
}

}  // namespace fx::world
