#pragma once
#include <deque>

#include "../config.h"
#include "../core/bones.h"
#include "../core/builder.h"
#include "../core/math.h"
#include "../core/prims.h"
#include "../hold.h"
#include "../parts/types.h"
#include "../parts/worlds.h"
#include "../three/math.h"

/**
 * Things for the hands that nothing on the body keeps: the broom a floor is swept with, the pen a note is written
 * with. Each is made the way a held thing should be (`hold.h`): its origin where the hand takes it, +Y along the
 * handle and out of the fist past the thumb, +Z the way it faces, +X its own left, in metres. A clip that was drawn
 * for one names it (`CLIP_INFO[name].hands[hand].prop`), and `Flexoid.propsFor(name)` makes the things of a clip for
 * the body that plays it.
 *
 * A prop has its own size, whoever holds it: the clips are drawn for a broom of this length and a pot of this
 * height. Only what the hand closes round (a stick, a cup) goes a little with the size of the hand (`hand`).
 */
namespace fx::props {

using parts::ChannelDef;
using parts::filed;
using parts::Filed;
using parts::Theme;

/** 'carbine' | 'compactsmg' | 'lmg' | 'pumpgun' | 'marksman' | 'sidearm' */
using GunId = Str;
/** What a prop goes by: any of those the files beside this one register (`listProps`). */
using PropId = Str;

/** What a thing is for: what a catalogue is asked by (`listProps({.kind = "tool"})`). */
inline constexpr std::string_view PROP_KINDS[] = {"tool", "weapon", "vessel", "food", "light", "writing", "load", "device", "token", "toy", "stand"};
using PropKind = Str;

/**
 * A part of a prop that moves (`PropDef.moves`): it is a node of its own in the prop's group, named for it, at `at`,
 * drawn in the prop's own frame as it lies at rest. `propPart(prop, name, k)` moves it `k` (0..1) of its way.
 */
struct PropMove {
  Str about;
  /** Where its node is, and what it turns about: the prop's frame, metres. */
  V3 at{};
  /** How far it slides at the end of its way (metres), and how far it is turned (degrees about x, y, z). */
  Opt<V3> slide;
  Opt<V3> turn;
  /** Not shown until it is used: a shell that is brought to the gun. */
  bool loose = false;
  /** Where a hand has it, as it lies on the thing: the thing's own frame, the grip point at `at`, that hand's grip `up` and `fwd` along these. Said for a part a clip puts in a hand (`GunWork.held`). */
  struct InHand { V3 at{}, up{}; Opt<V3> fwd; };
  Opt<InHand> hand;
  /**
   * It does not slide or turn but bends the thing itself (the leather of a bellows, the arms of a crossbow): how far a
   * point of a channel has gone at the end of its way. The thing's meshes get a second shape for it (a morph target
   * named for the part), and it has no node. A thing out of a pack is as it was drawn.
   */
  Fn<void(const Str& channel, const Vec3& p, Vec3& out)> shift;
};

/**
 * A cord of a prop (`PropDef.cords`): a part of it that goes as a rope does (`cord.h`). It is drawn through
 * `d.part(name)` in a frame of its own, straight along +Z from where it leaves the thing (`cordTube`), and what is past
 * its `length` is stiff and hangs on its end: a hook, a loop, a pouch.
 */
struct PropCord {
  Str about;
  /** Where on the thing it begins, the prop's frame, metres; and which way it leaves it there. */
  V3 at{};
  V3 out{0, 0, 1};
  /** How long it is, metres, and how thick (its radius): it lies on the ground by that. */
  double length = 0;
  double thick = 0;
  /** How many joints it moves by (default: one every 8.5 cm, 8 to 30). */
  Opt<int> points;
  /** How much lighter it is at its end than where it begins, 1 (as heavy) to 0.05: what makes a whip crack. */
  double taper = 1;
  /** What hangs at its end, against the whole of the cord. */
  double weight = 0;
  /** 0 limp to 1 a rod: how far round it bends, and how far it keeps the way it leaves the thing. A hose has 0.5. */
  double stiff = 0;
  /** How fast the air slows it, a second. */
  double drag = 0.35;
  /** What is at its end is this long, stiff, past `length` (0: nothing is); and how high its middle lies over the ground it is on. */
  double tip = 0;
  double tipThick = 0;
  /** Thrown, it runs out to this length (a line off its coil). Left out: it is as long as it is. */
  Opt<double> runs;
  /** The other hand can have it, this far along, metres (`Cord.other`): the hand that swings the hook while this one has the coil. */
  Opt<double> other;
  /** How long it is while the other hand has it not and nobody has thrown it: the rest is in the coil. Left out: `length`. */
  Opt<double> idle;
  /**
   * What is at its end has a second shape, open: a noose that is swung, a net that is thrown, a sling that has let go
   * of its stone. `to`: where a point of it (from the cord's end, its +Z on along it) goes then. `part`: another part,
   * drawn in the same frame as the thing is when it is wide open, that comes in the place of this one and is drawn
   * together across the cord while it is on its way. It opens swung faster than `from` (m/s), or, with `thrown`, only
   * once it is thrown or let go; `rate`: how fast (a second). With `level` it comes to lie flat as it opens; `holds`: how far open it still is where it was thrown and holds (a noose that is drawn in round a neck).
   */
  struct Opens {
    Fn<void(const Vec3& p, Vec3& out)> to;
    Str part;
    double from = 2;
    bool thrown = false;
    double rate = 9;
    bool level = false;
    double holds = 1;
  };
  Opt<Opens> opens;
  /** How it lies while nothing moves it, for a catalogue or a shelf: its line in the prop's frame, 0..1. Left out: straight out. */
  Fn<V3(double u)> rest;
};

/** The sink of a colour channel. */
using ToSink = Fn<Sink&(const Str& channel)>;

/** What a prop is drawn with: a sink a colour channel, and how big the hand is that will hold it (1: an adult's). */
struct PropDraw {
  ToSink m;
  /** The sinks of a part that moves (`PropDef.moves`) or of a cord (`PropDef.cords`), channel by channel. */
  Fn<ToSink(const Str& name)> part;
  Skin sk{};
  /** For a figure some way off (`PropOptions.plain`): without what is under a centimetre, for the props that ask. */
  bool plain = false;
  double hand = 1;
  /** How big the one who has it is against the usual body of 1.75 m: what a thing that lies on the body is draped by (a sack over a shoulder). */
  double body = 1;
  /** How worn: 0 pristine to 3 torn, as a part's `condition`. */
  int worn = 1;
  /** For a thing that is made to measure (`PropOptions.tall`, `across`): how high it stands, and how wide what stands on it is; metres. */
  double tall = 0.4;
  double across = 0.26;
};

/** Points of a prop by name, in its own frame. */
using Spots = Named<V3>;
/** Whom a prop's points are asked for: the size of the hand and of the body. */
struct SpotsFor { double hand = 1, body = 1; };

/**
 * A part of a prop is drawn back by the other hand (the string of a bow): its meshes get a second shape (a morph target,
 * `shift`: how far a point of a channel has gone at full draw, `reach` metres back from `nock`), and `Flexoid` sets
 * how far it is drawn from where the other hand is, while the thing's `strung.on` is set (`Flexoid.propAt`
 * sets it from the clip). The channels of `with` are what is on the string, shown only then (an arrow).
 */
struct PropDraws {
  double reach = 0;
  V3 nock{};
  List<Str> with;
  Fn<void(const Str& channel, const Vec3& p, Vec3& out)> shift;
};

struct PropDef {
  PropId id;
  Str label;
  /** What it is, in a line, for a catalogue. */
  Str about;
  /** What it is for (`PROP_KINDS`). A thing made before there were kinds has its from a table (`house.cpp`). */
  PropKind kind;
  /** Where it belongs, its eras, cultures and genres: `.filed = filed("sail europe")`; with none it is of any age. */
  Filed filed;
  /** The themes its eras come to, as a part's `themes`, filled in when it is registered; a thing written with `ages` and no eras gets its eras from them. */
  Opt<List<Theme>> ages;
  Named<ChannelDef> channels;
  /** "handle": the fist closes round it. "item": it lies in the fingers or on the palm as the clip has them. */
  Str grip;
  /** A small thing between thumb and forefinger (`Flexoid.hold` with `Fingers::pinch`). */
  bool pinch = false;
  /**
   * How thick it is where the fist has it, for a hand of an adult's size, metres: round, or `FistGirth(across, deep)` (its X,
   * its Z). Left out, it is measured on the thing (`girthIn`): said for one that has more by the hand than what the
   * fist is on (a trigger guard, a basket hilt).
   */
  Opt<FistGirth> thick;
  /** The hand is left to the clip that holds it, which has the fingers on it its own way: two hands on a camera, a glass put to the eye. */
  bool wide = false;
  /** Held by a bail or a hoop that turns in the fist: in a hand it hangs straight down, its +Z to the ground, however the arm is (`HoldOptions.hangs`). */
  bool hangs = false;
  /** For a thing that is made to measure: how high it is where nobody says (default 0.4), metres. */
  Opt<double> tall;
  Fn<void(const PropDraw& d)> build;
  Opt<PropDraws> draws;
  /** The parts of it that move, by name: a magazine, a bolt. Each is drawn through `d.part(name)`. */
  Named<PropMove> moves;
  /** The cords of it, by name: a thong, a line, a hose. Each is drawn through `d.part(name)`, straight, and moves by itself (`cord.h`). */
  Named<PropCord> cords;
  /** Points of it by name, in its own frame: what it stands on (`foot`) and the way that is up then (`up`, a direction), where else a hand has it. For a thing that is also stood in the world or borne on the body. */
  Fn<Spots(const SpotsFor& o)> spots;
};

/** The names a prop's cords are drawn under, each with the cord it is of: its own, and the one its open shape has. */
Named<Str> cordParts(const PropDef* def);

struct PropOptions {
  /** The size of the hand it is for, against an adult's of 1.75 m (`Flexoid.prop` gives its own). */
  Opt<double> hand;
  /** The size of the body it is for, against the usual one of 1.75 m (`Flexoid.prop` gives its own; default: as the hand). Only what lies on the body goes with it: how far a sack's neck reaches over a shoulder. */
  Opt<double> body;
  /** What its surfaces are, 0 real to 0.7 inked (`Style.surface`; `Flexoid.prop` gives its own). */
  Opt<double> surface;
  /** A colour a channel, over the prop's own. */
  Named<Str> colors;
  /** pristine, worn (default), ragged or torn. */
  Opt<Condition> condition;
  /** Without its screws, grooves and bevels, for a figure some way off: a third of the triangles. The guns of `guns.cpp` know it. */
  bool plain = false;
  /** The other way round, left for right: for the other hand, as a left-hander has it (a board with the hand under its other half). */
  bool mirror = false;
  /** For a thing that is made to measure and stands in the world (a trivet): how high it stands (0.4; 0.1 to 1.5), and how wide the pot is that stands on it (0.26; 0.16 to 0.5). Metres, whoever uses it. */
  Opt<double> tall;
  Opt<double> across;
};

/** How `Flexoid.hold` takes a prop: the fist closed on a handle, two fingers on a small thing, or the hand left to the clip. */
inline Fingers propFingers(const PropDef& def) { return def.pinch ? Fingers::pinch : def.grip == "handle" && !def.wide ? Fingers::closed : Fingers::open; }

/** How far under its grip point the palm of an open hand is (an adult's): what lies on a hand has its underside there. */
inline constexpr double PALM = 0.018;
/** What lies on an open right hand held out (`Give`): x across the palm, y along the fingers, z up off it. */
inline Mat4 onPalm() { return Mat4().makeBasis(Vec3(0, 1, 0), Vec3(0, 0, 1), Vec3(1, 0, 0)).setPosition(0.003, 0, 0.03); }

/** Every prop there is, in the order they were registered, and by id. */
struct PropDefs {
  std::deque<PropDef> all;
  std::unordered_map<Str, PropDef*> byId;
  PropDef* get(const Str& id) const { const auto i = byId.find(id); return i == byId.end() ? nullptr : i->second; }
};
PropDefs& DEFS();
void reg(PropDef def);
const PropDef* getProp(const Str& id);
struct PropsAsked {
  PropKind kind;
  Opt<Theme> age;
  parts::Among among;
};
/** The things of the library, in the order of the catalogue: all of them, or those of a kind, or those at home in a theme (`age`) or in a world, an era, a culture (`among`). */
List<const PropDef*> listProps(const PropsAsked& o = {});

struct RodOpts { double x = 0, z = 0; Opt<double> r1; int segs = 8; double flat = 1; };
/** A rod along +Y from y0 to y1. */
void rod(Sink& sink, const Skin& sk, double r, double y0, double y1, const RodOpts& o = {});

/** Along the prop's own axes: the outline's x and y as given, its thickness along z. */
inline const Mat4 FLAT{};
/** A frame at `pos` with its +Y along `dir`: for what is drawn along Y (`cyl`, `lathe`) and points somewhere else. */
inline Mat4 along(const Vec3& pos, const Vec3& dir) { return facing(pos, dir).multiply(xf({0, 0, 0}, {PI / 2, 0, 0})); }
/** Edge on: the outline's x along the prop's z, its y along y, its thickness along x (a blade). */
inline const Mat4 EDGE = Mat4().makeBasis(Vec3(0, 0, 1), Vec3(0, 1, 0), Vec3(1, 0, 0));

/** An outline: x and y of each of its corners. */
using Line = List<V2>;
/** A line's corners as points: across the grip (`xy`: x and y), or in the plane that goes through the palm and the knuckles (`yz`: y and z). */
inline List<Vec3> xy(const Line& pts) { List<Vec3> out; for (const auto& [x, y] : pts) out.emplace_back(x, y, 0); return out; }
inline List<Vec3> yz(const Line& pts) { List<Vec3> out; for (const auto& [y, z] : pts) out.emplace_back(0, y, z); return out; }
/** The same points put through a frame. */
inline List<Vec3> through(const Mat4& at, List<Vec3> pts) { for (Vec3& p : pts) p.applyMatrix4(at); return pts; }
/** What bends a lathe's points where it is bent at all, and the stretch of the way round where it is not whole. */
using Warp = Fn<void(Vec3& q, double a, int i)>;
inline Warp warpIf(bool on, Warp warp) { return on ? std::move(warp) : Warp(); }
inline Opt<V2> arcIf(bool on, V2 arc) { return on ? Opt<V2>(arc) : std::nullopt; }
/** Outlines one after another: `[...a, ...b]`. */
Line joined(std::initializer_list<Line> of);
/** The same corners the other way round. */
inline Line reversed(Line of) { std::reverse(of.begin(), of.end()); return of; }

struct CutOpts { double z = 0; List<Line> holes; Mat4 m = FLAT; };
/** A flat piece cut from sheet: an outline (and holes in it), `d` thick, its middle at `z` on the axis it is thick along. */
void cut(Sink& sink, const Skin& sk, const Line& pts, double d, const CutOpts& o = {});

/** An arc of `n` steps from `a0` to `a1`, degrees. */
Line arc(double cx, double cy, double r, double a0, double a1, int n);
Line circle(double cx, double cy, double r, int n = 10);
List<Vec3> ring(double y, double r, int n = 12);

}  // namespace fx::props
