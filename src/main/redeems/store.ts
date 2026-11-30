import { defaultAssetFolder, type PathHost } from "../../shared/paths";
import { clampVolume, normalizePlacement, type RedeemMapping } from "../../shared/redeems";
import { defaultConfigGuard, type ConfigGuard } from "../../shared/config-guard";
import { writePrivateJson } from "../../shared/private-file";

export interface RedeemFile {
  soundFolder: string;
  mappings: RedeemMapping[];
}

/** Default only. A non-empty `soundFolder` already stored in the file is kept by `loadRedeemFile`. */
export function defaultSoundFolder(host?: PathHost): string {
  return defaultAssetFolder(host);
}

export function loadRedeemFile(file: string, soundFolder: string, files: ConfigGuard = defaultConfigGuard): RedeemFile {
  const read = files.readUserJson(file, { using: "no saved channel-point alerts" });
  const root = read.kind === "ok" ? (read.value as Partial<RedeemFile>) : {};
  const mappings = Array.isArray(root.mappings) ? root.mappings.map(normalizeMapping).filter((item) => item.title) : [];
  return {
    soundFolder: typeof root.soundFolder === "string" && root.soundFolder.trim() ? root.soundFolder : soundFolder,
    mappings,
  };
}

export function saveRedeemFile(file: string, data: RedeemFile, files: ConfigGuard = defaultConfigGuard): void {
  files.assertCanReplace(file);
  writePrivateJson(file, {
    soundFolder: data.soundFolder,
    mappings: data.mappings.map(normalizeMapping),
  });
  files.markReplaced(file);
}

export function normalizeMapping(value: unknown): RedeemMapping {
  const row = value && typeof value === "object" ? (value as Partial<RedeemMapping>) : {};
  const action = row.action === "video" || row.action === "sound" || row.action === "none" ? row.action : "none";
  const max = typeof row.maxDurationMs === "number" && row.maxDurationMs > 0 ? Math.round(row.maxDurationMs) : null;
  return {
    rewardId: typeof row.rewardId === "string" ? row.rewardId : "",
    title: typeof row.title === "string" ? row.title.trim() : "",
    action,
    filePath: typeof row.filePath === "string" ? row.filePath : "",
    volume: clampVolume(row.volume),
    maxDurationMs: max,
    enabled: row.enabled !== false,
    placement: normalizePlacement(row.placement),
  };
}
