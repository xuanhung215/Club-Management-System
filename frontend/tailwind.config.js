/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ptit: {
          blue: "#1e5aa8",
          blueDark: "#15457f",
          yellow: "#f2c94c",
          bg: "#f4f7fb",
        },
      },
    },
  },
  plugins: [],
};
