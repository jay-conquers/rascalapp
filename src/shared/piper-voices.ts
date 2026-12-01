import { createHash } from "node:crypto";

export interface VoiceFileInfo {
  path: string;
  size: number | null;
  md5: string;
}

export interface CatalogVoice {
  id: string;
  name: string;
  language: string;
  languageName: string;
  quality: string;
  speakers: string[];
  model: VoiceFileInfo;
  config: VoiceFileInfo;
}

export interface VoiceInference {
  lengthScale: number;
  noiseScale: number;
  noiseW: number;
}

const VOICE_BASE = "https://huggingface.co/rhasspy/piper-voices/resolve/main/";

export function voiceFileUrl(relativePath: string): string {
  return `${VOICE_BASE}${relativePath.split("/").map((part) => encodeURIComponent(part)).join("/")}`;
}

export function parseVoiceCatalog(value: unknown): CatalogVoice[] {
  const root = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const voices: CatalogVoice[] = [];
  for (const [key, item] of Object.entries(root)) {
    const voice = parseVoice(key, item);
    if (voice) voices.push(voice);
  }
  voices.sort((left, right) => left.language.localeCompare(right.language) || left.name.localeCompare(right.name) || left.quality.localeCompare(right.quality));
  return voices;
}

export function readVoiceInference(value: unknown): VoiceInference | null {
  const row = value && typeof value === "object" ? (value as { inference?: unknown }).inference : undefined;
  const inference = row && typeof row === "object" ? (row as Record<string, unknown>) : null;
  if (!inference) return null;
  const lengthScale = finite(inference.length_scale);
  const noiseScale = finite(inference.noise_scale);
  const noiseW = finite(inference.noise_w);
  if (lengthScale == null && noiseScale == null && noiseW == null) return null;
  return {
    lengthScale: lengthScale ?? 1,
    noiseScale: noiseScale ?? 0.667,
    noiseW: noiseW ?? 0.8,
  };
}

export function bytesMatch(bytes: Uint8Array, file: VoiceFileInfo): { ok: true } | { ok: false; error: string } {
  if (file.size != null && bytes.length !== file.size) return { ok: false, error: "That voice file did not match the published size." };
  if (file.md5 && md5Hex(bytes) !== file.md5.toLowerCase()) return { ok: false, error: "That voice file did not match the published checksum." };
  return { ok: true };
}

export function md5Hex(bytes: Uint8Array): string {
  return createHash("md5").update(bytes).digest("hex");
}

function parseVoice(key: string, value: unknown): CatalogVoice | null {
  const id = key.trim();
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(id)) return null;
  const row = value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  if (!row) return null;
  const language = row.language && typeof row.language === "object" ? (row.language as Record<string, unknown>) : {};
  const files = row.files && typeof row.files === "object" ? (row.files as Record<string, unknown>) : {};
  const model = fileInfo(files, ".onnx");
  const config = fileInfo(files, ".onnx.json");
  if (!model || !config) return null;
  const speakers = speakerNames(row.speaker_id_map);
  return {
    id,
    name: text(row.name, 80) || id,
    language: text(language.code, 20) || "und",
    languageName: text(language.name_english, 40) || text(language.code, 20) || "Unknown",
    quality: text(row.quality, 20) || "unknown",
    speakers,
    model,
    config,
  };
}

function fileInfo(files: Record<string, unknown>, suffix: string): VoiceFileInfo | null {
  const path = Object.keys(files).find((name) => name.endsWith(suffix) && !name.endsWith(".onnx.json.md5"));
  const exact = suffix === ".onnx" ? Object.keys(files).find((name) => name.endsWith(".onnx") && !name.endsWith(".onnx.json")) : path;
  const chosen = exact || null;
  if (!chosen || chosen.includes("..") || chosen.startsWith("/") || chosen.includes("\\")) return null;
  const row = files[chosen] && typeof files[chosen] === "object" ? (files[chosen] as Record<string, unknown>) : {};
  const size = finite(row.size_bytes);
  const md5 = text(row.md5_digest, 64) || text(row.md5, 64);
  return { path: chosen, size: size != null && size >= 0 ? Math.round(size) : null, md5: md5.toLowerCase() };
}

function speakerNames(value: unknown): string[] {
  const map = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return Object.keys(map).map((name) => name.trim()).filter((name) => name.length > 0 && name.length <= 80).slice(0, 100);
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function finite(value: unknown): number | null {
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}
