import type { Call } from '@df3d/net';
import { msg } from '../i18n.ts';

/** What can be said on the radio of an online battle; translated where it is heard. */
export const CALL_TEXTS: Record<Call, string> = {
  attack: msg('Attacking!'),
  help: msg('I need help!'),
  cover: msg('I cover you'),
  regroup: msg('Form up on me'),
  yes: msg('Understood'),
  no: msg('Unable'),
  praise: msg('Good shooting'),
  home: msg('Heading home'),
};
