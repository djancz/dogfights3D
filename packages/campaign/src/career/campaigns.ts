import type { Side } from '@df3d/aircraft';
import { msg } from '@df3d/shared';
import type { Mission } from '../mission/types.ts';
import { CACTUS_MISSIONS, CAREER_MISSIONS } from '../missions/index.ts';
import { BLUE_THREE, BLUE_TWO, WING_CALLS } from '../missions/places.ts';
import { RABAUL_MISSIONS } from '../missions/rabaul.ts';
import { SPRING_18_GERMAN } from '../missions/spring18-german.ts';
import { SPRING_18_RAF } from '../missions/spring18-raf.ts';
import {
  CHANNEL_AWARDS,
  GERMAN_AWARDS_18,
  JAPANESE_AWARDS,
  MARINE_AWARDS,
  RAF_AWARDS_18,
  type Award,
} from './awards.ts';
import { NAMES, NAMES_18, NAMES_18_GERMAN, NAMES_JAPANESE, NAMES_MARINES } from './names.ts';
import {
  GERMAN_RANKS_18,
  JAPANESE_RANKS,
  MARINE_RANKS,
  RAF_RANKS_18,
  RANKS,
  type Rank,
} from './ranks.ts';

export type CampaignId = 'channel' | 'somme-raf' | 'somme-german' | 'cactus' | 'rabaul';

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
  cactus: {
    id: 'cactus',
    title: msg('Guadalcanal 1942, United States Marines'),
    side: 'allies',
    missions: CACTUS_MISSIONS,
    opening: msg(
      'August 1942. You land on Guadalcanal with a fighter squadron of the marines, as a Second Lieutenant. There is one strip, hardly any petrol, and a Japanese army in the jungle around it. Eight missions lie ahead of you.',
    ),
    meanwhile: {
      'whose-field': msg(
        'The engineers have rolled a second strip for the fighters, of nothing but grass. In the hills to the south of it the marines have dug in.',
      ),
      'what-still-flies': msg(
        'A month later. Hardly anybody has been relieved, and half of the squadron has malaria. The night before last the shells of two battleships fell on the airfield for more than an hour.',
      ),
      'dugout-sunday': msg(
        'New Wildcats have come from the south, and you have one of your own again. The infantry has held the perimeter for two nights in pouring rain.',
      ),
      hiei: msg(
        'November. Both sides are sending everything they have. Last night the ships fought in the Sound, and at dawn it was full of wrecks and oil.',
      ),
    },
    ending: msg(
      'Hardly anything of the convoy got through, and the airfield is still ours. New squadrons take over, and you leave the island as you came, with one bag and a fever. In February 1943 the last Japanese are gone from Guadalcanal.',
    ),
    ranks: MARINE_RANKS,
    awards: MARINE_AWARDS,
    names: NAMES_MARINES,
    calls: [BLUE_TWO, BLUE_THREE, WING_CALLS[2]!],
  },
  rabaul: {
    id: 'rabaul',
    title: msg('Guadalcanal 1942, Imperial Japanese Navy'),
    side: 'axis',
    missions: RABAUL_MISSIONS,
    opening: msg(
      'August 1942. You fly the Zero from Rabaul, in a squadron where most have been at war for years and nobody expects a long campaign. The island in question lies a thousand kilometres to the south-east. Five missions lie ahead of you.',
    ),
    meanwhile: {
      'from-the-deck': msg(
        'The carriers are coming south and are short of fighter pilots. You and your men are sent aboard the Shokaku, until the fleet has done what it came for.',
      ),
      'beside-the-bombers': msg(
        'The fleet has gone back to the north, and you are ashore in Rabaul again. Seven hours and more in the seat every other day, and more empty places in the tents each week.',
      ),
      'whose-flag': msg(
        'October. The army has landed more men and is about to attack the airfield from the jungle. You now fly from a new strip on Bougainville, which halves the way.',
      ),
      'six-zeros': msg(
        'November. The airfield is still American. The navy sends a last large convoy, and all who can fly are to cover it.',
      ),
    },
    ending: msg(
      'Four of the eleven ships reach the island, and burn on its beach. Few of those who came to Rabaul with you in summer are left. In February 1943 destroyers take the last soldiers off Guadalcanal by night; you are sent home to teach those who come after you.',
    ),
    ranks: JAPANESE_RANKS,
    awards: JAPANESE_AWARDS,
    names: NAMES_JAPANESE,
    calls: NUMBERS,
  },
};
export const CAMPAIGN_IDS = Object.keys(CAMPAIGNS) as CampaignId[];
