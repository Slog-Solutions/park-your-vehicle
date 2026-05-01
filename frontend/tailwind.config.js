export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      animation: {
        pop: 'pop 1s infinite',
        float: 'float 6s ease-in-out infinite',
        'slide-up': 'slideUp 0.3s cubic-bezier(0.32,0.72,0,1)',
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
      },
      colors: {
        primary: {
          50: '#f44336',
          100: '#efbcb8',
          200: '#f0cfcc',
          300: '#fa4f43',
          400: '#f42c1e',
          500: '#f44336',
          600: '#cc0000',
          700: '#a90808',
          800: '#99190f',
          900: '#8c0f0f',
          950: '#422006',
        },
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
