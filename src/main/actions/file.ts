import fs from "node:fs";
import path from "node:path";
import { ACTIONS_NEWER_MESSAGE, normalizeActions } from "../../shared/actions";
import { editorRule, rulesFromFile, storedRule, validateRules, type EditorRule } from "../../shared/actions-form";
import { jsonObject } from "../../shared/record";
import { writePrivateJson } from "../../shared/private-file";

const UNREADABLE = "This actions file could not be read, so it was left unchanged.";

export function actionsAreEnabled(dir: string): boolean {
  const file = actionsFile(dir);
  if (!fs.existsSync(file)) return false;
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return false;
  }
  const read = normalizeActions(raw);
  return read.status === "ready" && read.config.enabled;
}

export function actionsFile(dir: string): string {
  return path.join(dir, "actions.json");
}

export interface ActionsDisk {
  enabled: boolean;
  refused: boolean;
  message: string;
  rules: EditorRule[];
}

function newer(raw: unknown): boolean {
  const row = jsonObject(raw);
  if (!row || !("version" in row)) return false;
  return typeof row.version !== "number" || !Number.isInteger(row.version) || row.version > 1;
}

function readRaw(file: string): { missing: true } | { missing: false; raw: unknown } {
  if (!fs.existsSync(file)) return { missing: true };
  try {
    return { missing: false, raw: JSON.parse(fs.readFileSync(file, "utf8")) };
  } catch {
    throw new Error(UNREADABLE);
  }
}

export function readActionsDisk(dir: string): ActionsDisk {
  const file = actionsFile(dir);
  let loaded: { missing: true } | { missing: false; raw: unknown };
  try {
    loaded = readRaw(file);
  } catch (err) {
    return { enabled: false, refused: true, message: err instanceof Error ? err.message : UNREADABLE, rules: [] };
  }
  if (loaded.missing) return { enabled: false, refused: false, message: "", rules: [] };
  if (!jsonObject(loaded.raw)) return { enabled: false, refused: true, message: UNREADABLE, rules: [] };
  if (newer(loaded.raw)) return { enabled: false, refused: true, message: ACTIONS_NEWER_MESSAGE, rules: [] };
  const read = normalizeActions(loaded.raw);
  if (read.status !== "ready") return { enabled: false, refused: true, message: read.message, rules: [] };
  return { enabled: read.config.enabled, refused: false, message: "", rules: rulesFromFile(read.config) };
}

function editable(file: string): Record<string, unknown> | null {
  const loaded = readRaw(file);
  if (loaded.missing) return null;
  if (newer(loaded.raw)) throw new Error(ACTIONS_NEWER_MESSAGE);
  const row = jsonObject(loaded.raw);
  if (!row) throw new Error(UNREADABLE);
  return row;
}

export function writeActionsEnabled(dir: string, enabled: boolean): ActionsDisk {
  const file = actionsFile(dir);
  const row = editable(file) ?? { version: 1, rules: [] };
  const version = typeof row.version === "number" && Number.isInteger(row.version) && row.version >= 1 ? row.version : 1;
  writePrivateJson(file, { ...row, version, enabled });
  return readActionsDisk(dir);
}

export function writeActionsRules(dir: string, rules: readonly unknown[]): ActionsDisk {
  const editors = rules.map((rule) => editorRule(rule));
  const errors = validateRules(editors, { allowPrivateHttp: process.env.RASCAL_HOOK_PRIVATE_HTTP === "1" });
  if (errors.length > 0) throw new Error(errors[0]);
  const file = actionsFile(dir);
  const row = editable(file) ?? { version: 1, enabled: false };
  const rawRules = Array.isArray(row.rules) ? row.rules : [];
  const version = typeof row.version === "number" && Number.isInteger(row.version) && row.version >= 1 ? row.version : 1;
  writePrivateJson(file, {
    ...row,
    version,
    rules: editors.map((rule) => storedRule(rule, jsonObject(rawRules.find((item) => jsonObject(item)?.id === rule.id)))),
  });
  return readActionsDisk(dir);
}
