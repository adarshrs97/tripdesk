/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Accessibility: shades used for small text were 2.5–3.8:1 on white. These pass WCAG AA (4.5:1).
        gray: { 400: "#6B7280", 500: "#4B5563", 600: "#374151" },
        emerald: { 500: "#047857", 600: "#047857" },
        green: { 500: "#15803D", 600: "#15803D" },
        orange: { 500: "#C2410C", 600: "#C2410C" },
        blue: { 500: "#1D4ED8", 600: "#1D4ED8" },
        indigo: { 500: "#4338CA", 600: "#4338CA" },
        sky: { 500: "#0369A1", 600: "#0369A1" },
        teal: { 500: "#0F766E", 600: "#0F766E" },
        paper: "var(--paper, #EFF2F1)",
        card: "var(--card, #FFFFFF)",
        ink: {
          DEFAULT: "var(--ink, #14181B)",
          soft: "var(--ink-soft, #3B4643)",
          faint: "var(--ink-faint, #4E5A56)",
        },
        line: {
          DEFAULT: "var(--line, #DEE4E2)",
          soft: "var(--line-soft, #EAEEEC)",
        },
        brand: {
          DEFAULT: "var(--brand, #0B6E63)",
          dark: "var(--brand-dark, #084F47)",
          tint: "var(--brand-tint, #E2EFEC)",
        },
        amber: {
          DEFAULT: "var(--amber, #B9762A)",
          tint: "var(--amber-tint, #F7EADA)",
          ink: "var(--amber-ink, #7A4E17)",
          500: "#B45309",
          600: "#B45309",
        },
        red: {
          DEFAULT: "var(--red, #B3261E)",
          tint: "var(--red-tint, #F7E1DF)",
          500: "#B91C1C",
          600: "#B91C1C",
        },
        sidebar: {
          bg: "var(--sidebar-bg, #0F1E1B)",
          ink: "var(--sidebar-ink, #B7C6C1)",
          active: "var(--sidebar-active, #17332C)",
          white: "var(--sidebar-white, #F3F6F5)",
        },
      },
      fontFamily: {
        heading: ["'Space Grotesk'", "sans-serif"],
        sans: ["'Inter'", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
        mono: ["'JetBrains Mono'", "monospace"],
      },
    },
  },
  plugins: [],
}
