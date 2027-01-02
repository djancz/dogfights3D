import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import { TICK, type BattleEvent } from '@df3d/sim';
import type { CloudField, Land } from '@df3d/world';
import * as THREE from 'three';
import type { Session } from '../game/session.ts';
import { Air } from './air/air.ts';
import { AircraftModel } from './aircraft/model.ts';
import type { CameraPose, View } from './camera.ts';
import { CloudLayer } from './clouds/layer.ts';
import { CloudVolume } from './clouds/volume.ts';
import { Blasts } from './effects/blasts.ts';
import { FallingBombs } from './effects/bombs.ts';
import { Debris } from './effects/debris.ts';
import { Effects } from './effects/effects.ts';
import { FlyingMissiles } from './effects/missiles.ts';
import { depthGlsl, Frame, type DepthMode } from './frame.ts';
import type { Quality } from './graphics.ts';
import { Landmarks } from './land/landmarks.ts';
import { Scatter } from './land/scatter.ts';
import { Terrain } from './land/terrain.ts';
import { Objects } from './objects/objects.ts';

export interface Scenery {
  land: Land;
  clouds: CloudField;
  sun: { x: number; y: number; z: number };
}

/** Small parts of an aircraft are drawn up to this distance (m), farther with a longer lens. */
const DETAILED = 1300;

/** Enough for a fighter with a propeller; jets are longer. */
const SHADOW = 9;
const shadowOf = (id: AircraftId): number =>
  AIRCRAFT[id].engine.kind === 'jet' ? Math.max(SHADOW, AIRCRAFT[id].length * 0.6) : SHADOW;

