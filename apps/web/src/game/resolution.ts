/** Steps down stop here. */
const LEAST = 0.5;
/** Seconds without another try after fewer pixels have not helped. */
const RESIGNED = 300;

/**
 * Keeps the picture fluent: draws fewer pixels while frames come too slowly and goes back
 * when there is time to spare. The steps are far apart so that it does not hunt.
 */
export class Resolution {
  scale = 1;
  private sum = 0;
  private frames = 0;
  private calm = 0;
  /** Mean length of a frame (s) when the picture was last drawn in full. */
  private full = 0;
  /** Seconds at the least scale that have brought nothing. */
  private vain = 0;
  /** Seconds until the next try. */
  private rest = 0;

  /** Returns true when the scale has changed. */
  frame(seconds: number): boolean {
    // A tab in the background or a loading hitch says nothing about the graphics card.
    if (seconds > 0.25) return false;
    this.sum += seconds;
    this.frames++;
    if (this.sum < 1) return false;
    const mean = this.sum / this.frames;
    this.rest = Math.max(0, this.rest - this.sum);
    this.sum = this.frames = 0;
    if (this.scale === 1) this.full = mean;
    if (mean > 1 / 48) {
      this.calm = 0;
      return this.lower(mean);
    }
    this.vain = 0;
    this.calm = mean < 1 / 57 ? this.calm + 1 : 0;
    if (this.calm >= 6 && this.scale < 1) {
      this.scale = Math.min(1, this.scale * 1.08);
      this.calm = 0;
      return true;
    }
    return false;
  }

  private lower(mean: number): boolean {
    if (this.rest > 0) return false;
    if (this.scale > LEAST) {
      this.scale = Math.max(LEAST, this.scale * (mean > 1 / 30 ? 0.8 : 0.9));
      return true;
    }
    // Half the pixels in each direction and no faster: the graphics card is not to blame. A phone that
    // saves its battery draws thirty pictures a second whatever is in them.
    this.vain = mean > this.full * 0.9 ? this.vain + 1 : 0;
    if (this.vain < 3) return false;
    this.vain = 0;
    this.rest = RESIGNED;
    this.scale = 1;
    return true;
  }

  reset(): void {
    this.scale = 1;
    this.sum = this.frames = this.calm = this.vain = this.rest = 0;
  }
}
