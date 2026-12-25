/**
 * Keeps names out that nobody should have to read, in the languages players of this game are most
 * likely to use. No list is ever complete, so the founder of a room can also send somebody away.
 */

/** Never part of an ordinary name. */
const ANYWHERE = [
  ...['fuck', 'nigger', 'nigga', 'faggot', 'asshole', 'bullshit', 'bitch', 'whore', 'pussy'],
  ...['porn', 'vagina', 'pedophil', 'paedophil', 'pedofil', 'childlover'],
  ...['kurva', 'kurvy', 'kokot', 'curak', 'zmrd', 'mrdka', 'mrdat', 'zjeban', 'vyjeban', 'zajeban'],
  ...['jebat', 'buzerant', 'buzna', 'hovno', 'sracka', 'kurwa', 'pierdol', 'jebac', 'skurw'],
  ...['fotze', 'hurensohn', 'schlampe', 'arschloch', 'wichser', 'schwuchtel', 'kanake', 'ficken'],
  ...['maricon', 'pendejo', 'salope', 'encule', 'connard', 'blyat'],
  ...['хуй', 'пизд', 'ебат', 'бляд', 'пидор'],
  ...['hitler', 'himmler', 'goebbels', 'heydrich', 'eichmann', 'mengele', 'goering'],
  ...['siegheil', 'heilhit', 'holocaust', 'auschwitz', 'gaskammer', 'whitepower'],
];

/** Part of harmless words and names as well, so only a word of its own counts. */
const ALONE = [
  ...[
    'cunt',
    'cunts',
    'shit',
    'wank',
    'wanker',
    'slut',
    'tits',
    'cum',
    'fag',
    'rape',
    'raper',
    'rapist',
  ],
  ...['penis', 'anal', 'anus', 'sex', 'nazi', 'nazis', 'heil', 'kkk', 'negr', 'neger', 'negri'],
  ...['pica', 'pici', 'picus', 'pico', 'kunda', 'kundy', 'mrdal', 'arsch', 'chuj', 'puta', 'cyka'],
  ...['сука'],
];

const DIGITS: Record<string, string> = {
  ...{ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g' },
};

/** Small letters without accents; digits stand for the letters they look like. */
const plain = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\d/g, (d) => DIGITS[d] ?? '');

const runs = (s: string, most: number, to: number): string =>
  s.replace(/(.)\1+/gu, (run, c: string) => (run.length > most ? c.repeat(to) : run));

const STEMS = ANYWHERE.map(plain);
const WORDS = new Set(ALONE.map(plain));

export function rude(name: string): boolean {
  if (/(^|\D)1488(\D|$)/.test(name)) return true;
  const words = plain(name)
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
  // Letters apart from each other are read together.
  const joined = words.join('');
  if ([joined, ...words].some((w) => WORDS.has(w) || WORDS.has(runs(w, 2, 1)))) return true;
  // Letters that are repeated do not hide a word either.
  const seen = [joined, runs(joined, 2, 1), runs(joined, 2, 2)];
  const single = runs(joined, 1, 1);
  return STEMS.some(
    (stem) => seen.some((s) => s.includes(stem)) || (single.includes(stem) && !/(.)\1/u.test(stem)),
  );
}
