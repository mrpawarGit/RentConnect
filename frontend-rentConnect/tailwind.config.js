import colors from 'tailwindcss/colors';

/** Light theme. Change `brand` to re-colour the whole product. */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: { brand: colors.indigo, accent: colors.emerald, ink: colors.slate },
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 1px 2px rgb(15 23 42 / 0.04), 0 1px 3px rgb(15 23 42 / 0.06)',
        lift: '0 10px 30px -10px rgb(79 70 229 / 0.25), 0 4px 12px -4px rgb(15 23 42 / 0.08)',
      },
      keyframes: {
        floaty: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-8px)' } },
        fadeUp: { from: { opacity: 0, transform: 'translateY(12px)' }, to: { opacity: 1, transform: 'none' } },
      },
      animation: { floaty: 'floaty 6s ease-in-out infinite', fadeUp: 'fadeUp .5s ease-out both' },
    },
  },
  plugins: [],
};
