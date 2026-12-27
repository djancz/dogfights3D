import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { transformWithOxc, type Plugin } from 'vite';
import { icon } from './icon.ts';

const ICONS = [180, 192, 512] as const;
const iconName = (size: number): string => `icon-${size}.png`;

const MANIFEST = {
  id: '/',
  name: 'Dogfights 3D',
  short_name: 'Dogfights',
  description: 'Air combat with a real flight model',
  start_url: '/',
  scope: '/',
  display: 'fullscreen',
  orientation: 'landscape',
  background_color: '#0e1318',
  theme_color: '#0e1318',
  categories: ['games'],
  icons: [
    { src: `/${iconName(192)}`, sizes: '192x192', type: 'image/png' },
    { src: `/${iconName(512)}`, sizes: '512x512', type: 'image/png' },
    { src: `/${iconName(512)}`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};

/** The map behind the menu comes with the game, the others when they are needed. */
const LATER = /^assets\/(?!dover-).*\.bin$/;

/**
 * Makes the page an app: icons, manifest and the worker that keeps the files. The worker gets the list
 * of what was built and a version that changes with any of it.
 */
export function app(worker: string): Plugin {
  let folder = '';
  return {
    name: 'df3d-app',
    apply: 'build',
    configResolved(config) {
      folder = join(config.root, config.build.outDir);
    },
    transformIndexHtml: () =>
      [
        { tag: 'link', attrs: { rel: 'manifest', href: '/manifest.webmanifest' } },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: `/${iconName(180)}` } },
        // An iPhone asks for these where it does not read the manifest, as without HTTPS.
        ...[
          ['capable', 'yes'],
          ['title', MANIFEST.short_name],
          ['status-bar-style', 'black-translucent'],
        ].map(([name, content]) => ({
          tag: 'meta',
          attrs: { name: `apple-mobile-web-app-${name}`, content: content! },
        })),
      ].map((tag) => ({ ...tag, injectTo: 'head' as const })),
    generateBundle() {
      for (const size of ICONS)
        this.emitFile({ type: 'asset', fileName: iconName(size), source: icon(size) });
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.webmanifest',
        source: JSON.stringify(MANIFEST),
      });
    },
    async writeBundle(_, bundle) {
      const names = Object.keys(bundle).sort();
      const version = createHash('sha256');
      for (const name of names) version.update(name).update(await readFile(join(folder, name)));
      const { code } = await transformWithOxc(await readFile(worker, 'utf8'), worker);
      version.update(code);
      const address = (name: string): string => (name === 'index.html' ? '/' : `/${name}`);
      const lists = {
        VERSION: version.digest('hex').slice(0, 12),
        GAME: names.filter((n) => !LATER.test(n)).map(address),
        MAPS: names.filter((n) => LATER.test(n)).map(address),
      };
      const head = Object.entries(lists).map(([k, v]) => `const ${k} = ${JSON.stringify(v)};\n`);
      await writeFile(join(folder, 'worker.js'), head.join('') + code);
    },
  };
}
