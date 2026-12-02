import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ActionRunner } from "../src/main/actions/runner";
import { sendActionWebhook } from "../src/main/actions/webhook";
import { considerEvent, emptyActionMemory, emptyQueue, normalizeActions } from "../src/shared/actions";
import { emptyRule, emptyStep, planEditorTest, validateRules } from "../src/shared/actions-form";
import type { ChatMessage } from "../src/shared/types";
import { tempDir } from "./helpers/bot";

const publicResolve = async () => [{ address: "8.8.8.8", family: 4 as const }];

function line(id: string): ChatMessage {
  return {
    id,
    platform: "twitch",
    channel: "example",
    username: "ada",
    displayName: "Ada",
    authorId: "7",
    color: "",
    badges: [],
    segments: [],
    plainText: "hello",
    timestamp: 1_000,
    kind: "system",
    noticeKind: "follow",
  };
}

describe("action webhooks", () => {
  it("blocks the same addresses as chat hooks and drops the answer", async () => {
    const seen: string[] = [];
    const fetchImpl: typeof fetch = async (_url, init) => {
      seen.push(String(init?.redirect ?? ""));
      seen.push(typeof init?.body === "string" ? init.body : "");
      return new Response(JSON.stringify({ reply: "hi" }), { status: 200 });
    };
    const blocked = await sendActionWebhook({ url: "http://example.com/hook?token=secret", method: "POST", body: "{\"user\":\"Ada\"}" }, fetchImpl);
    expect(blocked.ok).toBe(false);
    expect(blocked.message).toMatch(/https/);
    expect(seen).toEqual([]);
    expect(JSON.stringify(blocked)).not.toContain("secret");

    const sent = await sendActionWebhook(
      { url: "https://hooks.example/in?token=secret", method: "POST", body: "{\"user\":\"Ada\"}" },
      fetchImpl,
      { resolve: publicResolve },
    );
    expect(sent).toEqual({ ok: true, code: "sent", message: "The address answered HTTP 200. Stream Cleric did not post the answer." });
    expect(JSON.stringify(sent)).not.toContain("hi");
    expect(JSON.stringify(sent)).not.toContain("secret");
    expect(seen[0]).toBe("manual");

    const redirect: typeof fetch = async () => new Response(null, { status: 302, headers: { location: "https://other.example/steal?token=secret" } });
    const stopped = await sendActionWebhook({ url: "https://hooks.example/in", method: "POST", body: "{}" }, redirect, { resolve: publicResolve });
    expect(stopped.code).toBe("redirect");
    expect(stopped.message).toMatch(/redirect/);
    expect(JSON.stringify(stopped)).not.toContain("steal");
    expect(JSON.stringify(stopped)).not.toContain("secret");

    const rebound: typeof fetch = async () => {
      throw new Error("should not connect");
    };
    const hidden = await sendActionWebhook(
      { url: "https://hooks.example/in", method: "POST", body: "{}" },
      rebound,
      { resolve: async () => [{ address: "10.1.2.3", family: 4 }] },
    );
    expect(hidden.code).toBe("not-allowed");
    expect(hidden.message).not.toContain("10.1.2.3");
  });

  it("does not wait for a slow address before the next step, and does not post the answer", async () => {
    const dir = tempDir("rascal-action-webhook-");
    fs.writeFileSync(path.join(dir, "actions.json"), JSON.stringify({
      version: 1,
      enabled: true,
      rules: [{
        id: "thanks",
        name: "Thanks",
        enabled: true,
        kinds: ["follow"],
        steps: [
          { id: "hook", type: "webhook", url: "https://hooks.example/in", method: "POST", body: "Hi {user}" },
          { id: "beep", type: "sound", path: "/tmp/rascal-action.wav" },
        ],
      }],
    }));
    let release: () => void = () => undefined;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const posted: string[] = [];
    let played = false;
    const runner = new ActionRunner({
      dir,
      now: () => 1_000,
      postingIds: () => [],
      log: { info: () => undefined, error: () => undefined },
      post: async (text) => {
        posted.push(text);
        return { results: [] };
      },
      play: async () => {
        played = true;
      },
      hook: async () => {
        await pending;
        return { code: "sent" };
      },
    });
    runner.offerChat(line("f1"));
    await runner.settled();
    expect(played).toBe(true);
    expect(posted).toEqual([]);
    expect(runner.activity().log.some((item) => item.result === "sent")).toBe(false);
    release();
    await pending;
    await Promise.resolve();
    expect(runner.activity().log.some((item) => item.step === "webhook" && item.result === "sent")).toBe(true);
    expect(JSON.stringify(runner.activity().log)).not.toContain("hooks.example");
    expect(JSON.stringify(runner.activity().log)).not.toContain("Hi Ada");
  });

  it("counts a webhook toward the minute limit and rejects a bad address in the editor", () => {
    const loaded = normalizeActions({
      version: 1,
      enabled: true,
      limits: { stepsPerMinute: 1, chatPerMinute: 8, queueCap: 2 },
      rules: [{ id: "hook", name: "Hook", enabled: true, kinds: ["follow"], steps: [{ id: "call", type: "webhook", url: "https://hooks.example/in" }] }],
    });
    expect(loaded.status).toBe("ready");
    if (loaded.status !== "ready") return;
    let memory = emptyActionMemory();
    let queue = emptyQueue();
    const first = considerEvent(loaded.config, {
      v: 1, id: "follow:twitch::1", sourceId: "1", kind: "follow", platform: "twitch", provider: "", channel: "example", at: 1,
      actor: { id: "1", login: "ada", displayName: "Ada" }, amount: null, text: "", title: "", count: 1, test: false, origin: "live",
    }, memory, queue, 1_000);
    expect(first.type).toBe("enqueue");
    if (first.type !== "enqueue") return;
    memory = first.memory;
    queue = first.queue;
    const second = considerEvent(loaded.config, {
      v: 1, id: "follow:twitch::2", sourceId: "2", kind: "follow", platform: "twitch", provider: "", channel: "example", at: 2,
      actor: { id: "2", login: "bea", displayName: "Bea" }, amount: null, text: "", title: "", count: 1, test: false, origin: "live",
    }, memory, queue, 1_001);
    expect(second.type).toBe("trip");

    const rule = emptyRule();
    rule.steps = [{ ...emptyStep("webhook"), url: "http://example.com/hook", body: "Hi {email}" }];
    expect(validateRules([rule])[0]).toMatch(/https/);
    rule.steps = [{ ...emptyStep("webhook"), url: "https://hooks.example/in", body: "Hi {email}" }];
    expect(validateRules([rule])[0]).toMatch(/placeholders/);
    rule.steps = [{ ...emptyStep("webhook"), url: "https://hooks.example/in", body: "Hi {user}" }];
    const planned = planEditorTest(rule);
    expect(planned.error).toBe("");
    expect(planned.ops[0]?.text).toBe("Hi Test");
    expect(planned.ops[0]?.text).not.toContain("{user}");
  });
});
