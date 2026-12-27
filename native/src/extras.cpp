#include "extras.h"

#include <iterator>

#include "anim/clips.h"
#include "anim/fit.h"
#include "json.h"
#include "props/index.h"
#include "userdata.h"

namespace fx {

namespace {

/** The fields of an object of JSON, each as it is written; left out where nothing is said. */
struct Fields : Named<Str> {
  template <class T> Fields& must(const char* name, const T& v) { emplace_back(name, stringify(v)); return *this; }
  template <class T> Fields& may(const char* name, const Opt<T>& v) { return v ? must(name, *v) : *this; }
  Fields& may(const char* name, bool v) { return v ? must(name, true) : *this; }
  Fields& may(const char* name, const Str& v) { return v.empty() ? *this : must(name, v); }
  template <class T> Fields& may(const char* name, const List<T>& v) { return v.empty() ? *this : must(name, v); }
  /** One that is JSON already; empty for nothing. */
  Fields& raw(const char* name, Str json) { if (!json.empty()) emplace_back(name, std::move(json)); return *this; }
  Str text() const {
    Json j;
    j.open();
    for (const auto& [name, v] : *this) j.key(name).raw(v);
    return j.close().out;
  }
};
Str listOf(const List<Str>& all) { return all.empty() ? Str() : "[" + join(all) + "]"; }

Str jsonOf(const FingerTurns& turns) {
  Fields f;
  for (const FingerTurn& t : turns) f.must(boneName(t.bone).c_str(), t.q);
  return f.text();
}
V4 jsonOf(const FistGirth& g) { return {g.x0, g.x1, g.z0, g.z1}; }

Str jsonOf(const props::PropMove& m) {
  Fields f;
  f.must("about", m.about).must("at", m.at).may("turn", m.turn).may("slide", m.slide).may("loose", m.loose);
  if (m.hand) f.raw("hand", Fields().must("at", m.hand->at).must("up", m.hand->up).may("fwd", m.hand->fwd).text());
  return f.text();
}

/** In the order in which `handlingFor` and `propHandling` say it, which goes by the kind of thing, and what is said beside that after it. */
Str jsonOf(const Handling& h) {
  Fields f;
  // (a box is the one that says of itself that it is not round)
  const bool box = h.level && !h.up && !h.mouth;
  if (h.grasps) {
    List<Str> all;
    for (const Grasp& g : *h.grasps) {
      Fields one;
      if (g.hand()) one.must("hand", letter(*g.hand()));
      if (const HandleGrasp* s = g.handle()) {
        one.must("handle", s->handle).must("along", s->along).must("front", s->front).must("thick", s->thick).may("either", s->either).may("round", s->round);
        if (s->arc != 180) one.must("arc", s->arc);
      } else if (const SpotGrasp* s = g.spot(); s->flat) one.must("flat", true).may("palm", s->palm).must("fingers", s->fingers).must("thumb", s->thumb).may("round", s->round);
      else {
        one.must("thumb", s->thumb).must("fingers", s->fingers).may("palm", s->palm);
        if (s->round || box) one.must("round", s->round);
      }
      all.push_back(one.text());
    }
    f.raw("grasps", "[" + join(all) + "]");
  }
  f.may("mouth", h.mouth).may("tip", h.tip);
  if (h.up) f.may("base", h.base).may("up", h.up).may("level", h.level).may("weight", h.weight).may("hangs", h.hangs);
  else f.may("level", h.level).may("weight", h.weight).may("hangs", h.hangs).may("base", h.base);
  if (h.box) f.raw("box", Fields().may("at", h.box->at).must("size", h.box->size).text());
  f.may("mass", h.mass);
  if (h.lies) {
    Fields all;
    for (const auto& [name, lie] : *h.lies) all.raw(name.c_str(), Fields().must("base", lie.base).must("up", lie.up).text());
    f.raw("lies", all.text());
  }
  f.may("spots", h.spots);
  if (h.seats) {
    List<Str> all;
    for (const Handling::Seat& s : *h.seats) {
      Fields one;
      one.must("at", s.at);
      if (s.turn != 0) one.must("turn", s.turn);
      if (s.tuck != 0) one.must("tuck", s.tuck);
      all.push_back(one.text());
    }
    f.raw("seats", "[" + join(all) + "]");
  }
  return f.text();
}

/** A clip's fields on their way into JSON, each object in the order its source has. */
class ClipWords {
  const Named<Str>* orders;
  bool mirrored;

