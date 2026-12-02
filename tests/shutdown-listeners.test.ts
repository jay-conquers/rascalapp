import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DeskHost } from "../src/main/desk-host";
import { RedeemEngine } from "../src/main/redeems/engine";
import { botStage } from "../src/main/stages/bot";
import type { AppContext } from "../src/main/stages/types";
import type { AppEvent, WithoutSeq } from "../src/shared/types";

describe("listeners released on stop", () => {
  it("drops overlay text after the redeem engine stops", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cleric-redeem-stop-"));
    const textListeners = new Set<(text: string) => void>();
    const events: WithoutSeq<AppEvent>[] = [];
    const ctx = {
      host: new DeskHost(),
      version: "0.15.0",
      log: { info() {}, error() {} },
      settings: {
        file: path.join(dir, "settings.json"),
        load: () => ({
          autoImportFirebot: false,
          platforms: { confirmed: true, enabled: [], kickAcknowledged: false },
        }),
      },
      auth: {
        state: () => ({ loggedIn: false, userId: null, login: null, scopes: [], missingScopes: [] }),
        addListener: () => () => {},
      },
      server: {
        host: "127.0.0.1",
        port: 4777,
        registerRoute() {},
        registerPrefix() {},
        onSocketOpen: () => () => {},
        onSocketClose: () => () => {},
        onClientText(listener: (text: string) => void) {
          textListeners.add(listener);
          return () => {
            textListeners.delete(listener);
          };
        },
        clientCount: () => 0,
        broadcast() {},
      },
      emit: (event: WithoutSeq<AppEvent>) => {
        events.push(event);
      },
    } as unknown as AppContext;

    const engine = new RedeemEngine(ctx);
    await engine.start();
    expect(textListeners.size).toBe(1);
    const before = events.length;
    for (const listener of textListeners) listener(JSON.stringify({ type: "overlay-hello", overlayHash: "stale" }));
    expect(events.length).toBeGreaterThan(before);
    await engine.stop();
    expect(textListeners.size).toBe(0);
  });

  it("drops the bot auth listener when the bot stage stops", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stream-cleric-bot-stop-"));
    fs.writeFileSync(
      path.join(dir, "bot-link.json"),
      JSON.stringify({ mode: "server", serverUrl: "https://bot.example", adminToken: "0123456789abcdef" }),
    );
    const listeners = new Set<() => void>();
    const ctx = {
      host: new DeskHost(),
      log: { info() {}, error() {} },
      settings: { file: path.join(dir, "settings.json") },
      auth: {
        addListener(listener: () => void) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
        state: () => ({ loggedIn: false, userId: "", login: "" }),
      },
    } as unknown as AppContext;

    await botStage.start(ctx);
    expect(listeners.size).toBe(1);
    for (const listener of listeners) listener();
    await botStage.stop?.(ctx);
    expect(listeners.size).toBe(0);
  });
});
