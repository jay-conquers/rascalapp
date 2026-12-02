import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { brand } from "../src/shared/brand";
import { migrateLegacyHome } from "../src/shared/migrate-home";
import {
  configDir,
  defaultAssetFolder,
  electronUserDataDir,
  legacyConfigDir,
  legacyDefaultAssetFolder,
  legacyElectronUserDataDir,
  type PathHost,
} from "../src/shared/paths";

const secret = "super-secret-token-value";
const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

function scratch(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cleric-migrate-"));
  roots.push(root);
  return root;
}

function linuxHost(root: string): PathHost {
  const xdg = path.join(root, "xdg");
  fs.mkdirSync(xdg);
  fs.mkdirSync(path.join(root, "home"));
  return { platform: "linux", homedir: path.join(root, "home"), env: { XDG_CONFIG_HOME: xdg } };
}

function writePrivate(file: string, text: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, { mode: 0o600 });
  fs.chmodSync(file, 0o600);
}

function caseSensitive(dir: string): boolean {
  const probe = path.join(dir, "CaseProbe");
  fs.mkdirSync(probe);
  const same = fs.existsSync(path.join(dir, "caseprobe"));
  fs.rmSync(probe, { recursive: true, force: true });
  return !same;
}

describe("legacy home migration", () => {
  it("copies Linux config, Electron data, and alert media without removing or logging the source", () => {
    const root = scratch();
    if (!caseSensitive(root)) {
      expect(process.platform).not.toBe("linux");
      return;
    }
    const host = linuxHost(root);
    const oldConfig = legacyConfigDir(host);
    const oldData = legacyElectronUserDataDir(host);
    const oldAssets = legacyDefaultAssetFolder(host);
    writePrivate(path.join(oldConfig, "settings.json"), `{"token":"${secret}"}`);
    writePrivate(path.join(oldConfig, "nested", "bot-tokens.json"), secret);
    writePrivate(path.join(oldConfig, "logs", brand.legacy.logFile), "line-one\n");
    fs.symlinkSync("outside.txt", path.join(oldConfig, "link.txt"));
    fs.writeFileSync(path.join(oldConfig, "SingletonLock"), "lock");
    fs.chmodSync(oldConfig, 0o700);
    writePrivate(path.join(oldData, "voices", "piper.txt"), "voice");
    writePrivate(path.join(oldAssets, "clip.txt"), "sound");
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const report = migrateLegacyHome(host);
      expect(JSON.stringify(report)).not.toContain(secret);
      expect(log).not.toHaveBeenCalled();
      expect(err).not.toHaveBeenCalled();
      expect(report.moves.map((move) => move.result)).toEqual(["copied", "copied", "copied"]);
    } finally {
      log.mockRestore();
      err.mockRestore();
    }

    const nextConfig = configDir(host);
    const settings = path.join(nextConfig, "settings.json");
    expect(fs.readFileSync(settings, "utf8")).toContain(secret);
    expect(fs.statSync(settings).mode & 0o777).toBe(0o600);
    expect(fs.statSync(nextConfig).mode & 0o777).toBe(0o700);
    expect(fs.readFileSync(path.join(nextConfig, "nested", "bot-tokens.json"), "utf8")).toBe(secret);
    expect(fs.readFileSync(path.join(nextConfig, "logs", brand.logFile), "utf8")).toBe("line-one\n");
    expect(fs.existsSync(path.join(nextConfig, "logs", brand.legacy.logFile))).toBe(false);
    expect(fs.readlinkSync(path.join(nextConfig, "link.txt"))).toBe("outside.txt");
    expect(fs.lstatSync(path.join(nextConfig, "link.txt")).isSymbolicLink()).toBe(true);
    expect(fs.existsSync(path.join(nextConfig, "SingletonLock"))).toBe(false);
    expect(fs.readFileSync(path.join(electronUserDataDir(host), "voices", "piper.txt"), "utf8")).toBe("voice");
    expect(fs.readFileSync(path.join(defaultAssetFolder(host), "clip.txt"), "utf8")).toBe("sound");

    fs.writeFileSync(path.join(oldConfig, "settings.json"), "changed-after-copy");
    const again = migrateLegacyHome(host);
    expect(again.moves.every((move) => move.result === "skipped-destination")).toBe(true);
    expect(fs.readFileSync(settings, "utf8")).toContain(secret);
    expect(fs.readFileSync(path.join(oldConfig, "settings.json"), "utf8")).toBe("changed-after-copy");
    expect(fs.readFileSync(path.join(oldConfig, "logs", brand.legacy.logFile), "utf8")).toBe("line-one\n");
    expect(fs.existsSync(path.join(oldData, "voices", "piper.txt"))).toBe(true);
    expect(fs.existsSync(path.join(oldAssets, "clip.txt"))).toBe(true);
  });

  it("leaves an existing destination alone, including an empty one", () => {
    const root = scratch();
    const host = linuxHost(root);
    const oldConfig = legacyConfigDir(host);
    writePrivate(path.join(oldConfig, "settings.json"), secret);
    fs.mkdirSync(configDir(host));
    const report = migrateLegacyHome(host);
    expect(report.moves.find((move) => move.kind === "config")?.result).toBe("skipped-destination");
    expect(fs.readdirSync(configDir(host))).toEqual([]);
    expect(fs.readFileSync(path.join(oldConfig, "settings.json"), "utf8")).toBe(secret);
  });

  it("does not create a destination when the previous folder is missing", () => {
    const root = scratch();
    const host = linuxHost(root);
    const report = migrateLegacyHome(host);
    expect(report.moves.every((move) => move.result === "skipped-missing")).toBe(true);
    expect(fs.existsSync(configDir(host))).toBe(false);
    expect(fs.existsSync(electronUserDataDir(host))).toBe(false);
    expect(fs.existsSync(defaultAssetFolder(host))).toBe(false);
  });

  it("copies a symlinked config directory as a real directory and keeps the link", () => {
    const root = scratch();
    const host = linuxHost(root);
    const real = path.join(root, "real-config");
    writePrivate(path.join(real, "settings.json"), secret);
    fs.symlinkSync(real, legacyConfigDir(host));
    const report = migrateLegacyHome(host);
    expect(report.moves.find((move) => move.kind === "config")?.result).toBe("copied");
    expect(fs.lstatSync(configDir(host)).isSymbolicLink()).toBe(false);
    expect(fs.readFileSync(path.join(configDir(host), "settings.json"), "utf8")).toBe(secret);
    expect(fs.lstatSync(legacyConfigDir(host)).isSymbolicLink()).toBe(true);
    expect(fs.readFileSync(path.join(real, "settings.json"), "utf8")).toBe(secret);
  });

  it("copies the single Windows folder once", () => {
    const root = scratch();
    const roaming = path.join(root, "Roaming");
    const music = path.join(root, "Music");
    fs.mkdirSync(roaming);
    fs.mkdirSync(music);
    const host: PathHost = {
      platform: "win32",
      homedir: path.join(root, "home"),
      env: {},
      appData: roaming,
      music,
    };
    writePrivate(path.join(legacyConfigDir(host), "settings.json"), secret);
    writePrivate(path.join(legacyDefaultAssetFolder(host), "clip.txt"), "sound");
    const report = migrateLegacyHome(host);
    expect(report.moves.map((move) => `${move.kind}:${move.result}`)).toEqual([
      "config:copied",
      "userData:skipped-same",
      "assets:copied",
    ]);
    expect(fs.readFileSync(path.join(configDir(host), "settings.json"), "utf8")).toBe(secret);
    expect(electronUserDataDir(host)).toBe(configDir(host));
    expect(fs.readFileSync(path.join(defaultAssetFolder(host), "clip.txt"), "utf8")).toBe("sound");
    expect(fs.readFileSync(path.join(legacyConfigDir(host), "settings.json"), "utf8")).toBe(secret);
  });

  it("does not include file contents when a copy fails", () => {
    const root = scratch();
    const host = linuxHost(root);
    const clip = path.join(legacyDefaultAssetFolder(host), "clip.txt");
    writePrivate(clip, secret);
    // A file sitting where the new folder's parent must be a directory makes the copy fail
    // on Windows and Linux. Mode bits do not block the owner on Windows.
    const blocked = path.dirname(defaultAssetFolder(host));
    fs.mkdirSync(path.dirname(blocked), { recursive: true });
    fs.writeFileSync(blocked, "not-a-directory");
    let thrown = "";
    try {
      migrateLegacyHome(host);
    } catch (err) {
      thrown = err instanceof Error ? err.message : String(err);
    }
    expect(thrown).toMatch(/previous folder was left as it was/);
    expect(thrown).not.toContain(secret);
    expect(thrown).not.toContain(clip);
    expect(fs.existsSync(defaultAssetFolder(host))).toBe(false);
    expect(fs.readFileSync(clip, "utf8")).toBe(secret);
  });
});
