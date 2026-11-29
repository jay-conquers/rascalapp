/** Desk colors. Overlay output defaults stay in chat-overlay.ts. */
export const theme = {
  bg: "#121110",
  accent: "#C98E59",
  accentDeep: "#B57C4A",
  chocolate: "#4E3928",
  cream: "#EFE6DA",
  onAccent: "#1C120A",
} as const;

/**
 * Light desk. Same caramel buttons and brown chips as `theme`.
 * Text, links, and status colors are darker so they stay readable on warm paper.
 */
export const lightTheme = {
  bg: "#f6f0e6",
  bgRaise: "#fffaf4",
  bgHot: "#efe4d4",
  line: "#d8cbb8",
  text: "#1c120a",
  muted: "#5c4634",
  faint: "#6b5342",
  accent: "#c98e59",
  accentDeep: "#b57c4a",
  chocolate: "#4e3928",
  cream: "#efe6da",
  onAccent: "#1c120a",
  link: "#7a431c",
  okInk: "#146b3a",
  dangerInk: "#a31d2b",
  platformTwitch: "#6941b5",
  platformYoutube: "#c23030",
  privateTag: "#7a4e0e",
  goldDot: "#7a5410",
} as const;

export function relativeLuminance(hex: string): number {
  const value = hex.replace("#", "");
  const channels = [0, 2, 4].map((index) => {
    const channel = parseInt(value.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

/** WCAG contrast ratio. 4.5 is AA for normal text; 3 is AA for large text and UI boundaries. */
export function contrastRatio(foreground: string, background: string): number {
  const first = relativeLuminance(foreground);
  const second = relativeLuminance(background);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}
