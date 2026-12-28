import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import { loadOf, type Special, WING_BREAK, type FlightState, type Part } from '@df3d/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Air } from '../air/air.ts';
import { bombPaint, bombShape } from '../effects/bombs.ts';
import { missilePaint, missileShape } from '../effects/missiles.ts';
import { createVeil, inAir } from '../air/in-air.ts';
import { loftBody } from './body.ts';
import { JetCockpit } from './cockpit-jet.ts';
import { Cockpit } from './cockpit.ts';
import { woodenBlades, woodColour } from './details/airscrew.ts';
import { hangDiveBrakes, spattedLeg } from './details/carrier.ts';
import { fixedLeg, fixedTravel, skidLeg } from './details/gear-1918.ts';
import { jetGear } from './details/gear-jet.ts';
import { mainLeg, tailLeg, type Leg } from './details/gear.ts';
import { details } from './details/index.ts';
import { hidden, holderOf } from './details/jet-stores.ts';
import { Burners } from './flame.ts';
import { jetTail, jetWings } from './jet-frame.ts';
import { dress, Joints, paint, steps } from './joints.ts';
import { halfOf, type Shape } from './plans.ts';
import { SHAPES } from './shapes.ts';
import { createSkin } from './skin.ts';
import { surfacePiece, type Plan } from './surface.ts';

