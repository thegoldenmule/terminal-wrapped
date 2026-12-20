/**
 * Colours come from the active theme's CSS custom properties (src/lib/palette.ts sets them per
 * slide; globals.css sets the ink defaults), so `text-fg` reads correctly on every background.
 */
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        fg: 'var(--fg)',
        muted: 'var(--muted)',
        panel: 'var(--panel)',
        line: 'var(--line)',
        accent: 'var(--accent)',
        shape: 'var(--shape)',
        // used by src/share
        stamp: { DEFAULT: '#f43f5e', 300: '#fda4af', 900: '#4c0519' },
      },
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
