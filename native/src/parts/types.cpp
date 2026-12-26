#include "types.h"

#include <deque>
#include <mutex>

#include "../body/hip.h"
#include "../body/shoulder.h"
#include "../carry.h"
#include "../limbs.h"

namespace fx::parts {

int slotIndex(std::string_view slot) {
  for (size_t i = 0; i < SLOTS.size(); i++) if (SLOTS[i] == slot) return static_cast<int>(i);
  return -1;
}

Opt<Named<double>> shapeOf(const PartDef& def, const Opt<Named<double>>& asked) {
  if (def.shape.empty() || !asked) return {};
  Named<double> out;
  for (const auto& [k, s] : def.shape) {
    const double* v = asked->find(k);
    if (!v || !std::isfinite(*v)) continue;
    const double at = round(min(s.max, max(s.min, *v)) * 100) / 100;
    if (at != s.base) out[k] = at;
  }
  if (out.empty()) return {};
  return out;
}

Str madeAs(const PartDef& def, std::string_view asked, double level) {
  if (!asked.empty() && def.variants.has(asked)) return Str(asked);
  for (const auto& [name, v] : def.variants) if (level >= v.from.value_or(INF)) return name;
  return {};
}

namespace {
struct WornAs {
  std::mutex busy;
  std::unordered_map<const PartDef*, std::unordered_map<Str, PartPtr>> all;
};
WornAs& AS() { static WornAs as; return as; }
}  // namespace

PartPtr wornAs(const PartDef* def, std::string_view variant, const Opt<Named<double>>& shaped) {
  const PartVariant* v = variant.empty() ? nullptr : def->variants.find(variant);
  const bool tags = v && v->tags;
  if (!tags && !shaped) return PartPtr(PartPtr(), def);
  Str key = tags ? Str(variant) : Str();
  if (shaped) {
    Named<double> sorted = *shaped;
    std::stable_sort(sorted.begin(), sorted.end(), [](const auto& a, const auto& b) { return a.first < b.first; });
    for (const auto& [name, x] : sorted) key += '\n' + name + '=' + text(x);
  }
  WornAs& as = AS();
  const std::lock_guard lock(as.busy);
  auto& by = as.all[def];
  // (a slider being dragged leaves one behind for every place it passes)
  if (by.size() > 300) by.clear();
  PartPtr& one = by[key];
  if (!one) {
    PartDef worn = *def;
    if (tags) worn.tags = *v->tags;
    if (shaped) worn.shaped = shaped;
    one = std::make_shared<const PartDef>(std::move(worn));
  }
  return one;
}

Ctx::Ctx(const Rig& rig) : rig(rig), d(rig.dims), t(rig.tubes), tears(this) {}
Ctx::~Ctx() = default;

void Ctx::begin(const PartDef* part, int condition, bool keepHem, Opt<double> hemAt) {
  this->part = part;
  this->condition = condition;
  tears = Tears(this);
  cut.clear();
  bodies.clear();
  floors.clear();
  shoulderCloth = nullptr;
  kept.clear();
  capped.clear();
  if (keepHem) tears.keep(Limb::torso);
  tears.hemAt = hemAt;
}
void Ctx::keepHem(Limb limb) { tears.keep(limb); }
void Ctx::whole() { tears.off = true; }

double Ctx::rand(double n) const {
  const Str id = part ? part->slot + "/" + part->id : Str();
  uint32_t h = 2166136261u ^ (toUint(n + 1) * 0x9e3779b1u);
  for (const char ch : id) h = (h ^ static_cast<uint8_t>(ch)) * 16777619u;
  h ^= h >> 15;
  h *= 0x2c1b3c6du;
  h ^= h >> 12;
  return h / 4294967296.0;
}

const Stump* Ctx::stump(std::string_view limb) const {
  for (const Stump& s : stumps) if (s.limb == limb) return &s;
  return nullptr;
}

Mat4 Ctx::keep(std::string_view id, const KeepOpts& o, const Fn<void(const Mat4& m)>& draw) {
  const Str* holds = part ? part->keeps.find(id) : nullptr;
  if (!holds) throw Refused("Part " + (part ? part->id : Str("undefined")) + " places a carry point \"" + Str(id) + "\" that its `keeps` does not name");
  const Quat q = carryTurn(o.y, o.z);
  kept.push_back({.id = Str(id), .bone = o.bone, .at = o.at, .q = q, .holds = *holds, .pull = o.pull, .thing = bool(draw), .inside = o.inside});
  Mat4 m;
  m.compose(o.at, q, Vec3(1, 1, 1));
  if (!draw) return m;
  MeshBuilder* const all = b;
  if (alone == id && solo) {
    b = solo;
    draw(m);
    b = all;
  } else if (home(id) && alone.empty()) {
    // apart, it is drawn whole as it is alone: what its carrier hides of it says what the carrier has to go round
    const bool own = apart.has_value();
    if (own) {
      alone = id;
      auto one = std::make_shared<MeshBuilder>();
      b = one.get();
      (*apart)[id] = std::move(one);
    }
    draw(m);
    b = all;
    if (own) alone.clear();
  }
  return m;
}

namespace {

/** Numbers and words as they are, one after the other: only whether two are the same is asked of it. */
struct Told {
  Str all;
  Told& operator<<(double v) { all.append(reinterpret_cast<const char*>(&v), sizeof v); return *this; }
  Told& operator<<(const Str& s) { all += s, all += '\0'; return *this; }
  Told& operator<<(const Opt<double>& v) { all += v ? '+' : '-'; return v ? *this << *v : *this; }
  Told& operator<<(const Opt<V2>& v) { all += v ? '+' : '-'; return v ? *this << (*v)[0] << (*v)[1] : *this; }
  Told& operator<<(const Lines& l) { all += l ? '+' : '-'; return l ? *this << l->rows << l->cols << l->theta : *this; }
};
Str told(const List<Hung>& hung) {
  Told out;
  for (const Hung& h : hung) {
    const SkirtOpts& o = h.shape;
    out << h.slot << o.top << o.hem << o.offset << o.flare << o.pleats << o.pleatDepth << o.sharp << o.theta << o.rows << o.cols << o.stiff << o.range << o.extra << o.lip << o.bloom << o.on << o.blend << o.clear << o.room << o.seat << o.split << o.crease << o.whole << o.unseen << o.sweep << h.lines << h.keep;
  }
  return std::move(out.all);
}
Str told(const List<Cover>& covered) {
  Told out;
  for (const Cover& c : covered) out << c.tube << c.from << c.to;
  return std::move(out.all);
}

}  // namespace

/** The answer to a question about the outfit, as it would be given now. */
Answer Ctx::now(std::string_view name) const {
  if (name == "skirts") return told(hung);
  if (name == "under") return told(covered);
  if (name == "wound") return bound();
  if (name == "hatLine") return head.hatLine ? Answer(*head.hatLine) : Answer();
  if (name == "hideHair") return head.hideHair;
  if (name == "hideEars") return head.hideEars;
  if (name == "hoodUp") return head.hoodUp;
  if (name == "cloth") return head.cloth;
  const int slot = slotIndex(name);
  return slot < 0 || !outfit[slot] ? Answer() : Answer(outfit[slot]);
}
bool Ctx::same(const Reads& reads) const {
  for (const auto& [name, was] : reads) if (now(name) != was) return false;
  return true;
}

const PartDef* Ctx::wears(std::string_view slot) {
  reads[slot] = now(slot);
  const int at = slotIndex(slot);
  return at < 0 ? nullptr : outfit[at].get();
}
void Ctx::wear(std::string_view slot, PartPtr def) {
  const int at = slotIndex(slot);
  if (at >= 0) outfit[at] = std::move(def);
}
const List<Hung>& Ctx::skirts() {
  for (const char* name : {"top", "bottom", "skirts"}) reads[name] = now(name);
  return hung;
}
Opt<double> Ctx::hatLine() { reads["hatLine"] = now("hatLine"); return head.hatLine; }
bool Ctx::hideHair() { reads["hideHair"] = head.hideHair; return head.hideHair; }
bool Ctx::hideEars() { reads["hideEars"] = head.hideEars; return head.hideEars; }
bool Ctx::hoodUp() { reads["hoodUp"] = head.hoodUp; return head.hoodUp; }
std::shared_ptr<const Trunk> Ctx::cloth() { reads["cloth"] = head.cloth; return head.cloth; }
bool Ctx::bound() const {
  for (const char* k : {"neck", "cape", "hat"}) if (const PartDef* p = outfit[slotIndex(k)].get(); p && p->tagged("wound")) return true;
  return false;
}
bool Ctx::wound() { const bool v = bound(); reads["wound"] = v; return v; }
const List<Cover>& Ctx::under() { reads["under"] = told(covered); return covered; }

const void* Ctx::recall(const Str& key, const std::function<std::shared_ptr<const void>()>& make) {
  auto m = memos.find(key);
  if (m == memos.end()) {
    // (what it asks while it is worked out is noted by itself)
    Reads outer = std::exchange(reads, {});
    std::shared_ptr<const void> value;
    try {
      value = make();
    } catch (...) {
      reads = std::move(outer);
      throw;
    }
    m = memos.insert_or_assign(key, Memo{std::move(value), std::exchange(reads, std::move(outer))}).first;
  }
  reads.take(m->second.reads);
  return m->second.value.get();
}

Sink& Ctx::m(std::string_view channel) {
  Sink& s = b->sink(channel);
  if (combed) s.combed = true;
  return s;
}

namespace {
/** An edge of a loft at an angle: a number, a line of its own, or where it ends when nothing is said. */
double edgeAt(const Of<double(double)>& e, double theta, double otherwise) { return e.isFn() ? e(theta) : e.orElse(otherwise); }

int usualCols(std::string_view tube) {
  if (endsWith(tube, "L") || endsWith(tube, "R")) tube.remove_suffix(1);
  constexpr std::pair<std::string_view, int> COLS[] = {{"torso", 36}, {"neck", 14}, {"head", 24}, {"arm", 14}, {"hand", 12}, {"leg", 16}, {"foot", 14}};
  for (const auto& [name, cols] : COLS) if (name == tube) return cols;
  return 16;
}
}  // namespace

Opt<LoftGrid> Ctx::loft(std::string_view channel, const Tube& tb, const LoftOpts& o) {
  Opt<LoftGrid> drawn;
  const bool torso = &tb == &t.torso;
  const Of<double(double)> r = o.rows ? o.rows : Of<double(double)>(18.0);
  const double fineness = detail;
  const Of<double(double)> rows = r.isFn() ? Of<double(double)>([r, fineness](double at) { return r(at) * fineness; }) : Of<double(double)>(r.value() * fineness);
  const Held skin = o.skin ? o.skin : held(tb);
  Sink& sink = m(channel);
  double cols = o.cols.value_or(usualCols(tb.name));
  Of<double(double)> dense = rows;
  bool entire = false;
  // (in the faceted look a wide sleeve falls in folds)
  const ChannelDef* const made = part ? part->channels.find(channel) : nullptr;
  const bool soft = facet && (&tb == &t.armL || &tb == &t.armR) && !(made && (made->kind.find("metal") != Str::npos || made->kind.find("plastic") != Str::npos));
  LoftOpts asked = o;
  Fn<double(double, double)> hangs;
  if (soft && o.offset) {
    const auto at = [off = o.offset](double k, double th, double t) { return off(k, th, t); };
    bool any = false;
    for (int i = 0; i < 12 && !any; i++) { const double th = (i * TAU) / 12; any = at(1, th, edgeAt(o.to, th, 1)) > 0.05; }
    if (any) hangs = [at](double th, double t) { return at(1, th, t); }, cols = max(cols, folds::SLEEVE().cols);
    asked.offset = [at](double k, double th, double t) { return folds::sleeve(at(k, th, t), th); };
  }
  if (const Bust* bust = torso ? rig.bust.get() : nullptr) {
    // two forms and a hollow to show: what covers a bust is finer than a torso needs otherwise, with a column down the middle
    // (and finer again over a very full one: its forms turn more sharply into the hollow, and two layers cut by
    // different lines, a shirt and the waistcoat over it, go through each other where their flat faces are wide)
    const double sweep = o.theta ? (*o.theta)[1] - (*o.theta)[0] : TAU, fine = 1 + 0.5 * smoothstep(0.044, 0.066, bust->depth);
    cols = max(round(cols * fine), o.theta ? ceil((sweep * fine) / 0.158) : 2 * round(20 * fine));
    const double mid = o.theta ? ((*o.theta)[0] + (*o.theta)[1]) / 2 : PI / 2;
    const double from = edgeAt(o.from, mid, 0), to = edgeAt(o.to, mid, 1);
    const double t0 = tb.tOf(bust->foldY - 0.03), t1 = tb.tOf(bust->apexY + 0.07);
    const bool across = from < t1 && to > t0;
    // layers lie millimetres apart, and two coarse grids cut through each other over a form: there
    // cloth stays as fine at low detail as it is at full
    entire = across && detail < 1;
    if (across && (to - from) * tb.length > 0.1 && either(o.steps.value_or(0), 0) == 0 && !o.ks) {
      const double more = 1.35 * fine;
      if (!entire) {
        if (rows.isFn()) dense = [rows, more](double at) { return rows(at) * more; };
        else dense = rows.value() * more;
      } else if (o.from.isFn() || o.to.isFn()) {
        // an edge that is a line of its own takes rows as a count, evenly spaced: all of them stay
        if (!r.isFn()) dense = r.value() * more;
      } else dense = [=](double at) { return r(at) * more * (at > t0 && at < t1 ? 1 : fineness); };
    }
  }
  asked.skin = skin;
  asked.cols = entire ? static_cast<int>(max(6.0, round(cols))) : n(cols);
  asked.rows = dense;
  tears.draw(Str(channel), tb, asked, sink, [&](const LoftOpts& opts) {
    if (torso && opts.cols.value_or(0)) {
      const auto [th0, th1] = opts.theta.value_or(V2{0, TAU});
      const double from = edgeAt(opts.from, (th0 + th1) / 2, 0), to = edgeAt(opts.to, (th0 + th1) / 2, 1);
      if ((to - from) * tb.length > 0.2) {
        facets = Facets{th0, (th1 - th0) / *opts.cols};
        // (an edge may be a line of its own: how far up the piece a place is goes by the edges at that angle)
        Fn<double(double, double)> own;
        if (opts.offset.isFn())
          own = [off = opts.offset, from = opts.from, to = opts.to](double th, double at) {
            const double u = edgeAt(from, th, 0);
            return off(clamp((at - u) / max(1e-4, edgeAt(to, th, 1) - u), 0, 1), th, at);
          };
        else own = [off = opts.offset.orElse(0)](double, double) { return off; };
        // (a strip of the same cloth laid down the front is not the body)
        if (th1 - th0 > 2.5 || !bodies.has(channel)) bodies[channel] = {std::move(own), &sink, sink.count(), sink.count()};
      }
    }
    // on a limb that is missing the piece ends at the stump, and cloth is closed over it
    Opt<Trimmed> trimmed;
    if (part && !stumps.empty() && !includes(LIMB_SLOTS, part->slot)) {
      trimmed = trimLoft(stumps, part->slot, tb, opts);
      if (!trimmed) return;
    }
    const LoftOpts& cut = trimmed ? trimmed->o : opts;
    const Body* const body = bodies.find(channel);
    const bool on = torso && body && body->sink == &sink && body->from == sink.count();
    Opt<LoftGrid> grid;
    if (part && !o.warp) {
      LoftOpts own = cut;
      own.skin = o.skin;
      grid = fx::loft(sink, tb, laid(floors, tb, own, skin));
    } else grid = fx::loft(sink, tb, cut);
    if (hangs) {
      // (from the first row that stands off)
      const LoftGrid& at = *grid;
      const int n = int(at.thetas.size());
      const auto off = [&](int r, int j) { return folds::wide(hangs(at.thetas[j], at.t[size_t(r) * n + j])); };
      const auto any = [&](int r) { for (int j = 0; j < n; j++) if (off(r, j) != 0) return true; return false; };
      int from = 0;
      while (from < at.rows - 1 && !any(from)) from++;
      sink.folds.push_back(at.base + from * at.vc), sink.folds.push_back(at.base + at.rows * at.vc);
      for (int r = from; r < at.rows; r++) for (int j = 0; j < at.vc; j++) sink.tone(at.base + r * at.vc + j, folds::hollow(off(r, j % n), folds::foldAt(folds::SLEEVE().crest, at.thetas[j % n])));
    }
    // (a piece shaped by a warp alone has no gap to tell what lies on it by)
    if (part && channel != "ink" && !(o.warp && !o.offset)) {
      if (Opt<Floor> floor = floorOf(tb, sink, cut, *grid)) {
        if (torso) {
          floor->seen = [&d = d](const Vec3& p) { return 1 - parts::capped(d, p, 0.012); };
          floor->round = [&d = d](const Vec3& p, double th) { return smoothstep(d.shoulderY - 0.19, d.shoulderY - 0.127, p.y) * smoothstep(CAP.sweep + 0.1, CAP.sweep, asin(min(1.0, abs(sin(th))))); };
          floor->cloth = CAP_COLS;
        }
        floors.push_back(std::move(*floor));
      }
    }
    if (on) bodies.find(channel)->to = sink.count();
    if (trimmed && trimmed->cap && (part->slot == "top" || part->slot == "bottom")) {
      const int from = sink.count();
      if (stumpCap(sink, *trimmed->cap, opts, opts.cols.value_or(16))) {
        List<int>& ends = capped[&sink];
        ends.push_back(from), ends.push_back(sink.count());
      }
    }
    drawn = std::move(grid);
  });
  return drawn;
}

decltype(LoftOpts::skin) Ctx::held(const Tube& tb) {
  const body::HipSkin* const hs = &hip();
  if (&tb == &t.legL || &tb == &t.legR) return [hs](Skin& s, double, double, double, const Vec3& p) { hs->leg(s, p); };
  if (&tb != &t.torso && &tb != &t.armL && &tb != &t.armR) return {};
  const body::ShoulderSkin* const ss = &shoulders();
  if (&tb == &t.torso) return [ss, hs](Skin& s, double, double, double, const Vec3& p) { ss->torso(s, p), hs->torso(s, p); };
  return [ss](Skin& s, double, double, double, const Vec3& p) { ss->arm(s, p); };
}
const body::ShoulderSkin& Ctx::shoulders() {
  if (!shoulder) shoulder = std::make_shared<const body::ShoulderSkin>(*this);
  return *shoulder;
}
const body::HipSkin& Ctx::hip() {
  if (!hips) hips = std::make_shared<const body::HipSkin>(d, t.torso);
  return *hips;
}

namespace {
/** The parts of a slot in the order they came, and by name. */
struct Shelf {
  std::deque<PartDef> all;
  std::unordered_map<Str, PartDef*> byId;
};
std::array<Shelf, SLOTS.size()>& REGISTRY() { static std::array<Shelf, SLOTS.size()> r; return r; }
Shelf* shelf(std::string_view slot) { const int at = slotIndex(slot); return at < 0 ? nullptr : &REGISTRY()[at]; }
}  // namespace

PartDef& registerPart(PartDef def) {
  if (!def.filed.eras && def.filed.also.empty()) def.filed.eras = erasOf(def.themes);
  def.themes = themesOf(erasIn(def));
  Shelf* const to = shelf(def.slot);
  if (!to) throw Refused("No slot \"" + def.slot + "\"");
  if (const auto was = to->byId.find(def.id); was != to->byId.end()) {
    // (one of the same name takes its place)
    const std::lock_guard lock(AS().busy);
    AS().all.erase(was->second);
    return *was->second = std::move(def);
  }
  PartDef& one = to->all.emplace_back(std::move(def));
  to->byId[one.id] = &one;
  return one;
}
PartDef* getPart(std::string_view slot, std::string_view id) {
  const Shelf* const in = id.empty() ? nullptr : shelf(slot);
  if (!in) return nullptr;
  const auto at = in->byId.find(Str(id));
  return at == in->byId.end() ? nullptr : at->second;
}
PartDef& Themed::operator()(PartDef def) const {
  if (!def.themes) def.themes = themes;
  return registerPart(std::move(def));
}
List<const PartDef*> listParts(std::string_view slot) { return listParts(slot, Opt<Asked>()); }
List<const PartDef*> listParts(std::string_view slot, const Opt<Asked>& among) {
  List<const PartDef*> out;
  if (const Shelf* in = shelf(slot)) for (const PartDef& p : in->all) if (!among || belongs(p.filed, among)) out.push_back(&p);
  return out;
}

}  // namespace fx::parts
