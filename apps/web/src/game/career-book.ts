import {
  beginCareer,
  CAMPAIGN_IDS,
  decodeCareer,
  encodeCareer,
  enterFlight,
  type CampaignId,
  type Career,
  type CareerNews,
  type MissionResult,
} from '@df3d/campaign';

/** The career over the Strait keeps the name it was saved under when it was the only one. */
const keyOf = (id: CampaignId): string => (id === 'channel' ? 'df3d-career' : `df3d-career-${id}`);

function saved(id: CampaignId): Career | null {
  try {
    const c = decodeCareer(localStorage.getItem(keyOf(id)));
    return c?.campaign === id ? c : null;
  } catch {
    // Private mode: the career lasts for this tab.
    return null;
  }
}

/** The careers of the player, one in every campaign, and their copies in the browser. */
export class CareerBook {
  readonly all: ReadonlyMap<CampaignId, Career>;
  /** The one that is open. */
  campaign: CampaignId | null = null;
  /** What the last flight has changed; null when it did not count. */
  news: CareerNews | null = null;
  private readonly careers = new Map<CampaignId, Career>();

  constructor(page: Pick<Window, 'addEventListener'> | null = globalThis.window ?? null) {
    this.all = this.careers;
    this.read();
    // Whoever flies in another tab must not lose what he has reached there to this one.
    page?.addEventListener('storage', () => this.read());
  }

  private read(): void {
    for (const id of CAMPAIGN_IDS) {
      const c = saved(id);
      if (c) this.careers.set(id, c);
    }
  }

  get career(): Career | null {
    return (this.campaign && this.careers.get(this.campaign)) ?? null;
  }

  begin(pilot: string): void {
    if (this.campaign)
      this.change(beginCareer(pilot, 1 + Math.floor(Math.random() * 1e6), this.campaign));
  }

  change(next: Career): void {
    this.careers.set(next.campaign, next);
    try {
      localStorage.setItem(keyOf(next.campaign), encodeCareer(next));
    } catch {
      /* private mode */
    }
  }

  /** Takes careers over from a file. */
  take(careers: readonly Career[]): void {
    for (const c of careers) this.change(c);
  }

  enter(result: MissionResult): void {
    this.news = this.career && enterFlight(this.career, result);
    if (this.news) this.change(this.news.career);
  }
}
