import { AIRCRAFT } from '@df3d/aircraft';
import { distance } from '@df3d/shared';
import { SHAKEN, type BattleEvent, type Plane } from '@df3d/sim';
import { powerText } from '../readings.ts';
import { THING_NAMES } from '../hud/names.ts';
import { t } from '../i18n.ts';
import type { Session } from './session.ts';

export interface Message {
  text: string;
  good: boolean;
  age: number;
}

const LONGEST = 9;

/** News of a loss: pilots with a name are spoken of by it, the others by their aircraft. */
function lossOf(p: Plane, enemy: boolean, mine: boolean): string {
  const { name } = p;
  if (name !== AIRCRAFT[p.type].shortName)
    return enemy
      ? mine
        ? t('You shot down {name}', { name })
        : t('{name} was shot down', { name })
      : t('We lost {name}', { name });
  return enemy
    ? mine
      ? t('You shot down a {plane}', { plane: name })
      : t('{plane} shot down', { plane: name })
    : t('We lost a {plane}', { plane: name });
}

/** Short news for the player, and the moments of the last hits. */
export class BattleLog {
  messages: Message[] = [];
  /** Seconds since the player hit something, and was hit. */
  scored = Infinity;
  struck = Infinity;

  add(text: string, good: boolean): void {
    this.messages.unshift({ text, good, age: 0 });
  }

  clear(): void {
    this.messages = [];
    this.scored = this.struck = Infinity;
  }

  handle(events: readonly BattleEvent[], session: Session): void {
    const find = (id: number) => session.views().find((v) => v.plane.id === id)?.plane;
    const own = find(session.playerId);
    const team = own?.team ?? session.online?.seat?.team;
    if (team === undefined) return;
    for (const e of events) {
      if (e.kind === 'hit') {
        if (e.by === own?.id && e.plane !== own.id) this.scored = 0;
        if (e.plane === own?.id) this.struck = 0;
      } else if (e.kind === 'blast') {
        const near = own && distance(e.at, own.flight.position) < e.radius;
        if (near && e.cause === 'missile') this.struck = 0;
      } else if (e.kind === 'destroyed') {
        const thing = session.things.find((o) => o.id === e.thing);
        if (thing && e.by === own?.id)
          this.messages.unshift({
            text: t('Destroyed: {thing}', { thing: t(THING_NAMES[thing.kind]) }),
            good: true,
            age: 0,
          });
      } else if (e.kind === 'strike') {
        if (e.by === own?.id) this.scored = 0;
      } else if (e.kind === 'bomb') {
        // Everybody has to know that it is time to leave.
        const by = e.kt > 0 && e.plane !== own?.id && find(e.plane);
        if (by)
          this.add(
            t('{name} has dropped a nuclear bomb: {power}', {
              name: by.name,
              power: powerText(e.kt),
            }),
            false,
          );
      } else if (e.kind === 'burst') {
        this.add(t('Nuclear explosion: {power}', { power: powerText(e.kt) }), e.by === own?.id);
      } else if (e.kind === 'shock') {
        if (e.plane !== own?.id) continue;
        if (e.share > SHAKEN) this.struck = 0;
        this.add(t('The shock wave has reached you'), e.share <= SHAKEN);
      } else if (e.kind === 'plunge') {
        if (e.by === own?.id && !e.runs) this.add(t('Your torpedo has broken up'), false);
      } else if (e.kind === 'serviced') {
        if (e.plane === own?.id)
          this.messages.unshift({ text: t('Repaired, refuelled and rearmed'), good: true, age: 0 });
      } else if (e.kind === 'lost') {
        const p = find(e.plane);
        if (!p || p === own) continue;
        const enemy = p.team !== team;
        const by = session.online ? find(e.by) : undefined;
        if (by && by !== own && by.team !== p.team) {
          this.add(`${by.name} → ${p.name}`, enemy);
          continue;
        }
        this.messages.unshift({ text: lossOf(p, enemy, e.by === own?.id), good: enemy, age: 0 });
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
