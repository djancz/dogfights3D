import type { Locator, Page } from '@playwright/test';

/**
 * A finger on the display. The events are made in the page, because the engines of the tests can send
 * only single taps by themselves; `fingers.phone.spec.ts` sends real touches once.
 */
export class Finger {
  private x = 0;
  private y = 0;
  private readonly page: Page;
  private readonly id: number;

  constructor(page: Page, id = 1) {
    this.page = page;
    this.id = id;
  }

  /** Puts it on a button, or on a point of the display. */
  async down(on: Locator | { x: number; y: number }): Promise<this> {
    if ('x' in on) Object.assign(this, on);
    else {
      const box = (await on.boundingBox())!;
      this.x = box.x + box.width / 2;
      this.y = box.y + box.height / 2;
    }
    await this.send('pointerdown');
    return this;
  }

  /** Moves it at the speed of a hand; the game takes in every step. */
  async move(dx: number, dy: number, steps = 8): Promise<this> {
    for (let i = 0; i < steps; i++) {
      this.x += dx / steps;
      this.y += dy / steps;
      await this.send('pointermove');
    }
    return this;
  }

  up(): Promise<void> {
    return this.send('pointerup');
  }

  async tap(on: Locator): Promise<void> {
    await this.down(on);
    await this.up();
  }

  private send(kind: string): Promise<void> {
    return this.page.evaluate(
      ([type, pointerId, clientX, clientY]) => {
        const init = { pointerId, pointerType: 'touch', clientX, clientY, bubbles: true };
        document.elementFromPoint(clientX, clientY)!.dispatchEvent(new PointerEvent(type, init));
      },
      [kind, this.id, this.x, this.y] as const,
    );
  }
}
