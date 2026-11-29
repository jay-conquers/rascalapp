import http from "node:http";
import https from "node:https";
import { chooseHookAddress, normalizeHost, resolveHookHost, type ResolvedAddress } from "../../../packages/bot/src/hook-guard.ts";
import type { ActionWebhookMethod } from "../../shared/actions.ts";
import { checkHookUrl, webhookUrlProblem } from "../../shared/hook-url.ts";

export const WEBHOOK_TIMEOUT_MS = 5_000;
export const WEBHOOK_RESPONSE_LIMIT = 8_192;

export interface WebhookCall {
  url: string;
  method: ActionWebhookMethod;
  body: string;
}

export interface WebhookCallResult {
  ok: boolean;
  code: string;
  message: string;
}

export interface WebhookCallOptions {
  resolve?: (hostname: string) => Promise<ResolvedAddress[]>;
  allowPrivateHttp?: boolean;
}

/** Send one webhook. The answer is read only to enforce the size cap, then dropped. */
export async function sendActionWebhook(
  call: WebhookCall,
  fetchImpl: typeof fetch = fetch,
  options?: WebhookCallOptions,
): Promise<WebhookCallResult> {
  const allowPrivateHttp = options?.allowPrivateHttp === true;
  const problem = webhookUrlProblem(call.url, allowPrivateHttp);
  if (problem) return { ok: false, code: "not-allowed", message: problem };
  const url = checkHookUrl(call.url, allowPrivateHttp);
  if (!url) return { ok: false, code: "not-allowed", message: "That address is not allowed." };
  const target = new URL(url);
  const pinNetwork = fetchImpl === fetch || Boolean(options?.resolve);
  let pin: ResolvedAddress | null = null;
  if (pinNetwork) {
    let records: ResolvedAddress[];
    try {
      records = await resolveHookHost(target.hostname, options?.resolve);
    } catch {
      return { ok: false, code: "unresolved", message: "The address could not be resolved." };
    }
    pin = chooseHookAddress(target.hostname, target.protocol, records, allowPrivateHttp);
    if (!pin) return { ok: false, code: "not-allowed", message: "That address is not allowed." };
  }
  const method = call.method;
  const body = method === "GET" ? "" : call.body;
  const headers: Record<string, string> = { Accept: "application/json, text/plain" };
  if (body) headers["Content-Type"] = "application/json";
  const signal = AbortSignal.timeout(WEBHOOK_TIMEOUT_MS);
  let response: Response;
  try {
    response =
      fetchImpl === fetch && pin
        ? await pinnedWebhook(target, pin, { method, headers, body, signal })
        : await fetchImpl(url, { method, headers, body: body || undefined, redirect: "manual", signal });
  } catch (err) {
    if (signal.aborted || (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError"))) {
      return { ok: false, code: "timeout", message: "The address timed out after 5 seconds. The next step still runs." };
    }
    return { ok: false, code: "unreachable", message: "The address did not answer. The next step still runs." };
  }
  if (response.status >= 300 && response.status < 400) {
    await discard(response);
    return { ok: false, code: "redirect", message: "The address tried to redirect, so Rascal stopped." };
  }
  try {
    await readLimited(response, WEBHOOK_RESPONSE_LIMIT);
  } catch {
    return { ok: false, code: "too-large", message: "The answer was too large, so Rascal stopped reading it." };
  }
  if (!response.ok) {
    return { ok: false, code: `http-${response.status}`, message: `The address returned HTTP ${response.status}.` };
  }
  return { ok: true, code: "sent", message: `The address answered HTTP ${response.status}. Rascal did not post the answer.` };
}

async function discard(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // The body is unused.
  }
}

async function pinnedWebhook(
  target: URL,
  pin: ResolvedAddress,
  init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal },
): Promise<Response> {
  const lib = target.protocol === "https:" ? https : http;
  const headers: Record<string, string> = { ...init.headers, Host: target.host };
  if (init.body) headers["Content-Length"] = String(Buffer.byteLength(init.body));
  const request = lib.request({
    host: pin.address,
    port: target.port || undefined,
    path: `${target.pathname}${target.search}`,
    method: init.method,
    headers,
    servername: normalizeHost(target.hostname),
    lookup: (_hostname, options, callback) => {
      const done = typeof options === "function" ? options : callback;
      done(null, pin.address, pin.family);
    },
  });
  const response = await new Promise<http.IncomingMessage>((resolve, reject) => {
    const fail = (err: Error) => reject(err);
    if (init.signal.aborted) {
      fail(abortError());
      return;
    }
    init.signal.addEventListener("abort", () => request.destroy(abortError()), { once: true });
    request.setTimeout(WEBHOOK_TIMEOUT_MS, () => {
      const error = new Error("timeout");
      error.name = "TimeoutError";
      request.destroy(error);
    });
    request.once("error", fail);
    request.once("response", (message) => {
      request.off("error", fail);
      resolve(message);
    });
    request.end(init.body);
  });
  const payload = await readIncoming(response, WEBHOOK_RESPONSE_LIMIT);
  const responseHeaders = new Headers();
  for (const [key, value] of Object.entries(response.headers)) {
    if (typeof value === "string") responseHeaders.set(key, value);
    else if (Array.isArray(value)) for (const item of value) responseHeaders.append(key, item);
  }
  return new Response(new Uint8Array(payload), { status: response.statusCode ?? 502, headers: responseHeaders });
}

function abortError(): Error {
  const error = new Error("aborted");
  error.name = "AbortError";
  return error;
}

function readIncoming(response: http.IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    response.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        response.destroy();
        reject(new Error("too-large"));
        return;
      }
      chunks.push(chunk);
    });
    response.on("end", () => resolve(Buffer.concat(chunks)));
    response.on("error", () => reject(new Error("unread")));
  });
}

async function readLimited(response: Response, limit: number): Promise<void> {
  const reader = response.body?.getReader();
  if (!reader) {
    const text = await response.text();
    if (text.length > limit) throw new Error("too-large");
    return;
  }
  let size = 0;
  while (true) {
    const step = await reader.read();
    if (step.done) break;
    size += step.value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new Error("too-large");
    }
  }
}
