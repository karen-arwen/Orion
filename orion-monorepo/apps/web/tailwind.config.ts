import type { Config } from "tailwindcss";

/* ═══════════════════════════════════════════════════════════════════
   Tailwind config do O.R.I.O.N.
   Paleta NEXUS · espresso + dourado · Manrope + Cormorant Garamond.
═══════════════════════════════════════════════════════════════════ */

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        orion: {
          bg: "#1B1310",
          surface: "#241A15",
          primary: "#D4AF6A",
          secondary: "#A8636E",
          accent: "#E0A458",
          success: "#96B280",
          danger: "#C8685C",
          pink: "#C77D8A",
          muted: "#8C7B6E",
        },
      },
      fontFamily: {
        hud: ["'Manrope'", "system-ui", "sans-serif"],
        serif: ["'Cormorant Garamond'", "Georgia", "serif"],
        body: ["'Manrope'", "system-ui", "sans-serif"],
        mono: ["'Manrope'", "ui-monospace", "monospace"],
      },
      boxShadow: {
        glow: "0 0 16px rgba(212, 175, 106, 0.35)",
        "glow-purple": "0 0 16px rgba(168, 99, 110, 0.35)",
      },
      keyframes: {
        spin: { to: { transform: "rotate(360deg)" } },
        spinR: { to: { transform: "rotate(-360deg)" } },
        blink: { "0%,100%": { opacity: "1" }, "50%": { opacity: "0" } },
        fadeUp: {
          from: { opacity: "0", transform: "translateY(10px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        floatP: {
          from: { transform: "translateY(0)" },
          to: { transform: "translateY(-30px)" },
        },
        scanV: { "0%": { top: "-1px" }, "100%": { top: "100%" } },
        ripple: {
          "0%": { boxShadow: "0 0 0 0 currentColor" },
          "70%": { boxShadow: "0 0 0 5px transparent" },
          "100%": { boxShadow: "0 0 0 0 transparent" },
        },
      },
      animation: {
        spin: "spin 30s linear infinite",
        spinR: "spinR 20s linear infinite",
        blink: "blink 0.8s infinite",
        fadeUp: "fadeUp 0.25s ease",
        floatP: "floatP 12s ease-in-out infinite alternate",
        scanV: "scanV 8s linear infinite",
        ripple: "ripple 2s ease-out infinite",
      },
    },
  },
  plugins: [],
} satisfies Config;
