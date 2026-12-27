#pragma once
#include "../materials.h"
#include "../three/mixer.h"
#include "../three/scene.h"
#include "kit.h"
#include "paint.h"
#include "pose.h"
#include "stripped.h"

namespace fx::animals {

/** What a clip says of itself once it is made for one animal: seconds and metres a second as it plays. */
struct AnimalClipInfo {
  Str name;
  Str label;
  Str kind;
  bool loop = false;
  double duration = 0;
  /** Metres a second over the ground, 0 on the spot; which way, degrees to its left of straight ahead (0: ahead, or back under 0); and for how long from its beginning, where that is not all of it (0). */
  double speed = 0;
  double heading = 0;
  double travels = 0;
  /** The clip it goes on in by itself, and the one whose pose it begins in where that is not standing. */
  Str into;
  Str from;
  /** What it does to somebody: its seconds as it plays, its reach in metres. */
  Opt<AnimalBlow> blow;
  Named<double> marks;
};
struct AnimalPlay {
  /** Seconds to cross over from what plays. */
  double fade = 0.25;
  double speed = 1;
  /** Go on into the clip a one-shot ends in. */
  bool goOn = true;
};

/** Every clip a kind of animal has, or a breed of it: its plan's, with its own over them. */
Named<std::shared_ptr<const AnimalClip>> clipTable(const SpeciesDef& def, const BreedDef* breed = nullptr);

/** An animal is not cut into flat triangles yet: among faceted people it is softly painted, which has the least gloss and no lines. */
Style coatStyle(const StyleOption& s);

/**
 * An animal: made from a small JSON (`AnimalConfig`), one seamless skin on a skeleton of its own, with a painted coat,
 * whatever it wears, and clips baked for its own proportions.
 *
 *   animals::Animal dog({.species = "dog", .breed = "shepherd", .wear = {{"neck", "collar"}}});
 *   scene.add(dog.object);
 *   dog.play("Walk");
 *   // each frame
 *   dog.update(dt);
 *
 * It stays where it is: what plays it and what is made of it point to it.
 */
class Animal {
 public:
  /** One of its meshes, and what is known of it besides. */
  struct Piece {
    std::shared_ptr<SkinnedMesh> mesh;
    /** Pieces with the same are one surface for the pen, with no line between them. */
    Str ink;
    /** None for what has the coat's colours. */
    Opt<ChannelLook> look;
    /** It is something the animal wears. */
    bool worn = false;
    /** The coat's extra meshes: what each vertex is, for painting again, and their shading and their places before they were brought to size. */
    List<Kit::Tag> tags;
    Floats shade, pos;
    /** How far it can come from the root in any pose (under 0: not asked for yet), and how much further a bone that a clip stretches takes it (a spout, a tongue). */
    mutable double reach = -1;
    double more = 0;
    /** All but the body: the grids it was drawn as and the lines of them that stay, as `Sink` records them (for the game build). */
    struct Drawn { List<int> grids, frame, pockets; };
    Opt<Drawn> drawn;
  };

  /** Stands on the ground at the origin, facing +Z, in metres. */
  std::shared_ptr<Group> object = std::make_shared<Group>();
  Rec<Joint*> bones;
  std::shared_ptr<Skeleton> skeleton = std::make_shared<Skeleton>();
  AnimationMixer mixer{object.get()};
  /** Empty objects that go with the body, to hang things on: `hat`, `neck`, `saddle`, `nose`, `mouth`, `girth`, `tail` and the species' own. +Y out of the body, +Z ahead. */
  Rec<Object3D*> anchors;
  /** The clip that plays; "" for none. */
  Str current;

  explicit Animal(const AnimalConfig& config);
  ~Animal();
  Animal(const Animal&) = delete;
  Animal& operator=(const Animal&) = delete;

  const AnimalConfig& config() const { return built->config; }
  const SpeciesDef& species() const { return *built->def; }
  /** Metres to a unit of the space it is modelled in. */
  double scale() const { return built->K; }
  /** How long its legs are, in metres: what its gaits are measured by. */
  double leg() const { return built->solver->L * built->K; }
  /** The config as given, to be made again from. */
  AnimalConfig toJSON() const { return built->config; }
  /** Changed: what differs is built or painted again, and what plays goes on. A colour, a pattern or a seed is only painted. */
  Animal& set(const AnimalConfig& next);
  /** `dog.set([](AnimalConfig& c) { c.colors["coat"] = "#aa7744"; });` */
  template <class F> requires std::is_invocable_v<F&, AnimalConfig&> Animal& set(F change) { AnimalConfig next = config(); change(next); return set(next); }