/** Everything Three.js: takes views of a battle and a camera pose, draws a frame. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.15, 250_000);
  readonly air = new Air();
  /** Land, sea and sky: drawn first, then the clouds in front of them. */
  private readonly world = new THREE.Scene();
  /** Aircraft and effects: drawn over the clouds. */
  private readonly craft = new THREE.Scene();
  private readonly sun = new THREE.DirectionalLight(0xffffff, 1);
  private readonly fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  /** The same light for what stands on the land; it needs no shadows of its own. */
  private readonly landSun = new THREE.DirectionalLight(0xffffff, 1);
  private readonly landFill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private readonly models = new Map<number, AircraftModel>();
  private readonly effects = new Effects();
  private readonly debris = new Debris();
  private readonly bombs = new FallingBombs(this.air);
  private readonly missiles = new FlyingMissiles(this.air);
  private readonly blasts: Blasts;
  /** Light of a nuclear flash on the aircraft; dark at all other times. */
  private readonly glare = new THREE.DirectionalLight(0xfff2e0, 0);
  private readonly environment: THREE.PMREMGenerator;
  /** How the graphics card tells near from far. */
  readonly depth: DepthMode;
  private quality: Quality;
  private frame: Frame;
  private terrain: Terrain | null = null;
  private scatter: Scatter | null = null;
  private landmarks: Landmarks | null = null;
  private objects: Objects | null = null;
  private layer: CloudLayer | null = null;
  private volume: CloudVolume | null = null;
  private scenery: Scenery | null = null;
  private readonly bounce = new THREE.Color();
  private readonly looking = new THREE.Vector3();
  private scale = 1;
  private size = { width: 4, height: 4 };

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.quality = quality;
    const reversible =
      document.createElement('canvas').getContext('webgl2')?.getExtension('EXT_clip_control') !=
      null;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      reversedDepthBuffer: reversible,
      logarithmicDepthBuffer: !reversible,
      powerPreference: 'high-performance',
    });
    const { renderer } = this;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.info.autoReset = false;
    this.depth = renderer.capabilities.reversedDepthBuffer ? 'reversed' : 'logarithmic';
    this.environment = new THREE.PMREMGenerator(renderer);
    this.frame = new Frame(quality);
    this.blasts = new Blasts(this.air, quality.mushroom);
    this.world.add(this.air.dome, this.landSun, this.landFill, this.blasts.group);
    const { sun } = this;
    sun.castShadow = true;
    const s = sun.shadow.camera;
    s.near = 1;
    s.far = 60;
    this.fitShadow(SHADOW);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.025;
    sun.shadow.mapSize.setScalar(quality.shadowMap);
    this.craft.add(sun, sun.target, this.fill, this.effects.group, this.debris.group);
    this.craft.add(this.bombs.group, this.missiles.group, this.glare, this.glare.target);
    // Three.js sends shapes and pictures again; what the card had drawn itself has to be drawn anew.
    canvas.addEventListener('webglcontextrestored', () => {
      this.air.redraw();
      if (this.scenery) this.light();
    });
  }

  /** Half (m) of the square around the aircraft in the middle that throws and catches shadows. */
  private fitShadow(half: number): void {
    const s = this.sun.shadow.camera;
    if (s.right === half) return;
    s.left = s.bottom = -half;
    s.right = s.top = half;
    s.updateProjectionMatrix();
  }

  /** Changes the level of quality; everything that depends on it is built anew. */
  setQuality(quality: Quality): void {
    this.quality = quality;
    this.frame.dispose();
    this.frame = new Frame(quality);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.sun.shadow.mapSize.setScalar(quality.shadowMap);
    if (this.layer) this.buildClouds(this.layer);
    if (this.scenery) this.plant(this.scenery.land);
    this.blasts.setDetail(quality.mushroom);
    this.resize(this.size.width, this.size.height);
  }

  setScenery(s: Scenery): void {
    this.clear();
    if (this.scenery?.sun !== s.sun || this.scenery.clouds !== s.clouds) {
      this.air.set(s.sun, s.clouds.weather.haze);
      this.layer?.dispose();
      this.layer = new CloudLayer(s.clouds, this.air.uniforms.uSunDir.value);
      this.buildClouds(this.layer);
      if (this.terrain) {
        this.world.remove(this.terrain.mesh);
        this.terrain.dispose();
      }
      this.terrain = new Terrain(s.land, this.air, this.layer, this.blasts.scars);
      this.world.add(this.terrain.mesh);
      this.light();
      this.plant(s.land);
    }
    this.scenery = s;
  }

  /** Trees, houses, landmarks, and what can be destroyed. */
  private plant(land: Land): void {
    if (this.scatter) this.world.remove(this.scatter.group);
    this.scatter?.dispose();
    const { distance, density } = this.quality.scatter;
    this.scatter = new Scatter(land, this.air, this.layer!, distance, density);
    this.world.add(this.scatter.group);
    if (this.landmarks) this.world.remove(this.landmarks.mesh);
    this.landmarks?.dispose();
    this.landmarks = new Landmarks(land, this.air, this.layer!);
    this.world.add(this.landmarks.mesh);
    if (this.objects) this.world.remove(this.objects.group);
    this.objects?.dispose();
    this.objects = new Objects(this.air, this.layer!);
    this.world.add(this.objects.group);
  }

  private buildClouds(layer: CloudLayer): void {
    this.volume?.dispose();
    this.volume = new CloudVolume(layer, this.air, this.quality.clouds, depthGlsl(this.depth));
    const p = this.pixels();
    this.volume.resize(p.x, p.y);
  }

  /** Reflections and fill light for the aircraft, taken from the sky itself. */
  private light(): void {
    const { camera, renderer, air } = this;
    const at = camera.position.clone();
    camera.position.set(0, 2200, 0);
    camera.updateMatrixWorld();
    air.update(renderer, camera);
    camera.position.copy(at);
    const mirror = new THREE.Scene();
    const own = air.dome.material as THREE.ShaderMaterial;
    const m = new THREE.ShaderMaterial({
      uniforms: own.uniforms,
      side: THREE.BackSide,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      // The disc of the sun is left out: the directional light already stands for it.
      fragmentShader: own.fragmentShader.replace('c += uSunLight', 'c += 0.0 * uSunLight'),
    });
    const dome = new THREE.Mesh(air.dome.geometry, m);
    dome.scale.setScalar(50);
    mirror.add(dome);
    this.craft.environment?.dispose();
    this.craft.environment = this.environment.fromScene(mirror, 0, 0.1, 100).texture;
    this.craft.environmentIntensity = 0.9;
    m.dispose();
  }

  /** Forgets the aircraft and effects of the last battle. */
  private clear(): void {
    for (const m of this.models.values()) {
      this.craft.remove(m.group);
      m.dispose();
    }
    this.models.clear();
    this.effects.clear();
    this.debris.clear();
  }

  /** Shows what happened in the battle. */
  handle(events: readonly BattleEvent[], session: Session): void {
    for (const e of events) {
      this.effects.handle(e, session);
      if (e.kind !== 'break') continue;
      const v = session.views().find((o) => o.plane.id === e.plane);
      const part = this.models.get(e.plane)?.detach(e.part);
      if (v && part) this.debris.add(part, v.plane.flight.velocity);
    }
  }

  private pixels(): THREE.Vector2 {
    return this.renderer.getDrawingBufferSize(new THREE.Vector2());
  }

  /** Draws this share of the pixels, for slow graphics cards. */
  setScale(scale: number): void {
    this.scale = scale;
    this.resize(this.size.width, this.size.height);
  }

  resize(width: number, height: number): void {
    this.size = { width, height };
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, this.quality.pixelRatio) * this.scale,
    );
    this.renderer.setSize(width, height, false);
    const p = this.pixels();
    this.frame.resize(p.x, p.y);
    this.volume?.resize(p.x, p.y);
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
  }

  /** Lets time pass for everything that only decorates the battle. */
  advance(session: Session, dt: number): void {
    this.effects.advance(session, dt);
    this.debris.update(dt, session.ground);
  }

  /** `focus` is the aircraft in the middle of the picture; light and shadow are set for it. */
  render(session: Session, pose: CameraPose, view: View, dt: number, focus: number): void {
    const { renderer, camera, frame, terrain, volume, layer } = this;
    if (!terrain || !volume || !layer) return;
    camera.position.copy(pose.position);
    camera.quaternion.copy(pose.attitude);
    if (Math.abs(camera.fov - pose.fov) > 0.01) {
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    renderer.info.reset();
    this.air.update(renderer, camera);
    terrain.update(camera, session.time, session.views());
    this.scatter?.update(camera.position.x, camera.position.z);
    this.objects?.update(session);
    this.bombs.update(session.bombs, session.ahead - TICK);
    this.missiles.update(session.missiles, session.ahead - TICK);
    const { ground } = session;
    this.blasts.update(session.bursts, (x, z) => ground.height(x, z), camera.position, dt);
    const { light, way } = this.blasts.flash;
    this.glare.position.copy(this.glare.target.position).add(way);
    this.glare.intensity = Math.min(light, 14) * 12;
    this.landLight();
    this.place(session, view, layer, dt, focus);
    this.effects.update(session, this.air, camera.position);

    renderer.autoClear = true;
    renderer.setRenderTarget(frame.main);
    renderer.render(this.world, camera);
    renderer.autoClear = false;
    volume.render(renderer, camera, frame.main, frame.depth);
    renderer.setRenderTarget(frame.main);
    renderer.render(this.craft, camera);
    frame.develop(renderer, this.exposure());
    renderer.setRenderTarget(null);
  }

  /** How much of the picture the flash of an explosion takes, 0…1; less for those who asked for it. */
  glareIn(soft: boolean): number {
    const { light, way } = this.blasts.flash;
    if (light < 0.01) return 0;
    const ahead = this.camera.getWorldDirection(this.looking).dot(way);
    const seen = light * (0.3 + 0.7 * THREE.MathUtils.smoothstep(ahead, -0.2, 0.75));
    const share = 1 - Math.exp(-((seen / 11) ** 0.75));
    return share * (soft ? 0.18 : 0.98);
  }

  private landLight(): void {
    const { uSunDir, uSunLight, uSkyAmbient } = this.air.uniforms;
    this.landSun.position.copy(uSunDir.value);
    this.landSun.color.copy(uSunLight.value);
    // A hemisphere light spreads its colour over π; the ambient is light per direction.
    this.landFill.color.copy(uSkyAmbient.value).multiplyScalar(Math.PI);
    this.landFill.groundColor.copy(uSkyAmbient.value).multiplyScalar(1.1);
  }

  /** A camera would open up at dusk; eyes do the same. */
  private exposure(): number {
    const { uSunLight, uSkyAmbient, uSunDir } = this.air.uniforms;
    const light =
      (uSunLight.value.g * Math.max(uSunDir.value.y, 0) * 0.318 + uSkyAmbient.value.g) * 0.55 +
      uSkyAmbient.value.g * 0.45;
    return 0.62 / Math.max(light, 0.05) ** 0.86;
  }

  private place(session: Session, view: View, layer: CloudLayer, dt: number, focus: number): void {
    const { sun, fill, air, camera } = this;
    const eye = camera.position;
    const lens = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 2;
    const views = session.views();
    for (const [id, m] of this.models) {
      if (views.some((v) => v.plane.id === id)) continue;
      this.craft.remove(m.group);
      m.dispose();
      this.models.delete(id);
    }
    for (const v of views) {
      let m = this.models.get(v.plane.id);
      if (!m) {
        m = new AircraftModel(v.plane.type, air, this.quality.sheet, v.plane.special);
        this.models.set(v.plane.id, m);
        this.craft.add(m.group);
      }
      m.group.visible = v.plane.status !== 'gone';
      if (!m.group.visible) continue;
      m.group.position.copy(v.position);
      m.group.quaternion.copy(v.attitude);
      const own = v.plane.id === focus;
      const far = eye.distanceTo(m.group.position) * lens > DETAILED;
      m.arm(v.plane.sensors?.left ?? []);
      m.setView(view === 'cockpit' && own, far, v.plane.flight);
      m.veil.uSunShare.value = layer.shade(v.position);
      m.veil.uClearView.value = own ? 1 : layer.field.clear(eye, v.position);
      m.update(v.plane.flight, dt);
      m.carry(v.plane.bombs);
      if (!own) continue;
      this.fitShadow(shadowOf(v.plane.type));
      sun.target.position.copy(v.position);
      sun.position.copy(v.position).addScaledVector(air.uniforms.uSunDir.value, 30);
      air.sunlight(v.position.y, sun.color);
      fill.color.copy(air.uniforms.uSkyAmbient.value);
      // Light thrown back by land and sea.
      const up = Math.max(air.uniforms.uSunDir.value.y, 0) * 0.05;
      fill.groundColor
        .copy(air.uniforms.uSkyAmbient.value)
        .multiplyScalar(0.35)
        .add(this.bounce.copy(sun.color).multiplyScalar(up));
      fill.intensity = 0.8;
    }
  }
}
