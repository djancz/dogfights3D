import { AIRCRAFT } from '@df3d/aircraft';
import { describe, expect, it } from 'vitest';
import type { MissionResult } from '../mission/result.ts';
import { CAREER_MISSIONS } from '../missions/index.ts';
import {
  beginCareer,
  chooseWingman,
  enterFlight,
  nextMission,
  NOVICE,
  SQUADRON,
  totals,
  wingFor,
  type Career,
} from './career.ts';
import { CAMPAIGN_IDS, CAMPAIGNS } from './campaigns.ts';
import { NAMES } from './names.ts';
import { rankAfter, rankOf } from './ranks.ts';
import { decodeCareer, encodeCareer, LONGEST_NAME } from './saved.ts';

/** A won flight in the next mission, with the pilots the career would send. */
function flight(c: Career, more: Partial<MissionResult> = {}): MissionResult {
  const m = nextMission(c)!;
  return {
    id: m.id,
    level: 1,
    won: true,
    failure: null,
    goals: m.goals.map((g) => ({
      text: g.text,
      needed: g.needed,
      state: g.needed ? 'done' : 'lost',
      now: 0,
      of: 0,
    })),
    victories: 1,
    destroyed: 0,
    shots: 0,
    hits: 0,
    seconds: 300,
    wing: wingFor(c, m).map((p) => ({ name: p.name, victories: 0, fate: 'home' })),
    landed: false,
    alive: true,
    account: [],
    points: 1200,
    ...more,
  };
}

const names = (c: Career): string[] => c.squadron.map((p) => p.name);

describe('the squadron', () => {
  it('has twelve pilots with names of their own, the same for the same seed', () => {
    const c = beginCareer('Novák', 7);
    expect(new Set(names(c)).size).toBe(SQUADRON);
    expect(names(beginCareer('Novák', 7))).toEqual(names(c));
    expect(names(beginCareer('Novák', 8))).not.toEqual(names(c));
    // Enough names even if nobody ever comes back.
    expect(new Set(NAMES).size).toBeGreaterThanOrEqual(SQUADRON + 3 * CAREER_MISSIONS.length);
  });

  it('sends the most experienced unless the player chooses, and lets two change places', () => {
    let c = beginCareer('Novák', 7);
    const convoy = CAREER_MISSIONS[1]!;
    const [a, b, third] = names(c);
    expect(wingFor(c, convoy).map((p) => p.name)).toEqual([a, b, third]);
    c = chooseWingman(c, convoy, 0, third!);
    expect(wingFor(c, convoy).map((p) => p.name)).toEqual([third, b, a]);
    const last = names(c).at(-1)!;
    c = chooseWingman(c, convoy, 1, last);
    expect(wingFor(c, convoy).map((p) => p.name)).toEqual([third, last, a]);
    // A mission for two takes the first of them and does not forget the others.
    c = chooseWingman(c, CAREER_MISSIONS[0]!, 0, last);
    expect(wingFor(c, CAREER_MISSIONS[0]!).map((p) => p.name)).toEqual([last]);
    expect(wingFor(c, convoy).map((p) => p.name)).toEqual([last, third, a]);
  });
});

describe('a flight', () => {
  it('counts only when the next mission was won', () => {
    const c = beginCareer('Novák', 7);
    expect(enterFlight(c, flight(c, { won: false }))).toBeNull();
    expect(enterFlight(c, flight(c, { id: 'convoy' }))).toBeNull();
    const news = enterFlight(c, flight(c))!;
    expect(nextMission(news.career)?.id).toBe('convoy');
    expect(enterFlight(news.career, flight(c))).toBeNull();
  });

  it('teaches those who flew, most of all those who shot somebody down', () => {
    let c = beginCareer('Novák', 7);
    c = enterFlight(c, flight(c))!.career;
    const [a, b] = wingFor(c, nextMission(c)!);
    const r = flight(c);
    r.wing[0]!.victories = 2;
    const { squadron } = enterFlight(c, r)!.career;
    const gain = (name: string): number =>
      squadron.find((p) => p.name === name)!.skill - c.squadron.find((p) => p.name === name)!.skill;
    expect(gain(a!.name)).toBeGreaterThan(gain(b!.name));
    expect(gain(b!.name)).toBeGreaterThan(0);
    expect(gain(names(c).at(-1)!)).toBe(0);
    expect(squadron.find((p) => p.name === a!.name)).toMatchObject({ victories: 2 });
  });

  it('replaces the fallen and prisoners for good, and keeps those who jumped at home', () => {
    let c = beginCareer('Novák', 7);
    c = enterFlight(c, flight(c))!.career;
    const r = flight(c);
    r.wing[0]!.fate = 'killed';
    r.wing[1]!.fate = 'rescued';
    r.wing[2]!.fate = 'captured';
    c = chooseWingman(c, nextMission(c)!, 0, r.wing[0]!.name);
    const news = enterFlight(c, r)!;
    expect(news.rescued).toEqual([r.wing[1]!.name]);
    expect(news.gone.map((g) => g.name)).toEqual([r.wing[0]!.name, r.wing[2]!.name]);
    expect(news.joined).toHaveLength(2);
    const now = news.career;
    expect(now.squadron).toHaveLength(SQUADRON);
    expect(names(now)).not.toContain(r.wing[0]!.name);
    expect(names(now)).toContain(r.wing[1]!.name);
    expect(now.wing).not.toContain(r.wing[0]!.name);
    expect(now.squadron.at(-1)).toEqual({
      name: news.joined[1],
      skill: NOVICE,
      flights: 0,
      victories: 0,
    });
    // The next one to join is nobody who has been here before.
    const later = enterFlight(now, {
      ...flight(now),
      wing: [{ name: news.joined[0]!, victories: 0, fate: 'killed' }],
    })!;
    expect([...names(now), ...news.gone.map((g) => g.name)]).not.toContain(later.joined[0]);
  });

  it('brings promotions and awards, each of them once', () => {
    let c = beginCareer('Novák', 7);
    const got: string[] = [];
    while (nextMission(c)) {
      const news = enterFlight(c, flight(c))!;
      c = news.career;
      if (news.promoted) got.push(news.promoted.name);
      got.push(...news.awards.map((a) => a.id));
    }
    expect(got).toEqual([
      'Flying Officer',
      'Flight Lieutenant',
      'dfc',
      'dso',
      'Squadron Leader',
      'dfc-bar',
      'star-1939',
      'star-france',
    ]);
    expect(rankOf(totals(c.log).points).name).toBe('Squadron Leader');
    expect(rankAfter(totals(c.log).points)).toBeUndefined();
  });
});

