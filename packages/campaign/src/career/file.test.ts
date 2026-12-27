import { expect, it } from 'vitest';
import { beginCareer } from './career.ts';
import { LONGEST_FILE, packCareers, unpackCareers } from './file.ts';

const novak = beginCareer('Novák', 7);
const cactus = { ...beginCareer('Smith', 9, 'cactus'), level: 2 as const };

it('takes all careers to another browser and back', () => {
  expect(unpackCareers(packCareers([novak, cactus]))).toEqual([novak, cactus]);
});

it('refuses what is not a file of the game', () => {
  for (const text of [
    ...['', 'nonsense', 'null', '7', '[]', '{}', '{"game":"dogfights3D"}'],
    ...['{"game":"dogfights3D","careers":[]}', '{"game":"dogfights3D","careers":[null,3,{}]}'],
    packCareers([novak]).replace('dogfights3D', 'chess'),
    ' '.repeat(LONGEST_FILE) + packCareers([novak]),
  ])
    expect(unpackCareers(text), text.slice(0, 50)).toBeNull();
});

it('takes what is whole out of a damaged file, one career for each campaign', () => {
  const file = JSON.parse(packCareers([novak, cactus, beginCareer('Second', 3)])) as {
    careers: object[];
  };
  file.careers.unshift({ version: 99 });
  expect(unpackCareers(JSON.stringify(file))).toEqual([novak, cactus]);
});
