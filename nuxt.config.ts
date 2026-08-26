const baseURL = process.env.NUXT_APP_BASE_URL || '/'

export default defineNuxtConfig({
  compatibilityDate: '2024-04-03',
  devtools: { enabled: false },
  experimental: {
    appManifest: false,
  },
  ssr: false,
  modules: ['@nuxtjs/tailwindcss', '@vite-pwa/nuxt'],
  css: ['~/assets/css/main.css'],
  app: {
    baseURL,
    head: {
      title: '2nd-hand Vehicle Trend',
      meta: [
        {
          name: 'description',
          content:
            'A year-by-year view of used vehicle appraisal price ranges.',
        },
        { name: 'theme-color', content: '#173b32' },
      ],
      link: [
        { rel: 'icon', href: `${baseURL}icon.svg`, type: 'image/svg+xml' },
      ],
    },
  },
  pwa: {
    registerType: 'autoUpdate',
    manifest: {
      name: '2nd-hand Vehicle Trend',
      short_name: 'Vehicle Trend',
      description: 'Explore used vehicle appraisal price ranges over time.',
      theme_color: '#173b32',
      background_color: '#f4f3ed',
      display: 'standalone',
      start_url: baseURL,
      scope: baseURL,
      lang: 'en',
      icons: [
        {
          src: `${baseURL}icon.svg`,
          sizes: 'any',
          type: 'image/svg+xml',
          purpose: 'any maskable',
        },
      ],
    },
    workbox: {
      navigateFallback: `${baseURL}index.html`,
      globPatterns: ['**/*.{js,css,html,ico,png,svg,json,woff2}'],
      maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
    },
  },
})
