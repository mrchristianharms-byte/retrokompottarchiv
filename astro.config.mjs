import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  outDir: './docs',
  // GitHub Pages serves project sites under the repository name.
  base: '/retrokompottarchiv',
});