  /** The object at a place in the clip: what is listed for it first, the rest as it was given. */
  Str at(const Str& place, Fields all) const {
    const Str* order = orders ? orders->find(place) : nullptr;
    if (!order) return all.text();
    Fields out;
    for (size_t i = 0; i < order->size();) {
      const size_t end = std::min(order->find(',', i), order->size());
      const std::string_view word = std::string_view(*order).substr(i, end - i);
      i = end + 1;
      const size_t is = word.find('=');
      const std::string_view name = word.substr(0, is);
      const auto f = std::find_if(all.begin(), all.end(), [&](const auto& e) { return e.first == name; });
      if (f != all.end()) out.push_back(std::move(*f)), all.erase(f);
      else if (is != word.npos) out.emplace_back(Str(name), Str(word.substr(is + 1)));
    }
    std::move(all.begin(), all.end(), std::back_inserter(out));
    return out.text();
  }
  /** A list of objects, each written by `one(fields, of)`; empty where there is none. */
  template <class T, class F> Str list(const Str& place, const List<T>& all, F&& one) const {
    List<Str> out;
    for (const T& v : all) {
      Fields f;
      one(f, v);
      out.push_back(at(place + "." + std::to_string(out.size()), std::move(f)));
    }
    return listOf(out);
  }

  Str hands(const anim::HandUses& all) const {
    if (!all) return {};
    Fields both;
    // (the other way round it is made anew, the left first)
    for (const Hand h : mirrored ? std::array{Hand::L, Hand::R} : std::array{Hand::R, Hand::L}) {
      const Opt<anim::HandUse>& u = all[h];
      if (!u) continue;
      Fields f;
      f.must("thing", u->thing).must("grip", u->grip).may("mouth", u->mouth).may("prop", u->prop).may("from", u->from).may("also", u->also).may("hangs", u->hangs).may("to", u->to);
      both.raw(letter(h), at(Str("hands.") + letter(mirrored ? (h == Hand::L ? Hand::R : Hand::L) : h), std::move(f)));
    }
    return mirrored ? both.text() : at("hands", std::move(both));
  }
  static Str contacts(const anim::ClipContacts& c) {
    const auto sole = [](const anim::ClipContacts::Sole& s) { return Fields().must("heel", s.heel).must("ball", s.ball).text(); };
    Fields f;
    f.must("seat", c.seat).raw("feet", Fields().raw("L", sole(c.feet.L)).raw("R", sole(c.feet.R)).text()).raw("hands", Fields().must("L", c.hands.L).must("R", c.hands.R).text());
    f.may("depth", c.depth).may("back", c.back);
    if (c.wheel) f.raw("wheel", Fields().must("at", c.wheel->at).must("radius", c.wheel->radius).text());
    return f.may("bounce", c.bounce).may("girth", c.girth).may("desk", c.desk).text();
  }

