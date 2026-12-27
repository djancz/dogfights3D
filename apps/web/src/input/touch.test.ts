import { quat, vec, dot } from '@df3d/shared';
import { createFlight, type Plane } from '@df3d/sim';
import { beforeEach, expect, it, vi } from 'vitest';
import { AimFrame } from '../game/aim-frame.ts';
import { DEFAULT_SETTINGS, type Settings } from '../game/settings.ts';
import type { Keys } from './keys.ts';
import type { Mouse } from './mouse.ts';
import type { Pad } from './pad.ts';
import { PilotInput } from './pilot.ts';
import { JUMP_HOLD, REACH, Touch, type Part } from './touch.ts';

let touch: Touch;
let input: PilotInput;
let aim: AimFrame;
let settings: Settings;
let now: number;

beforeEach(() => {
  vi.stubGlobal('navigator', {});
  const keys = {
    ...{ clear: () => undefined, takePressed: () => [], isHeld: () => false, axis: () => 0 },
  };
  const mouse = { take: () => ({ dx: 0, dy: 0, wheel: 0 }), locked: false };
  touch = new Touch();
  input = new PilotInput(
    ...[keys as unknown as Keys, mouse as unknown as Mouse, { read: () => null } as unknown as Pad],
    touch,
  );
  aim = new AimFrame();
  settings = { ...DEFAULT_SETTINGS };
  now = 1000;
  aboard('spitfire1a', false);
  input.reset(false);
});

const aboard = (type: Plane['type'], grounded: boolean): void =>
  input.aboard({ type, grounded } as Plane);
const frame = () => input.update(1 / 60, aim, settings);
/** Moves a finger in small steps, one for each picture, at a speed in points per millisecond. */
function drag(id: number, from: [number, number], way: [number, number], pace = 0.1): void {
  const steps = Math.ceil(Math.hypot(...way) / (pace * 16));
  for (let i = 1; i <= steps; i++) {
    now += 16;
    touch.move(id, from[0] + (way[0] * i) / steps, from[1] + (way[1] * i) / steps, now);
    frame();
  }
}
const press = (id: number, part: Part, x = 100, y = 200): void => touch.down(id, part, x, y, now);

it('moves the aim with the finger, a quick one farther, and the other thumb fires meanwhile', () => {
  press(1, 'steer');
  press(2, 'fire', 600, 300);
  drag(1, [100, 200], [50, -20]);
  const slow = aim.direction();
  expect(slow.x).toBeCloseTo(Math.sin(50 * 0.0026), 2);
  expect(slow.y).toBeCloseTo(Math.sin(20 * 0.0026), 2);
  expect(input.scheme).toBe('mouse');
  expect(input.command).toMatchObject({ firePrimary: true, fireSecondary: true });
  expect(dot(input.command.aim!, slow)).toBeCloseTo(1, 6);

  aim.reset(quat());
  touch.up(1);
  press(3, 'steer');
  drag(3, [100, 200], [50, 0], 1.6);
  expect(aim.direction().x).toBeGreaterThan(slow.x * 2);
  touch.up(2);
  frame();
  expect(input.command.firePrimary).toBe(false);
});

it('aims with the thumb on the trigger once it means it', () => {
  press(1, 'fire', 600, 300);
  drag(1, [600, 300], [4, 2]);
  expect(aim.direction().x).toBe(0);
  drag(1, [604, 302], [40, 0]);
  expect(aim.direction().x).toBeGreaterThan(0.05);
});

it('moves the aim only as far as the help near a target allows', () => {
  input.slow = 0.4;
  press(1, 'steer');
  drag(1, [100, 200], [50, 0]);
  expect(aim.direction().x).toBeCloseTo(Math.sin(50 * 0.0026 * 0.4), 2);
  // Nothing moves by itself.
  const before = aim.direction();
  for (let i = 0; i < 30; i++) frame();
  expect(aim.direction()).toEqual(before);
});

it('holds a stick where the thumb came down, which steers on the wheels', () => {
  settings.touchSteering = 'stick';
  frame();
  press(1, 'steer');
  drag(1, [100, 200], [0, REACH]);
  expect(input.scheme).toBe('stick');
  expect(input.command).toMatchObject({ aim: null, yaw: 0 });
  expect(input.command.pitch).toBeCloseTo(1);
  // Too far: the middle follows, so the way back works at once.
  drag(1, [100, 200 + REACH], [200, 0]);
  expect(input.command.roll).toBeGreaterThan(0.9);
  expect(touch.stick()!.x).toBeGreaterThan(200);
  aboard('spitfire1a', true);
  frame();
  expect(input.command.yaw).toBe(input.command.roll);
  settings.invertTouch = true;
  touch.up(1);
  press(2, 'steer');
  drag(2, [100, 200], [0, REACH]);
  expect(input.command.pitch).toBeCloseTo(-1);
  touch.up(2);
  frame();
  expect(input.command).toMatchObject({ pitch: 0, roll: 0, yaw: 0 });
});

it('flies by the stick without the instructor, who alone follows an aim', () => {
  settings.flying = 'direct';
  frame();
  expect(touch.steering).toBe('stick');
});

