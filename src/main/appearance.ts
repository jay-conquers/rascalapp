import type { Appearance } from "../shared/appearance";
import { lightTheme, theme } from "../shared/theme";

/** Value for Electron `nativeTheme.themeSource`. */
export function themeSourceFor(appearance: Appearance): "dark" | "light" | "system" {
  return appearance === "system" ? "system" : appearance;
}

/** Window backing color. Matches the desk background for the resolved theme. */
export function windowBackground(prefersDark: boolean): string {
  return prefersDark ? theme.bg : lightTheme.bg;
}
