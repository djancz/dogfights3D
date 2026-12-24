import type { BattleEvent } from '@df3d/sim';
import { THING_NAMES } from '../hud/names.ts';
import { t } from '../i18n.ts';
import type { Session } from './session.ts';

export interface Message {
  text: string;
  good: boolean;
  age: number;
}

const LONGEST = 9;

/** Short news for the player, and the moments of the last hits. */
export class BattleLog {
  messages: Message[] = [];
  /** Seconds since the player hit something, and was hit. */
  scored = Infinity;
  struck = Infinity;

  clear(): void {
    this.messages = [];
    this.scored = this.struck = Infinity;
  }

  handle(events: readonly BattleEvent[], session: Session): void {
    const find = (id: number) => session.views().find((v) => v.plane.id === id)?.plane;
    const own = find(session.playerId);
    if (!own) return;
    for (const e of events) {
      if (e.kind === 'hit') {
        if (e.by === own.id && e.plane !== own.id) this.scored = 0;
        if (e.plane === own.id) this.struck = 0;
      } else if (e.kind === 'destroyed') {
        const thing = session.things.find((o) => o.id === e.thing);
        if (thing && e.by === own.id)
          this.messages.unshift({
            text: t('Destroyed: {thing}', { thing: t(THING_NAMES[thing.kind]) }),
            good: true,
            age: 0,
          });
      } else if (e.kind === 'strike') {
        if (e.by === own.id) this.scored = 0;
      } else if (e.kind === 'serviced') {
        if (e.plane === own.id)
          this.messages.unshift({ text: t('Repaired, refuelled and rearmed'), good: true, age: 0 });
      } else if (e.kind === 'lost') {
        const p = find(e.plane);
        if (!p || p === own) continue;
        const enemy = p.side !== own.side;
        this.messages.unshift({
          text:
            enemy && e.by === own.id
              ? t('You shot down a {plane}', { plane: p.name })
              : enemy
                ? t('{plane} shot down', { plane: p.name })
                : t('We lost a {plane}', { plane: p.name }),
          good: enemy,
          age: 0,
        });
      }
    }
    this.messages.length = Math.min(this.messages.length, 5);
  }

  update(dt: number): void {
    this.scored += dt;
    this.struck += dt;
    for (const m of this.messages) m.age += dt;
    this.messages = this.messages.filter((m) => m.age < LONGEST);
  }
}
