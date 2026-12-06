/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          black: '#0D1117',
          stadium: '#161B22',
          green: '#00C853',
          'green-day': '#00A846',
          cyan: '#00D2FC',
          'cyan-day': '#0284C7',
          sky: '#E8F5FE',
          canvas: '#F6FBF8',
          turf: '#EEF7F1',
        },
      },
    },
  },
  plugins: [],
};
