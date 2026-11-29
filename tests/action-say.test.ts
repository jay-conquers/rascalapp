import http from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { actionSaySkip } from "../packages/bot/src/action-say";
import { RemoteBot } from "../src/main/bot-remote";
import { createBot, startHttp, type BotFixture } from "./helpers/bot";
import { json } from "./helpers/fetch-router";

interface Reply {
  status: number;
  json: { error?: string; results?: { platform: string; posted: boolean; reason: string }[] };
}

function call(port: number, options: { method?: string; path: string; headers?: Record<string, string>; body?: unknown }): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const payload = options.body === undefined ? undefined : JSON.stringify(options.body);
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        method: options.method ?? "GET",
        path: options.path,
        headers: { ...(payload === undefined ? {} : { "Content-Type": "application/json" }), ...(options.headers ?? {}) },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          resolve({ status: res.statusCode ?? 0, json: text ? JSON.parse(text) as Reply["json"] : {} });
        });
      },
    );
    req.on("error", reject);
    if (payload !== undefined) req.write(payload);
    req.end();
  });
}

const servers: { close: () => Promise<void> }[] = [];
const fixtures: BotFixture[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.close()));
  fixtures.splice(0).forEach((fixture) => fixture.stop());
});

describe("action say", () => {
  it("refuses a command, an empty line, and a line past the platform limit", () => {
    expect(actionSaySkip("twitch", "!hello")?.reason).toBe("refused");
    expect(actionSaySkip("youtube", "  ")?.reason).toBe("empty");
    expect(actionSaySkip("kick", "a".repeat(501))?.reason).toBe("too-long");
    expect(actionSaySkip("twitch", "hello")).toBeNull();
  });

  it("skips a platform that is off or has no posting account, and does not call chat send", async () => {
    const missing = createBot({ twitch: false });
    fixtures.push(missing);
    expect(await missing.service.postActionChat("hello", ["twitch"])).toMatchObject({
      results: [{ platform: "twitch", posted: false, reason: "no-account" }],
    });
    expect(await missing.service.postActionChat("hello", ["kick"])).toMatchObject({
      results: [{ platform: "kick", posted: false, reason: "platform-off" }],
    });

    const ready = createBot();
    fixtures.push(ready);
    const noChannel = createBot({ config: { broadcasterId: "" } });
    fixtures.push(noChannel);
    expect(await noChannel.service.postActionChat("hello", ["twitch"])).toMatchObject({
      results: [{ platform: "twitch", posted: false, reason: "cannot-send" }],
    });
    expect(noChannel.twitchSays()).toEqual([]);
    expect(await ready.service.postActionChat("!hello", ["twitch"])).toMatchObject({
      results: [{ platform: "twitch", posted: false, reason: "refused" }],
    });
    expect(ready.twitchSays()).toEqual([]);
    ready.stop();
    expect(await ready.service.postActionChat("hello", ["twitch"])).toMatchObject({
      results: [{ platform: "twitch", posted: false, reason: "bot-stopped" }],
    });
  });

  it("requires the bot API key and rejects an unknown platform before posting", async () => {
    const fixture = createBot({ twitch: false });
    fixtures.push(fixture);
    const server = await startHttp(fixture.service, {
      host: "127.0.0.1",
      port: 0,
      clientId: () => "client1234567890",
      fetchImpl: fixture.fetchImpl,
    });
    servers.push(server);
    const auth = { Authorization: `Bearer ${fixture.service.apiKey()}` };
    expect((await call(server.port, { method: "POST", path: "/api/action-say", body: { text: "hi", platforms: ["twitch"] } })).status).toBe(401);
    expect((await call(server.port, { method: "POST", path: "/portal/api/action-say", body: { text: "hi", platforms: ["twitch"] } })).status).toBe(401);
    const bad = await call(server.port, { method: "POST", path: "/api/action-say", headers: auth, body: { text: "hi", platforms: ["discord"] } });
    expect(bad.status).toBe(400);
    const ok = await call(server.port, { method: "POST", path: "/api/action-say", headers: auth, body: { text: "hi", platforms: ["twitch"] } });
    expect(ok.status).toBe(200);
    expect(ok.json.results).toEqual([expect.objectContaining({ platform: "twitch", posted: false, reason: "no-account" })]);
    expect(fixture.twitchSays()).toEqual([]);
  });

  it("sends the line to a remote bot and treats HTTP 429 as a rate limit", async () => {
    let seen: { url: string; authorization: string; body: string } | null = null;
    const remote = new RemoteBot("https://bot.example.com", "t".repeat(20), async (input, init) => {
      const headers = init?.headers as { Authorization?: string } | undefined;
      seen = { url: String(input), authorization: headers?.Authorization ?? "", body: String(init?.body ?? "") };
      return json({ results: [{ platform: "twitch", posted: true, reason: "", detail: "", sentText: "Hi Ada" }] });
    });
    expect(await remote.postActionChat("Hi Ada", ["twitch"])).toMatchObject({
      results: [{ platform: "twitch", posted: true, sentText: "Hi Ada" }],
    });
    expect(seen).toEqual({
      url: "https://bot.example.com/api/action-say",
      authorization: `Bearer ${"t".repeat(20)}`,
      body: JSON.stringify({ text: "Hi Ada", platforms: ["twitch"] }),
    });
    const limited = new RemoteBot("https://bot.example.com", "t".repeat(20), async () => json({ error: "Slow down." }, 429));
    await expect(limited.postActionChat("Hi", ["twitch"])).rejects.toThrow("rate");
    const broken = new RemoteBot("https://bot.example.com", "t".repeat(20), async () => json({ ok: true }));
    await expect(broken.postActionChat("Hi", ["twitch"])).rejects.toThrow("did not say whether the line posted");
  });
});
