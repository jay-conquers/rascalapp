import {
  classifyLiteral,
  isAmbiguousIp,
  isBlockedHookName,
  isSingleLabel,
  literalAllowed,
  normalizeHost,
} from "./hook-host";
import { brand } from "./brand";

/**
 * https to a public name, or http for this machine.
 * Set the private flag to also allow http to an RFC1918 address or a
 * single-label name. Link-local, metadata, and non-canonical IP spellings stay blocked.
 * The connect path checks DNS again.
 */
export function checkHookUrl(value: string, allowPrivateHttp = false): string {
  if (webhookUrlProblem(value, allowPrivateHttp)) return "";
  return new URL(value.trim()).toString();
}

/** A sentence when the address cannot be called. Empty when it can. */
export function webhookUrlProblem(value: string, allowPrivateHttp = false): string {
  const text = value.trim();
  if (!text) return "A webhook needs an address.";
  if (text.length > 300) return "The address is too long.";
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return "That address is not a valid URL.";
  }
  if (url.username || url.password) return "The address cannot include a name or password.";
  if (url.protocol !== "http:" && url.protocol !== "https:") return "Use an https address.";
  const hostname = normalizeHost(url.hostname);
  if (!hostname || isBlockedHookName(hostname) || isAmbiguousIp(hostname)) return "That address is not allowed.";
  const literal = classifyLiteral(hostname);
  if (literal) {
    if (literalAllowed(literal, url.protocol, allowPrivateHttp)) return "";
    if (literal === "loopback") return "Use http://localhost or http://127.0.0.1 for this machine.";
    if (literal === "private") {
      return allowPrivateHttp ? "A private address has to use http." : `That address is on a private network, so ${brand.displayName} will not call it.`;
    }
    return "That address is not allowed.";
  }
  if (url.protocol === "https:") return "";
  if (hostname === "localhost") return "";
  if (allowPrivateHttp && isSingleLabel(hostname)) return "";
  return "Use https for that address. http is only for this machine.";
}

/** Origin and path only. Query strings stay out of logs. */
export function redactHookUrl(value: string): string {
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`;
  } catch {
    return "invalid url";
  }
}
