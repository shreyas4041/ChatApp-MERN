/** @type {import('tailwindcss').Config} */
// Every colour is a CSS variable (see src/index.css) so the light theme, the
// dark theme and the accent colour can all be swapped without touching
// components. `<alpha-value>` keeps utilities like bg-accent/10 working.
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  content: ["./src/**/*.{js,jsx}", "./public/index.html"],
  darkMode: "class",
  theme: {
    // Same breakpoints the JS layout code uses (see hooks/useMediaQuery).
    screens: {
      sm: "600px", // large phones
      md: "900px", // tablets: switch from bottom tabs to a side rail
      lg: "1200px", // desktop: info panel docks beside the chat
      xl: "1536px",
    },
    extend: {
      colors: {
        page: token("page"),
        frame: token("frame"),
        orange: token("orange"),
        canvas: token("canvas"),
        surface: token("surface"),
        elevated: token("elevated"),
        line: token("line"),
        ink: token("ink"),
        muted: token("muted"),
        faint: token("faint"),
        accent: token("accent"),
        "on-accent": token("on-accent"),
        danger: token("danger"),
        success: token("success"),
        warn: token("warn"),
      },
      fontFamily: {
        sans: [
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
      borderRadius: { "4xl": "2rem" },
      boxShadow: {
        soft: "0 1px 2px rgb(0 0 0 / 0.04), 0 8px 24px -8px rgb(0 0 0 / 0.12)",
        float: "0 12px 40px -8px rgb(0 0 0 / 0.28)",
      },
      keyframes: {
        "fade-up": {
          from: { opacity: 0, transform: "translateY(8px)" },
          to: { opacity: 1, transform: "translateY(0)" },
        },
        "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } },
        "slide-in-right": {
          from: { opacity: 0, transform: "translateX(24px)" },
          to: { opacity: 1, transform: "translateX(0)" },
        },
        "sheet-up": {
          from: { transform: "translateY(100%)" },
          to: { transform: "translateY(0)" },
        },
        pop: {
          from: { opacity: 0, transform: "scale(0.96)" },
          to: { opacity: 1, transform: "scale(1)" },
        },
        ring: {
          "0%": { transform: "scale(0.9)", opacity: 0.7 },
          "100%": { transform: "scale(1.9)", opacity: 0 },
        },
      },
      animation: {
        "fade-up": "fade-up 0.35s ease-out both",
        "fade-in": "fade-in 0.2s ease-out both",
        "slide-in-right": "slide-in-right 0.25s ease-out both",
        "sheet-up": "sheet-up 0.28s cubic-bezier(0.2, 0.8, 0.2, 1) both",
        pop: "pop 0.16s ease-out both",
        ring: "ring 1.6s ease-out infinite",
      },
    },
  },
  plugins: [],
};
