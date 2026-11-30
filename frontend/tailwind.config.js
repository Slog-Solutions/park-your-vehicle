export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        headline: ['"Noto Sans"', 'ui-sans-serif', 'sans-serif'],
        body: ['"Noto Sans"', 'ui-sans-serif', 'sans-serif'],
        sans: ['"Noto Sans"', 'ui-sans-serif', 'sans-serif'],
        display: ['"Noto Sans"', 'ui-sans-serif', 'sans-serif'],
        lato: ['"Noto Sans"', 'sans-serif'],
        noto: ['"Noto Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        poiret: ['"Poiret One"', 'sans-serif'],
        quicksand: ['"Quicksand"', 'ui-sans-serif', 'sans-serif'],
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
        // Customer Care & Super Admin primary brand color (#E01E42)
        ccbrand: {
          50: '#fdf2f4',
          100: '#fce7ea',
          200: '#f8d2d8',
          300: '#f2abb6',
          400: '#e9778a',
          500: '#E01E42',
          600: '#ca1437',
          700: '#aa0f2c',
          800: '#8d1028',
          900: '#771226',
        },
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
