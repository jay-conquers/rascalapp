import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { playActionSound } from "../src/renderer/action-sound";
import { ACTION_SOUND_DEVICE } from "../src/shared/action-sound";
import { buildChimeWav } from "../src/shared/chat-alert";

describe("action sound device", () => {
  it("uses the redeem output, which is the system default, and not a chosen device", () => {
    expect(ACTION_SOUND_DEVICE).toBe("");
  });
});

describe("action sound playback", () => {
  it("plays sniffed audio on the system default and refuses a non-audio file", async () => {
    const wav = buildChimeWav();
    const played: { volume: number; deviceId: string }[] = [];
    expect(await playActionSound({
      path: "/tmp/rascal-action.wav",
      volume: 2,
      readFile: async () => wav,
      play: async (_bytes, volume, deviceId) => {
        played.push({ volume, deviceId });
      },
    })).toBe("played");
    expect(played).toEqual([{ volume: 1, deviceId: "" }]);

    const refused: string[] = [];
    expect(await playActionSound({
      path: "/tmp/notes.wav",
      volume: 0.4,
      readFile: async () => new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
      play: async () => {
        refused.push("played");
      },
    })).toBe("not-audio");
    expect(refused).toEqual([]);
    expect(await playActionSound({
      path: "/tmp/gone.wav",
      volume: 0.4,
      readFile: async () => null,
      play: async () => {
        refused.push("played");
      },
    })).toBe("missing");
  });

  it("does not use the message chime, a sink id, or the redeem alert socket", () => {
    const root = process.cwd();
    const player = readFileSync(path.join(root, "src/renderer/action-sound.ts"), "utf8");
    const chime = readFileSync(path.join(root, "src/renderer/chat-sound.ts"), "utf8");
    const overlay = readFileSync(path.join(root, "src/main/redeems/overlay-page.ts"), "utf8");
    const alerts = readFileSync(path.join(root, "src/main/redeems/engine.ts"), "utf8");
    const runner = readFileSync(path.join(root, "src/main/actions/runner.ts"), "utf8");
    const desk = readFileSync(path.join(root, "src/main/runtime-chat.ts"), "utf8");
    expect(player).not.toContain("playChatChime");
    expect(player).not.toContain("buildChimeWav");
    expect(player).not.toContain("setSinkId");
    expect(player).not.toContain("chatAlert");
    expect(player).toContain("new Audio()");
    expect(player).toContain("new AudioContext()");
    expect(overlay).toContain('document.createElement("audio")');
    expect(overlay).not.toContain("setSinkId");
    expect(chime).not.toContain("action-sound");
    expect(chime).not.toContain("playActionSound");
    expect(runner).not.toContain("playChatChime");
    expect(runner).not.toContain("chatAlert");
    expect(desk).not.toContain("chatAlert.outputDeviceId");
    expect(alerts).not.toContain("action-sound");
    expect(alerts).toContain('broadcast({ type: "alert-stop" }');
  });
});
