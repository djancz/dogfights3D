import { expect, it } from 'vitest';
import { rude } from './names.ts';

it('leaves ordinary names alone', () => {
  for (const name of [
    ...['Ada', 'Jiří Š.', 'Dick', 'Cockpit', 'Hitchcock', 'Scunthorpe', 'Penistone', 'Essex'],
    ...['Middlesex', 'Nigeria', 'Niger', 'Montenegro', 'Negroni', 'Picasso', 'Spica', 'Nazim'],
    ...['Yoshitaka', 'Kundera', 'Marschall', 'Grape', 'Analytik', 'Computa', 'Jan88', 'Pilot 1940'],
    ...['Анна', 'Ελένη', '88mm', 'Heilbronn', 'Ficker', 'Therapist'],
  ])
    expect(rude(name), name).toBe(false);
});

it('finds words behind digits, accents, gaps and repeated letters', () => {
  for (const name of [
    ...['fuck', 'F.u.c.k', 'Fuuuck you', 'fuuck', 'niggger', 'n1gg3r', 'xX Kurva Xx', 'Kůrva'],
    ...['K0k0t', 'Ada 1488', 'Hitler', 'H1tler 88', 'ADOLFHITLER', 'c u n t', 'Píča', 'пиздец'],
  ])
    expect(rude(name), name).toBe(true);
});
