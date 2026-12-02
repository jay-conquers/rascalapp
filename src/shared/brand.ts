/**
 * Product branding.
 *
 * The name in the window is Stream Cleric. Identifiers that existing installs
 * already persist stay on the historical rascal names: config and Electron
 * userData directories, the bundle id, the custom protocol, env vars, the
 * webhook signature header, portal cookies, health service names, the log
 * file, the default sound folder, Fly app and volume names, the desktop file
 * id, the executable name, and the window class. Overlay paths and ports stay
 * fixed so OBS sources keep working.
 */
export const brand = {
  displayName: "Stream Cleric",
  slug: "stream-cleric",
  /** Preload global. A valid identifier, separate from the hyphenated slug. */
  bridgeGlobal: "streamCleric",
  productName: "Stream Cleric",
  /** Windows taskbar id. Renaming it would orphan pinned shortcuts. */
  appId: "app.rascal.desktop",
  /** Linux XDG config directory: `~/.config/rascal`. */
  configDirName: "rascal",
  /**
   * Windows, macOS, and Linux Electron userData folder.
   * Kept as Rascal so settings on those systems, and downloaded TTS voices, stay put.
   */
  dataDirName: "Rascal",
  /** `RASCAL_<suffix>`. Existing shells and containers already set these. */
  envPrefix: "RASCAL",
  flyAppName: "rascal",
  flyAppFallback: "rascalapp",
  flyVolume: "rascal_bot_data",
  /** Identifies this app. YouTube page fetches keep a browser user agent separately. */
  userAgent: "StreamCleric",
  desktopFile: "rascal.desktop",
  executableName: "rascal",
  wmClass: "rascal",
  /** Loads the window. Also the scheme registered with the OS. */
  protocol: "rascal",
  logFile: "rascal.log",
  exportFile: "stream-cleric-bot-config.json",
  soundFolderName: "Rascal-Assets",
  packageName: "rascal",
  botPackageName: "@rascal/bot",
  healthService: "rascal",
  botHealthService: "rascal-bot",
  portalCookie: "rascal_portal",
  overlayPort: 4777,
  portalPort: 4788,
} as const;

/** Read `RASCAL_<suffix>`. An empty value is treated as unset. */
export function readBrandEnv(suffix: string): string | undefined {
  const value = process.env[`${brand.envPrefix}_${suffix}`];
  if (value !== undefined && value !== "") return value;
  return undefined;
}
