/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: 'var(--paper)',
        ink: 'var(--ink)',
        muted: '#5C564E',
        orange: 'var(--orange)',
        line: '#E4DCD0',
        card: '#FFFCF8',
      },
      fontFamily: {
        sans: ['var(--font-outfit)', 'Segoe UI', 'sans-serif'],
        arabic: ['var(--font-arabic)', 'var(--font-outfit)', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 0 rgba(20,20,20,0.04)',
      },
    },
  },
  plugins: [],
};
