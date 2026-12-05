import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        void: "#080A18",
        ink: "#0E1230",
        panel: "#131839",
        edge: "#242C57",
        text: "#E8EBFF",
        muted: "#8E96C4",
        violet: { DEFAULT: "#8B7CFF", soft: "#B4A9FF", deep: "#5B4BE0" },
        aqua: "#3DE0C5",
        coral: "#FF6B81",
        amber: "#FFB547",
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(139,124,255,.35), 0 8px 40px -8px rgba(139,124,255,.45)",
      },
      keyframes: {
        sweep: { "0%": { backgroundPosition: "0% 50%" }, "100%": { backgroundPosition: "200% 50%" } },
        rise: { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "none" } },
      },
      animation: {
        sweep: "sweep 6s linear infinite",
        rise: "rise .35s ease-out both",
      },
    },
  },
  plugins: [],
};

export default config;
