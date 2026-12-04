import fs from "node:fs";
import path from "node:path";
import { ttsCardLayout, type BuiltinTtsSettings, type TtsCardLayout } from "../../shared/tts-builtin";

/** A card image larger than this is not served to the overlay. */
export const MAX_CARD_IMAGE_BYTES = 12 * 1024 * 1024;

export function imageFileAllowed(filePath: string): boolean {
  return [".png", ".jpg", ".jpeg", ".gif", ".webp"].includes(path.extname(filePath).toLowerCase());
}

export function imageMime(filePath: string): string {
  switch (path.extname(filePath).toLowerCase()) {
    case ".png":
      return "image/png";
    case ".gif":
      return "image/gif";
    case ".webp":
      return "image/webp";
    default:
      return "image/jpeg";
  }
}

export function cardImageReady(filePath: string): boolean {
  if (!filePath || !imageFileAllowed(filePath)) return false;
  try {
    const stat = fs.statSync(filePath);
    return stat.isFile() && stat.size > 0 && stat.size <= MAX_CARD_IMAGE_BYTES;
  } catch {
    return false;
  }
}

export function readCardImage(filePath: string): { mime: string; bytes: Buffer } | null {
  if (!cardImageReady(filePath)) return null;
  try {
    return { mime: imageMime(filePath), bytes: fs.readFileSync(filePath) };
  } catch {
    return null;
  }
}

export function layoutFor(settings: BuiltinTtsSettings): TtsCardLayout {
  return ttsCardLayout(settings, cardImageReady(settings.cardImagePath));
}
