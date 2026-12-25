import type { Side } from '@df3d/aircraft';
import { msg } from '@df3d/shared';
import type { Mission } from '../mission/types.ts';
import { CAREER_MISSIONS } from '../missions/index.ts';
import { BLUE_THREE, BLUE_TWO, WING_CALLS } from '../missions/places.ts';
import { SPRING_18_GERMAN } from '../missions/spring18-german.ts';
import { SPRING_18_RAF } from '../missions/spring18-raf.ts';
import { CHANNEL_AWARDS, GERMAN_AWARDS_18, RAF_AWARDS_18, type Award } from './awards.ts';
import { NAMES, NAMES_18, NAMES_18_GERMAN } from './names.ts';
import { GERMAN_RANKS_18, RAF_RANKS_18, RANKS, type Rank } from './ranks.ts';

export type CampaignId = 'channel' | 'somme-raf' | 'somme-german';

/** A career that can be lived through: whose it is, where it leads, and what can be earned. */
export interface Campaign {
  id: CampaignId;
  title: string;
  side: Side;
  missions: readonly Mission[];
  /** What the player reads before he joins. */
  opening: string;
  /** What has happened in the meantime, before the mission of this name. */
  meanwhile: Readonly<Record<string, string>>;
  ending: string;
  ranks: readonly Rank[];
  awards: readonly Award[];
  /** Names of those who may join the squadron. */
  names: readonly string[];
  /** What those who fly along are called, in order. */
  calls: readonly string[];
}

/** Without a radio nobody needed a call sign. */
const NUMBERS = [msg('Number two'), msg('Number three'), msg('Number four')] as const;

export const CAMPAIGNS: Readonly<Record<CampaignId, Campaign>> = {
  channel: {
    id: 'channel',
    title: msg('Over the Strait, 1940 and 1944'),
    side: 'allies',
    missions: CAREER_MISSIONS,
    opening: msg(
      'July 1940. You come to a fighter squadron at Hawkinge as a Pilot Officer. Ten missions lie ahead of you, six this summer and four in the summer of 1944.',
    ),
    meanwhile: {
      'flying-bombs': msg(
        'Four years later. The squadron has given up its Spitfires for Mustangs and is back at Hawkinge. This time the front lies on the other side of the Strait.',
      ),
    },
    ending: msg(
      'The war moves on to the east and the squadron follows it. After ten missions you stay behind to teach others what kept you alive.',
    ),
    ranks: RANKS,
    awards: CHANNEL_AWARDS,
    names: NAMES,
    calls: [BLUE_TWO, BLUE_THREE, WING_CALLS[2]!],
  },
  'somme-raf': {
    id: 'somme-raf',
    title: msg('The Somme 1918, Royal Air Force'),
    side: 'allies',
    missions: SPRING_18_RAF,
    opening: msg(
      'April 1918. You come to Bertangles as a Second Lieutenant with thirty hours in the air. The Royal Air Force is a week old, the front is half a day’s walk from Amiens, and six missions lie ahead of you.',
    ),
    meanwhile: {
      sausages: msg(
        'The squadron across the field is short of pilots and lends you its S.E.5as. They are faster than the Camel and forgive more, but they will not turn on the spot for you.',
      ),
      morlancourt: msg(
        'Back to your own Camels. Word has come that the triplanes have moved up to Cappy.',
      ),
    },
    ending: msg(
      'The front holds, and Amiens is out of danger. You are sent home to rest and to teach. In August the armies attack from here, and this time the line does not stop.',
    ),
    ranks: RAF_RANKS_18,
    awards: RAF_AWARDS_18,
    names: NAMES_18,
    calls: NUMBERS,
  },
  'somme-german': {
    id: 'somme-german',
    title: msg('The Somme 1918, German Air Service'),
    side: 'axis',
    missions: SPRING_18_GERMAN,
    opening: msg(
      'April 1918. You come to a fighter squadron on the Somme as a Leutnant. The great offensive has carried the front to the gates of Amiens, the aircraft live in tents, and six missions lie ahead of you.',
    ),
    meanwhile: {
      photographs: msg(
        'The squadron has been given triplanes from the wing at Cappy. After the Albatros they climb like a lift, and stop like one.',
      ),
      caquot: msg(
        'The triplanes are in the workshop: there is no oil fit for their engines. Until some comes, the old Albatros has to do.',
      ),
      circus: msg('The oil has come, a single barrel of it. The triplanes fly again.'),
    },
    ending: msg(
      'There is hardly any petrol left, and for every aircraft you shoot down two new ones come. In summer the first Fokker D.VIIs arrive. You are one of the few who are still there to fly them.',
    ),
    ranks: GERMAN_RANKS_18,
    awards: GERMAN_AWARDS_18,
    names: NAMES_18_GERMAN,
    calls: NUMBERS,
  },
};
export const CAMPAIGN_IDS = Object.keys(CAMPAIGNS) as CampaignId[];
