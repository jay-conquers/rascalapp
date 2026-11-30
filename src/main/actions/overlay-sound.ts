import { randomBytes } from "node:crypto";
import type { ServerResponse } from "node:http";
import type { OverlayServer } from "../server";

const PREFIXES = ["/overlay/action-sound/", "/overlay/action-clip/"];
const ID = /^[a-f0-9]{32}$/;
const TTL_MS = 180_000;
const MAX_HELD = 4;

interface HeldSound {
  bytes: Buffer;
  mime: string;
  expiresAt: number;
}

export interface ActionSoundFrame {
  type: "action-sound";
  id: string;
  volume: number;
}

/** Clips one desk is serving to its overlay. Another desk does not see them. */
export class ActionClips {
  private readonly held = new Map<string, HeldSound>();

  /** Keep sniffed audio for the overlay page. The id is not a file path. */
  hold(bytes: Uint8Array, mime: string): string {
    const now = Date.now();
    for (const [id, row] of this.held) {
      if (row.expiresAt <= now) this.held.delete(id);
    }
    while (this.held.size >= MAX_HELD) {
      const oldest = this.held.keys().next().value;
      if (!oldest) break;
      this.held.delete(oldest);
    }
    const id = randomBytes(16).toString("hex");
    this.held.set(id, { bytes: Buffer.from(bytes), mime, expiresAt: now + TTL_MS });
    return id;
  }

  register(server: OverlayServer): void {
    for (const prefix of PREFIXES) {
      server.registerPrefix("GET", prefix, (_req, res, url) => {
        this.write(res, url.pathname, prefix);
      });
    }
  }

  private write(res: ServerResponse, pathname: string, prefix: string): void {
    const id = actionSoundId(pathname, prefix);
    const row = id ? this.held.get(id) : undefined;
    if (!id || !row || row.expiresAt <= Date.now()) {
      if (id) this.held.delete(id);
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
}

export function actionSoundFrame(id: string, volume: number): ActionSoundFrame {
  const level = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0;
  return { type: "action-sound", id, volume: level };
}

function actionSoundId(pathname: string, prefix: string): string | null {
  let raw = pathname.slice(prefix.length);
  try {
    raw = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (raw.includes("/") || raw.includes("\\") || raw.includes("..")) return null;
  return ID.test(raw) ? raw : null;
}
