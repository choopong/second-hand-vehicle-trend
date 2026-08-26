import type { Config } from 'tailwindcss'

export default {
  content: [
    './app.vue',
    './components/**/*.{vue,js,ts}',
    './pages/**/*.{vue,js,ts}',
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['Manrope', 'Avenir Next', 'sans-serif'],
        sans: ['Manrope', 'Avenir Next', 'sans-serif'],
        mono: ['DM Mono', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
} satisfies Config
