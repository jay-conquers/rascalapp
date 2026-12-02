import { mkdtempSync, readFileSync, existsSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { crc32, gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { normalizeMapping } from "../src/main/redeems/store";
import { installVerifiedArchive, TtsLibrary } from "../src/main/tts/delivery";
import { systemSpeechCommand } from "../src/main/tts/speak";
import { bytesMatch, md5Hex, parseVoiceCatalog, readVoiceInference } from "../src/shared/piper-voices";
import { extractArchive } from "../src/shared/safe-archive";
import {
  DEFAULT_BUILTIN_TTS,
  DEFAULT_TEMPLATES,
  giftLine,
  nextScales,
  normalizeBuiltinTts,
  redeemSpeechText,
  renderEventLine,
  shouldSpeakEvent,
  triggerAllowed,
} from "../src/shared/tts-builtin";

describe("Piper download", () => {
  it("refuses an archive whose checksum does not match and writes nothing", () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "cleric-piper-"));
    const dest = path.join(root, "piper");
    const result = installVerifiedArchive(Buffer.from("not the archive"), "piper_linux_x86_64.tar.gz", dest);
    expect(result.ok).toBe(false);
    expect(existsSync(dest)).toBe(false);
    rmSync(root, { recursive: true, force: true });
  });

  it("retries a failed download and then rejects a bad checksum", async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "cleric-piper-"));
    let calls = 0;
    const fetchImpl = (async () => {
      calls += 1;
      if (calls === 1) throw new Error("offline");
      return new Response(Uint8Array.from([1, 2, 3]));
    }) as typeof fetch;
    const library = new TtsLibrary(root, fetchImpl, "linux", "x64");
    const result = await library.installPiper();
    expect(result.ok).toBe(false);
    expect(calls).toBe(3);
    expect(library.view().message).toBe("The Piper download did not match the official checksum.");
    rmSync(root, { recursive: true, force: true });
  });
});

describe("archive extraction", () => {
  it("extracts a piper program and refuses a path that leaves the folder", () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "cleric-archive-"));
    const safe = path.join(root, "safe");
    const extracted = extractArchive(gzipSync(tar([{ name: "piper/piper", data: Buffer.from("bin") }])), safe, "tar.gz");
    expect(extracted.ok).toBe(true);
    expect(readFileSync(path.join(safe, "piper", "piper"), "utf8")).toBe("bin");

    const blocked = path.join(root, "blocked");
    const traversal = extractArchive(
      gzipSync(tar([
        { name: "piper/piper", data: Buffer.from("bin") },
        { name: "../outside.txt", data: Buffer.from("nope") },
      ])),
      blocked,
      "tar.gz",
    );
    expect(traversal.ok).toBe(false);
    expect(existsSync(path.join(root, "outside.txt"))).toBe(false);
    expect(existsSync(blocked)).toBe(false);

    const zipped = extractArchive(Buffer.concat([
      zipStored("piper/piper.exe", Buffer.from("bin")),
      zipStored("..\\outside.txt", Buffer.from("nope")),
    ]), path.join(root, "zip"), "zip");
    expect(zipped.ok).toBe(false);
    expect(existsSync(path.join(root, "outside.txt"))).toBe(false);

    const linked = extractArchive(gzipSync(tarLink("piper/lib.so", "lib.so.1")), path.join(root, "link"), "tar.gz");
    expect(linked.ok).toBe(true);
    const escaped = extractArchive(gzipSync(tarLink("piper/lib.so", "../outside")), path.join(root, "escape"), "tar.gz");
    expect(escaped.ok).toBe(false);
    expect(existsSync(path.join(root, "escape"))).toBe(false);
    rmSync(root, { recursive: true, force: true });
  });
});

