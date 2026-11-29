import { createHmac } from "node:crypto";
import { secretsMatch } from "./kick/signature";
import { sanitizeEventText, streamEventId, type StreamAmount, type StreamEvent } from "./stream-event";

/**
 * Ko-fi and Fourthwall payments, after the relay has checked the request.
 * Synthetic field names follow the published descriptions. A captured webhook
 * can replace the fixtures without changing the desktop later.
 * Email, tokens, and the raw body never leave this module.
 */

export interface DonationNotice {
  v: 1;
  sourceId: string;
  provider: "kofi" | "fourthwall";
  displayName: string;
  text: string;
  currency: string;
  minor: number | null;
  display: string;
  test: boolean;
}

export type DonationParse =
  | { status: 400 | 401; notice: null }
  | { status: 200; notice: DonationNotice | null };

/** Digits with at most two decimal places. "3.5" and "3.50" are 350 minor units. */
export function decimalMinor(token: string): { minor: number; display: string } | null {
  const text = token.trim();
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(text)) return null;
  const [whole, frac = ""] = text.split(".");
  if (whole.length > 1 && whole.startsWith("0")) return null;
  const cents = Number((frac + "00").slice(0, 2));
  const minor = Number(whole) * 100 + cents;
  if (!Number.isSafeInteger(minor)) return null;
  return { minor, display: `${whole}.${(frac + "00").slice(0, 2)}` };
}

export function parseKofiWebhook(rawBody: string, contentType: string, token: string): DonationParse {
  if (!token) return { status: 401, notice: null };
  const payload = kofiJson(rawBody, contentType);
  if (!payload) return { status: 400, notice: null };
  const presented = jsonStringField(payload, "verification_token");
  if (!presented || !secretsMatch(presented, token)) return { status: 401, notice: null };
  const type = jsonStringField(payload, "type");
  const sourceId = jsonStringField(payload, "message_id");
  if (type === "Shop Order" || type === "Commission") return { status: 200, notice: null };
  const firstSub = jsonBooleanField(payload, "is_first_subscription_payment");
  const wanted = type === "Donation" || (type === "Subscription" && firstSub === true);
  if (!wanted || !sourceId) return { status: 200, notice: null };
  const amountToken = jsonNumberToken(payload, "amount");
  const currency = (jsonStringField(payload, "currency") ?? "").trim().toUpperCase();
  const money = amountToken ? decimalMinor(amountToken) : null;
  const named = sanitizeEventText(jsonStringField(payload, "from_name") ?? "", 40);
  const hidden = jsonBooleanField(payload, "is_public") === false;
  return {
    status: 200,
    notice: {
      v: 1,
      sourceId: sanitizeEventText(sourceId, 120),
      provider: "kofi",
      displayName: named || "someone",
      text: hidden ? "" : sanitizeEventText(jsonStringField(payload, "message") ?? "", 200),
      currency: /^[A-Z]{3,8}$/.test(currency) ? currency : "",
      minor: money && /^[A-Z]{3,8}$/.test(currency) ? money.minor : null,
      display: money && /^[A-Z]{3,8}$/.test(currency) ? `${money.display} ${currency}` : "",
      test: jsonBooleanField(payload, "is_test") === true,
    },
  };
}

export function parseFourthwallWebhook(rawBody: string, signature: string, secret: string): DonationParse {
  if (!secret) return { status: 401, notice: null };
  const expected = createHmac("sha256", secret).update(rawBody).digest("base64");
  if (!signature || !secretsMatch(signature.trim(), expected)) return { status: 401, notice: null };
  let body: unknown;
  try {
    body = JSON.parse(rawBody) as unknown;
  } catch {
    return { status: 400, notice: null };
  }
  const row = objectOf(body);
  if (!row) return { status: 400, notice: null };
  const type = typeof row.type === "string" ? row.type : "";
  const sourceId = typeof row.id === "string" ? row.id : "";
  if (type !== "DONATION" || !sourceId) return { status: 200, notice: null };
  const data = objectOf(row.data);
  const status = typeof data?.status === "string" ? data.status : "";
  if (status !== "COMPLETED") return { status: 200, notice: null };
  const amountToken = nestedNumberToken(rawBody, ["amounts", "total", "value"]);
  const currency = (nestedString(rawBody, ["amounts", "total", "currency"]) ?? "").trim().toUpperCase();
  const money = amountToken ? decimalMinor(amountToken) : null;
  const named = sanitizeEventText(typeof data?.username === "string" ? data.username : "", 40);
  return {
    status: 200,
    notice: {
      v: 1,
      sourceId: sanitizeEventText(sourceId, 120),
      provider: "fourthwall",
      displayName: named || "someone",
      text: sanitizeEventText(typeof data?.message === "string" ? data.message : "", 200),
      currency: /^[A-Z]{3,8}$/.test(currency) ? currency : "",
      minor: money && /^[A-Z]{3,8}$/.test(currency) ? money.minor : null,
      display: money && /^[A-Z]{3,8}$/.test(currency) ? `${money.display} ${currency}` : "",
      test: row.testMode === true,
    },
  };
}

