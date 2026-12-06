/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // ToC category palette — DESIGN_DOC.md §2.1
        toc: {
          problem: '#E53935',
          objective: '#FFD54F',
          'outcome-long': '#1E88E5',
          'outcome-medium': '#42A5F5',
          'outcome-short': '#90CAF9',
          intervention: '#8BC34A',
          barrier: '#FF7043',
          assumption: '#CE93D8',
          context: '#B2EBF2',
          precondition: '#FFB300',
          stakeholder: '#26A69A',
          indicator: '#78909C',
        },
        header: '#263238',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        postit: '2px 3px 6px rgba(0,0,0,0.15)',
        'postit-hover': '3px 5px 10px rgba(0,0,0,0.22)',
      },
    },
  },
  plugins: [],
};
