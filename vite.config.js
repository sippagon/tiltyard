import { defineConfig } from 'vite';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

/* Content-Security-Policy for the built game. Everything, fonts included, is served from our own
   origin, so the policy can stay strict. It is only added to production builds: the dev server
   needs inline styles and a websocket for hot reload. */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const securityHeaders = () => ({
  name: 'tiltyard-csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace(
      '<meta charset="utf-8">',
      `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${CSP}">\n<meta name="referrer" content="no-referrer">`,
    ),
});

/* Writes .br and .gz copies next to every text asset, so a static host can serve them as-is. */
const precompress = () => ({
  name: 'tiltyard-precompress',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundle) {
    for (const file of Object.values(bundle)) {
      if (!/\.(js|css|html|svg|json)$/.test(file.fileName)) continue;
      const src = Buffer.from(file.type === 'chunk' ? file.code : file.source);
      if (src.length < 1024) continue;
      const br = brotliCompressSync(src, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } });
      this.emitFile({ type: 'asset', fileName: file.fileName + '.br', source: br });
      this.emitFile({ type: 'asset', fileName: file.fileName + '.gz', source: gzipSync(src, { level: 9 }) });
    }
  },
});

export default defineConfig({
  // relative asset paths, so the built game also works from a sub-folder (e.g. GitHub Pages)
  base: './',
  plugins: [securityHeaders(), precompress()],
  build: {
    outDir: 'dist',
    target: 'es2022',
    // no source maps in the shipped build (they would double its size); run `vite build --sourcemap` to debug
    sourcemap: false,
    // fonts and other small files stay as separate cacheable files rather than being inlined
    assetsInlineLimit: 0,
    // three.js goes in its own chunk so browsers keep it cached between game updates.
    // It is about 500 kB minified on its own, so the default 500 kB warning is raised.
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: { manualChunks: { three: ['three'] } },
    },
  },
});
