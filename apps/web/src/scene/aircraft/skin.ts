import type { AircraftId } from '@df3d/aircraft';
import * as THREE from 'three';
import type { Air } from '../air/air.ts';
import { inAir, type Veil } from '../air/in-air.ts';
import { SHAPES } from './shapes.ts';
import { GUSTAV_EXTENT, paintGustav } from './paint/bf109g.ts';
import { MESSERSCHMITT_EXTENT, paintMesserschmitt } from './paint/bf109.ts';
import { BETTY_EXTENT, paintBetty } from './paint/betty.ts';
import { AVENGER_PAINT, KATE_PAINT, VAL_PAINT } from './paint/carrier.ts';
import { DAUNTLESS_EXTENT, paintDauntless } from './paint/dauntless.ts';
import { CORSAIR_PAINT, HAYABUSA_PAINT, SCHWALBE_PAINT, WUERGER_PAINT } from './paint/later-war.ts';
import { HEINKEL_EXTENT, paintHeinkel } from './paint/he111.ts';
import { MUSTANG_EXTENT, paintMustang } from './paint/mustang.ts';
import { F16_PAINT } from './paint/f16.ts';
import { F35_PAINT } from './paint/f35.ts';
import { F15_PAINT, GRIPEN_PAINT, MIG21_PAINT, SU57_PAINT } from './paint/jets-late.ts';
import { BEAR_PAINT, STRATOFORTRESS_PAINT } from './paint/giants.ts';
import { FAGOT_PAINT, SABRE_PAINT } from './paint/korea.ts';
import { MIG29_PAINT } from './paint/mig29.ts';
import { SU27_PAINT } from './paint/su27.ts';
import { paintSheet, skinGlsl, type Extent, type Painter } from './paint/sheet.ts';
import { Sheets } from './paint/sheets.ts';
import { paintSpitfire, SPITFIRE_EXTENT } from './paint/spitfire.ts';
import { HURRICANE_PAINT, STUKA_PAINT } from './paint/summer-1940.ts';
import {
  ALBATROS_PAINT,
  DFW5_PAINT,
  RE8_PAINT,
  CAMEL_PAINT,
  DR1_PAINT,
  paintDeck,
  SE5A_PAINT,
  FOKKER7_PAINT,
  SPAD_PAINT,
} from './paint/spring-1918.ts';
import { paintWildcat, WILDCAT_EXTENT } from './paint/wildcat.ts';
import { paintZero, ZERO_EXTENT } from './paint/zero.ts';

export const LIVERIES: Record<AircraftId, { extent: Extent; painter: Painter }> = {
  spitfire1a: { extent: SPITFIRE_EXTENT, painter: paintSpitfire },
  bf109e4: { extent: MESSERSCHMITT_EXTENT, painter: paintMesserschmitt },
  he111h3: { extent: HEINKEL_EXTENT, painter: paintHeinkel },
  mustang3: { extent: MUSTANG_EXTENT, painter: paintMustang },
  bf109g6: { extent: GUSTAV_EXTENT, painter: paintGustav },
  f4f4: { extent: WILDCAT_EXTENT, painter: paintWildcat },
  a6m2: { extent: ZERO_EXTENT, painter: paintZero },
  camel: CAMEL_PAINT,
  se5a: SE5A_PAINT,
  dr1: DR1_PAINT,
  albatros5a: ALBATROS_PAINT,
  re8: RE8_PAINT,
  dfw5: DFW5_PAINT,
  sbd3: { extent: DAUNTLESS_EXTENT, painter: paintDauntless },
  g4m1: { extent: BETTY_EXTENT, painter: paintBetty },
  d3a1: VAL_PAINT,
  b5n2: KATE_PAINT,
  tbf1: AVENGER_PAINT,
  spad13: SPAD_PAINT,
  fokker7: FOKKER7_PAINT,
  hurricane1: HURRICANE_PAINT,
  ju87b2: STUKA_PAINT,
  f4u1: CORSAIR_PAINT,
  ki43: HAYABUSA_PAINT,
  fw190a8: WUERGER_PAINT,
  me262: SCHWALBE_PAINT,
  f16a: F16_PAINT,
  mig29: MIG29_PAINT,
  su27: SU27_PAINT,
  f35a: F35_PAINT,
  f15c: F15_PAINT,
  mig21bis: MIG21_PAINT,
  jas39c: GRIPEN_PAINT,
  su57: SU57_PAINT,
  f86f: SABRE_PAINT,
  mig15bis: FAGOT_PAINT,
  b52g: STRATOFORTRESS_PAINT,
  tu95m: BEAR_PAINT,
};

const sheets = new Sheets(400e6);

