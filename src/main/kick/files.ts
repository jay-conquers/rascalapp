import fs from "node:fs";
import path from "node:path";
import { readBrandEnv } from "../../shared/brand";
import { parseKickClient, parseKickRelay, parseKickTokens, type KickClientFile, type KickRelayFile, type KickTokens } from "../../shared/kick/account";
import { assertCanReplace, canDelete, markReplaced, readUserJson } from "../../shared/config-guard";
import { tightenFile, writePrivateJson } from "../../shared/private-file";

function files(dir: string): { client: string; tokens: string; relay: string } {
  return {
    client: path.join(dir, "kick-client.json"),
    tokens: path.join(dir, "kick-tokens.json"),
    relay: path.join(dir, "kick-relay.json"),
  };
}

export function loadKickClient(dir: string): KickClientFile {
  const paths = files(dir);
  tightenFile(paths.client);
  tightenFile(paths.tokens);
  tightenFile(paths.relay);
  const fromFile = parseKickClient(stored(paths.client, "no saved Kick app"));
  return {
    clientId: readBrandEnv("KICK_CLIENT_ID")?.trim() || fromFile.clientId,
    clientSecret: readBrandEnv("KICK_CLIENT_SECRET") ?? fromFile.clientSecret,
  };
}

export function saveKickClient(dir: string, client: KickClientFile): void {
  const previous = loadKickClient(dir);
  const clientId = client.clientId.trim();
  if (clientId && !/^[A-Za-z0-9_-]{8,80}$/.test(clientId)) throw new Error("That client ID does not look like a Kick client ID.");
  const file = files(dir).client;
  assertCanReplace(file);
  writePrivateJson(file, {
    clientId: clientId || previous.clientId,
    clientSecret: client.clientSecret || previous.clientSecret,
  });
  markReplaced(file);
}

export function loadKickTokens(dir: string): KickTokens | null {
  const file = files(dir).tokens;
  tightenFile(file);
  return parseKickTokens(stored(file, "a signed-out Kick session"));
}

export function saveKickTokens(dir: string, tokens: KickTokens): void {
  const file = files(dir).tokens;
  assertCanReplace(file);
  writePrivateJson(file, tokens);
  markReplaced(file);
}

export function clearKickTokens(dir: string): void {
  const file = files(dir).tokens;
  if (!canDelete(file)) return;
  try {
    fs.rmSync(file);
  } catch {
    // Already gone.
  }
}

export function loadKickRelay(dir: string): KickRelayFile {
  const file = files(dir).relay;
  tightenFile(file);
  const fromFile = parseKickRelay(stored(file, "no saved relay secret"));
  return { secret: readBrandEnv("KICK_RELAY_SECRET") ?? fromFile.secret };
}

export function saveKickRelay(dir: string, secret: string): void {
  const previous = loadKickRelay(dir);
  const next = secret.trim();
  if (next && next.length < 16) throw new Error("The relay secret should be at least 16 characters.");
  const file = files(dir).relay;
  assertCanReplace(file);
  writePrivateJson(file, { secret: next || previous.secret });
  markReplaced(file);
}

function stored(file: string, using: string): unknown {
  const read = readUserJson(file, { using });
  return read.kind === "ok" ? read.value : null;
}
