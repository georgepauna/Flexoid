#include "ear.h"

#include "math.h"

namespace fx {

EarFrame earOn(const Tube& head, const Dims& d, double earSize, double sgn) {
  const double U = d.hh / HH;
  const double es = earSize * U;
  // The ear grows out of the side of the head just in front of where the head is widest. Its front edge lies on the
  // skull, as upright as the skull is there; from it the ear stands off the head by a good twenty degrees, so that its
  // face looks out and a little forward (from the front quarter an ear is seen, not its edge), and it leans back at the top.
  const double f0 = 0.4, zAt = 0.006 * U;
  const auto onSkull = [&](double f) {
    const double t = head.tOf(d.chinY + f * d.hh);
    Vec3 p, n;
    double prev = 1e9;
    for (int deg = 40; deg >= -40; deg -= 2) {
      head.surf(t, (sgn > 0 ? deg : 180 - deg) * DEG, p, n);
      const double z = p.z - d.headZ;
      if (z <= zAt) {
        const double k = prev > 1e8 ? 0 : (zAt - z) / (prev - z);
        head.surf(t, (sgn > 0 ? deg + 2 * k : 180 - deg - 2 * k) * DEG, p, n);
        break;
      }
      prev = z;
    }
    return p;
  };
  Vec3 O = onSkull(f0);
  const Vec3 lean = onSkull(f0 + 0.08).sub(onSkull(f0 - 0.08)).normalize();
  const double offA = 18 * DEG, tiltA = 14 * DEG;
  const Vec3 back(sgn * sin(offA), 0, -cos(offA));
  const Vec3 eUp = lean.clone().multiplyScalar(cos(tiltA)).addScaledVector(back, sin(tiltA)).normalize();
  Vec3 eOut = Vec3().crossVectors(eUp, back).normalize();
  if (eOut.x * sgn < 0) eOut.negate();
  Vec3 eBack = Vec3().crossVectors(eOut, eUp).normalize();
  if (eBack.z > 0) eBack.negate();
  O.addScaledVector(eBack, 0.0098 * es).addScaledVector(eOut, 0.002 * es);
  return {.O = O, .up = eUp, .out = eOut, .back = eBack, .es = es, .U = U};
}

Vec3 pierced(const EarFrame& f) {
  return f.O.clone().addScaledVector(f.back, LOBE.back * f.es).addScaledVector(f.up, LOBE.up * f.es).addScaledVector(f.out, ((LOBE.front + LOBE.behind) / 2) * f.es);
}

}  // namespace fx
