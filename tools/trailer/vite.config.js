import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
export default defineConfig({ root: fileURLToPath(new URL('.', import.meta.url)), publicDir: root + 'client/public', cacheDir: root + 'node_modules/.vite-trailer', server: { fs: { allow: [root] }, hmr: false, watch: null } });
