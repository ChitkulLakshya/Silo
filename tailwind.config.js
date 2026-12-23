const plugin = require('tailwindcss/plugin');
const { light, dark } = require('./src/theme/palette');

const toVariables = (palette) =>
  Object.fromEntries(Object.entries(palette).map(([name, value]) => [`--color-${name}`, value]));

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: Object.fromEntries(Object.keys(light).map((name) => [name, `var(--color-${name})`])),
    },
  },
  plugins: [
    plugin(({ addBase }) =>
      addBase({
        ':root': toVariables(light),
        '@media (prefers-color-scheme: dark)': { ':root': toVariables(dark) },
      }),
    ),
  ],
};
