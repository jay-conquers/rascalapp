import { chooseSinkRoute, sanitizeOutputDeviceId, type OutputDeviceList, type SinkRoute } from "../shared/audio-output";
import { chooseActionOutputDevice } from "../shared/action-sound";
import { sniffAudio } from "../shared/chat-alert";
import { listOutputDevices } from "./output-devices";

type SinkContext = AudioContext & { setSinkId?: (sinkId: string) => Promise<void> };
type SinkElement = HTMLAudioElement & { setSinkId?: (sinkId: string) => Promise<void> };

let context: AudioContext | null = null;
let chain: Promise<void> = Promise.resolve();

export type ActionSoundResult = "played" | "missing" | "not-audio";

/**
 * Plays one action sound. This is not the message chime and does not use its context,
 * so a chime cooldown cannot mute it and this playback cannot move the chime's device.
 */
export function playActionSound(input: {
  path: string;
  volume: number;
  outputDeviceId: string;
  readFile: (filePath: string) => Promise<Uint8Array | null>;
  listDevices?: () => Promise<OutputDeviceList>;
  play?: (bytes: Uint8Array, volume: number, deviceId: string) => Promise<void>;
}): Promise<ActionSoundResult> {
  const run = chain.then(() => playActionOnce(input));
  chain = run.then(() => undefined, () => undefined);
  return run;
}

async function playActionOnce(input: {
  path: string;
  volume: number;
  outputDeviceId: string;
  readFile: (filePath: string) => Promise<Uint8Array | null>;
  listDevices?: () => Promise<OutputDeviceList>;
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
  const list = await (input.listDevices ?? listOutputDevices)();
  const deviceId = chooseActionOutputDevice(input.outputDeviceId, "", list);
  const volume = Math.min(1, Math.max(0, input.volume));
  if (input.play) {
    await input.play(bytes, volume, deviceId);
    return "played";
  }
  await playOnOwnSink(bytes, volume, deviceId);
  return "played";
}

async function playOnOwnSink(bytes: Uint8Array, volume: number, deviceId: string): Promise<void> {
  const route = currentSinkRoute();
  if (route === "audio-element") {
    try {
      await playElement(bytes, volume, deviceId);
      return;
    } catch {
      // The same bytes still play through this player's own context.
    }
  }
  await playContext(bytes, volume, route === "audio-context" ? deviceId : "");
}

function currentSinkRoute(): SinkRoute {
  return chooseSinkRoute({
    audioContext: typeof AudioContext !== "undefined" && "setSinkId" in AudioContext.prototype,
    audioElement: typeof HTMLAudioElement !== "undefined" && "setSinkId" in HTMLAudioElement.prototype,
  });
}

async function playContext(bytes: Uint8Array, volume: number, deviceId: string): Promise<void> {
  const ctx = audioContext();
  if (ctx.state === "suspended") await ctx.resume();
  await routeContext(ctx, sanitizeOutputDeviceId(deviceId));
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

async function routeContext(ctx: AudioContext, deviceId: string): Promise<void> {
  const setSinkId = (ctx as SinkContext).setSinkId;
  if (typeof setSinkId !== "function") return;
  try {
    await setSinkId.call(ctx, deviceId);
  } catch {
    if (!deviceId) return;
    try {
      await setSinkId.call(ctx, "");
    } catch {
      // This context stays on the output it already has.
    }
  }
}

async function playElement(bytes: Uint8Array, volume: number, deviceId: string): Promise<void> {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  const url = URL.createObjectURL(new Blob([copy], { type: sniffAudio(bytes) ?? "application/octet-stream" }));
  const audio = new Audio();
  audio.preload = "auto";
  audio.src = url;
  audio.volume = volume;
  try {
    await routeElement(audio, sanitizeOutputDeviceId(deviceId));
    await audio.play();
    audio.addEventListener("ended", () => URL.revokeObjectURL(url), { once: true });
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

async function routeElement(audio: HTMLAudioElement, deviceId: string): Promise<void> {
  const setSinkId = (audio as SinkElement).setSinkId;
  if (typeof setSinkId !== "function") return;
  try {
    await setSinkId.call(audio, deviceId);
  } catch {
    if (!deviceId) return;
    try {
      await setSinkId.call(audio, "");
    } catch {
      // Playback continues on the default output.
    }
  }
}

function audioContext(): AudioContext {
  if (!context) context = new AudioContext();
  return context;
}
