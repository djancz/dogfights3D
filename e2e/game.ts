import { expect, type Page } from '@playwright/test';

interface Vec {
  x: number;
  y: number;
  z: number;
}

export interface TestPlane {
  name: string;
  side: string;
  group: string;
  type: string;
  status: string;
  hits: number;
  victories: number;
  rounds: number[];
  grounded: boolean;
  still: number;
  bombs: number;
  special: { weapon: string; kt: number } | null;
  damage: { fire: number };
  sensors: { left: number[]; chosen: number; target: number; lock: number; flares: number } | null;
  flight: {
    position: Vec;
    velocity: Vec;
    attitude: object;
    inflow: number;
    controls: { roll: number };
    gear: number;
    flaps: number;
    airBrakes: number;
    held: number;
    throttle: number;
    touch: { clearance: number };
    health: { legs: number[]; leftWing: number };
  };
}

/** The part of the game the tests use; `?test` puts it on the window. */
export interface TestGame {
  phase: string;
  hold(): void;
  run(seconds: number): void;
  paint(): void;
  bench(settle: number, measure: number): Promise<void>;
  settings: { quality: string };
  stage: { quality: { id: string }; glareIn(soft: boolean): number };
  player(): { plane: TestPlane };
  session: {
    time: number;
    run: { stage: string; goals: { state: string }[]; radio: object[] } | null;
    shots: { count: number };
    world: {
      planes: TestPlane[];
      missiles: { target: number }[];
      bombs: { run: number; kt: number; age: number; at: Vec }[];
      bursts: { list: { kt: number }[] };
      things: {
        kind: string;
        status: string;
        position: Vec;
        heading: number;
        damage: number;
        crews: object[];
      }[];
    };
    ground: {
      map: string;
      halfDepth: number;
      fields: { x: number; y: number; z: number; heading: number; side: string; deck?: object }[];
    };
  };
  view: 'outside' | 'cockpit';
  aim: { turn(right: number, up: number): void; reset(q: object): void; direction(): Vec };
  line: { room: { code: string } | null };
}

interface TestSeat {
  team: number;
  victories: number;
  losses: number;
}

/** The part of an online battle the tests use. */
export interface TestOnline {
  phase: string;
  run(seconds: number): void;
  log: { messages: { text: string }[] };
  aim: { reset(q: object): void };
  player(): { plane: TestPlane } | undefined;
  line: {
    id: number;
    room: { code: string; name: string; members: { name: string; away: boolean }[] } | null;
    returning: boolean;
    socket: WebSocket;
  };
  session: {
    playerId: number;
    online: {
      seatId: number;
      flying: boolean;
      seat: TestSeat | null;
      table: { stock: object[]; seats: TestSeat[] } | null;
    } | null;
    story: {
      outcome: string | null;
      goals: { team?: number; guards: boolean; now: number }[];
    } | null;
    ground: { map: string };
    bombs: { kt: number }[];
    bursts: { kt: number }[];
    views(): { plane: TestPlane & { id: number } }[];
  };
}

/** Runs in the page, whose clock stands still, so software rendering does not slow the test down. */
export const play = <T>(page: Page, script: (game: TestGame) => T): Promise<T> =>
  page.evaluate(`(${script.toString()})(window.__df3d)`) as Promise<T>;

/** Waits for the menu, or for the battle a player comes back to. */
export const ready = (page: Page, phases = ['menu']): Promise<void> =>
  expect
    .poll(() => page.evaluate('window.__df3d?.phase'), { timeout: 60_000 })
    .toMatch(new RegExp(`^(${phases.join('|')})$`));

export async function open(page: Page, address = '/?test'): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // The cheapest picture: these tests are about the game, not about its looks.
  await page.addInitScript(() => {
    localStorage['df3d-settings'] ??= JSON.stringify({ quality: 'low' });
  });
  await page.goto(address);
  await ready(page);
  expect(errors).toEqual([]);
}
