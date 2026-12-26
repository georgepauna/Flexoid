/**
 * What is inside a triangle of the faceted look: a slow change of lightness from one side to the other, soft blots with
 * fine short dabs in them, as of a nearly dry brush, and along one side a thin line, as of a crease in paper. No picture is loaded for it. One number to a
 * triangle says how its first side lies, how big it is and how much of the paint shows on what it is made of; the rest
 * is drawn from that where the pixels are, by where they lie on the body as it was modelled. So it belongs to the
 * triangle, goes where the body goes, and has nothing to do with the screen but this: the dabs go before they are finer than two
 * pixels, a triangle twenty pixels broad has half of it, and one of less than sixteen none.
 */

/** How much of it shows: none (an eye), and on skin, on metal, and on cloth, leather and hair. */
export const MUCH = [0, 0.5, 0.75, 1];
const TAU = Math.PI * 2, TURNS = 512, STEPS = 32, LEAST = 0.004, STEP = 1.17;

/** The number, from 0 to 1, of the triangle a, b, c, which faces (x, y, z); `much` counts in `MUCH`. */
export function told(p: ArrayLike<number>, a: number, b: number, c: number, x: number, y: number, z: number, much: number): number {
  if (!much) return 0;
  const side = (u: number, v: number, q: number) => p[v * 3 + q] - p[u * 3 + q], len = (u: number, v: number) => Math.sqrt(side(u, v, 0) ** 2 + side(u, v, 1) ** 2 + side(u, v, 2) ** 2);
  // two ways that lie in the triangle: one level (or, of one that lies flat, towards X), and what stands on it
  const flat = Math.abs(y) > 0.9, tx = flat ? 0 : z, ty = flat ? -z : 0, tz = flat ? y : -x, l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
  const ex = side(a, b, 0), ey = side(a, b, 1), ez = side(a, b, 2), s = (ex * tx + ey * ty + ez * tz) / l, u = (ex * (y * tz - z * ty) + ey * (z * tx - x * tz) + ez * (x * ty - y * tx)) / l;
  const turn = Math.floor((Math.atan2(u, s) / TAU + 1) * TURNS + 0.5) % TURNS, mean = (len(a, b) + len(b, c) + len(c, a)) / 3;
  let size = 1;
  for (let k = LEAST * STEP; size < STEPS - 1 && mean > k * STEP; k *= STEP) size++;
  return ((much * STEPS + size) * TURNS + turn) / 65535;
}

const f = (x: number) => x.toFixed(4);
/** Its two halves in GLSL, for three.js; native/vulkan/glsl/paint.glsl has the same for Vulkan. A corner's half: all of it is said by the corner that speaks for the triangle. */
export const PAINT_VERTEX = `
varying vec3 vOn;
flat varying vec4 vAlong, vAcross, vBrush;
flat varying vec3 vSlope;
void painted( float told, vec3 p, vec3 n ) {
	float w = floor( told * 65535.0 + 0.5 ), much = floor( w / ${f(TURNS * STEPS)} ), size = floor( w / ${f(TURNS)} ) - much * ${f(STEPS)}, a = mod( w, ${f(TURNS)} ) * ${f(TAU / TURNS * 100)} / 100.0;
	vec3 t = normalize( abs( n.y ) > 0.9 ? vec3( 0.0, - n.z, n.y ) : vec3( n.z, 0.0, - n.x ) ), r = fract( w * vec3( 0.61803, 0.41421, 0.73205 ) ), l;
	t = cos( a ) * t + sin( a ) * cross( n, t );
	vec3 b = cross( n, t );
	size = ${f(LEAST)} * pow( ${f(STEP)}, size + 0.5 );
	vOn = p;
	vAlong = vec4( t, - dot( t, p ) );
	vAcross = vec4( b, - dot( b, p ) );
	vBrush = vec4( cos( r.x * 6.2832 ), sin( r.x * 6.2832 ), size, much < 0.5 ? 0.0 : much < 1.5 ? ${f(MUCH[1])} : much < 2.5 ? ${f(MUCH[2])} : 1.0 );
	vSlope = vec3( vec2( cos( r.y * 6.2832 ), sin( r.y * 6.2832 ) ) * ( 0.6 + 0.8 * r.z ), r.z < 0.4 ? 1.0 : r.z < 0.62 ? - 1.0 : 0.0 );
}`;
/** From one side of a triangle to the other, the blots, the dabs in them and the crease, each as a share of its colour: on a dark one, for on a pale one it is `DARK / (DARK / 2 + root of its light)` of that. `DAB`: half as broad as a dab is, in metres. */
export const SLOPE = 0.44, BLOT = 0.35, STREAK = 0.5, CREASE = 0.7, DARK = 0.42, DAB = 0.0017;
export const PAINT_FRAGMENT = `
varying vec3 vOn;
flat varying vec4 vAlong, vAcross, vBrush;
flat varying vec3 vSlope;
float dry( vec2 p ) {
	vec2 i = floor( p ), q = p - i;
	q = q * q * ( 3.0 - 2.0 * q );
	vec4 h = fract( ( vec4( i.x, i.x + 1.0, i.x, i.x + 1.0 ) * 0.1031 + 7.13 ) * ( vec4( i.y, i.y, i.y + 1.0, i.y + 1.0 ) * 0.1131 + 3.71 ) );
	h = fract( h * ( h + 33.33 ) * 17.17 );
	return mix( mix( h.x, h.y, q.x ), mix( h.z, h.w, q.x ), q.y ) - 0.5;
}
float paint( vec3 color ) {
	vec2 q = vec2( dot( vAlong, vec4( vOn, 1.0 ) ), dot( vAcross, vec4( vOn, 1.0 ) ) );
	float pixel = max( length( dFdx( q ) ), length( dFdy( q ) ) ), size = vBrush.z, much = vBrush.w * ( 1.0 - smoothstep( 0.036, 0.064, pixel / size ) );
	if ( much <= 0.0 ) return 1.0;
	much *= ${f(DARK)} / ( ${f(DARK / 2)} + sqrt( dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ) ) );
	float broad = max( ${f(DAB)}, size * 0.025 );
	vec2 r = vec2( dot( q, vBrush.xy ), dot( q, vec2( - vBrush.y, vBrush.x ) ) ) / broad;
	float blot = dry( r * vec2( 0.21, 0.13 ) + 50.0 ), dab = dry( vec2( r.x + 1.5 * blot, r.y * 0.45 ) + 90.0 ) * ( 1.0 + 1.6 * blot ) * ( 1.0 - smoothstep( 0.6, 1.3, pixel / broad ) );
	float line = vSlope.z * ( 1.0 - smoothstep( 0.0, max( 0.0022, 1.6 * pixel ), q.y ) );
	return 1.0 + much * ( ${f(SLOPE)} * dot( q / size - vec2( 0.5, 0.29 ), vSlope.xy ) + ${f(BLOT)} * blot + ${f(STREAK)} * dab + ${f(CREASE)} * line );
}`;
