/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ptit: {
          red: "#A61D21",
          redDark: "#8A1619",
          redLight: "#C1272D",
          pink: "#FAD7D7",
          salmon: "#EA8A8A",
          gray: "#EFEFEF",
          surface: "#F7F7F7",
          bg: "#FFFFFF",
        },
      },
    },
  },
  plugins: [],
};
