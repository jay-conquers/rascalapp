import { resolveAppearance, type Appearance, type ResolvedTheme } from "../shared/appearance";

/** Paint the resolved theme on the document. `prefersDark` is the OS or Electron media query. */
export function applyDocumentTheme(
  appearance: Appearance,
  prefersDark: boolean,
  root: { dataset: { theme?: string } },
): ResolvedTheme {
  const theme = resolveAppearance(appearance, prefersDark);
  root.dataset.theme = theme;
  return theme;
}