 public:
  Str of(const anim::ClipData& c, const Str& name) {
    orders = CLIP_ORDERS().find(name);
    mirrored = c.mirrored;
    Fields f;
    f.must("label", c.label).must("group", c.group).must("duration", c.duration).must("loop", c.loop).may("turn", c.turn).may("speed", c.speed).may("heading", c.heading).may("travels", c.travels);
    f.may("paced", c.paced).may("holds", c.holds).may("sized", c.sized).may("fine", c.fine).may("armed", c.armed);
    const auto taken = [](const ClipTaken& t) { return Fields().must("hand", letter(t.hand)).must("point", t.point).must("holds", t.holds).must("given", t.given); };
    if (c.carried) f.raw("carry", taken(*c.carried).raw("other", c.carried->other ? taken(*c.carried->other).text() : "").text());
    else if (c.carry) f.raw("carry", Fields().must("hand", letter(c.carry->hand)).must("points", c.carry->points).must("holds", c.carry->holds).may("both", c.carry->both).text());
    f.may("from", c.from);
    if (c.whirl) f.raw("whirl", at("whirl", Fields().must("cord", c.whirl->cord).must("from", c.whirl->from).must("to", c.whirl->to).must("turns", c.whirl->turns).must("round", c.whirl->round).must("leaves", c.whirl->leaves)));
    f.may("into", c.into).may("ends", c.ends).may("loops", c.loops);
    if (c.blow) f.raw("blow", Fields().must("free", c.blow->free).must("reach", c.blow->reach).must("arc", c.blow->arc).must("by", c.blow->by).text());
    f.raw("with", list("with", c.with, [](Fields& o, const anim::ClipOther& w) { o.must("clip", w.clip).must("left", w.left).must("ahead", w.ahead).must("yaw", w.yaw); })).raw("hands", hands(c.hands));
    f.raw("tossed", list("tossed", c.tossed, [](Fields& f, const anim::ClipToss& t) {
      List<Str> ways;
      for (const auto& w : t.ways) {
        Fields one;
        one.must("from", w.from).must("to", w.to).must("into", letter(w.into)).may("bounce", w.bounce);
        if (w.spin != 0) one.must("spin", w.spin);
        ways.push_back(one.text());
      }
      f.must("prop", t.prop).may("also", t.also).must("hand", letter(t.hand)).raw("ways", "[" + join(ways) + "]");
    }));
    if (c.borne) {
      const auto& b = *c.borne;
      f.raw("borne", at("borne", Fields().must("prop", b.prop).must("bone", boneName(b.bone)).must("spot", b.spot).must("at", b.at).must("up", b.up).must("fwd", b.fwd).may("hangs", b.hangs)));
    }
    f.raw("world", list("world", c.world, [](Fields& f, const anim::ClipPlace& w) {
      f.must("thing", w.thing).must("at", w.at).may("prop", w.prop);
      if (w.made) f.raw("made", Fields().may("tall", w.made->tall).may("across", w.made->across).text());
      f.may("body", w.body).may("goes", w.goes).may("end", w.end).may("up", w.up).may("fwd", w.fwd).may("from", w.from).may("lets", w.lets).may("time", w.time).may("holds", w.holds).may("again", w.again);
      if (w.hand) f.must("hand", letter(*w.hand));
    }));
    if (c.takes) f.raw("takes", Fields().must("height", c.takes->height).may("ahead", c.takes->ahead).text());
    f.raw("works", list("works", c.works, [](Fields& f, const anim::GunWork& w) {
      f.may("prop", w.prop).must("part", w.part).may("keys", w.keys);
      if (w.hand) f.must("hand", letter(*w.hand));
      f.may("held", w.held).may("gone", w.gone);
    }));
    f.raw("marks", list("marks", c.marks, [](Fields& f, const anim::ClipMark& m) { f.must("t", m.t).must("kind", m.kind).must("bone", boneName(m.bone)); }));
    f.may("toEye", c.toEye).may("gesture", c.gesture).may("squares", c.squares);
    if (c.seat) f.raw("seat", at("seat", Fields().must("on", c.seat->on).must("thing", c.seat->thing).may("wheel", c.seat->wheel).may("desk", c.seat->desk)));
    if (c.face) {
      const Str keys = list("face.keys", c.face->keys, [](Fields& f, const FaceKey& k) {
        f.must("t", k.t).must("face", k.face).may("amount", k.amount).may("talk", k.talk).may("ease", k.ease).may("look", k.look).may("dart", k.dart).may("blink", k.blink);
      });
      f.raw("face", at("face", Fields().raw("keys", keys.empty() ? "[]" : keys).may("rounds", c.face->rounds)));
    }
    // what baking adds comes after what was drawn
    if (c.work) {
      const anim::Workplace& w = *c.work;
      f.raw("work", Fields().may("height", w.height).may("deep", w.deep).may("across", w.across).may("handle", w.handle).may("ahead", w.ahead).may("fire", w.fire).may("gun", w.gun).text());
    }
    f.may("mirrored", c.mirrored).may("beforeEye", c.beforeEye);
    if (c.calm > 0) f.must("calm", c.calm);
    if (c.contacts) f.raw("contacts", contacts(*c.contacts));
    List<Str> ways;
    for (const List<TossWay>& thing : c.ways) {
      List<Str> all;
      for (const TossWay& w : thing) {
        Fields one;
        one.must("from", w.from).must("to", w.to).must("into", letter(w.into)).may("bounce", w.bounce);
        if (w.spin != 0) one.must("spin", w.spin);
        all.push_back(one.must("a", w.a).must("b", w.b).text());
      }
      ways.push_back("[" + join(all) + "]");
    }
    f.raw("ways", listOf(ways)).may("of", c.of).may("part", c.part);
    return at("", std::move(f));
  }
};

}  // namespace

Str extrasOf(const Object3D& object) {
  const UserData& u = saidBy(&object);
  Fields f;
  if (dynamic_cast<const SkinnedMesh*>(&object)) {
    // what the ink pass is told of a figure's meshes, which here goes by their names: skin and face are one surface, the pen
    // does not go into the bends of the neck, and the face has its lines painted on
    const Str& name = object.name;
    if (name == "body_skin" || name == "body_head") f.must("ink", "skin");
    if (name == "body_skin") f.must("inkQuiet", int(Neck));
    if (name == "body_head" || name == "body_ear" || name == "body_earIn" || name == "hair_main") f.must("inkValleys", false);
  }
  if (u.closed) f.raw("closed", jsonOf(*u.closed));
  if (u.pinched) f.raw("pinch", Fields().raw("fingers", jsonOf(u.pinched->fingers)).must("at", u.pinched->at).text());
  if (u.carry) {
    const CarryInfo& c = *u.carry;
    f.raw("carry", Fields().must("id", c.id).must("slot", c.slot).must("holds", c.holds).must("pull", c.pull).must("thing", c.thing).must("filled", c.filled).may("inside", c.inside).text());
  }
  const props::PropDef* def = u.prop.empty() ? nullptr : props::getProp(u.prop);
  f.may("prop", u.prop).may("packed", u.packed).may("pinch", u.pinch);
  // (a prop out of a pack says first what the fist closes on; one made alone was measured once it was made)
  const bool known = u.packed && def && def->grip == "handle";
  const auto girth = [&] {
    if (u.girth) f.must("girth", jsonOf(*u.girth));
    else if (def && !u.packed && def->grip == "handle") f.raw("girth", "null");
  };
  if (known) girth();
  f.may("mirrored", u.mirrored).may("bends", u.bends);
  if (!known) girth();
  if (u.strung) f.raw("strung", Fields().must("on", u.strung->on).must("reach", u.strung->reach).must("nock", u.strung->nock).must("with", u.strung->with).text());
  if (u.handling) f.raw("handling", jsonOf(*u.handling));
  f.may("stowed", u.stowed);
  if (u.moves) f.raw("moves", jsonOf(*u.moves));
  f.may("channel", u.channel);
  if (!u.noInk.empty()) u.noInk == "clear" ? f.must("noInk", "clear") : f.must("noInk", true);
  return f.empty() ? Str() : f.text();
}

Str extrasOf(const Material& m) {
  if (m.kind.empty()) return {};
  return Fields().may("flows", m.flows).must("paint", m.paint).must("kind", m.kind).must("wear", m.wear).must("uvRepeat", m.uvRepeat).text();
}

Str extrasOf(const AnimationClip& clip) {
  if (!clip.userData) return {};
  return ClipWords().of(*clip.userData, clip.userData->of.empty() ? clip.name : clip.userData->of);
}

Str extrasOf(const anim::Stance& s) {
  Fields own;
  own.must("hips", s.hips).must("leg", s.leg).must("thigh", s.thigh).must("ankle", s.ankle).must("toes", s.toes).must("hip", s.hip).must("skeleton", s.skeleton);
  return Fields().raw("flexoid", own.text()).text();
}

}  // namespace fx
