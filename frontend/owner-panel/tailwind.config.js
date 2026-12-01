/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        qnox: {
          950: '#030303',
          900: '#070707',
          850: '#0d0d0d',
          800: '#141414',
          700: '#1e1e1e',
          600: '#2b2b2b',
          gold: '#c5a880',
          'gold-light': '#dfc8a7',
          'gold-dark': '#9b7e55',
          accent: '#d4af37',
          slate: '#1a1f26',
        }
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Cormorant', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      letterSpacing: {
        'widest-luxury': '0.35em',
        'super-luxury': '0.45em',
      },
    },
  },
  plugins: [],
};
