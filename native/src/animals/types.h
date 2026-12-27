#pragma once
#include "../parts/types.h"
#include "../style.h"
#include "gait.h"
#include "paint.h"
#include "pose.h"
#include "skel.h"

namespace fx::animals {

class Kit;

/** 'pets', 'farm', 'forest', 'savanna', 'jungle', 'cold', 'water', 'air', 'small', 'old', 'tales' */
using AnimalGroup = Str;
const List<AnimalGroup>& ANIMAL_GROUPS();
const Named<Str>& ANIMAL_GROUP_LABELS();

/** Where an animal wears something: 'head', 'face', 'neck', 'body', 'back', 'feet', 'tail'. */
using WearSlot = Str;
const List<WearSlot>& WEAR_SLOTS();
const Named<Str>& WEAR_SLOT_LABELS();

/** What is worn: an id, or an id with colours. */
struct WearPick {
  Str id;
  Rec<Str> colors;
  WearPick() = default;
  WearPick(const char* id) : id(id) {}
  WearPick(Str id) : id(std::move(id)) {}
  WearPick(Str id, Rec<Str> colors) : id(std::move(id)), colors(std::move(colors)) {}
  bool operator==(const WearPick&) const = default;
};

/** The whole animal, as JSON. A text that is empty and a table with nothing in it are not said. */
struct AnimalConfig {
  Str species;
  /** One of the species' breeds, forms or kin: where the sliders, the options and the colours start. */
  Str breed;
  /** Bigger or smaller than its breed is (1). */
  double size = 1;
  /** The species' own sliders, 1 as the breed has them. */
  Rec<double> body;
  /** The species' own choices: `{{"ears", "floppy"}}`. */
  Rec<Str> options;
  /** A pattern of the species' coat, and colours by name. */
  Opt<Str> pattern;
  Rec<Str> colors;
  /** What it wears, by slot: an id, or an id with colours. "" takes off what its breed wears there. */
  Rec<WearPick> wear;
  /** What it wears, from new to worn out, 0 to 3. */
  double worn = 0;
  /** Its hide has been taken, or its feathers: a second look for one that somebody has worked on, on the same bones (stripped.h). */
  bool stripped = false;
  /** Which of the coats of its kind: where the patches fall. */
  double seed = 1;
  StyleOption style = STYLES.inked;
  /** 1 as drawn; less is a coarser mesh and a smaller texture (0.5 a quarter of both). */
  double detail = 1;
};

/** How an animal of a kind carries itself, over the clips every one of its plan has. */
struct Manner {
  /** The neck and the head as it stands about, degrees from how it is modelled. */
  Opt<double> neck;
  Opt<double> head;
  /** The tail as it stands about and as it runs: up, curled; and how much and how fast it wags (degrees, times a second). */
  Opt<double> tail;
  Opt<double> tailRun;
  Opt<double> curl;
  Opt<double> wag;
  Opt<double> wagRate;
  /** How steeply the head points down when the muzzle is at the ground, degrees (55). */
  Opt<double> graze;
  /** How far the head goes down in a threat or a butt, against what is usual (1): one built low, or with its head hung low, has the ground there. */
  Opt<double> bow;
  /** The most the neck bends to bring it there, degrees: a short thick one 70. */
  Opt<double> bend;
  /** Short legs under a long back: it sits only as high as its forelegs hold it, with the rump on the ground. */
  Opt<bool> low;
  /** How lively it is: 1; a sloth 0.4, a squirrel 2. */
  Opt<double> tempo;

