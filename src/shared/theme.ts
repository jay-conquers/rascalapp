/**
 * Desk colors, taken from the Stream Cleric shield.
 * Primary is royal blue. Gold is the highlight. Navy is the dark surface and the light-mode text.
 * Overlay output defaults stay in chat-overlay.ts.
 */
export const theme = {
  bg: "#0E1630",
  bgRaise: "#16213F",
  text: "#F7F4EC",
  muted: "#C5D2EA",
  faint: "#A9B8D6",
  /** Between the quiet first blue and the bright second pass. White text stays above 4.5:1. */
  accent: "#3470C0",
  accentDeep: "#245A9A",
  accentLight: "#2E78D6",
  onAccent: "#FFFFFF",
  navy: "#14224C",
  paper: "#F7F4EC",
  link: "#9CC8FF",
  /** Tab outline and label. Lighter than the button fill so it reads on navy. */
  tab: "#5B9ADF",
  gold: "#D4923E",
  onGold: "#14224C",
  goldInk: "#D4923E",
  goldLine: "#D4923E",
  line: "#5C74A6",
  focus: "#5B9ADF",
  okInk: "#3dd68c",
  dangerInk: "#ff8d97",
} as const;

/**
 * Light desk. Off-white paper, the same blue buttons, and navy text.
 * Gold is darkened where it is used as text so it stays readable.
 */
export const lightTheme = {
  bg: "#FCFBF7",
  bgRaise: "#FFFFFF",
  bgHot: "#E7EEF8",
  line: "#7E92B4",
  text: "#14224C",
  muted: "#3A4E78",
  faint: "#4A5E88",
  accent: "#2A64B8",
  accentDeep: "#1E4F94",
  accentLight: "#2E78D6",
  navy: "#14224C",
  paper: "#FCFBF7",
  onAccent: "#FFFFFF",
  link: "#1448A0",
  tab: "#2A64B8",
  gold: "#D4923E",
  onGold: "#14224C",
  /** Lightest yellow-gold in the readable range. Clears 4.5:1 on off-white. */
  goldInk: "#9A6A12",
  goldLine: "#9A6A12",
  header: "#FCFBF7",
  focus: "#2A64B8",
  okInk: "#146b3a",
  dangerInk: "#a31d2b",
  platformTwitch: "#6941b5",
  platformYoutube: "#c23030",
  privateTag: "#9A6A12",
  goldDot: "#9A6A12",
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
