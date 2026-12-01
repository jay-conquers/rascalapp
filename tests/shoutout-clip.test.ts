import { describe, expect, it } from "vitest";
import { clipPlayback } from "../src/shared/shoutout-clip";

describe("shoutout clips", () => {
  it("does not turn a Helix preview image into a video", () => {
    const clip = clipPlayback({
      id: "AwkwardHelplessSalmon",
      url: "https://clips.twitch.tv/AwkwardHelplessSalmon",
      embed_url: "https://clips.twitch.tv/embed?clip=AwkwardHelplessSalmon",
      thumbnail_url: "https://clips-media-assets2.twitch.tv/preview-480x272.jpg",
    });
    expect(clip).toEqual({
      playable: false,
      reason: "Twitch's clip list gives a page address and a preview image, not a video file. The overlay does not guess a media address from that preview.",
    });
  });

  it("plays only an https video file when one is actually provided", () => {
    expect(clipPlayback({ video_url: "https://example.com/clip.mp4" })).toEqual({
      playable: true,
      url: "https://example.com/clip.mp4",
    });
    expect(clipPlayback({ video_url: "http://example.com/clip.mp4" }).playable).toBe(false);
  });
});
