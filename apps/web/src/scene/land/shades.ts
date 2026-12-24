import { AIRCRAFT } from '@df3d/aircraft';
import { rotate, vec } from '@df3d/shared';
import * as THREE from 'three';
import type { PlaneView } from '../../game/session.ts';

/** Shadows of this many aircraft are drawn on the land. */
const MOST = 6;
/** Higher than this (m) an aircraft throws no shadow that could be seen. */
const HIGHEST = 900;

/** Shadows that aircraft throw on land and water; they tell a pilot how high he is. */
export class Shades {
  readonly uniforms = {
    uShades: { value: 0 },
    /** Place and half span, right axis and length, tail axis and wing chord. */
    uShadeAt: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) },
    uShadeRight: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) },
    uShadeBack: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) },
  };
  private readonly axis = vec();

  update(views: readonly PlaneView[], eye: THREE.Vector3): void {
    const low = views
      .filter((v) => v.plane.status !== 'gone' && v.plane.flight.touch.clearance < HIGHEST)
      .map((v) => ({
        v,
        far: Math.hypot(v.position.x - eye.x, v.position.y - eye.y, v.position.z - eye.z),
      }))
      .filter((v) => v.far < 3000)
      .sort((a, b) => a.far - b.far)
      .slice(0, MOST);
    const { uShades, uShadeAt, uShadeRight, uShadeBack } = this.uniforms;
    uShades.value = low.length;
    low.forEach(({ v }, i) => {
      const spec = AIRCRAFT[v.plane.type];
      const { x, y, z } = v.position;
      uShadeAt.value[i]!.set(x, y, z, spec.wing.span / 2);
      const right = rotate(this.axis, v.attitude, vec(1, 0, 0));
      uShadeRight.value[i]!.set(right.x, right.y, right.z, spec.length);
      const back = rotate(this.axis, v.attitude, vec(0, 0, 1));
      uShadeBack.value[i]!.set(back.x, back.y, back.z, spec.wing.area / spec.wing.span);
    });
  }
}

/** `craftShade`: share of the sunlight that aircraft let through to a point. */
export const SHADES_GLSL = /* glsl */ `
uniform int uShades;
uniform vec4 uShadeAt[${MOST}];
uniform vec4 uShadeRight[${MOST}];
uniform vec4 uShadeBack[${MOST}];
float craftShade(vec3 p, vec3 sun) {
  float light = 1.0;
  for (int i = 0; i < ${MOST}; i++) {
    if (i >= uShades) break;
    vec3 d = uShadeAt[i].xyz - p;
    vec3 right = uShadeRight[i].xyz;
    vec3 back = uShadeBack[i].xyz;
    vec3 up = cross(back, right);
    float lean = dot(sun, up);
    if (abs(lean) < 0.12) lean = lean < 0.0 ? -0.12 : 0.12;
    float t = dot(d, up) / lean;
    if (t < 0.0) continue;
    vec3 q = sun * t - d;
    float half_ = uShadeAt[i].w;
    vec2 a = vec2(abs(dot(q, right)), dot(q, back));
    if (a.x > half_ + 12.0 || abs(a.y) > uShadeRight[i].w + 12.0) continue;
    /* The sun is a disc: the edge gets softer with the distance. */
    float soft = 0.12 + t * 0.0093;
    float chord = uShadeBack[i].w * 0.62 * sqrt(max(0.05, 1.0 - pow(min(a.x / half_, 1.0), 2.0)));
    float wing = max(a.x - half_, abs(a.y - 0.15) - chord);
    float hull = max(a.x - 0.052 * uShadeRight[i].w, abs(a.y - 0.13 * uShadeRight[i].w) - 0.47 * uShadeRight[i].w);
    float tail = max(a.x - 0.32 * half_, abs(a.y - 0.54 * uShadeRight[i].w) - 0.5);
    float inside = 1.0 - smoothstep(-soft, soft, min(wing, min(hull, tail)));
    light *= 1.0 - inside * (1.0 - smoothstep(350.0, ${HIGHEST.toFixed(1)}, t));
  }
  return light;
}
`;
