import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [tailwindcss()],
  // GitHub Pages serves this site from /Populationdle/ (the repository name).
  // For a custom domain, or a host that serves from the root, use '/'.
  base: '/Populationdle/',
});
