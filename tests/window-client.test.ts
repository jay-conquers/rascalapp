import { describe, expect, it } from "vitest";
import type { StreamClericApi } from "../src/shared/api";
import { overlayLinks, overlayPages } from "../src/shared/overlay-address";
import { allows, clientFrom, desktopCapabilities, type WindowCapabilities } from "../src/renderer/api";

describe("window client", () => {
  it("wraps the bridge and marks every desktop capability on", () => {
    const bridge = { getSnapshot: () => Promise.resolve(null) } as unknown as StreamClericApi;
    const client = clientFrom(bridge, desktopCapabilities);
    expect(client.getSnapshot).toBe(bridge.getSnapshot);
    expect(client.capabilities).toEqual({
      filePicker: true,
      alwaysOnTop: true,
      localTts: true,
      botLink: true,
    });
  });

  it("hides a control only when the client turns that capability off", () => {
    const off: WindowCapabilities = { filePicker: false, alwaysOnTop: false, localTts: false, botLink: false };
    expect(allows(undefined, "filePicker")).toBe(true);
    expect(allows(null, "alwaysOnTop")).toBe(true);
    expect(allows(desktopCapabilities, "localTts")).toBe(true);
    expect(allows(off, "botLink")).toBe(false);
    expect(allows(off, "filePicker")).toBe(false);
  });

  it("builds the three overlay pages the desk shows in the window", () => {
    const pages = overlayPages("127.0.0.1", 4777);
    expect(pages).toEqual(overlayLinks(pages.alerts));
    expect(pages.chat).toBe("http://127.0.0.1:4777/overlay/chat");
  });
});
