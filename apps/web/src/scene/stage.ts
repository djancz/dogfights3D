import type { BattleEvent } from '@df3d/sim';
import type { Ground } from '@df3d/world';
import * as THREE from 'three';
import type { Session } from '../game/session.ts';
import { AircraftModel } from './aircraft/model.ts';
import type { CameraPose, View } from './camera.ts';
import { Debris } from './effects/debris.ts';
import { Effects } from './effects/effects.ts';
import { createSky, NOON } from './sky.ts';
import { TrainingLand } from './training-land.ts';

/** Everything Three.js: takes views of a battle and a camera pose, draws a frame. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.12, 120_000);
  private readonly scene = new THREE.Scene();
  private readonly sun = new THREE.DirectionalLight(0xfff2dc, 3.2);
  private readonly sky = createSky(NOON);
  private readonly models = new Map<number, AircraftModel>();
  private readonly effects = new Effects();
  private readonly debris = new Debris();
  private land: TrainingLand | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      logarithmicDepthBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.scene.fog = new THREE.FogExp2(NOON.horizon.getHex(), 0.000045);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const s = this.sun.shadow.camera;
    s.left = s.bottom = -9;
    s.right = s.top = 9;
    s.near = 1;
    s.far = 60;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(
      this.sky,
      this.sun,
      this.sun.target,
      this.effects.group,
      this.debris.group,
      new THREE.HemisphereLight(0xbcd6ee, 0x6d6a4c, 1.5),
    );
  }

  setGround(ground: Ground): void {
    if (this.land) this.scene.remove(this.land.group);
    this.land = new TrainingLand(ground);
    this.scene.add(this.land.group);
    for (const m of this.models.values()) {
      this.scene.remove(m.group);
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

  resize(width: number, height: number, pixelRatio: number): void {
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
  }

  /** Lets time pass for everything that only decorates the battle. */
  advance(session: Session, dt: number): void {
    this.effects.advance(session, dt);
    this.debris.update(dt, session.ground);
  }

  render(session: Session, pose: CameraPose, view: View, dt: number): void {
    const { playerId } = session;
    for (const v of session.views()) {
      let m = this.models.get(v.plane.id);
      if (!m) {
        m = new AircraftModel(v.plane.type);
        this.models.set(v.plane.id, m);
        this.scene.add(m.group);
      }
      m.group.visible = v.plane.status !== 'gone';
      m.group.position.copy(v.position);
      m.group.quaternion.copy(v.attitude);
      m.setInside(view === 'cockpit' && v.plane.id === playerId);
      m.update(v.plane.flight, dt);
      if (v.plane.id === playerId) {
        this.sun.target.position.copy(v.position);
        this.sun.position.copy(v.position).addScaledVector(NOON.sun, 30);
      }
    }
    const c = this.camera;
    c.position.copy(pose.position);
    c.quaternion.copy(pose.attitude);
    if (Math.abs(c.fov - pose.fov) > 0.01) {
      c.fov = pose.fov;
      c.updateProjectionMatrix();
    }
    this.land?.update(c.position.x, c.position.z);
    this.effects.update(session);
    this.renderer.render(this.scene, c);
  }
}
