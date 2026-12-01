import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { espeakArgs, piperArgs, readSpeakerMap, speakerIdForName, type BuiltinTtsSettings } from "../../shared/tts-builtin";

export async function synthesizeLine(text: string, settings: BuiltinTtsSettings): Promise<{ wav: Buffer } | { error: string }> {
  if (settings.piperBin && settings.modelPath) {
    const spoken = await speakPiper(text, settings);
    if ("wav" in spoken) return spoken;
  }
  return speakEspeak(text);
}

async function speakPiper(text: string, settings: BuiltinTtsSettings): Promise<{ wav: Buffer } | { error: string }> {
  let speakerId: number | null = null;
  if (settings.speakerName) {
    const map = readSpeakerMap(readModelJson(settings.modelPath));
    speakerId = speakerIdForName(map, settings.speakerName);
    if (speakerId == null) return { error: `That voice has no speaker named ${settings.speakerName}.` };
  }
  const output = path.join(os.tmpdir(), `rascal-tts-${process.pid}-${Date.now()}.wav`);
  const args = piperArgs(settings, speakerId, output);
  const run = await runProcess(settings.piperBin, args, text);
  if ("error" in run) return run;
  try {
    const wav = fs.readFileSync(output);
    if (wav.length < 44) return { error: "Piper did not write audio." };
    return { wav };
  } catch {
    return { error: "Piper did not write audio." };
  } finally {
    fs.rmSync(output, { force: true });
  }
}

async function speakEspeak(text: string): Promise<{ wav: Buffer } | { error: string }> {
  const output = path.join(os.tmpdir(), `rascal-tts-${process.pid}-${Date.now()}.wav`);
  const bin = (await runProcess("espeak-ng", espeakArgs(output), text)).error
    ? await runProcess("espeak", espeakArgs(output), text)
    : { error: "" };
  if ("error" in bin && bin.error) return { error: "No Piper voice is ready, and espeak is not installed." };
  try {
    const wav = fs.readFileSync(output);
    if (wav.length < 44) return { error: "espeak did not write audio." };
    return { wav };
  } catch {
    return { error: "espeak did not write audio." };
  } finally {
    fs.rmSync(output, { force: true });
  }
}

function readModelJson(modelPath: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(`${modelPath}.json`, "utf8")) as unknown;
  } catch {
    return null;
  }
}

function runProcess(bin: string, args: string[], text: string): Promise<{ error: string }> {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(bin, args, { stdio: ["pipe", "ignore", "pipe"] });
    } catch {
      resolve({ error: "missing" });
      return;
    }
    let failed = "";
    child.on("error", () => resolve({ error: "missing" }));
    child.stderr?.on("data", (chunk: Buffer) => {
      failed += chunk.toString("utf8");
    });
    child.on("close", (code) => {
      if (code === 0) resolve({ error: "" });
      else resolve({ error: failed.trim().slice(0, 200) || "Speech failed." });
    });
    child.stdin?.end(text);
  });
}
