import dns from "node:dns";
import {
  chooseHookAddress,
  classifyIp,
  classifyLiteral,
  ipVersion,
  isAmbiguousIp,
  isBlockedHookName,
  isSingleLabel,
  literalAllowed,
  normalizeHost,
  type IpClass,
  type ResolvedAddress,
} from "../../../src/shared/hook-host.ts";

export {
  chooseHookAddress,
  classifyIp,
  classifyLiteral,
  ipVersion,
  isAmbiguousIp,
  isBlockedHookName,
  isSingleLabel,
  literalAllowed,
  normalizeHost,
};
export type { IpClass, ResolvedAddress };

export async function resolveHookHost(
  hostname: string,
  lookup?: (hostname: string) => Promise<ResolvedAddress[]>,
): Promise<ResolvedAddress[]> {
  const host = normalizeHost(hostname);
  if (!host || isBlockedHookName(host) || isAmbiguousIp(host)) return [];
  const version = ipVersion(host);
  if (version === 4 || version === 6) return [{ address: host, family: version }];
  return (lookup ?? defaultLookup)(host);
}

async function defaultLookup(hostname: string): Promise<ResolvedAddress[]> {
  const rows = await dns.promises.lookup(hostname, { all: true, verbatim: true });
  return rows.map((row) => ({ address: row.address, family: row.family === 6 ? 6 : 4 }));
}
