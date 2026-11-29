import { randomBytes } from "node:crypto";
import type { ServerResponse } from "node:http";
import type { OverlayServer } from "../server";

const PREFIX = "/overlay/action-sound/";
const ID = /^[a-f0-9]{32}$/;
const TTL_MS = 60_000;
const MAX_HELD = 8;

interface HeldSound {
  bytes: Buffer;
  mime: string;
  expiresAt: number;
}

const held = new Map<string, HeldSound>();

export interface ActionSoundFrame {
  type: "action-sound";
  id: string;
  volume: number;
}

/** Keep sniffed audio for the overlay page. The id is not a file path. */
export function holdActionSound(bytes: Uint8Array, mime: string): string {
  const now = Date.now();
  for (const [id, row] of held) {
    if (row.expiresAt <= now) held.delete(id);
  }
  while (held.size >= MAX_HELD) {
    const oldest = held.keys().next().value;
    if (!oldest) break;
    held.delete(oldest);
  }
  const id = randomBytes(16).toString("hex");
  held.set(id, { bytes: Buffer.from(bytes), mime, expiresAt: now + TTL_MS });
  return id;
}

export function actionSoundFrame(id: string, volume: number): ActionSoundFrame {
  const level = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0;
  return { type: "action-sound", id, volume: level };
}

export function registerActionSoundRoute(server: OverlayServer): void {
  server.registerPrefix("GET", PREFIX, (_req, res, url) => {
    writeActionSound(res, url.pathname);
  });
}

function writeActionSound(res: ServerResponse, pathname: string): void {
  const id = actionSoundId(pathname);
  const row = id ? held.get(id) : undefined;
  if (!id || !row || row.expiresAt <= Date.now()) {
    if (id) held.delete(id);
    res.writeHead(404, { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end();
    return;
  }
  res.writeHead(200, {
    "Content-Type": row.mime,
    "Content-Length": row.bytes.length,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(row.bytes);
}

function actionSoundId(pathname: string): string | null {
  let raw = pathname.slice(PREFIX.length);
  try {
    raw = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (raw.includes("/") || raw.includes("\\") || raw.includes("..")) return null;
  return ID.test(raw) ? raw : null;
}
