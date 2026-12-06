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
          'green-day': '#007F35',
          cyan: '#00D2FC',
          'cyan-day': '#0369A1',
          sky: '#D4E7F5',
          canvas: '#E7EFF0',
          turf: '#DCEBE3',
        },
      },
    },
  },
  plugins: [],
};
