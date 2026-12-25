import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import react from '@vitejs/plugin-react';
import { build, defineConfig, type Plugin } from 'vite';
import { FILE as LICENSES, partsNamed } from '../../scripts/licenses.ts';

/**
 * The page a keepsake folder opens (`packages/keepsake/player`), built along with the app. It lies beside
 * the app's own page and is read only when a folder is saved: it holds fonts, and is large. Its name
 * doesn't end in `.html`, or Tauri would write its own rules into it.
 */
function keepsakePage(): Plugin {
  const asked = 'virtual:keepsake-page';
  const configFile = fileURLToPath(
    new URL('../../packages/keepsake/vite.config.ts', import.meta.url),
  );
  const page = async () => {
    const built = await build({ configFile, logLevel: 'warn', build: { write: false } });
    const files = [built].flat().flatMap((b) => ('output' in b ? b.output : []));
    const html = files.find((f) => f.fileName.endsWith('.html'));
    if (html?.type !== 'asset') throw new Error('the keepsake page was not built');
    return html.source;
  };
  /**
   * The same page while developing, built by a process of its own: in this one everything is made for
   * developing, React too, and a saved page must hold what families get.
   */
  const pageApart = async () => {
    const outDir = await mkdtemp(join(tmpdir(), 'keepsake-page-'));
    try {
      const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url));
      const asked = ['build', '--config', configFile, '--outDir', outDir, '--logLevel', 'warn'];
      await promisify(execFile)(process.execPath, [vite, ...asked], {
        env: { ...process.env, NODE_ENV: 'production' },
        windowsHide: true,
      });
      return await readFile(join(outDir, 'keepsake.html'));
    } finally {
      await rm(outDir, { recursive: true, force: true });
    }
  };
  let serving = false;
  return {
    name: 'keepsake-page',
    configResolved(config) {
      serving = config.command === 'serve';
    },
    configureServer(server) {
      server.middlewares.use('/@keepsake-page', (_, answer, next) => {
        pageApart().then((html) => answer.end(html), next);
      });
    },
    resolveId: (id) => (id === asked ? `\0${asked}` : undefined),
    async load(id) {
      if (id !== `\0${asked}`) return undefined;
      if (serving) return "export default '/@keepsake-page';";
      const file = this.emitFile({ type: 'asset', name: 'keepsake.txt', source: await page() });
      return `export default import.meta.ROLLUP_FILE_URL_${file};`;
    },
  };
}

/** What both of our own pages and the letters below are built for. */
const TARGET = 'es2023';

/**
 * What draws the TV video, in a few letters: `drawn-by.txt`. For them its page is built once more by itself, so that
 * nothing counts but what is in the picture. A video that was begun is gone on with by a newer Recherish only if they
 * are the same (`src-tauri/src/pieces.rs`).
 */
function drawnBy(): Plugin {
  return {
    name: 'drawn-by',
    apply: 'build',
    async generateBundle() {
      const built = await build({
        configFile: false,
        root: fileURLToPath(new URL('.', import.meta.url)),
        publicDir: false,
        logLevel: 'warn',
        plugins: [react()],
        build: { write: false, target: TARGET, rollupOptions: { input: 'film.html' } },
      });
      const files = [built].flat().flatMap((b) => ('output' in b ? b.output : []));
      if (!files.some((f) => f.fileName === 'film.html'))
        throw new Error('nothing draws the video');
      const letters = createHash('sha256');
      for (const file of files.sort((a, b) => (a.fileName < b.fileName ? -1 : 1))) {
        letters.update(`${file.fileName}\n`);
        letters.update(file.type === 'chunk' ? file.code : file.source);
      }
      this.emitFile({ type: 'asset', fileName: 'drawn-by.txt', source: letters.digest('hex') });
    },
  };
}

/** While developing, the songs come from the repo's own folder. The app has them beside it. */
function songs(): Plugin {
  const folder = fileURLToPath(new URL('../../songs/', import.meta.url)).replaceAll('\\', '/');
  return {
    name: 'songs',
    configureServer(server) {
      server.middlewares.use((ask, _, next) => {
        const song = /^\/songs\/([a-z0-9-]+\/[a-z0-9-]+\.m4a)$/.exec(ask.url ?? '')?.[1];
        if (song) ask.url = `/@fs/${folder}${song}`;
        next();
      });
    },
  };
}

/** Whatever gets into the page has its license in the text that goes along with it, or nothing is built. */
function everyLicense(): Plugin {
  return {
    name: 'every-license',
    apply: 'build',
    generateBundle() {
      const told = partsNamed(readFileSync(LICENSES, 'utf8').replaceAll('\r', ''));
      for (const id of this.getModuleIds()) {
        const folder = /^.*[\\/]node_modules[\\/](?:@[^\\/]+[\\/])?[^\\/]+/.exec(id)?.[0];
        if (!folder) continue;
        const { name, version } = JSON.parse(
          readFileSync(join(folder.replace(/^\0/, ''), 'package.json'), 'utf8'),
        );
        if (!told.has(`${name} ${version}`))
          throw new Error(`${name} ${version} has no license in the app: npm run gen:licenses`);
      }
    },
  };
}

/** The one place the version is written in: the workspace's `Cargo.toml`. */
const version = /^version = "(.+)"$/m.exec(
  readFileSync(new URL('../../Cargo.toml', import.meta.url), 'utf8'),
)?.[1];
if (!version) throw new Error('Cargo.toml says no version');

export default defineConfig({
  plugins: [react(), keepsakePage(), drawnBy(), songs(), everyLicense()],
  worker: { plugins: () => [everyLicense()] },
  define: { 'import.meta.env.VERSION': JSON.stringify(version) },
  server: { port: Number(process.env.RECHERISH_PORT ?? 5173), strictPort: true },
  // The maps are for a browser's own tools; inside the app they would only take room.
  build: {
    target: TARGET,
    sourcemap: !process.env.TAURI_ENV_PLATFORM,
    // The app's own page, and the one that draws the TV video where nobody sees it.
    rollupOptions: { input: ['index.html', 'film.html'] },
  },
});
