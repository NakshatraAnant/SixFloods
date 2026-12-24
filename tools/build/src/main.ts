import { fileURLToPath } from 'node:url';
import { build } from 'vite';

/** The production build: the web app into apps/web/dist and the server into apps/server/dist. */
const root = fileURLToPath(new URL('../../..', import.meta.url));

await build({ root: `${root}apps/web`, configFile: `${root}apps/web/vite.config.ts`, logLevel: 'warn' });
await build({
  root: `${root}apps/server`,
  configFile: false,
  logLevel: 'warn',
  // The game's own packages are TypeScript, so they go into the bundle. Installed ones stay outside it.
  ssr: { noExternal: [/^@game\//], external: ['ws', 'zod', 'uqr'] },
  build: {
    ssr: 'src/main.ts',
    outDir: 'dist',
    emptyOutDir: true,
    target: 'node20',
    rollupOptions: { output: { entryFileNames: 'main.js' } },
  },
});
console.log('Built. Start it with: npm start');
