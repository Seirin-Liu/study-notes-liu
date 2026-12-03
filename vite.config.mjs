import { copyFile } from 'node:fs/promises';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { createApp } from './server.mjs';

const styles = [
  'review.css', 'vendor/katex/katex.min.css', 'styles.css', 'image-layout.css',
  'category-layout.css', 'brand-animation.css', 'home-mascot.css',
  'readability.css', 'preview-theme.css', 'editor-images.css', 'mobile.css'
];
const browserServices = [
  'vendor/katex/katex.min.js', 'vendor/katex/mhchem.min.js',
  'math-format.js', 'data-schema.js', 'image-references.js', 'print-preview.js', 'editor-images.js'
];
const localRequests = /^\/(?:api\/|assets\/|vendor\/|mascots\/|[^/]+\.(?:css|png)$)/;

function localNotebook() {
  return {
    name: 'local-notebook',
    transformIndexHtml() {
      return [
        ...styles.map(file => ({
          tag: 'link', attrs: { rel: 'stylesheet', href: '/' + file }, injectTo: 'head-prepend'
        })),
        ...browserServices.map(file => ({
          tag: 'script', attrs: { src: '/' + file, defer: true }, injectTo: 'head-prepend'
        }))
      ];
    },
    async writeBundle({ dir }) {
      // Existing local servers still map the examples page to this filename.
      await Promise.all([
        copyFile(dir + '/index.html', dir + '/format-guide.html'),
        copyFile(new URL('./node_modules/vue/LICENSE', import.meta.url), dir + '/vue-LICENSE.txt'),
        copyFile(new URL('./node_modules/vue-router/LICENSE', import.meta.url), dir + '/vue-router-LICENSE.txt')
      ]);
    },
    configureServer(server) {
      const backend = createApp();
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url, 'http://localhost');
        if (url.pathname === '/format-guide.html') request.url = '/index.html' + url.search;
        if (localRequests.test(url.pathname) || browserServices.includes(url.pathname.slice(1))) {
          backend.emit('request', request, response);
        } else {
          next();
        }
      });
    }
  };
}

export default defineConfig({
  plugins: [vue(), localNotebook()],
  publicDir: false,
  server: {
    host: '127.0.0.1',
    fs: { deny: [
      '.env', '.env.*', '*.{crt,pem}', '**/.git/**',
      '**/data/subjects/**', '**/data/*history*/**', '**/data/assets/**',
      '**/data/settings.json', '**/data/questions.json', '**/work/**'
    ] }
  },
  build: {
    // The Node service also serves the checked-in styles, fonts, mascot images and shared engines.
    emptyOutDir: false,
    rollupOptions: { output: { entryFileNames: 'app.js' } }
  }
});