/** Doped and painted metal with seams, rivets and dirt; all of a type share the drawings. */
export function createSkin(
  id: AircraftId,
  columns: number,
  air: Air,
  veil: Veil,
  /** 1 while the hull is cut open around the pilot, for the view from his seat. */
  opened: { value: number },
  deck?: number,
): THREE.MeshStandardMaterial {
  const { extent, painter } = deck === undefined ? LIVERIES[id] : paintDeck(id, deck);
  const open = !!SHAPES[id].openCockpit;
  // Jets wear matt paint all over; pale greys on them are not bare metal.
  const shines = !open && !SHAPES[id].jet;
  const key = deck === undefined ? `${id} ${columns}` : `${id} ${columns} deck ${deck}`;
  const { sheet, giveBack } = sheets.borrow(key, () => paintSheet(extent, columns, painter));
  const material = new THREE.MeshStandardMaterial({
    roughness: open ? (id === 'albatros5a' && deck === undefined ? 0.57 : 0.79) : 0.58,
    metalness: 0,
  });
  material.addEventListener('dispose', giveBack);
  material.onBeforeCompile = (shader) => {
    shader.uniforms['uSkin'] = { value: sheet };
    shader.uniforms['uOpened'] = opened;
    shader.uniforms['uEyeRest'] = { value: SHAPES[id].eye };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 aRest;
        varying vec3 vRest;
        varying vec3 vRestNormal;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRest = aRest;
        vRestNormal = normal;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRest;
        varying vec3 vRestNormal;
        uniform float uOpened;
        uniform vec3 uEyeRest;
        ${skinGlsl(extent, columns)}
        float skinNoise(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          vec4 h = fract(sin(vec4(dot(i.xy, vec2(41.3, 289.1)), dot(i.xy + vec2(1, 0), vec2(41.3, 289.1)), dot(i.xy + vec2(0, 1), vec2(41.3, 289.1)), dot(i.xy + 1.0, vec2(41.3, 289.1))) + i.z * 17.7) * 43758.5);
          vec4 k = fract(sin(vec4(dot(i.xy, vec2(41.3, 289.1)), dot(i.xy + vec2(1, 0), vec2(41.3, 289.1)), dot(i.xy + vec2(0, 1), vec2(41.3, 289.1)), dot(i.xy + 1.0, vec2(41.3, 289.1))) + (i.z + 1.0) * 17.7) * 43758.5);
          vec4 m = mix(h, k, f.z);
          return mix(mix(m.x, m.y, f.x), mix(m.z, m.w, f.x), f.y);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `${
          open
            ? ''
            : `if (uOpened > 0.5) {
          vec3 q = vRest - uEyeRest;
          if (abs(q.x) < 0.345 && q.z > -0.66 && q.z < 0.62 && q.y > -0.55) discard;
        }`
        }
        vec3 restNormal = normalize(vRestNormal);
        vec4 paint_ = skin(vRest, restNormal);
        /* sun and rain bleach the paint unevenly */
        float worn = skinNoise(vRest * vec3(1.6, 1.6, 1.1)) * 0.6 + skinNoise(vRest * 7.0) * 0.4;
        diffuseColor.rgb = paint_.rgb * (0.88 + 0.26 * worn);
        float bare = smoothstep(0.32, 0.5, min(paint_.r, min(paint_.g, paint_.b))) * (1.0 - smoothstep(0.02, 0.07, max(paint_.r, paint_.b) - min(paint_.r, paint_.b)));`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = roughness * (0.85 + 0.35 * worn) - ${shines ? '0.2' : '0.0'} * bare;`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `float metalnessFactor = ${shines ? '0.75' : '0.0'} * bare;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{
          /* relief of seams and rivets; it fades where a pixel covers more than they do */
          vec3 dx = dFdx(vRest);
          vec3 dy = dFdy(vRest);
          float fine = 1.0 - smoothstep(0.006, 0.03, length(dx) + length(dy));
          if (fine > 0.0) {
            float h = paint_.a;
            vec2 slope = vec2(skin(vRest + dx, restNormal).a - h, skin(vRest + dy, restNormal).a - h) * 0.011 * fine;
            vec3 sx = normalize(dFdx(vViewPosition)) * length(dFdx(vViewPosition));
            vec3 sy = dFdy(vViewPosition);
            vec3 r1 = cross(sy, normal);
            vec3 r2 = cross(normal, sx);
            float det = dot(sx, r1) * faceDirection;
            normal = normalize(abs(det) * normal + sign(det) * (slope.x * r1 + slope.y * r2));
          }
        }`,
      );
  };
  return inAir(material, air, veil, `skin ${key}`);
}
