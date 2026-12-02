import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { contrastRatio, lightTheme, theme } from "../src/shared/theme";
import { streamInfoPlatforms } from "../src/shared/stream-platforms";

describe("desk theme", () => {
  it("keeps WCAG AA contrast for blue buttons, navy chips, and text", () => {
    expect(contrastRatio(theme.onAccent, theme.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(theme.onAccent, theme.accentDeep)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(theme.paper, theme.navy)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(theme.text, theme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(theme.muted, theme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(theme.faint, theme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(theme.link, theme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(theme.goldInk, theme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(theme.onGold, theme.gold)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(theme.tab, theme.bgRaise)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(theme.focus, theme.bg)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(theme.goldLine, theme.bg)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(theme.line, theme.bg)).toBeGreaterThanOrEqual(3);
  });

  it("uses the shield palette as desk tokens", () => {
    const css = readFileSync(new URL("../src/renderer/styles.css", import.meta.url), "utf8");
    expect(css).toContain("--accent:");
    expect(css).toContain("--accent-deep:");
    expect(css).toContain("--navy:");
    expect(css).toContain("--paper:");
    expect(css).toContain("--focus:");
    expect(css).toContain("--selection:");
    expect(css.toLowerCase()).toContain(theme.accent.toLowerCase());
    expect(css.toLowerCase()).toContain(theme.accentDeep.toLowerCase());
    expect(css.toLowerCase()).toContain(theme.navy.toLowerCase());
    expect(css.toLowerCase()).toContain(theme.paper.toLowerCase());
    expect(css).not.toMatch(/--ember\b/);
    expect(css).not.toMatch(/--chocolate\b/);
    expect(css).not.toMatch(/--cream\b/);
    expect(css).not.toContain("#ff7a3c");
    expect(css).not.toContain("#ff8a4a");
    expect(css.toLowerCase()).not.toContain("#c98e59");
    expect(css.toLowerCase()).not.toContain("#4e3928");
    expect(css.toLowerCase()).not.toContain("#121110");
    const lightAt = css.indexOf('[data-theme="light"]');
    expect(lightAt).toBeGreaterThan(0);
    const dark = css.slice(0, lightAt);
    const light = css.slice(lightAt);
    expect(dark.toLowerCase()).toContain(theme.bg.toLowerCase());
    expect(dark.toLowerCase()).toContain(theme.accent.toLowerCase());
    expect(dark.toLowerCase()).toContain(theme.link.toLowerCase());
    for (const hex of [
      lightTheme.bg,
      lightTheme.text,
      lightTheme.muted,
      lightTheme.faint,
      lightTheme.link,
      lightTheme.okInk,
      lightTheme.dangerInk,
      lightTheme.platformTwitch,
      lightTheme.platformYoutube,
      lightTheme.privateTag,
      lightTheme.goldDot,
    ]) {
      expect(light.toLowerCase()).toContain(hex.toLowerCase());
    }
    expect(contrastRatio(lightTheme.text, lightTheme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.muted, lightTheme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.faint, lightTheme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.link, lightTheme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.onAccent, lightTheme.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.onAccent, lightTheme.accentDeep)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.paper, lightTheme.navy)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.onGold, lightTheme.gold)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.goldInk, lightTheme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.goldInk, lightTheme.header)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.tab, lightTheme.header)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.goldLine, lightTheme.header)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(lightTheme.line, lightTheme.bg)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(lightTheme.okInk, lightTheme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.dangerInk, lightTheme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.platformTwitch, lightTheme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.platformYoutube, lightTheme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.privateTag, lightTheme.bgRaise)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.goldDot, lightTheme.bg)).toBeGreaterThanOrEqual(3);
  });
});

describe("stream info platforms", () => {
  it("starts with a Twitch section and keeps ids unique", () => {
    expect(streamInfoPlatforms.map((platform) => platform.id)).toContain("twitch");
    expect(new Set(streamInfoPlatforms.map((platform) => platform.id)).size).toBe(streamInfoPlatforms.length);
    for (const platform of streamInfoPlatforms) expect(platform.title.trim().length).toBeGreaterThan(0);
  });
});

describe("shield icon", () => {
  it("resizes the provided shield and keeps a transparent corner", () => {
    const probe = spawnSync("python3", ["scripts/render-icon.py", "--probe", "--size", "32"], {
      encoding: "utf8",
    });
    expect(probe.status, probe.stderr).toBe(0);
    const pixels = JSON.parse(probe.stdout) as { center: number[]; corner: number[]; blue: number; gold: number };
    expect(pixels.corner[3]).toBe(0);
    expect(pixels.center[3]).toBe(255);
    expect(pixels.blue).toBeGreaterThan(20);
    expect(pixels.gold).toBeGreaterThan(20);
    const mark = readFileSync(new URL("../src/renderer/components/icons.tsx", import.meta.url), "utf8");
    expect(mark).toContain("build/icons/128x128.png");
    expect(mark).toContain("../logo.png");
    expect(mark).not.toContain("icon.svg");
  });
});
