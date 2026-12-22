import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Converts Vite's module/crossorigin HTML tags into classic non-module tags
 * placed before </body> (after <div id="root"></div>), so the TapTap H5 zip
 * works seamlessly under file://, custom WebView schemes, and non-CORS CDNs.
 */
function classicScriptHtmlPlugin(): Plugin {
  return {
    name: 'taptap-classic-script-html',
    enforce: 'post',
    transformIndexHtml(html) {
      let nextHtml = html
        .replace(/\s*<link\b[^>]*\brel=(["'])modulepreload\1[^>]*\/?>/gi, '')
        .replace(
          /(<(?:link|script)\b[^>]*?)\s+crossorigin(?:=(["'])[^"']*\2)?/gi,
          '$1',
        );

      const scriptSrcs: string[] = [];
      nextHtml = nextHtml.replace(
        /[ \t]*<script\b[^>]*\bsrc=(["'])([^"']+)\1[^>]*>\s*<\/script>[ \t]*\r?\n?/gi,
        (_full, _quote, src: string) => {
          scriptSrcs.push(src);
          return '';
        },
      );

      if (scriptSrcs.length > 0) {
        const scriptTags = scriptSrcs
          .map((src) => `    <script src="${src}"></script>`)
          .join('\n');
        nextHtml = nextHtml.replace(/<\/body>/i, `${scriptTags}\n  </body>`);
      }

      return nextHtml;
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), classicScriptHtmlPlugin()],
  build: {
    outDir: 'dist-taptap',
    emptyOutDir: true,
    assetsDir: 'assets',
    sourcemap: false,
    target: 'es2018',
    cssTarget: 'chrome80',
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: {
      input: new URL('./index.html', import.meta.url).pathname,
      output: {
        format: 'iife',
        name: 'RevparTycoonApp',
        inlineDynamicImports: true,
        entryFileNames: 'assets/app-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
