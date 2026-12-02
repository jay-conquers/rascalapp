import fs from "node:fs";
import path from "node:path";
import { brand } from "./brand.ts";
import {
  configDir,
  defaultAssetFolder,
  electronUserDataDir,
  legacyConfigDir,
  legacyDefaultAssetFolder,
  legacyElectronUserDataDir,
  type PathHost,
} from "./paths.ts";

export type MigrationKind = "config" | "userData" | "assets";

export type MigrationResult = "copied" | "skipped-destination" | "skipped-missing" | "skipped-same";

export interface MigrationMove {
  kind: MigrationKind;
  from: string;
  to: string;
  result: MigrationResult;
}

export interface MigrationReport {
  moves: MigrationMove[];
}

const LOCK_FILES = new Set(["SingletonLock", "SingletonSocket", "SingletonCookie"]);

/**
 * Copy folders from the previous product name into the Stream Cleric locations.
 *
 * The source is left in place. A destination that already exists is not
 * touched, even when it is empty. The copy goes to a temporary directory and
 * is renamed into place, so a failed copy does not leave a half-written
 * destination. File contents are not logged. Running this again is a no-op
 * once the destination exists.
 *
 * On Windows and macOS the config directory and Electron userData are the
 * same folder, so that pair is copied once.
 */
export function migrateLegacyHome(host: PathHost): MigrationReport {
  const pairs: { kind: MigrationKind; from: string; to: string }[] = [
    { kind: "config", from: legacyConfigDir(host), to: configDir(host) },
    { kind: "userData", from: legacyElectronUserDataDir(host), to: electronUserDataDir(host) },
    { kind: "assets", from: legacyDefaultAssetFolder(host), to: defaultAssetFolder(host) },
  ];
  const seen = new Set<string>();
  const moves: MigrationMove[] = [];
  for (const pair of pairs) {
    const key = `${path.resolve(pair.from)}\n${path.resolve(pair.to)}`;
    if (seen.has(key)) {
      moves.push({ ...pair, result: "skipped-same" });
      continue;
    }
    seen.add(key);
    const result = copyIfAbsent(pair.from, pair.to);
    if (result === "copied" && pair.kind === "config") adoptLegacyLog(pair.to);
    moves.push({ ...pair, result });
  }
  return { moves };
}

function copyIfAbsent(from: string, to: string): MigrationResult {
  if (samePlace(from, to)) return "skipped-same";
  const source = directoryToCopy(from);
  if (!source) return "skipped-missing";
  if (samePlace(source.path, to) || nested(source.path, to) || nested(to, source.path)) return "skipped-same";
  try {
    fs.lstatSync(to);
    return "skipped-destination";
  } catch (err) {
    if (!isEnoent(err)) throw failure(err);
  }
  const parent = path.dirname(to);
  try {
    fs.mkdirSync(parent, { recursive: true });
  } catch (err) {
    throw failure(err);
  }
  const temp = path.join(parent, `.${path.basename(to)}.migrating-${process.pid}-${Date.now()}`);
  try {
    fs.cpSync(source.path, temp, {
      recursive: true,
      dereference: false,
      verbatimSymlinks: true,
      force: false,
      errorOnExist: false,
      filter: (src) => !LOCK_FILES.has(path.basename(src)),
    });
    copyModes(source.path, temp);
    try {
      fs.renameSync(temp, to);
    } catch (err) {
      removeTemp(temp);
      try {
        fs.lstatSync(to);
        return "skipped-destination";
      } catch {
        throw failure(err);
      }
    }
    return "copied";
  } catch (err) {
    removeTemp(temp);
    if (err instanceof Error && err.message.startsWith("Could not copy an existing folder")) throw err;
    try {
      fs.lstatSync(to);
      return "skipped-destination";
    } catch {
      throw failure(err);
    }
  }
}

/** Continue an existing log under the new file name. The previous folder is not changed. */
function adoptLegacyLog(dir: string): void {
  const from = path.join(dir, "logs", brand.legacy.logFile);
  const to = path.join(dir, "logs", brand.logFile);
  try {
    fs.lstatSync(to);
    return;
  } catch (err) {
    if (!isEnoent(err)) return;
  }
  let listed: fs.Stats;
  try {
    listed = fs.lstatSync(from);
  } catch {
    return;
  }
  if (!listed.isFile() || listed.isSymbolicLink()) return;
  try {
    fs.renameSync(from, to);
  } catch {
    // The folder copy already succeeded. The previous log name can stay inside it.
  }
}

function directoryToCopy(from: string): { path: string } | null {
  let listed: fs.Stats;
  try {
    listed = fs.lstatSync(from);
  } catch {
    return null;
  }
  if (listed.isSymbolicLink()) {
    try {
      if (!fs.statSync(from).isDirectory()) return null;
      return { path: fs.realpathSync(from) };
    } catch {
      return null;
    }
  }
  if (!listed.isDirectory()) return null;
  return { path: from };
}

function copyModes(from: string, to: string): void {
  let listed: fs.Stats;
  try {
    listed = fs.lstatSync(from);
  } catch {
    return;
  }
  if (listed.isSymbolicLink()) return;
  try {
    fs.chmodSync(to, listed.mode & 0o777);
  } catch {
    // Windows has no POSIX mode bits. The profile ACL already covers the copy.
  }
  if (!listed.isDirectory()) return;
  let names: string[] = [];
  try {
    names = fs.readdirSync(from);
  } catch {
    return;
  }
  for (const name of names) {
    if (LOCK_FILES.has(name)) continue;
    const child = path.join(to, name);
    try {
      fs.lstatSync(child);
    } catch {
      continue;
    }
    copyModes(path.join(from, name), child);
  }
}

function samePlace(a: string, b: string): boolean {
  const left = path.resolve(a);
  const right = path.resolve(b);
  if (left === right) return true;
  if (process.platform === "win32" || process.platform === "darwin") return left.toLowerCase() === right.toLowerCase();
  return false;
}

function nested(parent: string, child: string): boolean {
  const base = path.resolve(parent);
  const target = path.resolve(child);
  return target.startsWith(base + path.sep);
}

function removeTemp(temp: string): void {
  try {
    fs.rmSync(temp, { recursive: true, force: true });
  } catch {
    // The next launch copies again. This leftover is not the destination.
  }
}

function isEnoent(err: unknown): boolean {
  return Boolean(err && typeof err === "object" && "code" in err && (err as { code?: string }).code === "ENOENT");
}

function failure(err: unknown): Error {
  const code = err && typeof err === "object" && "code" in err ? String((err as { code?: unknown }).code ?? "") : "";
  const safe = /^[A-Z0-9]+$/.test(code) ? ` (${code})` : "";
  return new Error(`Could not copy an existing folder into the new location${safe}. The previous folder was left as it was.`);
}
