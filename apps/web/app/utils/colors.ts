/** Colours to start with, before someone has palettes of their own. */
export const SUGGESTED_COLORS: readonly string[] = [
  "#f7f7f4",
  "#ddd1ba",
  "#d9a441",
  "#c98e70",
  "#a63d2f",
  "#b6c0a6",
  "#2f5a49",
  "#8fb0c4",
  "#34465f",
  "#8d9296",
  "#5b4636",
  "#2b2b2a",
];

/** Reads what people type or paste ("#A1B", "a1b2c3") as `#rrggbb`; undefined if it is no colour. */
export function parseHex(text: string): string | undefined {
  const hex = text.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{6}$/.test(hex)) return `#${hex}`;
  if (/^[0-9a-f]{3}$/.test(hex)) return `#${[...hex].map((c) => c + c).join("")}`;
  return undefined;
}

/**
 * Custom properties that draw a furniture block in its own colour. Without one they stay unset
 * and the block keeps the white and grey faces its component falls back to.
 */
export const blockColors = (color: string | undefined) =>
  color && {
    "--piece": color,
    "--piece-side": `color-mix(in srgb, ${color} 75%, var(--ink))`,
    // Ink hatching has to stay readable on dark colours.
    "--piece-hatched": `color-mix(in srgb, ${color} 40%, var(--paper))`,
  };