describe("voice catalog", () => {
  it("reads a voice, its checksum, and the inference defaults", () => {
    const model = Buffer.from("test");
    const voices = parseVoiceCatalog({
      "en_US-lessac-medium": {
        name: "lessac",
        language: { code: "en_US", name_english: "English" },
        quality: "medium",
        speaker_id_map: { Calm: 0, Bright: 1 },
        files: {
          "en/en_US/lessac/medium/en_US-lessac-medium.onnx": { size_bytes: model.length, md5_digest: md5Hex(model) },
          "en/en_US/lessac/medium/en_US-lessac-medium.onnx.json": { size_bytes: 2, md5_digest: "ab" },
        },
      },
    });
    expect(voices[0]).toMatchObject({ id: "en_US-lessac-medium", language: "en_US", quality: "medium", speakers: ["Calm", "Bright"] });
    expect(bytesMatch(model, voices[0]!.model).ok).toBe(true);
    expect(bytesMatch(Buffer.from("nope"), voices[0]!.model).ok).toBe(false);
    expect(readVoiceInference({ inference: { length_scale: 0.9, noise_scale: 0.5, noise_w: 0.4 } })).toEqual({
      lengthScale: 0.9,
      noiseScale: 0.5,
      noiseW: 0.4,
    });
    const saved = { ...DEFAULT_BUILTIN_TTS, scalesCustom: true, lengthScale: 1.4 };
    expect(nextScales(saved, { lengthScale: 0.9, noiseScale: 0.5, noiseW: 0.4 }, false).lengthScale).toBe(1.4);
    expect(nextScales({ ...DEFAULT_BUILTIN_TTS, scalesCustom: false }, { lengthScale: 0.9, noiseScale: 0.5, noiseW: 0.4 }, false)).toMatchObject({
      lengthScale: 0.9,
      scalesCustom: false,
    });
    expect(normalizeBuiltinTts({ lengthScale: 1.2 }).scalesCustom).toBe(true);
    expect(normalizeBuiltinTts({}).scalesCustom).toBe(false);
  });
});

describe("thank-you editing", () => {
  it("uses an edited template and a platform toggle", () => {
    expect(renderEventLine("follow", { user: "Ace", amount: "", text: "" }, { ...DEFAULT_TEMPLATES, follow: "Thanks {name}" })).toBe("Thanks Ace");
    expect(giftLine({ user: "Ace", count: 3, at: 0 }, { ...DEFAULT_TEMPLATES, subgiftGroup: "{count} from {name}" })).toBe("3 from Ace");
    expect(triggerAllowed({ twitch: false, youtube: true, kick: true }, "twitch")).toBe(false);
    expect(shouldSpeakEvent({
      kind: "raid",
      platform: "kick",
      youtubeLive: false,
      enabled: true,
      platforms: { twitch: true, youtube: true, kick: false },
    })).toBe(false);
  });

  it("reads a reward only when it is mapped to speech and has text", () => {
    expect(redeemSpeechText("tts", "  hello ")).toBe("hello");
    expect(redeemSpeechText("tts", " ")).toBeNull();
    expect(redeemSpeechText("sound", "hello")).toBeNull();
    expect(normalizeMapping({ title: "Speak", action: "tts" }).action).toBe("tts");
  });
});

describe("system voice", () => {
  it("asks Windows SAPI to write a wav without putting the line in the script", () => {
    const command = systemSpeechCommand("win32", "C:\\temp\\line.wav", "hello there");
    expect(command?.args.join("\n")).toContain("SetOutputToWaveFile");
    expect(command?.args.join("\n")).toContain("System.Speech");
    expect(command?.args.join("\n")).not.toContain("hello there");
    expect(command?.stdin).toBe("hello there");
    expect(command?.env?.STREAMCLERIC_TTS_WAV).toBe("C:\\temp\\line.wav");
  });
});

function tar(entries: { name: string; data: Buffer }[]): Buffer {
  const parts: Buffer[] = [];
  for (const entry of entries) {
    parts.push(tarHeader(entry.name, entry.data.length));
    parts.push(entry.data);
    const pad = (512 - (entry.data.length % 512)) % 512;
    if (pad) parts.push(Buffer.alloc(pad));
  }
  parts.push(Buffer.alloc(1024));
  return Buffer.concat(parts);
}

function tarLink(name: string, target: string): Buffer {
  const header = tarHeader(name, 0);
  header[156] = "2".charCodeAt(0);
  header.write(target, 157, Math.min(target.length, 100), "utf8");
  header.fill(0x20, 148, 156);
  let sum = 0;
  for (const byte of header) sum += byte;
  header.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148);
  return Buffer.concat([header, Buffer.alloc(1024)]);
}

function tarHeader(name: string, size: number): Buffer {
  const header = Buffer.alloc(512);
  header.write(name, 0, Math.min(name.length, 100), "utf8");
  header.write("0000644\0", 100);
  header.write("0000000\0", 108);
  header.write("0000000\0", 116);
  header.write(`${size.toString(8).padStart(11, "0")}\0`, 124);
  header.write("00000000000\0", 136);
  header[156] = "0".charCodeAt(0);
  header.write("ustar\0", 257);
  header.write("00", 263);
  header.fill(0x20, 148, 156);
  let sum = 0;
  for (const byte of header) sum += byte;
  header.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148);
  return header;
}

function zipStored(name: string, data: Buffer): Buffer {
  const nameBytes = Buffer.from(name);
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(0, 8);
  header.writeUInt32LE(crc32(data), 14);
  header.writeUInt32LE(data.length, 18);
  header.writeUInt32LE(data.length, 22);
  header.writeUInt16LE(nameBytes.length, 26);
  return Buffer.concat([header, nameBytes, data]);
}