/** An aircraft in the scene; `update` moves its controls and propeller. */
export class AircraftModel {
  readonly group = new THREE.Group();
  readonly shape: Shape;
  /** Outer wings and tail surfaces hang in groups of their own, so they can come off. */
  readonly loose: Record<'leftWing' | 'rightWing' | 'tailplane' | 'fin', THREE.Group> = {
    leftWing: new THREE.Group(),
    rightWing: new THREE.Group(),
    tailplane: new THREE.Group(),
    fin: new THREE.Group(),
  };
  private readonly joints = new Joints();
  private readonly propellers: {
    turning: THREE.Group;
    blades: THREE.Mesh;
    disc: THREE.Mesh;
    /** The engine it sits on, and −1 for the one that turns against its neighbour. */
    engine: number;
    way: 1 | -1;
  }[] = [];
  private readonly blur = new THREE.MeshBasicMaterial({
    color: 0x20201c,
    transparent: true,
    opacity: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  private readonly legs: { mesh: THREE.Mesh; leg: Leg }[] = [];
  /** Doors of a jet's undercarriage, and the open bays behind them. */
  private readonly doors: { mesh: THREE.Mesh; leg: Leg }[] = [];
  private bays: THREE.Mesh | null = null;
  private burners: Burners | null = null;
  /** Bombs under the wings and the hull, in the order they are dropped. */
  private readonly hung: THREE.Mesh[] = [];
  /** Missiles by kind, each list in the order they are launched. */
  private readonly missiles: THREE.Mesh[][] = [];
  private armed: readonly number[] = [];
  private readonly canopy: THREE.Mesh;
  private readonly crew: THREE.Mesh;
  private readonly air: Air;
  /** 1 = the hull is open around the pilot. */
  private readonly opened = { value: 0 };
  private cockpit: Cockpit | JetCockpit | null = null;

  /** What clouds take away from its light and from the view of it. */
  readonly veil = createVeil();

  /** `sheetColumns`: width of the painted drawings in pixels. */
  constructor(id: AircraftId, air: Air, sheetColumns: number, special: Special | null = null) {
    this.air = air;
    const shape = (this.shape = SHAPES[id]);
    const spec = AIRCRAFT[id];
    const plain = inAir(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05 }),
      air,
      this.veil,
      'plain',
    );
    const skin = createSkin(id, sheetColumns, air, this.veil, this.opened);
    const extra = details(id, shape);
    const skinned = [
      dress(loftBody(shape.fuselage, shape.jet ? 120 : 64, 40, shape.openCockpit)),
      ...(shape.jet
        ? jetWings(shape, this.joints, this.loose, skin)
        : shape.wings
          ? []
          : this.wings(shape, skin)),
      ...extra.skinned.map((g) => dress(g)),
    ];
    shape.wings?.forEach((deck, i) =>
      this.deck(shape, deck, createSkin(id, sheetColumns, air, this.veil, this.opened, i)),
    );
    const trim = extra.plain.map((p) => paint(p.geometry, p.colour));
    for (const side of ['leftWing', 'rightWing'] as const) {
      const parts = extra.wingTrim[side];
      if (parts.length)
        this.joints.solid(
          this.loose[side],
          plain,
          parts.map((p) => paint(p.geometry, p.colour)),
        );
    }
    if (shape.jet) jetTail(shape, this.joints, this.loose, skin);
    else this.tail(shape, skin);
    this.group.add(...Object.values(this.loose));
    hangDiveBrakes(shape, this.joints, [this.loose.leftWing, this.loose.rightWing], plain);
    if (shape.nacelle)
      for (const x of shape.nacelle.at) {
        const y = spec.engine.mounts[0]!.y;
        skinned.push(dress(loftBody(shape.nacelle.stations, 24, 20).translate(x, y, 0)));
      }
    for (const [parts, material] of [
      [skinned, skin],
      [trim, plain],
    ] as const) {
      if (parts.length === 0) continue;
      const mesh = new THREE.Mesh(mergeGeometries(parts), material);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    }

    const part = (parts: Leg['parts']): THREE.Mesh => {
      const mesh = new THREE.Mesh(
        mergeGeometries(parts.map((p) => paint(p.geometry, p.colour))),
        plain,
      );
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    if (shape.jet) {
      const { legs, doors, wells } = jetGear(id, shape);
      for (const leg of legs) this.legs.push({ mesh: part(leg.parts), leg });
      for (const leg of doors) this.doors.push({ mesh: part(leg.parts), leg });
      this.bays = part(wells);
      this.burners = new Burners(id, shape, air, this.veil, this.group);
    } else {
      const buildLeg = shape.leg.spat ? spattedLeg : spec.gear.fixed ? fixedLeg : mainLeg;
      const legs = [buildLeg(id, shape, -1), buildLeg(id, shape, 1)];
      if (spec.gear.skid) legs.push(skidLeg(id, shape));
      else if (spec.gear.tailRetracts) legs.push(tailLeg(id));
      for (const leg of legs) this.legs.push({ mesh: part(leg.parts), leg });
    }

    if (spec.missiles) {
      const white = inAir(missilePaint(), air, this.veil, 'missile');
      for (const { missile, places } of spec.missiles) {
        const body = missileShape(missile);
        this.missiles.push(
          hidden(id, missile)
            ? []
            : places.map(([x, y, z]) => {
                const mesh = new THREE.Mesh(body, white);
                mesh.position.set(x, y, z);
                mesh.castShadow = mesh.receiveShadow = true;
                const holder = holderOf(id, x);
                (holder === 'hull' ? this.group : this.loose[holder]).add(mesh);
                return mesh;
              }),
        );
      }
    }

    const load = loadOf({ type: id, special });
    if (load && load.cd > 0) {
      const bomb = bombShape(load.bomb);
      const iron = inAir(bombPaint(!!special), air, this.veil, 'bomb');
      for (const [x, y, z] of load.places) {
        const mesh = new THREE.Mesh(bomb, iron);
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.visible = false;
        this.group.add(mesh);
        this.hung.push(mesh);
      }
    }

    this.crew = new THREE.Mesh(
      mergeGeometries(extra.crew.map((p) => paint(p.geometry, p.colour))),
      plain,
    );
    this.crew.castShadow = true;
    this.group.add(this.crew);

    this.canopy = new THREE.Mesh(
      extra.screen ?? canopyGlass(shape),
      inAir(
        new THREE.MeshStandardMaterial({
          color: shape.jet?.glass ?? 0xb4c4c8,
          roughness: 0.06,
          metalness: 0.15,
          transparent: true,
          opacity: 0.26,
          depthWrite: false,
          side: extra.screen ? THREE.DoubleSide : THREE.FrontSide,
        }),
        air,
        this.veil,
        'glass',
      ),
    );
    this.canopy.renderOrder = 1;
    this.group.add(this.canopy);

    const { spinner } = shape;
    if (spec.engine.kind === 'jet' || !spinner) return;
    const p = spec.engine.propeller;
    // Two propellers behind one another share the blades.
    const pair = p.direction === 0;
    const parts = propellerParts(shape, spinner, p.diameter / 2, pair ? p.blades / 2 : p.blades);
    const first = spec.engine.mounts[0]!.z;
    spec.engine.mounts.forEach((mount, engine) => {
      const turning = new THREE.Group();
      const blades = new THREE.Mesh(parts.blades, plain);
      const disc = new THREE.Mesh(parts.disc, this.blur);
      blades.position.z = disc.position.z = spinner.hubOnly ? -0.026 : -0.22;
      const hub = new THREE.Mesh(parts.spinner, plain);
      turning.add(hub, blades, disc);
      turning.position.set(
        mount.x,
        shape.openCockpit || spec.engine.mounts.length > 1 ? mount.y : 0,
        spinner.base + mount.z - first,
      );
      if (extra.rotor)
        this.joints.solid(
          turning,
          plain,
          extra.rotor.map((p) => paint(p.geometry, p.colour)),
        );
      if (shape.openCockpit) hub.castShadow = blades.castShadow = true;
      this.group.add(turning);
      this.propellers.push({ turning, blades, disc, engine, way: 1 });
      if (!pair) return;
      const behind = new THREE.Group();
      const others = new THREE.Mesh(parts.blades, plain);
      const ring = new THREE.Mesh(parts.disc, this.blur);
      behind.add(others, ring);
      behind.position.copy(turning.position).z += 0.55;
      // Their blades are twisted the other way.
      others.scale.x = -1;
      this.group.add(behind);
      this.propellers.push({ turning: behind, blades: others, disc: ring, engine, way: -1 });
    });
  }

  /**
   * Seen from the pilot's seat: the interior appears, his own head and the glass do not. From far
   * away nobody can make out glass, crew and propellers, so they are not drawn.
   */
  setView(inside: boolean, far: boolean, s: FlightState): void {
    this.crew.visible = !inside && !far;
    this.canopy.visible = !far && (!inside || !!this.shape.openCockpit);
    for (const p of this.propellers) p.turning.visible = !far;
    this.opened.value = inside ? 1 : 0;
    if (inside && !this.cockpit) {
      const { shape, air, veil } = this;
      this.cockpit = shape.jet
        ? new JetCockpit(s, shape, air, veil, this.armed)
        : new Cockpit(s, shape, air, veil);
      this.group.add(this.cockpit.group);
    }
    if (this.cockpit) this.cockpit.group.visible = inside;
  }

  /** Shows the bombs that are still on board. */
  carry(left: number): void {
    const gone = this.hung.length - left;
    this.hung.forEach((m, i) => (m.visible = i >= gone));
  }

  /** Shows the missiles that are still on board, by kind as in the data of the type. */
  arm(left: readonly number[]): void {
    this.armed = left;
    if (this.cockpit instanceof JetCockpit) this.cockpit.arm(left);
    this.missiles.forEach((kind, i) => {
      const gone = kind.length - (left[i] ?? 0);
      kind.forEach((m, k) => (m.visible = k >= gone));
    });
  }

  update(s: FlightState, dt: number): void {
    if (this.cockpit?.group.visible) this.cockpit.update(s, dt);
    this.joints.move(s);
    const spec = AIRCRAFT[s.type];
    this.legs.forEach(({ mesh, leg }, i) => {
      const out = spec.gear.fixed || s.gear > 0.02 || leg.lift !== undefined;
      mesh.visible = out && (s.health.legs[i] ?? 1) > 0;
      if (!mesh.visible) return;
      mesh.setRotationFromAxisAngle(leg.axis, (1 - s.gear) * leg.fold);
      mesh.position.copy(leg.pivot);
      if (leg.lift) mesh.position.addScaledVector(leg.lift, 1 - s.gear);
      mesh.position.y += spec.gear.fixed
        ? fixedTravel(s, i, i < 2 ? spec.gear.main.radius : 0)
        : s.touch.wheels[i]!;
    });
    // Doors open first, and close last.
    const open = Math.min(1, s.gear * 4);
    for (const { mesh, leg } of this.doors) {
      mesh.visible = s.gear > 0.02;
      mesh.setRotationFromAxisAngle(leg.axis, (1 - open) * leg.fold);
      mesh.position.copy(leg.pivot);
    }
    if (this.bays) this.bays.visible = s.gear > 0.02;
    this.burners?.update(s, dt);
    if (spec.engine.kind === 'jet') return;
    const gear = spec.engine.propeller.gear;
    const turn = ((s.rpm * gear * Math.PI) / 30) * dt;
    // Faster than the eye: slow the blades down to a shimmer and let the disc take over.
    const blur = THREE.MathUtils.clamp((s.rpm * gear - 200) / 400, 0, 1);
    this.blur.opacity = 0.13 * blur;
    this.propellers.forEach((p) => {
      const running = s.health.engines[p.engine]! > 0;
      p.turning.rotation.z -= running ? p.way * Math.min(turn, 0.9) : 0;
      p.blades.visible = !running || blur < 1;
      p.disc.visible = running;
    });
  }

  dispose(): void {
    this.cockpit?.dispose();
    this.burners?.dispose();
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
  }

  private wings(shape: Shape, skin: THREE.Material): THREE.BufferGeometry[] {
    const inner: THREE.BufferGeometry[] = [];
    const { aileron, hinge, flapTo, wing } = shape;
    const cut = WING_BREAK;
    for (const side of [1, -1] as const) {
      const holder = this.loose[side > 0 ? 'rightWing' : 'leftWing'];
      const piece = (t0: number, t1: number, c0: number, c1: number): THREE.BufferGeometry =>
        dress(surfacePiece(wing, { side, t0, t1, c0, c1, ...steps(t1 - t0, c0) }));
      inner.push(piece(shape.wingFrom ?? 0.02, 0.12, 0, 1), piece(0.12, cut, 0, hinge.flap));
      this.joints.solid(holder, skin, [
        piece(cut, flapTo, 0, hinge.flap),
        piece(flapTo, aileron.from, 0, 1),
        piece(aileron.from, aileron.to, 0, hinge.aileron),
        piece(aileron.to, 1, 0, 1),
      ]);
      const flaps: [Plan, (s: FlightState) => number][] = shape.splitFlaps
        ? [
            [halfOf(wing, true), (s) => -s.airBrakes * 0.75],
            [halfOf(wing, false), (s) => Math.max(s.flaps, s.airBrakes) * 0.75],
          ]
        : [[wing, (s) => s.flaps * 0.9]];
      for (const [plan, turned] of flaps) {
        this.joints.hang(this.group, skin, plan, side, 0.12, cut, hinge.flap, turned);
        this.joints.hang(holder, skin, plan, side, cut, flapTo, hinge.flap, turned);
      }
      this.joints.hang(
        holder,
        skin,
        wing,
        side,
        aileron.from,
        aileron.to,
        hinge.aileron,
        (s) => -side * s.controls.roll * 0.38 * s.health.ailerons,
      );
    }
    return inner;
  }

  private deck(
    shape: Shape,
    { plan, ailerons, root }: NonNullable<Shape['wings']>[number],
    skin: THREE.Material,
  ): void {
    const cut = (shape.wing.halfSpan * WING_BREAK) / plan.halfSpan;
    const { from, to } = shape.aileron;
    const hinge = shape.hinge.aileron;
    for (const side of [1, -1] as const) {
      const holder = this.loose[side > 0 ? 'rightWing' : 'leftWing'];
      const piece = (t0: number, t1: number, c1 = 1): THREE.BufferGeometry =>
        dress(
          surfacePiece(plan, {
            side,
            t0,
            t1,
            c0: 0,
            c1,
            spanSteps: Math.max(4, Math.ceil(70 * (t1 - t0))),
            chordSteps: 14,
          }),
        );
      this.joints.solid(this.group, skin, [piece(root, cut)]);
      if (ailerons) {
        const fixed = [piece(cut, from), piece(from, to, hinge)];
        if (to < 1) fixed.push(piece(to, 1));
        this.joints.solid(holder, skin, fixed);
        this.joints.hang(
          holder,
          skin,
          plan,
          side,
          from,
          to,
          hinge,
          (s) => -side * s.controls.roll * 0.38 * s.health.ailerons,
        );
      } else this.joints.solid(holder, skin, [piece(cut, 1)]);
    }
  }

  private tail(shape: Shape, skin: THREE.Material): void {
    const { tailplane, fin, hinge } = shape;
    for (const side of [1, -1] as const) {
      this.joints.solid(this.loose.tailplane, skin, [
        dress(
          surfacePiece(tailplane, {
            side,
            t0: 0,
            t1: 1,
            c0: 0,
            c1: hinge.elevator,
            ...steps(0.6, 0),
          }),
        ),
      ]);
      this.joints.hang(
        this.loose.tailplane,
        skin,
        tailplane,
        side,
        0.06,
        0.97,
        hinge.elevator,
        (s) => -s.controls.pitch * 0.45 * s.health.elevator,
      );
    }
    // The fin is a wing turned on edge.
    const upright = (g: THREE.BufferGeometry): THREE.BufferGeometry =>
      g.rotateZ(Math.PI / 2).translate(0, shape.finBase, 0);
    if (hinge.rudder > 0)
      this.joints.solid(this.loose.fin, skin, [
        dress(
          upright(
            surfacePiece(fin, { side: 1, t0: 0, t1: 1, c0: 0, c1: hinge.rudder, ...steps(0.6, 0) }),
          ),
        ),
      ]);
    const g = upright(
      surfacePiece(fin, {
        side: 1,
        t0: 0,
        t1: shape.rudderPost ? 1 : 0.98,
        c0: hinge.rudder,
        c1: 1,
        ...steps(0.6, shape.rudderPost ? 0 : 0.5),
      }),
    );
    const at = (t: number): THREE.Vector3 =>
      new THREE.Vector3(
        0,
        shape.finBase + t * fin.halfSpan,
        shape.rudderPost ?? fin.lead(t) + hinge.rudder * fin.chord(t),
      );
    this.joints.pivot(this.loose.fin, dress(g), skin, at(0), at(0.7), (s) => s.controls.yaw * 0.45);
  }

  /** Takes a broken part off the aircraft; the caller lets it fall on its own. */
  detach(part: Part): THREE.Group | null {
    if (part === 'fuselage') return null;
    const g = this.loose[part];
    if (g.parent !== this.group) return null;
    this.group.updateMatrixWorld(true);
    g.updateMatrixWorld(true);
    this.group.remove(g);
    g.matrixWorld.decompose(g.position, g.quaternion, g.scale);
    return g;
  }
}

/** Spinner, blades and blurred disc around the origin, shared by all engines. */
function propellerParts(
  shape: Shape,
  look: NonNullable<Shape['spinner']>,
  radius: number,
  count: number,
): Record<'spinner' | 'blades' | 'disc', THREE.BufferGeometry> {
  const { tip, base, radius: hub } = look;
  const disc = new THREE.CircleGeometry(radius, 48);
  const cone = new THREE.LatheGeometry(
    Array.from({ length: 16 }, (_, i) => {
      // Points crowd at the tip, where the profile is round.
      const t = Math.sin((i / 15) * (Math.PI / 2));
      return new THREE.Vector2(hub * Math.sqrt(1 - t ** 1.9), t * (base - tip));
    }),
    28,
  ).rotateX(-Math.PI / 2);
  if (shape.openCockpit) {
    const blades = paint(woodenBlades(radius), 0x996039);
    const at = blades.getAttribute('position');
    const colours = blades.getAttribute('color');
    const colour = new THREE.Color();
    for (let i = 0; i < at.count; i++) {
      colour.setHex(woodColour(at.getZ(i)));
      colours.setXYZ(i, colour.r, colour.g, colour.b);
    }
    const spinner = look.hubOnly
      ? new THREE.CylinderGeometry(hub * 0.77, hub, 0.13, 16)
          .rotateX(Math.PI / 2)
          .translate(0, 0, -0.033)
      : cone;
    return { spinner: paint(spinner, look.colour), blades, disc };
  }
  const wide = Math.max(1, radius / 2);
  const blade = new THREE.BoxGeometry(0.2 * wide, radius - 0.2, 0.035 * wide, 1, 6, 1);
  blade.translate(0, radius / 2 + 0.1, 0);
  const at = blade.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i) / radius;
    const width = 0.62 + 0.8 * Math.sin(Math.min(1, y * 1.25) * Math.PI) - 0.35 * y;
    const twist = 1.05 - 0.75 * y;
    const x = at.getX(i) * width;
    const z = at.getZ(i) * (1.4 - y);
    at.setX(i, x * Math.cos(twist) - z * Math.sin(twist));
    at.setZ(i, x * Math.sin(twist) + z * Math.cos(twist));
  }
  const set = Array.from({ length: count }, (_, i) =>
    blade.clone().rotateZ((i / count) * Math.PI * 2),
  );
  const painted = [paint(cone, look.colour)];
  if (look.spiral !== undefined) painted.push(paint(spiral(hub, base - tip), look.spiral));
  return {
    spinner: mergeGeometries(painted),
    blades: tipped(paint(mergeGeometries(set), 0x1c1c1a), radius),
    disc,
  };
}

