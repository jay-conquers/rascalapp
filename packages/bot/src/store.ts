import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { readBrandEnv } from "../../../src/shared/brand.ts";
import { parseKickClient, parseKickRelay, parseKickTokens, type KickClientFile, type KickRelayFile, type KickTokens } from "../../../src/shared/kick/account.ts";
import { assertCanReplace, canDelete, markReplaced, readUserJson } from "../../../src/shared/config-guard.ts";
import { tightenFile, writePrivateJson } from "../../../src/shared/private-file.ts";
import { normalizeEnabledIds } from "../../../src/shared/platform/selection.ts";
import { normalizeBotFile, type BotFile } from "./model.ts";
import { asRecord } from "../../../src/shared/record.ts";

export interface BotTokens {
  clientId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  scopes: string[];
  userId: string;
  login: string;
}

export interface YoutubeBotTokens {
  clientId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  scopes: string[];
  channelId: string;
  title: string;
}

export interface GoogleClientFile {
  clientId: string;
  clientSecret: string;
}

export interface BotSecrets {
  apiKey: string;
  sessionSecret: string;
  seJwt: string;
}

export class BotStore {
  readonly configFile: string;
  readonly tokenFile: string;
  readonly secretFile: string;
  readonly youtubeTokenFile: string;
  readonly deskTwitchTokenFile: string;
  readonly deskYoutubeTokenFile: string;
  readonly googleClientFile: string;
  readonly kickClientFile: string;
  readonly kickTokenFile: string;
  readonly kickRelayFile: string;
  readonly enabledPlatformsFile: string;

  constructor(dir: string) {
    this.configFile = path.join(dir, "bot.json");
    this.tokenFile = path.join(dir, "bot-tokens.json");
    this.secretFile = path.join(dir, "bot-secrets.json");
    this.youtubeTokenFile = path.join(dir, "bot-youtube-tokens.json");
    this.deskTwitchTokenFile = path.join(dir, "tokens.json");
    this.deskYoutubeTokenFile = path.join(dir, "youtube-tokens.json");
    this.googleClientFile = path.join(dir, "google-client.json");
    this.kickClientFile = path.join(dir, "kick-client.json");
    this.kickTokenFile = path.join(dir, "kick-tokens.json");
    this.kickRelayFile = path.join(dir, "kick-relay.json");
    this.enabledPlatformsFile = path.join(dir, "enabled-platforms.json");
    tightenFile(this.kickClientFile);
    tightenFile(this.kickTokenFile);
    tightenFile(this.kickRelayFile);
  }

  /**
   * Null means the bot was never told to hide a platform, so every registered
   * platform stays connected. A saved list is what the desk last chose.
   */
  loadEnabledPlatforms(): string[] | null {
    const row = asRecord(stored(this.enabledPlatformsFile, "every platform turned on"));
    if (!row || !Array.isArray(row.enabled)) return null;
    const enabled = normalizeEnabledIds(row.enabled.filter((id): id is string => typeof id === "string"));
    return enabled.length > 0 ? enabled : ["twitch"];
  }

  saveEnabledPlatforms(ids: readonly string[]): void {
    replaceJson(this.enabledPlatformsFile, { enabled: [...ids] });
  }

  loadConfig(): BotFile {
    return normalizeBotFile(stored(this.configFile, "a fresh bot setup"));
  }

  saveConfig(file: BotFile): BotFile {
    const next = normalizeBotFile(file);
    replaceJson(this.configFile, next);
    return next;
  }

  loadTokens(): BotTokens | null {
    return this.loadTokenRecord(stored(this.tokenFile, "a signed-out bot"));
  }

  private loadTokenRecord(value: unknown): BotTokens | null {
    const row = asRecord(value);
    if (!row || typeof row.accessToken !== "string" || typeof row.refreshToken !== "string") return null;
    return {
      clientId: typeof row.clientId === "string" ? row.clientId : "",
      accessToken: row.accessToken,
      refreshToken: row.refreshToken,
      expiresAt: typeof row.expiresAt === "number" ? row.expiresAt : 0,
      scopes: Array.isArray(row.scopes) ? row.scopes.filter((item): item is string => typeof item === "string") : [],
      userId: typeof row.userId === "string" ? row.userId : "",
      login: typeof row.login === "string" ? row.login : "",
    };
  }

  saveTokens(tokens: BotTokens): void {
    replaceJson(this.tokenFile, tokens);
  }

  clearTokens(): void {
    removeStored(this.tokenFile);
  }

  loadYoutubeTokens(): YoutubeBotTokens | null {
    return readYoutubeTokens(stored(this.youtubeTokenFile, "a signed-out bot"));
  }

  saveYoutubeTokens(tokens: YoutubeBotTokens): void {
    replaceJson(this.youtubeTokenFile, tokens);
  }

  clearYoutubeTokens(): void {
    removeStored(this.youtubeTokenFile);
  }

  loadDeskTwitchTokens(): BotTokens | null {
    return this.loadTokenRecord(stored(this.deskTwitchTokenFile, "a signed-out session"));
  }

