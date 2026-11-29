/** Saved desk appearance. Dark is the warm charcoal scheme this app shipped with. */
export const APPEARANCES = ["dark", "light", "system"] as const;

export type Appearance = (typeof APPEARANCES)[number];

export type ResolvedTheme = "dark" | "light";

export function appearanceFrom(value: unknown): Appearance {
  if (value === "light" || value === "system" || value === "dark") return value;
  return "dark";
}

/** `system` follows the OS. An explicit choice ignores it. */
export function resolveAppearance(appearance: Appearance, prefersDark: boolean): ResolvedTheme {
  if (appearance === "light") return "light";
  if (appearance === "dark") return "dark";
  return prefersDark ? "dark" : "light";
}
