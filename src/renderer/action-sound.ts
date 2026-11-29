import { ACTION_SOUND_DEVICE } from "../shared/action-sound";
import { sniffAudio } from "../shared/chat-alert";

let context: AudioContext | null = null;
let chain: Promise<void> = Promise.resolve();

export type ActionSoundResult = "played" | "missing" | "not-audio";

/**
 * Plays one action sound for viewers.
 * The first try matches a redeem: an audio element with no sink id.
 * If that fails, this player's own audio context plays on the system default.
 * It does not use the message chime's context or the chime's output device.
 */
export function playActionSound(input: {
  path: string;
  volume: number;
  readFile: (filePath: string) => Promise<Uint8Array | null>;
  play?: (bytes: Uint8Array, volume: number, deviceId: string) => Promise<void>;
}): Promise<ActionSoundResult> {
  const run = chain.then(() => playActionOnce(input));
  chain = run.then(() => undefined, () => undefined);
  return run;
}

async function playActionOnce(input: {
  path: string;
  volume: number;
  readFile: (filePath: string) => Promise<Uint8Array | null>;
  play?: (bytes: Uint8Array, volume: number, deviceId: string) => Promise<void>;
}): Promise<ActionSoundResult> {
  let bytes: Uint8Array | null;
  try {
    bytes = await input.readFile(input.path);
  } catch {
    return "missing";
  }
  if (!bytes || bytes.byteLength === 0) return "missing";
  if (!sniffAudio(bytes)) return "not-audio";
  const volume = Math.min(1, Math.max(0, input.volume));
  if (input.play) {
    await input.play(bytes, volume, ACTION_SOUND_DEVICE);
    return "played";
  }
  await playForViewers(bytes, volume);
  return "played";
}

async function playForViewers(bytes: Uint8Array, volume: number): Promise<void> {
  try {
    await playElement(bytes, volume);
  } catch {
    await playContext(bytes, volume);
  }
}

async function playElement(bytes: Uint8Array, volume: number): Promise<void> {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  const url = URL.createObjectURL(new Blob([copy], { type: sniffAudio(bytes) ?? "application/octet-stream" }));
  const audio = new Audio();
  audio.preload = "auto";
  audio.src = url;
  audio.volume = volume;
  try {
    await audio.play();
    audio.addEventListener("ended", () => URL.revokeObjectURL(url), { once: true });
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

async function playContext(bytes: Uint8Array, volume: number): Promise<void> {
  const ctx = audioContext();
  if (ctx.state === "suspended") await ctx.resume();
  const gain = ctx.createGain();
  gain.gain.value = volume;
  gain.connect(ctx.destination);
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  const buffer = await ctx.decodeAudioData(copy);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(gain);
  source.start();
}

function audioContext(): AudioContext {
  if (!context) context = new AudioContext();
  return context;
}
