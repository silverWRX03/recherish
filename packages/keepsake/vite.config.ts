/**
 * Builds the keepsake player as one page, `dist/keepsake.html`, with its code, styles and fonts
 * written inside it: a page opened from a folder (`file://`) can't load scripts or fonts from beside
 * it, but it can run what it holds. The photos stay beside it, by relative path.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** Writes the page's script and styles into the page, and leaves nothing else in the folder. */
function onePage(): Plugin {
  return {
    name: 'keepsake-one-page',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const page = Object.values(bundle).find((f) => f.fileName.endsWith('.html'));
      if (page?.type !== 'asset') throw new Error('the player page is missing');
      let html = String(page.source);
      for (const file of Object.values(bundle)) {
        if (file.type === 'chunk' && file.isEntry) {
          const code = file.code.replaceAll('</script', '<\\/script');
          html = html.replace(
            new RegExp(
              `<script[^>]*src="[^"]*${file.fileName.replaceAll('.', '\\.')}"[^>]*></script>`,
            ),
            () => `<script type="module">${code}</script>`,
          );
        } else if (file.type === 'asset' && file.fileName.endsWith('.css')) {
          const css = String(file.source).replaceAll('</style', '<\\/style');
          html = html.replace(
            new RegExp(`<link[^>]*href="[^"]*${file.fileName.replaceAll('.', '\\.')}"[^>]*>`),
            () => `<style>${css}</style>`,
          );
        }
      }
      if (/<script[^>]*\ssrc=|<link[^>]*stylesheet/.test(html)) {
        throw new Error('the player page still loads a file from beside it');
      }
      page.source = html;
      for (const name of Object.keys(bundle)) if (bundle[name] !== page) delete bundle[name];
    },
  };
}

/**
 * The licenses of the free code and fonts inside the page, which ask to go wherever these go. They lie
 * in the page's own code, where nobody sees them (Decided #18). Ours isn't among them: a keepsake is
 * free of it (LICENSE-KEEPSAKES.md).
 */
function licenses(): Plugin {
  return {
    name: 'keepsake-licenses',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const page = Object.values(bundle).find((f) => f.fileName.endsWith('.html'));
      if (page?.type !== 'asset') throw new Error('the player page is missing');
      const inside = new Set<string>();
      for (const id of this.getModuleIds()) {
        const folder = /^.*[\\/]node_modules[\\/](?:@[^\\/]+[\\/])?[^\\/]+/.exec(id)?.[0];
        if (folder) inside.add(folder.replace(/^\0/, ''));
      }
      const texts = [...inside].map((folder) => {
        const { name, version } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
        const text = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'license']
          .map((file) => join(folder, file))
          .find((file) => existsSync(file));
        if (!text) throw new Error(`${name} has no license to put in the page`);
        return `${name} ${version}\n\n${readFileSync(text, 'utf8').replaceAll('\r', '').trim()}\n`;
      });
      const all = texts.sort().join('\n\n').replaceAll('</script', '<\\/script');
      const script = `<script type="text/plain" id="licenses">\n${all}</script>`;
      page.source = String(page.source).replace('</body>', () => `${script}\n</body>`);
    },
  };
}

export default defineConfig({
  root: here('./player'),
  base: './',
  plugins: [react(), onePage(), licenses()],
  build: {
    outDir: here('./dist'),
    emptyOutDir: true,
    target: 'es2023',
    // Fonts and any other small files go inside the page as data.
    assetsInlineLimit: () => true,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: { input: here('./player/keepsake.html') },
  },
});