/** A relay tip frame, with only the fields the desktop is allowed to keep. */
export function noticeFromRelay(event: { source: string; id: string; eventType: string; body: unknown }): DonationNotice | null {
  if (event.eventType !== "tip") return null;
  if (event.source !== "kofi" && event.source !== "fourthwall") return null;
  const row = event.body && typeof event.body === "object" && !Array.isArray(event.body) ? (event.body as Record<string, unknown>) : null;
  if (!row || row.v !== 1 || row.provider !== event.source) return null;
  const sourceId = sanitizeEventText(typeof row.sourceId === "string" ? row.sourceId : event.id, 120);
  if (!sourceId) return null;
  const currency = typeof row.currency === "string" ? row.currency.trim().toUpperCase() : "";
  const currencyOk = /^[A-Z]{3,8}$/.test(currency);
  const minor = typeof row.minor === "number" && Number.isInteger(row.minor) && row.minor >= 0 ? row.minor : null;
  return {
    v: 1,
    sourceId,
    provider: event.source,
    displayName: typeof row.displayName === "string" ? row.displayName : "",
    text: typeof row.text === "string" ? row.text : "",
    currency: currencyOk ? currency : "",
    minor: minor !== null && currencyOk ? minor : null,
    display: typeof row.display === "string" ? row.display : "",
    test: row.test === true,
  };
}

/** One tip the desktop can hand to the action runner. Null when the notice has no id. */
export function tipStreamEvent(notice: DonationNotice, now = Date.now()): StreamEvent | null {
  const sourceId = sanitizeEventText(notice.sourceId, 120);
  if (!sourceId) return null;
  const currency = /^[A-Z]{3,8}$/.test(notice.currency) ? notice.currency : "";
  const amount: StreamAmount | null =
    notice.minor !== null && Number.isInteger(notice.minor) && notice.minor >= 0 && currency
      ? { minor: notice.minor, currency, display: sanitizeEventText(notice.display, 40) }
      : null;
  return {
    v: 1,
    id: streamEventId("tip", "donation", notice.provider, sourceId),
    sourceId,
    kind: "tip",
    platform: "donation",
    provider: notice.provider,
    channel: "",
    at: now,
    actor: { id: "", login: "", displayName: sanitizeEventText(notice.displayName, 40) || "someone" },
    amount,
    text: sanitizeEventText(notice.text, 200),
    title: "",
    count: 1,
    test: notice.test === true,
    origin: "live",
  };
}

function kofiJson(rawBody: string, contentType: string): string | null {
  const form = contentType.toLowerCase().includes("application/x-www-form-urlencoded");
  if (form || rawBody.trim().startsWith("data=")) {
    const params = new URLSearchParams(rawBody);
    const data = params.get("data");
    return data && data.trim().startsWith("{") ? data : null;
  }
  const text = rawBody.trim();
  return text.startsWith("{") ? text : null;
}

function objectOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function jsonStringField(raw: string, key: string): string | null {
  const token = jsonRawToken(raw, key);
  if (token === null || !token.startsWith('"')) return null;
  try {
    const value = JSON.parse(token) as unknown;
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

function jsonBooleanField(raw: string, key: string): boolean | null {
  const token = jsonRawToken(raw, key);
  if (token === "true") return true;
  if (token === "false") return false;
  return null;
}

function jsonNumberToken(raw: string, key: string): string | null {
  const token = jsonRawToken(raw, key);
  if (!token) return null;
  if (token.startsWith('"')) {
    try {
      const value = JSON.parse(token) as unknown;
      return typeof value === "string" ? value : null;
    } catch {
      return null;
    }
  }
  return token;
}

function jsonRawToken(raw: string, key: string): string | null {
  const marker = `"${key}"`;
  const at = raw.indexOf(marker);
  if (at < 0) return null;
  const colon = raw.indexOf(":", at + marker.length);
  if (colon < 0) return null;
  return readJsonToken(raw, colon + 1);
}

function nestedNumberToken(raw: string, keys: string[]): string | null {
  let from = 0;
  for (const key of keys.slice(0, -1)) {
    const marker = `"${key}"`;
    const at = raw.indexOf(marker, from);
    if (at < 0) return null;
    from = at + marker.length;
  }
  const last = keys[keys.length - 1] ?? "";
  const marker = `"${last}"`;
  const at = raw.indexOf(marker, from);
  if (at < 0) return null;
  const colon = raw.indexOf(":", at + marker.length);
  if (colon < 0) return null;
  const token = readJsonToken(raw, colon + 1);
  if (!token) return null;
  if (token.startsWith('"')) {
    try {
      const value = JSON.parse(token) as unknown;
      return typeof value === "string" ? value : null;
    } catch {
      return null;
    }
  }
  return token;
}

function nestedString(raw: string, keys: string[]): string | null {
  let from = 0;
  for (const key of keys.slice(0, -1)) {
    const marker = `"${key}"`;
    const at = raw.indexOf(marker, from);
    if (at < 0) return null;
    from = at + marker.length;
  }
  const last = keys[keys.length - 1] ?? "";
  const token = jsonRawToken(raw.slice(from), last);
  if (!token || !token.startsWith('"')) return null;
  try {
    const value = JSON.parse(token) as unknown;
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

function readJsonToken(raw: string, start: number): string | null {
  let i = start;
  while (raw[i] === " " || raw[i] === "\n" || raw[i] === "\r" || raw[i] === "\t") i += 1;
  if (raw[i] === '"') {
    let j = i + 1;
    while (j < raw.length) {
      if (raw[j] === "\\") {
        j += 2;
        continue;
      }
      if (raw[j] === '"') return raw.slice(i, j + 1);
      j += 1;
    }
    return null;
  }
  const word = /^(true|false|null)/.exec(raw.slice(i));
  if (word) return word[0];
  const match = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(raw.slice(i));
  return match ? match[0] : null;
}
