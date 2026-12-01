/** Built-in speech. External tts-queue stays available as the other mode. */

export interface Pronunciation {
  from: string;
  to: string;
}

export interface BuiltinTtsSettings {
  mode: "builtin" | "external";
  piperBin: string;
  modelPath: string;
  /** Name from the voice file's speaker_id_map. Empty uses the model's default speaker. */
  speakerName: string;
  lengthScale: number;
  noiseScale: number;
  noiseW: number;
  sentenceSilence: number;
  /** A .ttf, .otf, or .woff2 file for the on-stream text card. Empty uses the system font. */
  cardFontPath: string;
  /** Desktop playback device. Empty plays only through the overlay browser source. */
  outputDeviceId: string;
  pronunciations: Pronunciation[];
  maxChars: number;
  maxQueue: number;
  cooldownMs: number;
  blockedWords: string[];
  /** Speak follow, sub, raid, cheer, redeem, and Super Chat lines. */
  events: boolean;
  /** Include the subscriber's own message when one was sent. */
  readSubMessage: boolean;
}

export const DEFAULT_BUILTIN_TTS: BuiltinTtsSettings = {
  mode: "external",
  piperBin: "",
  modelPath: "",
  speakerName: "",
  lengthScale: 1.15,
  noiseScale: 0.3,
  noiseW: 0.3,
  sentenceSilence: 0.3,
  cardFontPath: "",
  outputDeviceId: "",
  pronunciations: [],
  maxChars: 300,
  maxQueue: 20,
  cooldownMs: 0,
  blockedWords: [],
  events: false,
  readSubMessage: true,
};

export function normalizeBuiltinTts(value: unknown): BuiltinTtsSettings {
  const row = value && typeof value === "object" ? (value as Partial<BuiltinTtsSettings>) : {};
  return {
    mode: row.mode === "builtin" ? "builtin" : "external",
    piperBin: cleanPath(row.piperBin),
    modelPath: cleanPath(row.modelPath),
    speakerName: cleanLabel(row.speakerName, 80),
    lengthScale: clampNum(row.lengthScale, 0.5, 2, DEFAULT_BUILTIN_TTS.lengthScale),
    noiseScale: clampNum(row.noiseScale, 0, 1, DEFAULT_BUILTIN_TTS.noiseScale),
    noiseW: clampNum(row.noiseW, 0, 1, DEFAULT_BUILTIN_TTS.noiseW),
    sentenceSilence: clampNum(row.sentenceSilence, 0, 2, DEFAULT_BUILTIN_TTS.sentenceSilence),
    cardFontPath: cleanPath(row.cardFontPath),
    outputDeviceId: cleanLabel(row.outputDeviceId, 200),
    pronunciations: readPronunciations(row.pronunciations),
    maxChars: clampInt(row.maxChars, 20, 1000, DEFAULT_BUILTIN_TTS.maxChars),
    maxQueue: clampInt(row.maxQueue, 1, 100, DEFAULT_BUILTIN_TTS.maxQueue),
    cooldownMs: clampInt(row.cooldownMs, 0, 120_000, DEFAULT_BUILTIN_TTS.cooldownMs),
    blockedWords: readWords(row.blockedWords),
    events: row.events === true,
    readSubMessage: row.readSubMessage !== false,
  };
}

/** speaker_id_map values are Piper speaker indexes. Names are the keys. */
export function readSpeakerMap(value: unknown): Record<string, number> {
  const row = value && typeof value === "object" ? (value as { speaker_id_map?: unknown }).speaker_id_map : undefined;
  const map = row && typeof row === "object" ? (row as Record<string, unknown>) : {};
  const speakers: Record<string, number> = {};
  for (const [name, id] of Object.entries(map)) {
    const label = name.trim();
    if (!label || label.length > 80) continue;
    const numeric = typeof id === "number" ? id : Number(id);
    if (!Number.isInteger(numeric) || numeric < 0 || numeric > 999) continue;
    speakers[label] = numeric;
  }
  return speakers;
}

export function speakerIdForName(map: Record<string, number>, name: string): number | null {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return null;
  for (const [label, id] of Object.entries(map)) {
    if (label.toLowerCase() === wanted) return id;
  }
  return null;
}

export function piperArgs(settings: BuiltinTtsSettings, speakerId: number | null, outputFile: string): string[] {
  const args = [
    "--model",
    settings.modelPath,
    "--output_file",
    outputFile,
    "--length_scale",
    String(settings.lengthScale),
    "--noise_scale",
    String(settings.noiseScale),
    "--noise_w",
    String(settings.noiseW),
    "--sentence_silence",
    String(settings.sentenceSilence),
  ];
  if (speakerId != null) args.push("--speaker", String(speakerId));
  return args;
}

export function espeakArgs(outputFile: string): string[] {
  return ["-w", outputFile, "--"];
}

/** Official Piper release assets. The app does not ship the binary. */
export function piperReleaseAsset(platform: NodeJS.Platform, arch: string): { url: string; archive: string } | null {
  const name =
    platform === "linux" && arch === "x64"
      ? "piper_linux_x86_64.tar.gz"
      : platform === "linux" && arch === "arm64"
        ? "piper_linux_aarch64.tar.gz"
        : platform === "win32" && arch === "x64"
          ? "piper_windows_amd64.zip"
          : platform === "darwin" && arch === "arm64"
            ? "piper_macos_aarch64.tar.gz"
            : platform === "darwin" && arch === "x64"
              ? "piper_macos_x64.tar.gz"
              : "";
  if (!name) return null;
  return {
    archive: name,
    url: `https://github.com/rhasspy/piper/releases/download/2023.11.14-2/${name}`,
  };
}

