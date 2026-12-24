/**
 * Keeps the picture fluent: draws fewer pixels while frames come too slowly and goes back
 * when there is time to spare. The steps are far apart so that it does not hunt.
 */
export class Resolution {
  scale = 1;
  private sum = 0;
  private frames = 0;
  private calm = 0;

  /** Returns true when the scale has changed. */
  frame(seconds: number): boolean {
    // A tab in the background or a loading hitch says nothing about the graphics card.
    if (seconds > 0.25) return false;
    this.sum += seconds;
    this.frames++;
    if (this.sum < 1) return false;
    const mean = this.sum / this.frames;
    this.sum = this.frames = 0;
    if (mean > 1 / 48 && this.scale > 0.5) {
      this.scale = Math.max(0.5, this.scale * (mean > 1 / 30 ? 0.8 : 0.9));
      this.calm = 0;
      return true;
    }
    this.calm = mean < 1 / 57 ? this.calm + 1 : 0;
    if (this.calm >= 6 && this.scale < 1) {
      this.scale = Math.min(1, this.scale * 1.08);
      this.calm = 0;
      return true;
    }
    return false;
  }

  reset(): void {
    this.scale = 1;
    this.sum = this.frames = this.calm = 0;
  }
}
