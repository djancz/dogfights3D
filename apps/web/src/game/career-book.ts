import {
  beginCareer,
  decodeCareer,
  encodeCareer,
  enterFlight,
  type Career,
  type CareerNews,
  type MissionResult,
} from '@df3d/campaign';

const KEY = 'df3d-career';

/** The career of the player and its copy in the browser. */
export class CareerBook {
  career: Career | null;
  /** What the last flight has changed; null when it did not count. */
  news: CareerNews | null = null;

  constructor() {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {
      /* private mode: the career lasts for this tab */
    }
    this.career = decodeCareer(saved);
  }

  begin(pilot: string): void {
    this.change(beginCareer(pilot, 1 + Math.floor(Math.random() * 1e6)));
  }

  change(next: Career): void {
    this.career = next;
    try {
      localStorage.setItem(KEY, encodeCareer(next));
    } catch {
      /* private mode */
    }
  }

  enter(result: MissionResult): void {
    this.news = this.career && enterFlight(this.career, result);
    if (this.news) this.change(this.news.career);
  }
}
