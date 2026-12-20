module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#a855f7',
        secondary: '#14b8a6',
        accent: '#22c55e',
        shell: { DEFAULT: '#a855f7', 300: '#c084fc', 600: '#7e22ce' },
        claude: { DEFAULT: '#df7a52', 300: '#f0a07e', 600: '#b85a35' },
        github: { DEFAULT: '#38a3f5', 300: '#7cc0f8', 600: '#1d74c4' },
        shame: { 1: '#fda4af', 2: '#fb7185', 3: '#f43f5e' },
        meter: { clean: '#34d399', chaotic: '#fcd34d', menace: '#fb923c', disaster: '#ef4444' },
        chart: { 1: '#338ced', 2: '#e76624', 3: '#00a888', 4: '#d28e05', other: '#64748b' },
      },
      boxShadow: {
        'glow-shell': '0 0 32px -4px rgb(168 85 247 / 0.45)',
        'glow-claude': '0 0 32px -4px rgb(223 122 82 / 0.45)',
        'glow-github': '0 0 32px -4px rgb(56 163 245 / 0.45)',
        'glow-shame': '0 0 28px -6px rgb(244 63 94 / 0.6)',
      },
      keyframes: {
        alarm: {
          '0%,100%': { boxShadow: 'inset 0 0 0 0 rgb(239 68 68 / 0)' },
          '50%': { boxShadow: 'inset 0 0 120px 0 rgb(239 68 68 / 0.22)' },
        },
      },
      animation: { alarm: 'alarm 1.2s ease-in-out 2' },
      backgroundImage: {
        'police-tape': 'repeating-linear-gradient(-45deg, #facc15 0 16px, #0b1120 16px 32px)',
      },
    },
  },
  plugins: [],
};
