import fs from "node:fs";
import { sniffAudio } from "../../shared/chat-alert";
import { ALERT_CLIP_BYTES, alertClipKind, sniffImage, sniffVideo, type AlertClipKind } from "../../shared/alert-media";

export interface AlertClipFile {
  kind: AlertClipKind;
  mime: string;
  bytes: Buffer;
}

/** Read one local alert clip. The caller keeps the path; the page only receives an id. */
export function readAlertClip(filePath: string): AlertClipFile {
  const kind = alertClipKind(filePath);
  if (!kind) throw new Error("Choose a local audio, image, or video file.");
  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
  } catch {
    throw new Error("That alert file could not be read.");
  }
  const limit = ALERT_CLIP_BYTES[kind];
  if (!stat.isFile() || stat.size <= 0 || stat.size > limit) {
    throw new Error("That alert file is empty or too large.");
  }
  const bytes = fs.readFileSync(filePath);
  const mime = kind === "audio" ? sniffAudio(bytes) : kind === "image" ? sniffImage(bytes) : sniffVideo(bytes);
  if (!mime) throw new Error("That file does not match its type.");
  return { kind, mime, bytes };
}
