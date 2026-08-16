/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          dark: '#0B0F19',
          panel: '#151D30',
          accent: '#06B6D4', // Cyan
          success: '#10B981', // Emerald
          warning: '#F59E0B', // Amber
          danger: '#EF4444', // Red
          primary: '#3B82F6', // Blue
        }
      },
      boxShadow: {
        'glass': '0 8px 32px 0 rgba(0, 0, 0, 0.37)',
        'glass-hover': '0 8px 32px 0 rgba(6, 182, 212, 0.15)'
      },
      borderColor: {
        'glass': 'rgba(255, 255, 255, 0.08)'
      }
    },
  },
  plugins: [],
}