  /** `{ ...this, ...o }` */
  Manner with(const Manner& o) const;
};

struct ClipContext {
  /** The leg length in metres, and in the animal's own units. */
  double leg = 1;
  double L = 1;
  Manner manner;
  const Rec<Gait>& gaits;
  /** How long this clip is as `fn` counts it. */
  double length = 1;
  const Rec<double>& body;
  const Rec<Str>& options;
  /** Another clip of this animal's, as it does that, laid into a pose: at `u` (0 to 1, and round again) of the way through. How a clip is laid over the animal's own walk or run. */
  Fn<void(std::string_view name, APose& p, double u)> own;
  /** How many seconds a clip of its takes. */
  Fn<double(std::string_view name)> lasts;
};
/** One moment of a clip: `t` in seconds, `u` 0 to 1 along it. */
using ClipFn = Fn<void(APose& p, double t, double u, const ClipContext& a)>;

/** 'stand', 'move', 'rest', 'eat', 'voice', 'feel', 'fight', 'tricks', 'air', 'water' */
using ClipKind = Str;
const List<ClipKind>& CLIP_KINDS();
const Named<Str>& CLIP_KIND_LABELS();

/** Seconds, or a gait by its name. */
struct ClipLength {
  double seconds = 1;
  Str gait;
  ClipLength() = default;
  ClipLength(double s) : seconds(s) {}
  ClipLength(int s) : seconds(s) {}
  ClipLength(const char* g) : gait(g) {}
  ClipLength(Str g) : gait(std::move(g)) {}
  bool isGait() const { return !gait.empty(); }
};
/** What a game's rules read of an attack, without an animal or a picture. */
struct AnimalBlow {
  /** What lands: "teeth", "claws", "horn", "tusk", "hoof", "tail", "body" (the weight of it), or "thrown" for what is sent off. */
  Str by;
  /** The bone that lands, or that it leaves from. */
  Str bone;
  /** "quick", "heavy", "big": which of the three a player has to tell apart by the wind-up. */
  Str weight;
  /** Seconds into the clip at which it lands, and from which it can turn and go again. */
  double at = 0;
  double free = 0;
  /** How far ahead of its place it gets as it lands, over how many degrees; 360 is all round. A clip says it in leg lengths, and an animal that is kept has it measured on its own body, metres (`animalData`): only what goes all round stays as the clip says. */
  double reach = 0;
  double arc = 0;
  /** Which way it goes, degrees to its left; nothing said: ahead. 180: at whoever is behind it. */
  Opt<double> to;
};
/** What else may be said of a clip (`Partial<AnimalClip>`): `clip("Bark", "voice", 1.2, false, …, {.marks = {{"bark", 0.3}}})`. */
struct ClipMore {
  Opt<Str> label;
  Opt<ClipKind> kind;
  Opt<ClipLength> length;
  int strides = 0;
  Opt<bool> loop;
  ClipFn fn;
  Opt<bool> tempo;
  Opt<double> speed;
  Str speedOf;
  Opt<double> heading;
  Opt<double> travels;
  Str like;
  Str into;
  Str from;
  Opt<AnimalBlow> blow;
  Named<double> marks;
};
struct AnimalClip {
  Str label;
  ClipKind kind;
  /** Seconds, or a gait by its name: the clip is then one stride of it (or `strides`), and goes at its speed. */
  ClipLength length;
  /** 0: not said, one. */
  int strides = 0;
  /** As long as the clip this animal has of that name, and going as that does (a share of its speed: `speed`): for what is laid over it with `ClipContext::own`. `length` is then only what is usual. */
  Str like;
  bool loop = false;
  ClipFn fn;
  /** The same before its species has laid it on the ground, where that is done to every clip: what `ClipContext::own` plays, or it would be done twice. */
  ClipFn raw;
  /** How long `length` really takes on a small animal and on a big one: true (as a loop of feeling: a mouse is quicker than a cow), or false for a clip that takes what it says. */
  bool tempo = true;
  /** How fast it moves over the ground, over 0 ahead: for a gait's clip a share of the gait's own speed (1), for another leg lengths a second; or as fast as another clip of its, by its name (`speedOf`). */
  Opt<double> speed;
  Str speedOf;
  /** Which way that is, degrees to its left of straight ahead (0). */
  Opt<double> heading;
  /** For how many seconds from its beginning a clip that does not go round goes at that speed: a leap to where it comes down. */
  Opt<double> travels;
  /** The clip a one-shot ends in, that goes on from its last frame ('Lie' after 'LieDown'). */
  Str into;
  /** The clip whose pose it begins in, where that is not standing: the last of a one-shot, the first of a loop. */
  Str from;
  /** What it does to somebody, where it is a blow or something sent off. */
  Opt<AnimalBlow> blow;
  /** Moments a game wants to know: `{{"bite", 0.4}}`, seconds as `fn` counts them. */
  Named<double> marks;

