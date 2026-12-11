import { ShaderMaterial, Vector2, Vector3, Vector4 } from "three";
import type { StageColours } from "@/lib/stage/protocol";
import type { HeroPass } from "./formations";
import { DOLLY, FAR_RATE, GROUP, QUIET_EDGE, QUIET_LIMIT } from "./formations";

/**
 * The field's one material. Particles are placed in CSS pixels by the vertex
 * shader (no camera): each sits on its mark when the page is at its anchor and
 * moves with the scroll at a rate set by its depth (under reduced motion, at
 * the page's own rate: no drift). Depth is also lightness:
 * far particles are field-far, near ones field-near. Within 64px of the
 * pointer a particle turns field-live and leans towards it. Over a block of
 * reading text a particle is not drawn at all: it fades out as it comes up to
 * the block's edge and returns on the far side.
 * Leaving the hero is the exception: its particles are not carried by the
 * scroll but passed by a camera travelling forward through them (formations.ts,
 * dolly). Under reduced motion they are carried with the page like the rest.
 * Colours are written as given (sRGB in, sRGB out), so they match the tokens exactly.
 */

/** A number as a GLSL float literal. */
const float = (value: number) => (Number.isInteger(value) ? `${value}.0` : String(value));

const VERTEX = /* glsl */ `
attribute float aAnchor;
attribute float aGroup;
attribute float aSeed;
uniform vec2 uViewport;
uniform float uScroll;
uniform float uTravel;
uniform vec3 uPointer; // x, y in pixels; z is how present the pointer is, 0 to 1
uniform float uTime;
uniform float uMotion; // 0 under reduced motion
uniform float uDpr;
uniform vec4 uQuiet[ ${QUIET_LIMIT} ]; // blocks of reading text: x, y, width, height, in the space of uScroll
uniform vec4 uHero; // the pass through the hero: vanishing point x, y; the hero's anchor; the scroll it takes to leave
varying float vNear;
varying float vLive;
varying float vRadius;
varying float vFade;

void main() {
	float depth = position.z;
	vec2 p = position.xy;
	// The hero's own particles, while things may move: the camera passes through them.
	float passing = uMotion * ( 1.0 - step( 0.5, abs( aAnchor - uHero.z ) ) );

	// A seam is drawn only as the page nears it: gone at 0.6 of a screen away, whole within 0.25.
	vFade = 1.0;
	if ( abs( aGroup - ${GROUP.seam}.0 ) < 0.5 ) vFade = 1.0 - smoothstep( 0.25, 0.6, abs( aAnchor - uScroll ) / uViewport.y );

	// Parallax: far particles follow the scroll at ${FAR_RATE} of its rate, near ones at the full rate.
	// Under reduced motion there is no drift: all of them go with the page.
	p.y += ( aAnchor - uScroll ) * mix( 1.0, mix( ${float(FAR_RATE)}, 1.0, depth ), uMotion ) * ( 1.0 - passing );
	// Work travels sideways. The lanes go with the windows, the nearest at the windows' own rate;
	// the loose field drifts the same way far more slowly and wraps, so the whole space trucks.
	if ( abs( aGroup - ${GROUP.lanes}.0 ) < 0.5 ) p.x -= uTravel * mix( 0.3, 1.0, depth );
	if ( aGroup < 0.5 ) p.x = mod( p.x - uTravel * mix( 0.04, 0.3, depth ), uViewport.x );

	// Leaving the hero: depth is distance from the camera, and the camera travels forward through the
	// hero's field as the hero scrolls away, past the farthest particle by ${DOLLY.through} of the way. Each
	// particle is drawn where perspective puts it, parting from the vanishing point as it nears; the nearest
	// part fastest. It grows a little, and is gone as it reaches the camera if it has not left the frame.
	float grow = 1.0;
	if ( passing > 0.5 ) {
		float ahead = mix( ${float(DOLLY.far)}, ${float(DOLLY.near)}, depth );
		float travelled = clamp( ( uScroll - uHero.z ) / max( uHero.w, 1.0 ), 0.0, 1.0 );
		float remaining = ahead - ${float((DOLLY.far - DOLLY.clip) / DOLLY.through)} * travelled;
		float k = ahead / max( remaining, ${float(DOLLY.clip)} );
		p = uHero.xy + ( p - uHero.xy ) * k;
		grow = min( ${float(DOLLY.grow)}, sqrt( k ) );
		vFade *= smoothstep( ${float(DOLLY.clip)}, ${float(DOLLY.fade)}, remaining );
	}

	// At rest the field breathes: a pixel or two, each particle on its own phase.
	float phase = aSeed * 6.2832;
	p += uMotion * ( 0.6 + depth ) * vec2( sin( uTime * 0.31 + phase ), cos( uTime * 0.23 + phase * 1.7 ) );

	vec2 toPointer = uPointer.xy - p;
	float distance = length( toPointer );
	vLive = uPointer.z * ( 1.0 - smoothstep( 44.0, 64.0, distance ) );
	// A lean towards the pointer, gone by 120px: gravity, not a magnet.
	p += uMotion * uPointer.z * normalize( toPointer + 0.0001 ) * 5.0 * depth * ( 1.0 - smoothstep( 0.0, 120.0, distance ) );

	// Reading text stays clear, wherever the particle has ended up.
	float clear = 1.0;
	for ( int i = 0; i < ${QUIET_LIMIT}; i ++ ) {
		vec4 zone = uQuiet[ i ];
		vec2 corner = vec2( zone.x, zone.y - uScroll );
		vec2 outside = max( corner - p, p - corner - zone.zw );
		clear = min( clear, smoothstep( ${QUIET_EDGE.gone}.0, ${QUIET_EDGE.back}.0, max( outside.x, outside.y ) ) );
	}
	vFade *= clear;

	vNear = step( 0.66, depth );
	vRadius = ( 0.8 + depth * 1.1 ) * grow;
	gl_Position = vec4( p.x / uViewport.x * 2.0 - 1.0, 1.0 - p.y / uViewport.y * 2.0, 0.0, 1.0 );
	gl_PointSize = ( vRadius * 2.0 + 2.0 ) * uDpr;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uFar;
uniform vec3 uNear;
uniform vec3 uLive;
uniform float uReveal;
uniform float uDpr;
varying float vNear;
varying float vLive;
varying float vRadius;
varying float vFade;

void main() {
	// A disc of vRadius CSS pixels with a one-pixel soft edge.
	float fromCentre = length( gl_PointCoord - 0.5 ) * ( vRadius * 2.0 + 2.0 );
	float alpha = ( 1.0 - smoothstep( vRadius - 0.5, vRadius + 0.5, fromCentre ) ) * uReveal * vFade;
	if ( alpha <= 0.003 ) discard;
	vec3 colour = mix( mix( uFar, uNear, vNear ), uLive, vLive );
	gl_FragColor = vec4( colour, alpha );
}
`;


