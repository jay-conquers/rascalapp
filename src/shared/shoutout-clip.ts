/**
 * Twitch Get Clips returns a clip page and a preview image.
 * It does not return a video file, so the overlay does not invent one.
 */
export interface HelixClipRecord {
  id?: string;
  url?: string;
  embed_url?: string;
  thumbnail_url?: string;
  video_url?: string;
}

export function clipPlayback(clip: HelixClipRecord): { playable: true; url: string } | { playable: false; reason: string } {
  const direct = directMedia(clip.video_url);
  if (direct) return { playable: true, url: direct };
  return {
    playable: false,
    reason: "Twitch's clip list gives a page address and a preview image, not a video file. The overlay does not guess a media address from that preview.",
  };
}

function directMedia(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    if (!/\.(mp4|webm)$/i.test(url.pathname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}
