import { describe, expect, it } from "vitest";
import { decimalMinor, parseFourthwallWebhook, parseKofiWebhook, tipStreamEvent } from "../src/shared/donations";
import { createHmac } from "node:crypto";

const KOFI = "kofi-verification-token";
const WALL = "fourthwall-shop-secret";

function kofi(data: Record<string, unknown>): string {
  return new URLSearchParams({ data: JSON.stringify(data) }).toString();
}

function sign(raw: string): string {
  return createHmac("sha256", WALL).update(raw).digest("base64");
}

describe("donation amounts", () => {
  it("reads a clean decimal as minor units", () => {
    expect(decimalMinor("3")).toEqual({ minor: 300, display: "3.00" });
    expect(decimalMinor("3.5")).toEqual({ minor: 350, display: "3.50" });
    expect(decimalMinor("13.37")).toEqual({ minor: 1337, display: "13.37" });
    expect(decimalMinor("-1")).toBeNull();
    expect(decimalMinor("1e2")).toBeNull();
    expect(decimalMinor("3.141")).toBeNull();
  });
});

describe("Ko-fi and Fourthwall parsers", () => {
  it("keeps a private Ko-fi message empty and drops the email", () => {
    const raw = kofi({
      verification_token: KOFI,
      message_id: "msg-1",
      type: "Donation",
      is_public: false,
      from_name: "Ada",
      message: "secret note",
      amount: "3.50",
      currency: "USD",
      email: "ada@example.com",
    });
    const parsed = parseKofiWebhook(raw, "application/x-www-form-urlencoded", KOFI);
    expect(parsed.status).toBe(200);
    expect(parsed.notice).toMatchObject({ sourceId: "msg-1", provider: "kofi", displayName: "Ada", text: "", minor: 350, currency: "USD", display: "3.50 USD" });
    expect(JSON.stringify(parsed.notice)).not.toContain("ada@example.com");
    expect(JSON.stringify(parsed.notice)).not.toContain(KOFI);
    expect(JSON.stringify(parsed.notice)).not.toContain("secret note");
    const event = parsed.notice ? tipStreamEvent(parsed.notice, 10) : null;
    expect(event).toMatchObject({ kind: "tip", platform: "donation", provider: "kofi", amount: { minor: 350, currency: "USD" } });
  });

  it("rejects a bad Ko-fi token and ignores a shop order", () => {
    const bad = kofi({ verification_token: "nope", message_id: "msg-2", type: "Donation", amount: "1", currency: "USD" });
    expect(parseKofiWebhook(bad, "application/x-www-form-urlencoded", KOFI).status).toBe(401);
    const shop = kofi({ verification_token: KOFI, message_id: "msg-3", type: "Shop Order", amount: "9", currency: "USD" });
    expect(parseKofiWebhook(shop, "application/x-www-form-urlencoded", KOFI)).toEqual({ status: 200, notice: null });
    const renewal = kofi({ verification_token: KOFI, message_id: "msg-4", type: "Subscription", amount: "5", currency: "USD" });
    expect(parseKofiWebhook(renewal, "application/x-www-form-urlencoded", KOFI).notice).toBeNull();
  });

  it("maps a completed Fourthwall donation from the raw amount text", () => {
    const raw = JSON.stringify({
      id: "don_1",
      type: "DONATION",
      shopId: "shop_1",
      testMode: true,
      data: {
        status: "COMPLETED",
        email: "ada@example.com",
        username: "Ada",
        message: "hello",
        amounts: { total: { value: 10.2, currency: "USD" } },
      },
    }).replace('"value":10.2', '"value":10.2');
    const parsed = parseFourthwallWebhook(raw, sign(raw), WALL);
    expect(parsed.notice).toMatchObject({ sourceId: "don_1", provider: "fourthwall", minor: 1020, display: "10.20 USD", test: true, text: "hello" });
    expect(JSON.stringify(parsed.notice)).not.toContain("ada@example.com");
    expect(JSON.stringify(parsed.notice)).not.toContain(WALL);
    expect(parseFourthwallWebhook(raw, "bad", WALL).status).toBe(401);
    const order = raw.replace('"DONATION"', '"ORDER_PLACED"');
    expect(parseFourthwallWebhook(order, sign(order), WALL).notice).toBeNull();
  });
});
