import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { playActionSound } from "../src/renderer/action-sound";
import { chooseActionOutputDevice } from "../src/shared/action-sound";
import { buildChimeWav } from "../src/shared/chat-alert";

const quiet = { ok: false, choices: [], labelsHidden: false };

describe("action sound device", () => {
  it("uses the action device, then the chime device, then the system default", () => {
    expect(chooseActionOutputDevice("headphones", "desk-speakers", quiet)).toBe("headphones");
    expect(chooseActionOutputDevice("", "desk-speakers", quiet)).toBe("desk-speakers");
    expect(chooseActionOutputDevice("bad\u0000id", "desk-speakers", quiet)).toBe("desk-speakers");
    expect(chooseActionOutputDevice("", "", quiet)).toBe("");
  });

  it("drops an unplugged device and keeps a saved id when the list cannot be read", () => {
    const list = { ok: true, choices: [{ deviceId: "speakers", label: "Speakers", unlabeled: false }], labelsHidden: false };
    expect(chooseActionOutputDevice("headphones", "desk-speakers", list)).toBe("");
    expect(chooseActionOutputDevice("speakers", "desk-speakers", list)).toBe("speakers");
    expect(chooseActionOutputDevice("headphones", "", quiet)).toBe("headphones");
  });
});

describe("action sound playback", () => {
  it("plays sniffed audio on the resolved device and refuses a non-audio file", async () => {
    const wav = buildChimeWav();
    const played: { volume: number; deviceId: string }[] = [];
    const list = async () => ({
      ok: true,
      choices: [{ deviceId: "speakers", label: "Speakers", unlabeled: false }],
      labelsHidden: false,
    });
    expect(await playActionSound({
      path: "/tmp/rascal-action.wav",
      volume: 2,
      outputDeviceId: "missing",
      readFile: async () => wav,
      listDevices: list,
      play: async (_bytes, volume, deviceId) => {
        played.push({ volume, deviceId });
      },
    })).toBe("played");
    expect(played).toEqual([{ volume: 1, deviceId: "" }]);

    const refused: string[] = [];
    expect(await playActionSound({
      path: "/tmp/notes.wav",
      volume: 0.4,
      outputDeviceId: "speakers",
      readFile: async () => new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
      listDevices: list,
      play: async () => {
        refused.push("played");
      },
    })).toBe("not-audio");
    expect(refused).toEqual([]);
    expect(await playActionSound({
      path: "/tmp/gone.wav",
      volume: 0.4,
      outputDeviceId: "speakers",
      readFile: async () => null,
      play: async () => {
        refused.push("played");
      },
    })).toBe("missing");
  });

  it("does not call the message chime or the redeem alert socket", () => {
    const root = process.cwd();
    const player = readFileSync(path.join(root, "src/renderer/action-sound.ts"), "utf8");
    const chime = readFileSync(path.join(root, "src/renderer/chat-sound.ts"), "utf8");
    const alerts = readFileSync(path.join(root, "src/main/redeems/engine.ts"), "utf8");
    const runner = readFileSync(path.join(root, "src/main/actions/runner.ts"), "utf8");
    expect(player).not.toContain("playChatChime");
    expect(player).not.toContain("buildChimeWav");
    expect(chime).not.toContain("action-sound");
    expect(chime).not.toContain("playActionSound");
    expect(runner).not.toContain("playChatChime");
    expect(alerts).not.toContain("action-sound");
    expect(alerts).toContain('broadcast({ type: "alert-stop" }');
  });
});
