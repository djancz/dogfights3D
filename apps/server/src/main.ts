import { fileURLToPath } from 'node:url';
import { MAP_IDS, MAPS, skyOver, WEATHER_IDS } from '@df3d/world';
import { loadLands } from './land.ts';
import { startServer } from './server.ts';

/**
 *   DF3D_PORT         port for the game and its connections (5188)
 *   DF3D_BIND         address to listen at (all)
 *   DF3D_WEB          folder with the built client (apps/web/dist)
 *   DF3D_ROOMS        most rooms at the same time (6)
 *   DF3D_LIST         0 = no public list of rooms, only links with a code (1)
 *   DF3D_PROXY        1 = the server stands behind a proxy that adds X-Forwarded-For (0)
 *   DF3D_ROOMS_EACH   most rooms opened from one address (2)
 *   DF3D_PLAYERS_EACH most players from one address (12)
 */
const { env } = process;

function number(name: string, usual: number): number {
  const n = Number(env[name] || usual);
  if (Number.isInteger(n) && n >= 0) return n;
  console.error(`${name} has to be a number, not "${env[name]}"`);
  process.exit(1);
}

// Working out clouds takes long enough to be felt in a battle, so it is done before anybody comes.
for (const id of MAP_IDS)
  for (const weather of WEATHER_IDS) skyOver(MAPS[id], { weather, time: 'noon' });

const { port, close } = await startServer({
  lands: await loadLands(),
  port: number('DF3D_PORT', 5188),
  bind: env['DF3D_BIND'] || '0.0.0.0',
  web: env['DF3D_WEB'] || fileURLToPath(new URL('../../web/dist', import.meta.url)),
  proxy: number('DF3D_PROXY', 0) > 0,
  limits: {
    rooms: number('DF3D_ROOMS', 6),
    lists: number('DF3D_LIST', 1) > 0,
    roomsEach: number('DF3D_ROOMS_EACH', 2),
    playersEach: number('DF3D_PLAYERS_EACH', 12),
  },
});
console.log(`Dogfights 3D is ready on port ${port}`);

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    close();
    process.exit(0);
  });
