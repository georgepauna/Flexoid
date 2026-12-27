import { ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat } from 'three';
import { clamp } from '../core/math';
import { CELL, EDGE, FINE, HIGH, KINDS, netPicture, WIDE } from './net';

/**
 * What is inside a triangle of the faceted look: a slow change of lightness from one side to the other, soft blots with
 * fine short dabs in them, as of a nearly dry brush, along one side a thin line, as of a crease in paper, and on cloth and
 * leather a net of smaller triangles. Blots, dabs and nets are read from one small picture (`netPicture`), a single place to a pixel. One number to a
 * triangle says how its first side lies, how big it is and how much of the paint shows on what it is made of, and a second
 * how it is shaped, for its net to lie corner on corner; the rest
 * is drawn from that where the pixels are, by where they lie on the body as it was modelled. So it belongs to the
 * triangle, goes where the body goes, and has nothing to do with the screen but this: the dabs go as they get finer than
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

/** How finely the second number says a shape, and from where to where: the first side along itself, the third corner along it and off it, each a share of the size. */
const FAR = [0, 1.8], ALONG = [-1, 1.8], OFF = [0, 1.55];
/**
 * The second number, from 0 to 1, of the same triangle, whose first is `own`: what it is laid over its net by; 0 for one that has none.
 */
export function shaped(p: ArrayLike<number>, a: number, b: number, c: number, x: number, y: number, z: number, own: number): number {
  const w = Math.round(own * 65535), much = Math.floor(w / (TURNS * STEPS)), size = LEAST * Math.pow(STEP, Math.floor(w / TURNS) - much * STEPS + 0.5), turn = ((w % TURNS) * TAU) / TURNS;
  if (much < 3 || size < KINDS[0]) return 0;
  const flat = Math.abs(y) > 0.9, tx = flat ? 0 : z, ty = flat ? -z : 0, tz = flat ? y : -x, l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1, C = Math.cos(turn) / l, S = Math.sin(turn) / l;
  // (the two ways in it, as the shader has them)
  const s = [C * tx + S * (y * tz - z * ty), C * ty + S * (z * tx - x * tz), C * tz + S * (x * ty - y * tx)], u = [y * s[2] - z * s[1], z * s[0] - x * s[2], x * s[1] - y * s[0]];
  const on = (way: number[], v: number) => ((p[v * 3] - p[a * 3]) * way[0] + (p[v * 3 + 1] - p[a * 3 + 1]) * way[1] + (p[v * 3 + 2] - p[a * 3 + 2]) * way[2]) / size;
  const far = on(s, b), along = on(s, c), off = on(u, c), step = (v: number, [from, to]: number[], n: number) => Math.round(clamp((v - from) / (to - from), 0, 1) * n);
  // (one that stands on edge to the way it is said to face has no room for a net)
  if (far < 0.25 || off < 0.15) return 0;
  return (step(far, FAR, 31) * 2048 + step(along, ALONG, 63) * 32 + step(off, OFF, 31)) / 65535;
}

let kept: DataTexture | null = null;
/** The picture, for three.js. */
export function netTexture(): DataTexture {
  if (!kept) {
    kept = new DataTexture(netPicture(), WIDE, HIGH, RGBAFormat);
    kept.name = 'flexoid_net', kept.wrapS = kept.wrapT = ClampToEdgeWrapping, kept.magFilter = LinearFilter, kept.minFilter = LinearMipmapLinearFilter, kept.generateMipmaps = true, kept.needsUpdate = true;
  }
  return kept;
}