/** A band that winds once around a spinner of this radius and length, just above its skin. */
function spiral(radius: number, length: number): THREE.BufferGeometry {
  const n = 60;
  // Several strips side by side: a flat band would cut through the round nose.
  const m = 5;
  const p: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= n; i++) {
    const turn = (i / n) * Math.PI * 2 * 1.15;
    for (let k = 0; k <= m; k++) {
      const t = Math.min(0.975, 0.06 + 0.74 * (i / n) + (k / m) * 0.19);
      const r = radius * Math.sqrt(1 - t ** 1.9) + 0.006;
      p.push(r * Math.cos(turn), r * Math.sin(turn), -t * length);
      if (i === n || k === m) continue;
      const a = i * (m + 1) + k;
      const b = a + m + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Yellow tips keep the ground crew away from the propeller. */
function tipped(g: THREE.BufferGeometry, radius: number): THREE.BufferGeometry {
  const at = g.getAttribute('position');
  const colour = g.getAttribute('color') as THREE.BufferAttribute;
  const yellow = new THREE.Color(0xc79a2c);
  for (let i = 0; i < at.count; i++)
    if (Math.hypot(at.getX(i), at.getY(i)) > radius * 0.95)
      colour.setXYZ(i, yellow.r, yellow.g, yellow.b);
  return g;
}

function canopyGlass(shape: Shape): THREE.BufferGeometry {
  const glass = loftBody(shape.canopy, 24, 24);
  if (!shape.turretDome) return glass;
  const { y, z, radius } = shape.turretDome;
  const dome = new THREE.SphereGeometry(radius, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.translate(0, y, z);
  dome.deleteAttribute('uv');
  return mergeGeometries([glass, dome]);
}
