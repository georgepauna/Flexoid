// Tearing: frayed hems, holes, and what goes with the cloth that is gone.
#pragma once
#include "../core/builder.h"
#include "../core/tube.h"

namespace fx::parts {

struct Ctx;
struct Cover;

/**
 * Tearing. From "ragged" on, the free hems of cloth fray into teeth, and at
 * "torn" a sleeve or a trouser leg comes off short and holes open at the knees,
 * the elbows and over the ribs. A tear belongs to the garment, not to one
 * surface of it: every layer the part draws on that limb is cut the same way,
 * and whatever is sewn on top (pockets, seams, buttons, cuffs) goes with the
 * cloth that is gone, so nothing is left hanging in the air. The body under a
 * tear is drawn again, so skin shows through.
 */

/** How readily a material tears (0: it does not, it only gets scratched and stained). */
double softness(std::string_view kind);

enum class Limb : uint8_t { torso, arm, leg };

/** A ragged hem: `rag` is 0..1 of the deepest tear (`depth`, metres) at each angle; `cols` draws it finely enough. */
struct HemRag {
  Fn<double(double theta)> rag;
  double depth;
  int cols;
};

/**
 * A ragged edge around a loop, 0..1: big bites with small teeth on them, and
 * with `rips` a few deep narrow ones. `cols` is how finely the edge can be drawn.
 */
Fn<double(double theta)> ragged(int seed, double cols, int rips = 0);

class Tears {
  struct Edge {
    int id;
    const Tube* tube;
    bool atEnd;
    Fn<double(double theta)> edge;
    Fn<double(double theta)> depth;
    /** The deepest it goes. */
    double max;
    /** How far off the body the torn cloth lies: at the middle of its sweep, and anywhere on it. */
    double off;
    Fn<double(double theta, double t)> offAt;
    /** The cloth's own push away from the tube (a hanging sleeve). */
    Fn<void(Vec3& p, double theta, double t)> warp;
    /** The cloth it was torn from, and the sweep of angles that cloth covers. */
    Str channel;
    V2 sweep;
  };
  struct Hole : LoftHole {
    const Tube* tube;
    double theta;
    double reach;
    double off;
  };
  /** Triangles that are cut already, or that no tear cuts (`exempt`), by the edges they were cut along. */
  struct Done { Sink* sink; int from, to; bool exempt; List<int> edges; };

  Ctx* c;
  List<Edge> edges;
  List<Hole> holes;
  List<const Tube*> holed;
  std::array<bool, 3> kept{};
  List<Done> done;
  /** The part hung a skirt from the body, and tore the hem the skirt hangs from. */
  bool skirt = false;
  bool hem = false;
  std::map<int, Opt<HemRag>> rags;
  /** How low the part's cloth reaches on the body. */
  double floor = INF;

  Opt<Limb> limb(const Tube& tube) const;
  int seed(const Tube& tube, int n) const;
  void punch(const Tube& tube, Limb limb, double from, double to, double soft, bool torn, const Fn<double(double theta, double t)>& offAt);
  Opt<V3> locate(const Tube& tube, Limb limb, const Vec3& p) const;

 public:
  explicit Tears(Ctx* c) : c(c) {}
  /** The part asked to stay in one piece. */
  bool off = false;
  /** Only the hem at this height on the body tears (set for the second go at a layered garment). */
  Opt<double> hemAt;

  /** Leave the hems of this limb whole (a bodice whose hem is a waist seam, a sleeve that ends in a glove). */
  void keep(Limb limb) { kept[static_cast<int>(limb)] = true; }
  /** These triangles hang free (a skirt, a tail): no tear of the body under them cuts them. */
  void exempt(Sink& sink, int from, int to);
  void noteSkirt() { skirt = true; }
  bool conflict() const { return skirt && hem && !kept[0]; }
  struct Layered { Opt<double> at; bool keep; };
  /**
   * A layered garment tore a hem it should not have: a shirt front under a jacket has a hem of its own, and tearing
   * that cuts the jacket in two. Says how to build the part again: with only the lowest hem torn (`at`), or, when
   * even that one has cloth hanging below it, with the body hems left whole (`keep`).
   */
  Opt<Layered> layered() const;

  /** Draw a loft the way the part's condition leaves it. `run` does the drawing. */
  void draw(const Str& channel, const Tube& tube, const LoftOpts& o, Sink& sink, const Fn<void(const LoftOpts& o)>& run);
  /**
   * The ragged hem of hanging cloth (skirts, coat tails, cloaks), or null while
   * the part is whole. The first piece drawn decides; its trims and linings,
   * drawn after it with the same `n`, are cut the same way. (good for as long as the part is being built)
   */
  const HemRag* hemRag(const Str& channel, double cols, int n = 0);
  /** Is the cloth of this part gone at a point? */
  bool gone(const Vec3& p) const { return gone(p, nullptr, false); }
  /**
   * `cut`: a piece already cut along these edges and every hole. `hard`: a buckle or a plate, which goes only if
   * it sat on the cloth that tore, not if it is armour standing over it.
   */
  bool gone(const Vec3& p, const List<int>* cut, bool hard) const;
  /** Loose threads hanging from the torn hems. */
  void fray(MeshBuilder& b);
  /** Take away whatever the part drew on cloth that is no longer there. */
  void clip(MeshBuilder& b);
  /** Stretches of the body that show through the tears, so the skin there is drawn. */
  List<Cover> exposed() const;
};

/** What is left of the covers a part claims once its tears are open. */
List<Cover> uncover(const List<Cover>& covers, const List<Cover>& open);

}  // namespace fx::parts
