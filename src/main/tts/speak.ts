import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { espeakArgs, piperArgs, readSpeakerMap, speakerIdForName, type BuiltinTtsSettings } from "../../shared/tts-builtin";

export interface SpeechEngine {
  speak(text: string, settings: BuiltinTtsSettings): Promise<{ wav: Buffer } | { error: string }>;
}

export async function synthesizeLine(text: string, settings: BuiltinTtsSettings): Promise<{ wav: Buffer } | { error: string }> {
  if (settings.engine === "espeak") return speakEspeak(text);
  if (settings.engine === "system") {
    const system = await speakSystem(text);
    if ("wav" in system) return system;
  }
  if (settings.piperBin && settings.modelPath) {
    const spoken = await speakPiper(text, settings);
    if ("wav" in spoken) return spoken;
  }
  return speakEspeak(text);
}

/** Windows reads the line from stdin so the text is never part of the PowerShell script. */
export const WINDOWS_SPEECH_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "Add-Type -AssemblyName System.Speech",
  "$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer",
  "$synth.SetOutputToWaveFile($env:STREAMCLERIC_TTS_WAV)",
  "$reader = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), [Text.Encoding]::UTF8)",
  "$synth.Speak($reader.ReadToEnd())",
  "$synth.Dispose()",
].join("\n");

export function systemSpeechCommand(platform: NodeJS.Platform, wavPath: string, text: string): { bin: string; args: string[]; stdin: string; output: string; env?: Record<string, string> } | null {
  if (platform === "win32") {
    return {
      bin: "powershell.exe",
      args: ["-NoProfile", "-NonInteractive", "-Command", WINDOWS_SPEECH_SCRIPT],
      stdin: text,
      output: wavPath,
      env: { STREAMCLERIC_TTS_WAV: wavPath },
    };
  }
  if (platform === "darwin") {
    const output = wavPath.replace(/\.wav$/, ".aiff");
    return { bin: "say", args: ["-o", output, text], stdin: "", output };
  }
  if (platform === "linux") return { bin: "spd-say", args: ["-w", "-e", wavPath, text], stdin: "", output: wavPath };
  return null;
}

async function speakSystem(text: string): Promise<{ wav: Buffer } | { error: string }> {
  const output = path.join(os.tmpdir(), `stream-cleric-tts-system-${process.pid}-${Date.now()}.wav`);
  const command = systemSpeechCommand(process.platform, output, text);
  if (!command) return { error: "This system voice cannot write a file for the overlay." };
  const run = await runProcess(command.bin, command.args, command.stdin, command.env);
  if (run.error) return { error: "System voice is not available." };
  try {
    const wav = fs.readFileSync(command.output);
    if (wav.length < 44) return { error: "System voice did not write audio." };
    return { wav };
  } catch {
    return { error: "System voice did not write audio." };
  } finally {
    fs.rmSync(output, { force: true });
    fs.rmSync(command.output, { force: true });
  }
}

async function speakPiper(text: string, settings: BuiltinTtsSettings): Promise<{ wav: Buffer } | { error: string }> {
  let speakerId: number | null = null;
  if (settings.speakerName) {
    const map = readSpeakerMap(readModelJson(settings.modelPath));
    speakerId = speakerIdForName(map, settings.speakerName);
    if (speakerId == null) return { error: `That voice has no speaker named ${settings.speakerName}.` };
  }
  const output = path.join(os.tmpdir(), `stream-cleric-tts-${process.pid}-${Date.now()}.wav`);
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
  const output = path.join(os.tmpdir(), `stream-cleric-tts-${process.pid}-${Date.now()}.wav`);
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

function runProcess(bin: string, args: string[], text: string, env?: Record<string, string>): Promise<{ error: string }> {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(bin, args, { stdio: ["pipe", "ignore", "pipe"], env: env ? { ...process.env, ...env } : process.env });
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