describe.each(CAMPAIGN_IDS)('the campaign %s', (id) => {
  const { side, missions, names: known, ranks, awards, calls, meanwhile } = CAMPAIGNS[id];

  it('has names, ranks and calls enough for its missions', () => {
    expect(new Set(known).size).toBe(known.length);
    const most = Math.max(
      ...missions.map((m) => Math.max(...[m.own.wingmen].flat().map((n) => Number(n)))),
    );
    expect(calls.length).toBeGreaterThanOrEqual(most);
    expect(known.length).toBeGreaterThanOrEqual(SQUADRON + most * missions.length);
    expect(ranks[0]!.from).toBe(0);
    for (const m of missions) expect(AIRCRAFT[m.own.type].side).toBe(side);
    expect(Object.keys(meanwhile).filter((k) => !missions.some((m) => m.id === k))).toEqual([]);
  });

  it('can be flown to its end, saved and read again', () => {
    let c = beginCareer('Novák', 3, id);
    const got = new Set<string>();
    while (nextMission(c)) {
      const r = flight(c, { victories: 2 });
      r.goals.forEach((g) => (g.state = 'done'));
      const news = enterFlight(c, r)!;
      news.awards.forEach((a) => got.add(a.id));
      c = news.career;
      expect(c.squadron.every((p) => known.includes(p.name))).toBe(true);
    }
    expect(c.log).toHaveLength(missions.length);
    // Everything can be earned, and nobody ends where he began.
    expect([...got].sort()).toEqual(awards.map((a) => a.id).sort());
    expect(rankOf(totals(c.log).points, ranks)).not.toBe(ranks[0]);
    expect(decodeCareer(encodeCareer(c))).toEqual(c);
  });
});

it('reads a career from the time when there was only one', () => {
  const old = JSON.parse(encodeCareer(beginCareer('Novák', 7)));
  delete old.campaign;
  expect(decodeCareer(JSON.stringify(old))).toEqual(beginCareer('Novák', 7));
});

it('keeps those who are missing out of the squadron, also after it was saved', () => {
  let c = beginCareer('Novák', 7, 'cactus');
  const r = flight(c);
  r.wing[0]!.fate = 'missing';
  c = enterFlight(c, r)!.career;
  expect(c.log[0]!.gone).toEqual([{ name: r.wing[0]!.name, fate: 'missing' }]);
  expect(names(c)).not.toContain(r.wing[0]!.name);
  expect(decodeCareer(encodeCareer(c))).toEqual(c);
});

describe('a saved career', () => {
  const played = (): Career => {
    let c = beginCareer('Novák', 7);
    c = enterFlight(c, flight(c))!.career;
    const r = flight(c);
    r.wing[0]!.fate = 'captured';
    c = enterFlight(c, r)!.career;
    return { ...chooseWingman(c, nextMission(c)!, 0, names(c).at(-1)!), level: 2, start: 'field' };
  };

  it('comes back as it was', () => {
    const c = played();
    expect(decodeCareer(encodeCareer(c))).toEqual(c);
    const fresh = beginCareer('Novák', 7);
    expect(decodeCareer(encodeCareer(fresh))).toEqual(fresh);
  });

  it('is not made of something else', () => {
    for (const s of [null, '', 'not json', '7', 'null', '[]', '{}', '{"version":2}'])
      expect(decodeCareer(s)).toBeNull();
  });

  it('survives damage: what cannot be read is made anew', () => {
    const c = played();
    const raw = JSON.parse(encodeCareer(c));
    raw.pilot = 'x'.repeat(500);
    raw.level = 9;
    raw.start = null;
    raw.squadron[0] = { name: 5 };
    raw.squadron[1].skill = 'high';
    raw.squadron[2].skill = 40;
    raw.squadron[3] = raw.squadron[4];
    raw.log[1].points = -5;
    raw.log[1].gone.push(null);
    raw.log.push({ mission: 'marck', points: 99_999 });
    raw.wing = ['Nobody', 3, c.wing[0]];
    const d = decodeCareer(JSON.stringify(raw))!;
    expect(d.pilot).toHaveLength(LONGEST_NAME);
    expect([d.level, d.start, d.seed]).toEqual([1, 'air', 7]);
    expect(new Set(names(d)).size).toBe(SQUADRON);
    expect(d.squadron.every((p) => p.skill >= 0 && p.skill <= 1)).toBe(true);
    expect(names(d)).not.toContain(c.log[1]!.gone[0]!.name);
    expect(d.log.map((s) => s.mission)).toEqual(['patrol', 'convoy']);
    expect(d.log[1]).toMatchObject({ points: 0, gone: c.log[1]!.gone });
    expect(d.wing).toEqual([c.wing[0]]);
    expect(decodeCareer('{"version":1}')!.squadron).toHaveLength(SQUADRON);
  });
});
