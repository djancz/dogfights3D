import { msg } from '../i18n.ts';
import type { Icon } from './icons.ts';

/** What the buttons for fingers do, in the order in which the help tells it. */
export const BUTTON_NAMES: Readonly<Record<Exclude<Icon, 'torpedo' | 'missile'> | 'fast', string>> =
  {
    fire: msg('Fire'),
    bomb: msg('Drop a bomb, or launch a missile'),
    zoom: msg('Look closer'),
    track: msg('Look at the target (hold)'),
    decoy: msg('Flares and chaff (hold)'),
    cycle: msg('Next kind of missile'),
    view: msg('Cockpit or outside view'),
    gear: msg('Undercarriage'),
    hook: msg('Tail hook'),
    flaps: msg('Flaps'),
    brakes: msg('Air brakes'),
    jump: msg('Jump with the parachute (hold)'),
    fast: msg('Let time run faster, away from the enemy'),
    copilot: msg('Land, or take off, by itself'),
    finish: msg('End a mission that is won; online, fly home from outside the battle'),
    scores: msg('Table and radio calls of an online battle'),
    pause: msg('Pause'),
  };
