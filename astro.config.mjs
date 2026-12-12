import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import starlight from '@astrojs/starlight';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import icon from 'astro-icon';
import robotsTxt from 'astro-robots-txt';

export default defineConfig({
  site: 'https://blackberryhazard.com',
  integrations: [
    starlight({
      title: 'Blackberry Empire',
      description: 'Knowledge base komunitas Blackberry Empire',
      customCss: ['./src/styles/starlight.css'],
      defaultLocale: 'id',
      locales: {
        id: { label: 'Bahasa Indonesia', lang: 'id' },
      },
      social: [
        {
          icon: 'github',
          label: 'GitHub',
          href: 'https://github.com/blackberryhazard',
        },
      ],
      sidebar: [
        {
          label: 'Knowledge Base',
          items: [{ autogenerate: { directory: 'wiki' } }],
        },
      ],
    }),
    react(),
    icon(),
    sitemap(),
    robotsTxt(),
  ],
  vite: {
    plugins: [tailwindcss()],
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      // Allow preview tunnels (e.g. *.trycloudflare.com) to reach the dev server
      allowedHosts: ['.trycloudflare.com'],
    },
  },
});