  saveDeskTwitchTokens(tokens: BotTokens): void {
    replaceJson(this.deskTwitchTokenFile, tokens);
  }

  loadDeskYoutubeTokens(): YoutubeBotTokens | null {
    return readYoutubeTokens(stored(this.deskYoutubeTokenFile, "a signed-out session"));
  }

  saveDeskYoutubeTokens(tokens: YoutubeBotTokens): void {
    replaceJson(this.deskYoutubeTokenFile, tokens);
  }

  clearDeskYoutubeTokens(): void {
    removeStored(this.deskYoutubeTokenFile);
  }

  loadGoogleClient(): GoogleClientFile {
    const row = asRecord(stored(this.googleClientFile, "no saved Google client"));
    return {
      clientId: typeof row?.clientId === "string" ? row.clientId.trim() : "",
      clientSecret: typeof row?.clientSecret === "string" ? row.clientSecret : "",
    };
  }

  saveGoogleClient(client: GoogleClientFile): void {
    const previous = this.loadGoogleClient();
    replaceJson(this.googleClientFile, {
      clientId: client.clientId.trim(),
      clientSecret: client.clientSecret || previous.clientSecret,
    });
  }

  loadKickClient(): KickClientFile {
    const fromFile = parseKickClient(stored(this.kickClientFile, "no saved Kick app"));
    return {
      clientId: readBrandEnv("KICK_CLIENT_ID")?.trim() || fromFile.clientId,
      clientSecret: readBrandEnv("KICK_CLIENT_SECRET") ?? fromFile.clientSecret,
    };
  }

  loadKickTokens(): KickTokens | null {
    return parseKickTokens(stored(this.kickTokenFile, "a signed-out Kick session"));
  }

  saveKickTokens(tokens: KickTokens): void {
    replaceJson(this.kickTokenFile, tokens);
  }

  clearKickTokens(): void {
    removeStored(this.kickTokenFile);
  }

  loadKickRelay(): KickRelayFile {
    const fromFile = parseKickRelay(stored(this.kickRelayFile, "no saved relay secret"));
    const secret = readBrandEnv("KICK_RELAY_SECRET") ?? fromFile.secret;
    return { secret };
  }

  /** The desktop stores the relay address in settings.json. An env value wins. */
  loadKickRelayUrl(): string {
    const fromEnv = readBrandEnv("KICK_RELAY_URL")?.trim();
    if (fromEnv) return fromEnv;
    const settings = asRecord(stored(path.join(path.dirname(this.configFile), "settings.json"), "no saved relay address"));
    return typeof settings?.kickRelayUrl === "string" ? settings.kickRelayUrl.trim() : "";
  }

  loadSecrets(): BotSecrets {
    const read = readUserJson(this.secretFile, { using: "a new bot key for this session" });
    const row = read.kind === "ok" ? asRecord(read.value) : null;
    const apiKey = secretFromEnv("BOT_API_KEY") || (typeof row?.apiKey === "string" && row.apiKey.length >= 16 ? row.apiKey : generateSecret());
    const sessionSecret =
      secretFromEnv("BOT_SESSION_SECRET") ||
      (typeof row?.sessionSecret === "string" && row.sessionSecret.length >= 16 ? row.sessionSecret : generateSecret());
    const seJwt = typeof row?.seJwt === "string" ? row.seJwt : "";
    const secrets = { apiKey, sessionSecret, seJwt };
    const changed = !row || row.apiKey !== apiKey || row.sessionSecret !== sessionSecret;
    const blocked = read.kind === "blocked" || (read.kind === "corrupt" && read.backupPath === null);
    if (changed && !blocked) replaceJson(this.secretFile, secrets);
    return secrets;
  }

  saveSecrets(secrets: BotSecrets): void {
    replaceJson(this.secretFile, secrets);
  }
}

function stored(file: string, using: string): unknown {
  const read = readUserJson(file, { using });
  return read.kind === "ok" ? read.value : null;
}

function replaceJson(file: string, value: unknown): void {
  assertCanReplace(file);
  writePrivateJson(file, value);
  markReplaced(file);
}

function removeStored(file: string): void {
  if (!canDelete(file)) return;
  try {
    fs.rmSync(file);
  } catch {
    // Already gone.
  }
}

function secretFromEnv(suffix: string): string {
  const value = readBrandEnv(suffix)?.trim() ?? "";
  return value.length >= 16 ? value : "";
}

export function generateSecret(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function readYoutubeTokens(value: unknown): YoutubeBotTokens | null {
  const row = asRecord(value);
  if (!row || typeof row.accessToken !== "string" || typeof row.refreshToken !== "string") return null;
  return {
    clientId: typeof row.clientId === "string" ? row.clientId : "",
    accessToken: row.accessToken,
    refreshToken: row.refreshToken,
    expiresAt: typeof row.expiresAt === "number" ? row.expiresAt : 0,
    scopes: Array.isArray(row.scopes) ? row.scopes.filter((item): item is string => typeof item === "string") : [],
    channelId: typeof row.channelId === "string" ? row.channelId : "",
    title: typeof row.title === "string" ? row.title : "",
  };
}