const f = (x: number) => x.toFixed(4);
/** From one side of a triangle to the other, and the crease, each as a share of its colour as what the picture says is: on a dark one, for on a pale one it is `DARK / (DARK / 2 + root of its light)` of that. `DAB`: half as broad as a dab is, in metres. */
export const SLOPE = 0.44, CREASE = 0.7, DARK = 0.42, DAB = 0.0017;
const SPAN = CELL - 2 * EDGE;
/** Its two halves in GLSL, for three.js; native/vulkan/glsl/paint.glsl has the same for Vulkan. A corner's half: all of it is said by the corner that speaks for the triangle, by its two numbers. */
export const PAINT_VERTEX = `
varying vec3 vOn;
flat varying vec4 vAlong, vAcross, vBrush, vNet;
flat varying vec3 vSlope, vLaid;
void painted( vec2 said, vec3 p, vec3 n ) {
	float w = floor( said.y * 65535.0 + 0.5 ), much = floor( w / ${f(TURNS * STEPS)} ), size = floor( w / ${f(TURNS)} ) - much * ${f(STEPS)}, a = mod( w, ${f(TURNS)} ) * ${f((TAU / TURNS) * 100)} / 100.0;
	vec3 t = normalize( abs( n.y ) > 0.9 ? vec3( 0.0, - n.z, n.y ) : vec3( n.z, 0.0, - n.x ) ), r = fract( w * vec3( 0.61803, 0.41421, 0.73205 ) );
	t = cos( a ) * t + sin( a ) * cross( n, t );
	vec3 b = cross( n, t );
	size = ${f(LEAST)} * pow( ${f(STEP)}, size + 0.5 );
	vOn = p;
	vAlong = vec4( t, - dot( t, p ) );
	vAcross = vec4( b, - dot( b, p ) );
	vSlope = vec3( vec2( cos( r.y * 6.2832 ), sin( r.y * 6.2832 ) ) * ( 0.6 + 0.8 * r.z ) * ${f(SLOPE)}, ( r.z < 0.4 ? 1.0 : r.z < 0.62 ? - 1.0 : 0.0 ) * ${f(CREASE)} );
	much = much < 0.5 ? 0.0 : much < 1.5 ? ${f(MUCH[1])} : much < 2.5 ? ${f(MUCH[2])} : 1.0;
	float form = floor( said.x * 65535.0 + 0.5 ), k = floor( r.x * 4.0 ), fine;
	if ( much > 0.9 && form > 0.5 ) {
		float far = floor( form / 2048.0 ), along = floor( form / 32.0 ) - far * 64.0, off = mod( form, 32.0 );
		vec3 at = vec3( far * ${f(FAR[1])} / 31.0, along * ${f(ALONG[1] - ALONG[0])} / 63.0 + ${f(ALONG[0])}, off * ${f(OFF[1])} / 31.0 ) * size;
		vNet = vec4( 1.0 / at.x, - at.y / ( at.x * at.z ), 0.0, 1.0 / at.z ) * ${f(SPAN)};
		vLaid = vec3( vec2( mod( k, 2.0 ), floor( k / 2.0 ) ) * ${f(CELL)} + ${f(EDGE)}, size < ${f(KINDS[1])} ? 0.0 : size < ${f(KINDS[2])} ? 1.0 : size < ${f(KINDS[3])} ? 2.0 : 3.0 );
	} else {
		vec2 c = vec2( cos( r.x * 6.2832 ), sin( r.x * 6.2832 ) ) / ( max( ${f(DAB)}, size * 0.025 ) * ${f(FINE)} );
		vNet = vec4( c.x, c.y, - c.y, c.x );
		vLaid = vec3( ${f(2 * CELL + CELL * 0.8)} + ${f(CELL * 0.4)} * r.y - size * dot( vNet.xy, vec2( 0.5, 0.29 ) ), ${f(CELL * 0.8)} + ${f(CELL * 0.4)} * r.z - size * dot( vNet.zw, vec2( 0.5, 0.29 ) ), k );
	}
	vBrush = vec4( size, much, max( length( vNet.xz ), length( vNet.yw ) ), 0.0 );
}`;
export const PAINT_FRAGMENT = `
uniform sampler2D uNet;
varying vec3 vOn;
flat varying vec4 vAlong, vAcross, vBrush, vNet;
flat varying vec3 vSlope, vLaid;
float paint( vec3 color ) {
	vec2 q = vec2( dot( vAlong, vec4( vOn, 1.0 ) ), dot( vAcross, vec4( vOn, 1.0 ) ) );
	float pixel = max( length( dFdx( q ) ), length( dFdy( q ) ) ), size = vBrush.x, much = vBrush.y * ( 1.0 - smoothstep( 0.036, 0.064, pixel / size ) );
	if ( much <= 0.0 ) return 1.0;
	much *= ${f(DARK)} / ( ${f(DARK / 2)} + sqrt( dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ) ) );
	vec4 four = textureLod( uNet, ( vLaid.xy + vec2( dot( vNet.xy, q ), dot( vNet.zw, q ) ) ) / vec2( ${f(WIDE)}, ${f(HIGH)} ), log2( pixel * vBrush.z ) );
	float got = 2.0 * dot( four, vec4( equal( vec4( 0.0, 1.0, 2.0, 3.0 ), vec4( vLaid.z ) ) ) ) - 1.0;
	float line = vSlope.z * ( 1.0 - smoothstep( 0.0, max( 0.0022, 1.6 * pixel ), q.y ) );
	// (what is dark by several of them at once is a dark of the colour still, and not black)
	float all = much * ( dot( q / size - vec2( 0.5, 0.29 ), vSlope.xy ) + got + line );
	return all < 0.0 ? 1.0 / ( 1.0 - all ) : 1.0 + all;
}`;
