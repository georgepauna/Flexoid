#pragma once
#include "../birds.h"

/** Out of the duck's wardrobe and from the way she swims: what the others at the water are drawn with as well (`using namespace waterside;`). */
namespace fx::animals::waterside {

// ---- the looks of what is worn: `{{"brass", metal("#d3ab53")}}` ----------------------------------------------------------------------------------
inline ChannelLook cloth_(const char* color) { return {"cloth", color}; }
inline ChannelLook metal(const char* color) { return {"metal", color}; }
inline ChannelLook leather(const char* color) { return {"leather", color}; }
inline ChannelLook knit(const char* color) { return {"knit", color}; }
inline ChannelLook rubber(const char* color) { return {"rubber", color}; }
inline ChannelLook felt(const char* color) { return {"felt", color}; }
inline ChannelLook straw(const char* color) { return {"straw", color}; }

/** A thing turned round the axis of the hat's place, `r` to the unit: `m` puts it there, `s` moves it, and `P(x, y, z)` is a point in it. */
struct Hat {
  double r = 1;
  Mat4 m;
  Skin s{};
  Vec3 operator()(double x, double y, double z) const { return Vec3(x, y, z).applyMatrix4(m); }
};
struct HatWay { double ahead = 0, up = 0, tilt = 0, roll = 0; };
/** `c` of the head's half width is one unit of it. */
Hat hatOn(Kit& k, double c, const HatWay& o = {});
/** A ring round a hat's axis, from its front round by the left. */
List<Vec3> hoop(const Fn<Vec3(double x, double y, double z)>& P, double r, const Of<double(double q)>& y, int n = 36, double wide = 1);
struct NeckRing { Vec3 at, ahead; double r = 0; };
/** Round the neck `f` of the way up it: its middle, its way and how thick it is there. */
NeckRing neckRing(Kit& k, double f);
/** A thong under the chin: from both sides of a hat, `from` the left one's, down over the cheeks, with a slider. */
void chinStrap(Kit& k, std::string_view channel, const Vec3& from, double r, std::string_view slider = "");

/** A foot ('L' or 'R') where it would be if its bones pointed so (degrees from straight down, as `dangling` has them, which keeps every foot out of the ground: this one may go under the water). Say where the trunk is first. */
void under(APose& p, const ClipContext& a, char id, const V4& to, double out = 0);

}  // namespace fx::animals::waterside
