/** Event of browsers that can put the page among the programs by themselves. */
interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

/** Time (ms) between two looks for a new version. An app on a phone may stay open for weeks. */
const LOOK_AGAIN = 30 * 60 * 1000;
/** So long (ms) a new version may take to arrive when the player waits for it. */
const PATIENCE = 60_000;

/** The page runs in a window of its own, from the home screen or among the programs. */
export const standalone = (): boolean =>
  matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches ||
  (navigator as { standalone?: boolean }).standalone === true;

/** Only Safari on a phone or a tablet knows this word, and only there the player has to do it. */
export const byHand = (): boolean => 'standalone' in navigator;

/**
 * The game as an app: the worker that keeps its files (`worker.ts`), new versions, and the way to the
 * home screen. Without HTTPS browsers have no worker, and the game is a page like any other.
 */
export class Installation {
  /** A newer version is here and waits for the player. */
  fresh = false;
  /** The browser offers to put the game among the programs. */
  offer: InstallPrompt | null = null;
  onChange: () => void = () => undefined;
  private registration: ServiceWorkerRegistration | null = null;
  private looked = Date.now();

  /** The files of the game stay on the device. */
  get keeps(): boolean {
    return this.registration !== null;
  }

  async start(): Promise<void> {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.offer = e as InstallPrompt;
      this.onChange();
    });
    window.addEventListener('appinstalled', () => {
      this.offer = null;
      this.onChange();
    });
    // Careers on the home screen are there to stay.
    if (standalone()) void navigator.storage?.persist?.().catch(() => false);
    // While the game is being written there is nothing to keep.
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    const r = await navigator.serviceWorker.register('/worker.js').catch(() => null);
    if (!r) return;
    this.registration = r;
    this.watch(r);
    r.addEventListener('updatefound', () => this.watch(r));
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Date.now() - this.looked > LOOK_AGAIN) void this.look();
    });
    this.onChange();
  }

  async install(): Promise<void> {
    await this.offer?.prompt();
    this.offer = null;
    this.onChange();
  }

  /** Changes to the new version, which loads the page again. Nobody may be flying. */
  async renew(): Promise<void> {
    if (!this.registration?.waiting) await this.look();
    const next = this.registration?.waiting ?? (await this.arrival());
    if (!next) return location.reload();
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
      once: true,
    });
    next.postMessage('take over');
  }

  private async look(): Promise<void> {
    this.looked = Date.now();
    // Without a network there is nothing new.
    await this.registration?.update().catch(() => undefined);
  }

  /** The version that is on its way, once it is here. */
  private arrival(): Promise<ServiceWorker | null> {
    const next = this.registration?.installing;
    if (!next) return Promise.resolve(null);
    return new Promise((resolve) => {
      setTimeout(() => resolve(null), PATIENCE);
      next.addEventListener('statechange', () => {
        if (next.state === 'installed') resolve(next);
        else if (next.state === 'redundant') resolve(null);
      });
    });
  }

  private watch(r: ServiceWorkerRegistration): void {
    const tell = (): void => {
      // The first version of all takes over at once: there is no older one.
      const fresh = r.waiting !== null && navigator.serviceWorker.controller !== null;
      if (fresh === this.fresh) return;
      this.fresh = fresh;
      this.onChange();
    };
    tell();
    r.installing?.addEventListener('statechange', tell);
  }
}
