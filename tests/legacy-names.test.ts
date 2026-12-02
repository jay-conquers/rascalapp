import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { brand } from "../src/shared/brand";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Files that may still spell the previous product name, and why. */
const ALLOW = new Set([
  "src/shared/brand.ts",
  "packages/bot/docker-entrypoint.cjs",
  "packages/bot/Dockerfile",
  "scripts/install-local.sh",
  "README.md",
  "CHANGELOG.md",
  "docs/self-hosting.md",
  "docs/chat-hooks.md",
  "deploy/fly/README.md",
  "tests/legacy-names.test.ts",
]);

const SKIP_DIRS = new Set(["node_modules", "dist", "release", "out", "coverage", ".git", ".vite", "artifacts", "__pycache__"]);
const SKIP_EXT = new Set([".png", ".ico", ".icns", ".jpg", ".jpeg", ".gif", ".webp", ".wav", ".mp3", ".ttf", ".woff", ".woff2"]);

function files(dir: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) found.push(...files(full));
    else found.push(full);
  }
  return found;
}

describe("previous product name", () => {
  it("keeps the old identifiers only as compatibility data", () => {
    expect(brand.legacy).toEqual({
      configDirName: "rascal",
      dataDirName: "Rascal",
      envPrefix: "RASCAL",
      soundFolderName: "Rascal-Assets",
      logFile: "rascal.log",
      signatureHeader: "x-rascal-signature",
    });
    expect(brand.envPrefix).toBe("STREAMCLERIC");
    expect(brand.configDirName).toBe("stream-cleric");
    expect(brand.dataDirName).toBe("Stream Cleric");
    expect(brand.appId).toBe("app.streamcleric.desktop");
    expect(brand.packageName).toBe("stream-cleric");
    expect(brand.botPackageName).toBe("@stream-cleric/bot");
    expect(brand.relayPackageName).toBe("@stream-cleric/relay");
    expect(brand.protocol).toBe("stream-cleric");
    expect(brand.executableName).toBe("stream-cleric");
    expect(brand.wmClass).toBe("stream-cleric");
    expect(brand.desktopFile).toBe("stream-cleric.desktop");
    expect(brand.healthService).toBe("stream-cleric");
    expect(brand.botHealthService).toBe("stream-cleric-bot");
    expect(brand.signatureHeader).toBe("x-stream-cleric-signature");
    expect(brand.overlayPort).toBe(4777);
    expect(brand.portalPort).toBe(4788);
  });

  it("keeps the container fallback next to the new names", () => {
    const entry = readFileSync(path.join(root, "packages/bot/docker-entrypoint.cjs"), "utf8");
    const image = readFileSync(path.join(root, "packages/bot/Dockerfile"), "utf8");
    expect(entry).toContain("STREAMCLERIC_");
    expect(entry).toContain("RASCAL_");
    expect(image).toContain("STREAMCLERIC_BOT_BIND=0.0.0.0");
    expect(image).toContain("process.env.RASCAL_BOT_PORT");
    expect(image).not.toContain("ENV RASCAL_");
    expect(image).not.toContain("ENV STREAMCLERIC_BOT_DIR");
    expect(image).not.toContain("ENV STREAMCLERIC_BOT_PORT");
  });

  it("does not leave the previous name outside the compatibility list", () => {
    const hits: string[] = [];
    for (const full of files(root)) {
      const rel = path.relative(root, full).split(path.sep).join("/");
      if (ALLOW.has(rel)) continue;
      if (rel.toLowerCase().includes("rascal")) hits.push(rel);
      if (SKIP_EXT.has(path.extname(full).toLowerCase())) continue;
      let text = "";
      try {
        text = readFileSync(full, "utf8");
      } catch {
        continue;
      }
      if (text.includes("\0")) continue;
      text.split(/\r?\n/).forEach((line, index) => {
        if (/rascal/i.test(line)) hits.push(`${rel}:${index + 1}: ${line.trim().slice(0, 180)}`);
      });
    }
    expect(hits).toEqual([]);
  });
});
