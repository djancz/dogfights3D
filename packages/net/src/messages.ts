import { BOMBS, NUCLEAR_IDS, PLAYER_IDS, type AircraftId } from '@df3d/aircraft';
import { readSetup, type Choice, type MatchSetup } from '@df3d/match';
import type { Special } from '@df3d/sim';
import type { MatchView } from './view.ts';

/** Changes whenever client and server would no longer understand each other. */
export const VERSION = 16;
/** Players in one room, whatever the number of aircraft. */
export const MOST_PLAYERS = 8;
/** Longest message about anything but flying. */
const LONGEST = 2000;

/** What a player wants to fly; `team` null = wherever there are fewer. */
export interface Wish extends Choice {
  team: number | null;
}

/** Sentences for the radio; every client says them in the language of its player. */
export const CALLS = ['attack', 'help', 'cover', 'regroup', 'yes', 'no', 'praise', 'home'] as const;
export type Call = (typeof CALLS)[number];

export type ClientMessage =
  /** `back` is the key of a place in a room, for whoever has lost the connection. */
  | { t: 'hello'; version: number; name: string; back: string }
  | { t: 'create'; open: boolean; setup: MatchSetup }
  | { t: 'join'; code: string }
  | { t: 'quit' }
  | { t: 'setup'; open: boolean; setup: MatchSetup }
  | { t: 'wish'; wish: Partial<Wish> }
  /** The founder begins the battle, or ends it for all. */
  | { t: 'begin' }
  | { t: 'stop' }
  /** The founder sends somebody away. */
  | { t: 'remove'; id: number }
  /** Fly again after a loss; end a flight far from everybody. */
  | { t: 'ask' }
  | { t: 'home' }
  | { t: 'call'; call: Call }
  | { t: 'ping'; n: number };

export interface Member extends Wish {
  id: number;
  name: string;
  /** The connection is lost; the place is kept for a while. */
  away: boolean;
}

export interface RoomView {
  code: string;
  /** Made up by the server, so nobody can write anything into the public list. */
  name: string;
  /** Anybody may see it in the list. */
  open: boolean;
  founder: number;
  setup: MatchSetup;
  stage: 'lobby' | 'battle';
  members: Member[];
}

/** A room as everybody may see it. */
export interface RoomEntry extends Pick<RoomView, 'code' | 'name' | 'setup' | 'stage'> {
  players: number;
  places: number;
}

/** Answer to `GET /rooms`; null = the server keeps no public list. */
export interface RoomList {
  rooms: RoomEntry[] | null;
}

export type Refusal =
  | 'outdated'
  | 'name'
  /** The name is one nobody should have to read. */
  | 'rude'
  | 'unknown'
  | 'full'
  | 'busy'
  /** The setup has fewer places than there are players in the room. */
  | 'small'
  /** Too many players or rooms from one address. */
  | 'crowd'
  /** The founder has sent the player away. */
  | 'removed'
  /** Nothing has happened in the room for a long time. */
  | 'idle'
  /** The player goes on in another window. */
  | 'moved'
  | 'flood';

export type ServerMessage =
  /**
   * `key` opens the way back after the connection was lost, `back` = that has just happened;
   * `lists` = there is a public list of rooms.
   */
  | { t: 'welcome'; id: number; version: number; key: string; back: boolean; lists: boolean }
  | { t: 'refused'; why: Refusal }
  | { t: 'room'; room: RoomView }
  | { t: 'left' }
  /** A battle begins, or one that goes on is entered. */
  | { t: 'battle'; setup: MatchSetup; seat: number }
  | { t: 'match'; match: MatchView }
  | { t: 'call'; seat: number; call: Call }
  | { t: 'pong'; n: number };

const record = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/** Letters of any language, digits and a little punctuation; null when it is no name. */
export function readName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._'-]{1,15}$/u.test(name)) return null;
  // Letters that look alike in two alphabets would let somebody pass for somebody else.
  const alphabets = [/\p{Script=Latin}/u, /\p{Script=Cyrillic}/u, /\p{Script=Greek}/u];
  return alphabets.filter((a) => a.test(name)).length > 1 ? null : name;
}

/** Codes of rooms: letters that cannot be mistaken for each other or for digits. */
export const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 5;
export function readCode(raw: unknown): string | null {
  const code = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_LETTERS.includes(c))
    ? code
    : null;
}

/** Whether the rules of the battle allow it is up to the battle. */
function readSpecial(raw: unknown): Special | null {
  const o = record(raw);
  const weapon = NUCLEAR_IDS.find((id) => id === o?.['weapon']);
  const kt = o?.['kt'];
  return weapon && typeof kt === 'number' && BOMBS[weapon].nuclear!.yields.includes(kt)
    ? { weapon, kt }
    : null;
}

function readWish(raw: unknown): Partial<Wish> {
  const o = record(raw) ?? {};
  const wish: Partial<Wish> = {};
  if (o['team'] === null || o['team'] === 1 || o['team'] === 2) wish.team = o['team'];
  if (PLAYER_IDS.includes(o['type'] as AircraftId)) wish.type = o['type'] as AircraftId;
  if (o['start'] === 'air' || o['start'] === 'field') wish.start = o['start'];
  if (typeof o['bombs'] === 'boolean') wish.bombs = o['bombs'];
  if (o['special'] !== undefined) wish.special = readSpecial(o['special']);
  return wish;
}

/** Takes a message from outside; null when it is none we know. */
export function readClientMessage(text: string): ClientMessage | null {
  if (text.length > LONGEST) return null;
  let o: Record<string, unknown> | null;
  try {
    o = record(JSON.parse(text));
  } catch {
    return null;
  }
  switch (o?.['t']) {
    case 'hello':
      return {
        t: 'hello',
        version: typeof o['version'] === 'number' ? o['version'] : 0,
        name: typeof o['name'] === 'string' ? o['name'] : '',
        back: typeof o['back'] === 'string' ? o['back'] : '',
      };
    case 'create':
    case 'setup':
      return { t: o['t'], open: o['open'] === true, setup: readSetup(o['setup']) };
    case 'join':
      return { t: 'join', code: readCode(o['code']) ?? '' };
    case 'remove':
      return typeof o['id'] === 'number' ? { t: 'remove', id: o['id'] } : null;
    case 'wish':
      return { t: 'wish', wish: readWish(o['wish']) };
    case 'call':
      return CALLS.includes(o['call'] as Call) ? { t: 'call', call: o['call'] as Call } : null;
    case 'ping':
      return typeof o['n'] === 'number' && Number.isFinite(o['n'])
        ? { t: 'ping', n: o['n'] }
        : null;
    case 'quit':
    case 'begin':
    case 'stop':
    case 'ask':
    case 'home':
      return { t: o['t'] };
    default:
      return null;
  }
}
