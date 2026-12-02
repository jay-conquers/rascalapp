/**
 * Product branding for Stream Cleric.
 *
 * `legacy` is the previous names this process still understands. Startup copies
 * those directories into the locations below. `readBrandEnv` prefers
 * `STREAMCLERIC_<suffix>` and, when that is unset, reads `RASCAL_<suffix>`.
 * The container entrypoint repeats that environment fallback before the bot
 * bundle starts. Overlay and portal ports stay fixed so existing OBS sources
 * keep working.
 */
export const brand = {
  displayName: "Stream Cleric",
  slug: "stream-cleric",
  /** Preload global. A valid identifier, separate from the hyphenated slug. */
  bridgeGlobal: "streamCleric",
  productName: "Stream Cleric",
  /** Windows taskbar id. The same value is `appId` in electron-builder.yml. */
  appId: "app.streamcleric.desktop",
  /** Linux XDG config directory: `~/.config/stream-cleric`. */
  configDirName: "stream-cleric",
  /**
   * Electron userData. On Windows and macOS this is also the config directory
   * (`%APPDATA%\Stream Cleric`, `~/Library/Application Support/Stream Cleric`).
   * On Linux it stays `~/.config/Stream Cleric`, separate from the XDG config dir.
   */
  dataDirName: "Stream Cleric",
  /** `STREAMCLERIC_<suffix>`. */
  envPrefix: "STREAMCLERIC",
  flyAppName: "stream-cleric",
  flyAppFallback: "streamcleric",
  flyVolume: "stream_cleric_bot_data",
  /** Identifies this app. YouTube page fetches keep a browser user agent separately. */
  userAgent: "StreamCleric",
  desktopFile: "stream-cleric.desktop",
  executableName: "stream-cleric",
  wmClass: "stream-cleric",
  /** Loads the window. Also the scheme registered with the OS. */
  protocol: "stream-cleric",
  logFile: "stream-cleric.log",
  exportFile: "stream-cleric-bot-config.json",
  soundFolderName: "StreamCleric-Assets",
  packageName: "stream-cleric",
  botPackageName: "@stream-cleric/bot",
  relayPackageName: "@stream-cleric/relay",
  healthService: "stream-cleric",
  botHealthService: "stream-cleric-bot",
  portalCookie: "stream_cleric_portal",
  /** HMAC header on a chat-hook body. The previous header is sent as well. */
  signatureHeader: "x-stream-cleric-signature",
  dockerBotImage: "stream-cleric-bot",
  dockerRelayImage: "stream-cleric-relay",
  overlayPort: 4777,
  portalPort: 4788,
  /**
   * Previous names. Used to find data and environment variables from before
   * the rename. Do not use these for anything a new install creates.
   */
  legacy: {
    configDirName: "rascal",
    dataDirName: "Rascal",
    envPrefix: "RASCAL",
    soundFolderName: "Rascal-Assets",
    logFile: "rascal.log",
    signatureHeader: "x-rascal-signature",
  },
} as const;

/** Read `STREAMCLERIC_<suffix>`, then `RASCAL_<suffix>`. An empty value is treated as unset. */
export function readBrandEnv(suffix: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const current = env[`${brand.envPrefix}_${suffix}`];
  if (current !== undefined && current !== "") return current;
  const previous = env[`${brand.legacy.envPrefix}_${suffix}`];
  if (previous !== undefined && previous !== "") return previous;
  return undefined;
}

/** True when the brand env var is the string `1`. The new name wins over the previous one. */
export function readBrandEnvFlag(suffix: string, env: NodeJS.ProcessEnv = process.env): boolean {
  return readBrandEnv(suffix, env) === "1";
}
