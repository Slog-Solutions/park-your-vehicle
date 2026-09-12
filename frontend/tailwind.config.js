export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        // New primary type system
        headline: ['"Poiret One"', 'sans-serif'],          // hero titles, h1/h2
        body: ['"Quicksand"', 'ui-sans-serif', 'sans-serif'], // all general text
        // Legacy aliases kept for backward compat
        sans: ['"Quicksand"', 'ui-sans-serif', 'sans-serif'],
        display: ['"Poiret One"', 'sans-serif'],
        lato: ['"Quicksand"', 'sans-serif'],
      },
      animation: {
        pop: 'pop 1s infinite',
        float: 'float 6s ease-in-out infinite',
        'slide-up': 'slideUp 0.3s cubic-bezier(0.32,0.72,0,1)',
        'fade-in': 'fadeIn 0.2s ease-out',
        'zoom-in': 'zoomIn 0.2s ease-out',
      },
      keyframes: {
        pop: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-5px)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-12px)' },
        },
        slideUp: {
          '0%': { transform: 'translateY(100%)' },
          '100%': { transform: 'translateY(0)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        zoomIn: {
          '0%': { opacity: '0', transform: 'scale(0.95)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      },
      colors: {
        // Single disciplined brand red — replaces the ff3b30 / d9342b / DC2626 / rose-600 mix
        // scattered across the app. Use `brand-*` everywhere instead of rose/pink/red-*.
        brand: {
          50: '#fdf2f2',
          100: '#fbe1e1',
          200: '#f7c7c8',
          300: '#f0a0a2',
          400: '#e86d70',
          500: '#e23744',
          600: '#c92e3a',
          700: '#a8232d',
          800: '#841c24',
          900: '#5c141a',
        },
        // Kept as an alias so any code still referencing `primary-*` doesn't break.
        primary: {
          50: '#fdf2f2',
          100: '#fbe1e1',
          200: '#f7c7c8',
          300: '#f0a0a2',
          400: '#e86d70',
          500: '#e23744',
          600: '#c92e3a',
          700: '#a8232d',
          800: '#841c24',
          900: '#5c141a',
        },
        ink: {
          DEFAULT: '#121316',
          800: '#1c1d21',
          600: '#3a3b40',
          400: '#6b6c72',
        },
        paper: {
          DEFAULT: '#FAF9F6',
          panel: '#FFFFFF',
        },
        line: {
          DEFAULT: '#E7E5E0',
          dark: '#2A2B2E',
        },
        // Reserved strictly for availability status — never decorative.
        signal: {
          available: '#16A34A',
          limited: '#D97706',
          full: '#e23744',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgba(18,19,22,0.04), 0 1px 1px rgba(18,19,22,0.03)',
        'card-hover': '0 12px 24px -8px rgba(18,19,22,0.14)',
        panel: '0 24px 48px -16px rgba(18,19,22,0.18)',
      },
    },
  },
  plugins: [
    require('@tailwindcss/forms'),
    function ({ addUtilities }: any) {
      addUtilities({
        '.no-scrollbar::-webkit-scrollbar': { display: 'none' },
        '.no-scrollbar': { '-ms-overflow-style': 'none', 'scrollbar-width': 'none' },
      });
    },
  ],
};