export function applyPronunciations(text: string, rules: readonly Pronunciation[]): string {
  let next = text;
  for (const rule of rules) {
    if (!rule.from) continue;
    const pattern = new RegExp(`\\b${escapeRegExp(rule.from)}\\b`, "gi");
    next = next.replace(pattern, rule.to);
  }
  return next;
}

export function screenTtsLine(
  text: string,
  settings: BuiltinTtsSettings,
  now: { queueLength: number; lastAcceptedAt: number; nowMs: number },
): { ok: true; text: string } | { ok: false; reason: string } {
  const spoken = applyPronunciations(text, settings.pronunciations).replace(/\s+/g, " ").trim();
  if (!spoken) return { ok: false, reason: "empty" };
  if (spoken.startsWith("!")) return { ok: false, reason: "command" };
  if (spoken.length > settings.maxChars) return { ok: false, reason: "too long" };
  if (now.queueLength >= settings.maxQueue) return { ok: false, reason: "queue full" };
  if (settings.cooldownMs > 0 && now.lastAcceptedAt > 0 && now.nowMs - now.lastAcceptedAt < settings.cooldownMs) {
    return { ok: false, reason: "cooldown" };
  }
  const blocked = settings.blockedWords.find((word) => word && spoken.toLowerCase().includes(word.toLowerCase()));
  if (blocked) return { ok: false, reason: "blocked" };
  return { ok: true, text: spoken };
}

export type TtsChatCommand = { kind: "skip" } | { kind: "clear" } | { kind: "say"; text: string };

/** Mods say `!tts skip`, `!tts clear`, or `!tts` followed by a line to read. */
export function parseTtsChatCommand(text: string): TtsChatCommand | null {
  const trimmed = text.trim();
  const match = /^!tts\b\s*(.*)$/i.exec(trimmed);
  if (!match) return null;
  const rest = (match[1] ?? "").trim();
  if (/^skip$/i.test(rest)) return { kind: "skip" };
  if (/^clear$/i.test(rest)) return { kind: "clear" };
  if (!rest) return null;
  return { kind: "say", text: rest };
}

function readPronunciations(value: unknown): Pronunciation[] {
  if (!Array.isArray(value)) return [];
  const rules: Pronunciation[] = [];
  for (const item of value) {
    const row = item && typeof item === "object" ? (item as Partial<Pronunciation>) : null;
    const from = cleanLabel(row?.from, 40);
    const to = cleanLabel(row?.to, 80);
    if (!from) continue;
    rules.push({ from, to });
    if (rules.length >= 200) break;
  }
  return rules;
}

function readWords(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const words: string[] = [];
  for (const item of value) {
    const word = cleanLabel(item, 40);
    if (!word) continue;
    words.push(word);
    if (words.length >= 100) break;
  }
  return words;
}

function cleanPath(value: unknown): string {
  if (typeof value !== "string") return "";
  const text = value.trim();
  if (!text || text.length > 500 || text.includes("\0")) return "";
  return text;
}

function cleanLabel(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(min, Math.min(max, Math.round(numeric * 100) / 100));
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(numeric)) return fallback;
  return Math.max(min, Math.min(max, numeric));
}

export const EVENT_TEMPLATES: Record<string, string> = {
  follow: "{user} followed.",
  sub: "{user} subscribed.",
  resub: "{user} subscribed again.",
  subgift: "{user} gifted a sub.",
  raid: "{user} raided with {amount} viewers.",
  cheer: "{user} cheered {amount}.",
  superchat: "{user} sent a Super Chat.",
  redemption: "{user} redeemed {text}.",
  membership: "{user} became a member.",
};

export function renderEventLine(kind: string, fields: { user: string; amount: string; text: string }): string {
  const template = EVENT_TEMPLATES[kind] ?? "{user}.";
  return template
    .replaceAll("{user}", fields.user || "Someone")
    .replaceAll("{amount}", fields.amount || "")
    .replaceAll("{text}", fields.text || "")
    .replace(/\s+/g, " ")
    .trim();
}

export function shouldSpeakEvent(input: { kind: string; platform: string; youtubeLive: boolean; enabled: boolean }): boolean {
  if (!input.enabled) return false;
  if (!EVENT_TEMPLATES[input.kind]) return false;
  if (input.platform === "youtube" && (input.kind === "membership" || input.kind === "sub") && !input.youtubeLive) return false;
  return true;
}

export interface GiftBatch {
  user: string;
  count: number;
  at: number;
}

/** Group gifted subs from the same person that arrive inside the window. */
export function addGift(batches: GiftBatch[], user: string, now: number, windowMs: number): { batches: GiftBatch[]; ready: GiftBatch[] } {
  const ready = batches.filter((batch) => now - batch.at >= windowMs);
  const open = batches.filter((batch) => now - batch.at < windowMs).map((batch) => ({ ...batch }));
  const existing = open.find((batch) => batch.user.toLowerCase() === user.toLowerCase());
  if (existing) existing.count += 1;
  else open.push({ user, count: 1, at: now });
  return { batches: open, ready };
}

export function giftLine(batch: GiftBatch): string {
  return batch.count === 1 ? `${batch.user} gifted a sub.` : `${batch.user} gifted ${batch.count} subs.`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
