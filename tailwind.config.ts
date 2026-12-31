import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        antelo: {
          bg: "#0B0B0E",
          card: "#16161A",
          elevated: "#1D1D23",
          subtle: "#26262E",
          textPrimary: "#F5F5F7",
          textSecondary: "#A1A1AA",
          emerald: "#34D399",
          amber: "#FBBF24",
          coral: "#FB7185",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          '"SF Pro Display"',
          '"SF Pro Text"',
          '"Segoe UI"',
          "Roboto",
          "Helvetica",
          "Arial",
          "sans-serif",
        ],
        mono: [
          '"JetBrains Mono"',
          '"SF Mono"',
          "Consolas",
          "Menlo",
          "Monaco",
          "monospace",
        ],
      },
      borderRadius: {
        bento: "22px",
      },
      boxShadow: {
        bento:
          "0 18px 40px -15px rgba(0, 0, 0, 0.65), inset 0 1px 0 0 rgba(255, 255, 255, 0.06)",
        popover:
          "0 24px 48px -12px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(255, 255, 255, 0.1)",
      },
    },
  },
  plugins: [],
};

export default config;