  /** `{ ...this, ...more }`: `QUADRUPED["Jump"].with({.fn = …})`. */
  AnimalClip with(const ClipMore& more) const;
};
/** `{ label, kind, length, loop, fn, ...more }` */
AnimalClip clipOf(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more = {});
/** Clips by name; in a species' own table `std::nullopt` leaves one of the plan's out. */
using Clips = Rec<AnimalClip>;
using OwnClips = Named<Opt<AnimalClip>>;

struct SliderDef {
  Str label;
  double min = 0;
  double max = 1;
  double def = 1;
};
struct BreedDef {
  Str label;
  Str about;
  /** Its size against the species' (1). */
  double size = 1;
  Rec<double> body;
  Rec<Str> options;
  Opt<Str> pattern;
  Rec<Str> colors;
  Manner manner;
  /** What this breed does its own way, over the species': another voice, or `std::nullopt` for a clip it has no antlers for. */
  OwnClips clips;
  Named<Gait> gaits;
  Rec<WearPick> wear;
};
struct ChannelLook {
  parts::MatKind kind;
  /** A colour of the species (`colors`) by its name, or a hex. */
  Str color;
  /** For the kind `glass` only. */
  Opt<double> opacity;
  /** false for what is too thin to be drawn round: whiskers. */
  bool ink = true;
};

/** What a species is built from: the breed's sliders and choices with the config's over them. */
struct Traits {
  Rec<double> body;
  Rec<Str> options;
  Str pattern;
  double seed = 1;
  /** How far the style is a cartoon's or a storybook's (0 to 1): bigger heads and eyes. */
  double toon = 0;
  /** What the species' own files work out by it, once (`WeakMap<Traits, …>`): all of it anew where anything is another. */
  Kept kept;
  /** What its body tells the coat (keep.h): it stays the animal's where only the coat is another. */
  Kept told;
};

/** A thing an animal wears. It is laid on the body by `Kit`'s own measures, so one collar fits a mouse and an ox. */
struct WearDef {
  Str id;
  Str label;
  Str about;
  WearSlot slot;
  Rec<ChannelLook> channels;
  /** The species or plans it is for; none: all that have what it is hung on. */
  List<Str> for_;
  List<Str> not_;
  /** As a species' own. */
  List<Str> shapedBy;
  Fn<void(Kit& k)> build;
};

/** A choice of a species: `{ label, values }`. */
struct OptionDef { Str label; List<Str> values; };
/** The pen's strokes along the fur (reference units): how long, how far apart, how many (0 to 1), how dark and how light. */
struct FurLook { double len = 0.055, gap = 0.013, much = 0.34, dark = 0.4, light = 0.2; };

struct SpeciesDef {
  Str id;
  Str label;
  Str about;
  AnimalGroup group;
  /** Which library of clips it starts from: `CLIP_PLANS`. */
  Str plan;
  /** Metres to one unit it is modelled in: a mouse is modelled about 1 long, as a horse is. */
  double scale = 1;
  /** Its sliders; every one is 1 unless its breed or `def` says otherwise. */
  Rec<SliderDef> sliders;
  Rec<OptionDef> options;
  /** The first is what it has if nothing is said. */
  List<Str> patterns;
  /** What its body goes by besides sliders and options, "pattern" or "seed": it is built again where that is another, and not only painted. */
  List<Str> shapedBy;
  /** Its colours by name, all of them ones a user may change. */
  Rec<Str> colors;
  /** The first is the usual one. */
  Rec<BreedDef> breeds;
  Fn<Skel(const Traits& t)> skeleton;
  /** How far the mouth is open as it is modelled, degrees: the clips close it by that. */
  double jawOpen = 0;
  /** How far down the upper lid turns to shut the eye, degrees (78). */
  double lidShut = 78;
  /** The body, in one skin. */
  Fn<void(Kit& k)> flesh;
  /** The coat: the colour of every place of it. `c` is the colours by name. */
  Fn<void(Spot& p, const Rec<RGB>& c, const Traits& t)> paint;
  /** The pen's strokes along the fur. `std::nullopt` for a bare or a scaly skin, which has only what `paint` draws. */
  Opt<FurLook> fur = FurLook{};
  /** Whatever is not the skin: eyes, ears, claws, horns, hair, feathers. */
  Fn<void(Kit& k)> parts;
  /** What it is made as without its hide, where that is more than another skin: a sheep without wool, a lion without a mane. */
  struct Under { Rec<double> body; Rec<Str> options; };
  Under under;
  /** Bones that are gone once it is hurt, and those that are gone besides once it is badly hurt, with all that hangs on them alone: a horn, a slab of its back. What was under it has to be there. */
  struct Breaks { List<Str> hurt, badly; };
  Breaks breaks;
  /** The looks of the meshes `parts` draws, by channel. `coat` and `eyeWhite` … are there already (see `CHANNELS`). */
  Rec<ChannelLook> channels;
  /** How much more of the coat's texture a place gets than the rest (its head: 2). */
  Fn<double(double x, double y, double z, Kit& k)> fine;
  Manner manner;
  Named<Gait> gaits;
  /** Its own clips, and its own way of doing the plan's. `std::nullopt` leaves one of the plan's out. */
  OwnClips clips;
  /** Things only this animal wears (or its kin: `for_`). */
  List<WearDef> wear;
  /** Slots nothing is worn in: a snake's feet. */
  List<WearSlot> bare;
};

/** Each stays where it is for good once it is registered. */
const SpeciesDef& registerSpecies(SpeciesDef d);
void registerWear(WearDef d);
void registerWear(List<WearDef> ds);
const SpeciesDef& getSpecies(std::string_view id);
List<const SpeciesDef*> listSpecies();
const WearDef& getWear(std::string_view id);
/** What an animal of a species can wear. */
List<const WearDef*> wearFor(std::string_view species);

}  // namespace fx::animals
