import type * as THREE from 'three';

/**
 * Drawings of liveries take long to paint and much memory: up to 400 MB for one type at the best
 * quality. All aircraft of a type share theirs, and some stay for the next flight.
 */
export class Sheets {
  private readonly kept = new Map<string, { sheet: THREE.DataArrayTexture; users: number }>();
  private readonly spare: number;

  /** `spare`: bytes of drawings kept although nobody wears them. */
  constructor(spare: number) {
    this.spare = spare;
  }

  /** The drawings with this name, painted when they are not there, and a way to give them back. */
  borrow(
    name: string,
    paint: () => THREE.DataArrayTexture,
  ): { sheet: THREE.DataArrayTexture; giveBack: () => void } {
    const entry = this.kept.get(name) ?? { sheet: paint(), users: 0 };
    entry.users++;
    // The order of the map says who was asked for last.
    this.kept.delete(name);
    this.kept.set(name, entry);
    let back = false;
    return {
      sheet: entry.sheet,
      giveBack: () => {
        if (back) return;
        back = true;
        entry.users--;
        this.tidy();
      },
    };
  }

  get names(): string[] {
    return [...this.kept.keys()];
  }

  /** Forgets the oldest of those that nobody wears until the rest is small enough. */
  private tidy(): void {
    const idle = [...this.kept].filter(([, e]) => e.users === 0);
    let bytes = idle.reduce((sum, [, e]) => sum + sizeOf(e.sheet), 0);
    for (const [name, { sheet }] of idle) {
      if (bytes <= this.spare) return;
      bytes -= sizeOf(sheet);
      sheet.dispose();
      this.kept.delete(name);
    }
  }
}

const sizeOf = (t: THREE.DataArrayTexture): number => t.image.data?.byteLength ?? 0;