it('drags the throttle from where it is, and past the stop into emergency power', () => {
  touch.span = { top: 100, bottom: 300 };
  frame();
  // Nobody has to hit the grip: from the middle the lower end is as far as the lever still is.
  press(1, 'throttle', 800, 200);
  frame();
  expect(input.command.throttle).toBe(1);
  drag(1, [800, 200], [0, 50]);
  expect(input.command.throttle).toBeCloseTo(0.5, 2);
  drag(1, [800, 250], [0, 50]);
  expect(input.command.throttle).toBe(0);
  touch.up(1);

  // Slowly up again. Before the stop it slips back to full throttle.
  press(1, 'throttle', 800, 300);
  drag(1, [800, 300], [0, -175], 0.03);
  expect(input.lever).toBeCloseTo(1.05, 2);
  expect(input.command).toMatchObject({ throttle: 1, boost: false });
  touch.up(1);
  frame();
  expect(input.lever).toBe(1);
  press(1, 'throttle', 800, 180);
  drag(1, [800, 180], [0, -80], 0.03);
  expect(input.command).toMatchObject({ throttle: 1, boost: true });
  touch.up(1);
  for (let i = 0; i < 30; i++) frame();
  expect(input.command.boost).toBe(true);
  press(1, 'throttle', 800, 110);
  drag(1, [800, 110], [0, 60]);
  expect(input.command.boost).toBe(false);
  expect(input.command.throttle).toBeLessThan(0.9);
  touch.up(1);

  // A Camel gives no more than it has.
  aboard('camel', false);
  frame();
  press(1, 'throttle', 800, 160);
  drag(1, [800, 160], [0, -300]);
  expect(input.command).toMatchObject({ throttle: 1, boost: false });
});

it('keeps the view close until the next tap, and forgets no tap between two pictures', () => {
  press(1, 'zoom');
  press(2, 'drop');
  press(3, 'gear');
  for (const id of [1, 2, 3]) touch.up(id);
  expect(frame()).toEqual(['gear']);
  expect(input.zoom).toBe(true);
  expect(input.command.dropBomb).toBe(true);
  expect(frame()).toEqual([]);
  expect(input.zoom).toBe(true);
  expect(input.command.dropBomb).toBe(false);
  press(1, 'zoom');
  frame();
  expect(input.zoom).toBe(false);
});

it('tells when somebody takes the controls, and what holds the aim', () => {
  frame();
  expect(input).toMatchObject({ steered: false, held: false });
  press(1, 'steer');
  frame();
  // A finger that rests somewhere has not decided anything yet.
  expect(input).toMatchObject({ steered: false, held: true });
  touch.move(1, 130, 190, 50);
  touch.move(1, 140, 180, 100);
  frame();
  expect(input.steered).toBe(true);
  expect(input.drag.x).toBeGreaterThan(0);
  expect(input.drag.y).toBeLessThan(0);
  touch.up(1);
  frame();
  expect(input).toMatchObject({ steered: false, held: false });
  press(2, 'gear');
  frame();
  expect(input.steered).toBe(true);
});

it('leaves a hand the time to let go of the controls', () => {
  press(1, 'throttle', 800, 160);
  input.letGo();
  drag(1, [800, 160], [0, 60]);
  expect(input.steered).toBe(false);
  touch.up(1);
  for (let i = 0; i < 60; i++) frame();
  press(1, 'steer');
  drag(1, [100, 200], [30, 0]);
  expect(input.steered).toBe(true);
});

it('fires without a finger when the help says so', () => {
  input.trigger = true;
  frame();
  expect(input.command.firePrimary).toBe(true);
  input.trigger = false;
  frame();
  expect(input.command.firePrimary).toBe(false);
});

it('jumps only when the button is held', () => {
  press(1, 'jump');
  for (let s = 0; s < JUMP_HOLD - 0.05; s += 1 / 60) frame();
  expect(input.command.bailOut).toBe(false);
  touch.up(1);
  frame();
  press(1, 'jump');
  for (let s = 0; s < JUMP_HOLD + 0.05; s += 1 / 60) frame();
  expect(input.command.bailOut).toBe(true);
});

it('looks around with one finger while the other one flies on', () => {
  press(1, 'look', 600, 100);
  press(2, 'steer');
  drag(1, [600, 100], [80, 0]);
  expect(input.looking).toBe(true);
  expect(input.look.x).toBeGreaterThan(0.3);
  drag(2, [100, 200], [30, 0]);
  expect(aim.direction().x).toBeGreaterThan(0.05);
  touch.up(1);
  for (let i = 0; i < 60; i++) frame();
  expect(input.look.x).toBeCloseTo(0, 2);
});

it('does not keep the wheels locked after a landing with open dive brakes', () => {
  expect(createFlight('sbd3', vec(), vec(), quat(), 0).airBrakes).toBe(0);
  input.diving = true;
  frame();
  expect(input.command.brakes).toBe(true);
  aboard('sbd3', true);
  frame();
  expect(input.command.brakes).toBe(false);
});