export interface FieldFrame {
  width: number;
  height: number;
  scroll: number;
  travel: number;
  time: number;
  dpr: number;
  reveal: number;
  motion: boolean;
  pointer: { x: number; y: number; presence: number };
}

/** "#rrggbb" to its three channels, 0 to 1, as written. */
function channels(hex: string, into: Vector3) {
  const value = Number.parseInt(hex.trim().replace("#", "").slice(0, 6), 16);
  if (Number.isNaN(value)) return;
  into.set(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255);
}

export function createFieldMaterial() {
  const uniforms = {
    uViewport: { value: new Vector2(1, 1) },
    uScroll: { value: 0 },
    uTravel: { value: 0 },
    uPointer: { value: new Vector3(-9999, -9999, 0) },
    uTime: { value: 0 },
    uMotion: { value: 1 },
    uDpr: { value: 1 },
    uReveal: { value: 0 },
    uFar: { value: new Vector3() },
    uNear: { value: new Vector3() },
    uLive: { value: new Vector3() },
    // Flat: four numbers a block. Empty slots sit far away and clear nothing.
    uQuiet: { value: new Float32Array(QUIET_LIMIT * 4).fill(-1e6) },
    // No hero until the field says where it is: an anchor no particle has.
    uHero: { value: new Vector4(0, 0, -1e6, 1) },
  };
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });

  return {
    material,
    setColours(colours: StageColours) {
      channels(colours.far, uniforms.uFar.value);
      channels(colours.near, uniforms.uNear.value);
      channels(colours.live, uniforms.uLive.value);
    },
    /** The page's blocks of reading text, as buildField lays them out. */
    setQuiet(zones: Float32Array) {
      if (zones.length === uniforms.uQuiet.value.length) uniforms.uQuiet.value.set(zones);
    },
    /** Where the hero is and where its particles part from, as buildField lays them out. */
    setHero(hero: HeroPass) {
      uniforms.uHero.value.set(hero.vanish.x, hero.vanish.y, hero.anchor, hero.exit);
    },
    update(frame: FieldFrame) {
      uniforms.uViewport.value.set(frame.width, frame.height);
      uniforms.uScroll.value = frame.scroll;
      uniforms.uTravel.value = frame.travel;
      uniforms.uTime.value = frame.time;
      uniforms.uDpr.value = frame.dpr;
      uniforms.uReveal.value = frame.reveal;
      uniforms.uMotion.value = frame.motion ? 1 : 0;
      uniforms.uPointer.value.set(frame.pointer.x, frame.pointer.y, frame.pointer.presence);
    },
    dispose() {
      material.dispose();
    },
  };
}
