import type { Config } from "tailwindcss";
const v = (n: string) => `var(--${n})`;
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: { extend: {
    colors: { bg: v("bg"), panel: v("panel"), ink: v("ink"), muted: v("muted"), line: v("line"), accent: v("accent"),
      "accent-ink": v("accent-ink"), soft: v("soft"), mark: v("mark"), "mark-ink": v("mark-ink"), warn: v("warn"),
      side: v("side"), g1: v("g1"), g2: v("g2"), "on-g": v("on-g") },
    fontFamily: { sans: ["var(--f-sans)", "system-ui", "sans-serif"], serif: ["var(--f-serif)", "Georgia", "serif"], display: ["var(--f-display)", "Georgia", "serif"] },
  } },
  plugins: [],
} satisfies Config;
