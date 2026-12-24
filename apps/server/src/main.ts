import { fileURLToPath } from 'node:url';
import { loadLand } from './land.ts';
import { startServer } from './server.ts';

/**
 *   DF3D_PORT   port for the game and its connections (5188)
 *   DF3D_BIND   address to listen at (all)
 *   DF3D_WEB    folder with the built client (apps/web/dist)
 *   DF3D_ROOMS  most rooms at the same time (6)
 */
const { env } = process;
const { port, close } = await startServer({
  ground: await loadLand(),
  port: Number(env['DF3D_PORT'] ?? 5188),
  bind: env['DF3D_BIND'] ?? '0.0.0.0',
  web: env['DF3D_WEB'] ?? fileURLToPath(new URL('../../web/dist', import.meta.url)),
  mostRooms: Number(env['DF3D_ROOMS'] ?? 6),
});
console.log(`Dogfights 3D is ready on port ${port}`);

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    close();
    process.exit(0);
  });