  /** A config with everything that was left out filled in: the same animal, however the library's own breeds change later. */
  static AnimalConfig whole(const AnimalConfig& c);

  // ---- clips -------------------------------------------------------------------------------------------------------------------------------
  /** Every clip it has: its plan's, with its own over them. */
  List<Str> clipNames() const;
  const Rec<Gait>& gaits() const { return built->gaits; }
  /** What a clip is and does on this animal, without baking it. */
  const AnimalClipInfo& info(std::string_view name) const;
  /** One moment of a clip (`u` 0 to 1), solved: for checks and for tools. */
  AFrame frame(std::string_view name, double u) const;
  /** What the frames are made on: the skeleton as it stands, the body, and the solver (`bone` says where a bone was in the last frame). */
  struct Inside { const Skel& skel; const Flesh& flesh; Kit& kit; Solver& solver; const FleshMesh& skin; const Traits& traits; const Rec<Str>& colors; };
  Inside inside() const { return {built->skel, built->flesh, built->kit, *built->solver, *built->skin, built->traits, built->colors}; }
  /** A clip baked for this body. (What a clip says of itself is in `info`.) */
  std::shared_ptr<AnimationClip> getClip(std::string_view name);
  AnimationAction& play(const Str& name, const AnimalPlay& o = {});
  void update(double dt) { mixer.update(dt); }
  /** Everything it is drawn with: the body first, then its own pieces, then what it wears. */
  const List<Piece>& pieces() const { return meshes; }
  /** The skin in so many triangles and its coat on so many pixels a side, for the game build: laid out as the body's own mesh is, with the shading that mesh has. */
  struct Coarser { Atlas atlas; Floats color; std::vector<uint8_t> coat; };
  Coarser coarser(double triangles, int size) const;
  /** The room a mesh of it takes wherever its root has gone, in its own space, whatever pose it is in: for a camera to leave it out. */
  Sphere room(const Piece& p) const;
  void dispose();

 private:
  struct Read { const SpeciesDef* def; const BreedDef* breed; Traits traits; Rec<Str> colors; };
  /** (In this order: each is made from those before it, and points to them. So it stays where it is.) */
  struct Built {
    AnimalConfig config;
    const SpeciesDef* def;
    const BreedDef* breed;
    Traits traits;
    Rec<Str> colors;
    double detail;
    /** Whether its hide or its feathers are off, and which. */
    Bare bare;
    Skel skel;
    Flesh flesh;
    Kit kit;
    std::shared_ptr<const FleshMesh> skin;
    Atlas atlas;
    /** Metres to a unit. */
    double K;
    Probes probes;
    Opt<Solver> solver;
    Manner manner;
    Rec<Gait> gaits;
    /** Every clip it has: its plan's, with its own over them. Worked out once it is asked for. */
    Named<std::shared_ptr<const AnimalClip>> table;
    /** What it has on: its breed's things, and over them what was asked for. */
    Rec<WearPick> wear() const { Rec<WearPick> all = breed->wear; return all.take(config.wear), all; }
    Built(const AnimalConfig& config, Read r, double detail);
    Built(const Built&) = delete;
    Built& operator=(const Built&) = delete;
  };
  std::unique_ptr<Built> built;
  std::shared_ptr<AnimationAction> action;
  Named<std::shared_ptr<AnimationClip>> clips;
  mutable std::unordered_map<Str, AnimalClipInfo> infos;
  Texture coat;
  List<Piece> meshes;
  bool goOn = true;

  static Read read(const AnimalConfig& c);
  void build(const AnimalConfig& config);
  void paint();
  Paint painter() const;
  const Named<std::shared_ptr<const AnimalClip>>& table() const;
  const AnimalClip& clipDef(std::string_view name) const;
  ClipContext context(const AnimalClip& d) const;
  void stretched(int bone, double big);
  void clear();
};

}  // namespace fx::animals
