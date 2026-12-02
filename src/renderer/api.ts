import type { StreamClericApi } from "../shared/api";

/** What this window can do that a future browser client may not. */
export interface WindowCapabilities {
  /** Local file dialog. The path field stays; Browse is the desktop control. */
  filePicker: boolean;
  /** Pin this window above others. */
  alwaysOnTop: boolean;
  /** A TTS service on this computer, including global shortcuts. */
  localTts: boolean;
  /** Embedded bot versus a server bot, including the admin token. */
  botLink: boolean;
}

export const desktopCapabilities: WindowCapabilities = {
  filePicker: true,
  alwaysOnTop: true,
  localTts: true,
  botLink: true,
};

export type WindowClient = StreamClericApi & { capabilities: WindowCapabilities };

export function clientFrom(bridge: StreamClericApi, capabilities: WindowCapabilities): WindowClient {
  return { ...bridge, capabilities };
}

/** Desktop client. Wraps the preload bridge. Null until that bridge exists. */
export function api(): WindowClient | null {
  if (typeof window === "undefined") return null;
  const bridge = window.streamCleric;
  if (!bridge) return null;
  return clientFrom(bridge, desktopCapabilities);
}

/**
 * Desktop-only controls stay on screen until a client says the capability is off.
 * A missing bridge, while the window is still starting, does not hide them.
 */
export function allows(capabilities: WindowCapabilities | null | undefined, name: keyof WindowCapabilities): boolean {
  if (!capabilities) return true;
  return capabilities[name];
}
