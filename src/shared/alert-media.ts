export type AlertClipKind = "audio" | "image" | "video";

export const ALERT_CLIP_BYTES: Record<AlertClipKind, number> = {
  audio: 2_000_000,
  image: 5_000_000,
  video: 16_000_000,
};

const AUDIO_EXT = /\.(wav|mp3|ogg|flac|m4a|aac)$/i;
const IMAGE_EXT = /\.(png|jpe?g|gif|webp)$/i;
const VIDEO_EXT = /\.(mp4|webm|m4v|mov)$/i;

function ascii(bytes: Uint8Array, start: number, end: number): string {
  let text = "";
  for (let i = start; i < end && i < bytes.length; i += 1) text += String.fromCharCode(bytes[i] ?? 0);
  return text;
}

/** Absolute local path with an allowed extension. URLs and parent segments are refused. */
export function alertClipKind(filePath: string): AlertClipKind | null {
  const text = filePath.trim();
  if (!text || text.length > 500 || text.includes("\0")) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) return null;
  if (text.includes("..")) return null;
  if (!(text.startsWith("/") || /^[A-Za-z]:[\\/]/.test(text))) return null;
  if (AUDIO_EXT.test(text)) return "audio";
  if (IMAGE_EXT.test(text)) return "image";
  if (VIDEO_EXT.test(text)) return "video";
  return null;
}

export function sniffImage(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0x89 && ascii(bytes, 1, 4) === "PNG") return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  const gif = ascii(bytes, 0, 6);
  if (gif === "GIF87a" || gif === "GIF89a") return "image/gif";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return "image/webp";
  return null;
}

export function sniffVideo(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return "video/webm";
  if (ascii(bytes, 4, 8) === "ftyp") {
    const brand = ascii(bytes, 8, 12);
    if (brand === "M4A ") return null;
    return "video/mp4";
  }
  return null;
}
