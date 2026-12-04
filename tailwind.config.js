/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: { extend: {
    colors: { ink:'#0E0E0E', char:'#1A1A1A', yel:'#FFD21F', red:'#E3261B', cob:'#1F3FD1', grn:'#12A150', crm:'#FFF6DF', mut:'#6B655A', mut2:'#A7A091', ln:'#2E2E2E' },
    fontFamily: { sign:['Bungee','Impact','sans-serif'], sans:['Archivo','system-ui','sans-serif'], mono:['"DM Mono"','ui-monospace','monospace'] },
  } },
  plugins: [],
};
