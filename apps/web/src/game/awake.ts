/** Keeps the screen on while somebody flies, where the browser lets a page do so. */
export class Awake {
  private wanted = false;
  private lock: WakeLockSentinel | null = null;

  set(on: boolean): void {
    if (on === this.wanted && (!on || this.lock?.released === false)) return;
    this.wanted = on;
    if (!on) {
      void this.lock?.release().catch(() => undefined);
      this.lock = null;
      return;
    }
    // Only pages that came over HTTPS have it, and an empty battery may refuse.
    void navigator.wakeLock
      ?.request('screen')
      .then((lock) => {
        if (this.wanted) this.lock = lock;
        else void lock.release();
      })
      .catch(() => undefined);
  }
}
