/** Moves made this soon (ms) after the pointer was taken are not the player's. */
const SETTLING = 200;

/** The mouse while the game holds the pointer. */
export class Mouse {
  private dx = 0;
  private dy = 0;
  private wheel = 0;
  fire = false;
  zoom = false;
  /** The wheel is pressed: a bomb or a missile goes. */
  release = false;

  private readonly element: HTMLElement;
  /** Time of the page until which moves do not count. */
  private settled = 0;

  constructor(element: HTMLElement, released: () => void) {
    this.element = element;
    document.addEventListener('mousemove', (e) => {
      // Browsers report the way to where they put the pointer as a wild jump right after the lock.
      if (!this.locked || e.timeStamp < this.settled) return;
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.dx += e.movementX;
      this.dy += e.movementY;
    });
    element.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      if (e.button === 0) this.fire = true;
      if (e.button === 1) {
        // Else the browser starts to scroll by itself.
        e.preventDefault();
        this.release = true;
      }
      if (e.button === 2) this.zoom = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.fire = false;
      if (e.button === 1) this.release = false;
      if (e.button === 2) this.zoom = false;
    });
    element.addEventListener('contextmenu', (e) => e.preventDefault());
    element.addEventListener('wheel', (e) => (this.wheel += Math.sign(e.deltaY)), {
      passive: true,
    });
    document.addEventListener('pointerlockchange', (e) => {
      if (this.locked) {
        this.settled = e.timeStamp + SETTLING;
        return;
      }
      this.fire = this.zoom = this.release = false;
      released();
    });
  }

  get locked(): boolean {
    return document.pointerLockElement === this.element;
  }

  lock(): void {
    if (!this.locked) this.settled = Infinity;
    // Refused without a click or in automated browsers; the keyboard still works.
    void Promise.resolve(this.element.requestPointerLock()).catch(() => undefined);
  }

  unlock(): void {
    if (this.locked) document.exitPointerLock();
  }

  take(): { dx: number; dy: number; wheel: number } {
    const m = { dx: this.dx, dy: this.dy, wheel: this.wheel };
    this.dx = this.dy = this.wheel = 0;
    return m;
  }
}
