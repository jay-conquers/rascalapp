import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readActionsDisk, writeActionsEnabled, writeActionsRules } from "../src/main/actions/file";
import { emptyRule } from "../src/shared/actions-form";
import { tempDir } from "./helpers/bot";

describe("actions file", () => {
  it("turns actions on without rewriting rules or a newer file", () => {
    const dir = tempDir("rascal-actions-file-");
    const file = path.join(dir, "actions.json");
    fs.writeFileSync(file, JSON.stringify({
      version: 1,
      enabled: false,
      note: "keep",
      rules: [{ id: "thanks", name: "Thanks", enabled: true, kinds: ["follow"], steps: [{ id: "widget", type: "future-widget", secret: "keep-me" }] }],
    }));
    const on = writeActionsEnabled(dir, true);
    expect(on.enabled).toBe(true);
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(saved.note).toBe("keep");
    expect(saved.rules[0].steps[0].secret).toBe("keep-me");

    fs.writeFileSync(file, JSON.stringify({ version: 9, enabled: true, rules: [{ id: "x", secret: "stay" }] }));
    expect(() => writeActionsEnabled(dir, false)).toThrow(/newer Rascal/);
    expect(JSON.parse(fs.readFileSync(file, "utf8")).secret ?? JSON.parse(fs.readFileSync(file, "utf8")).rules[0].secret).toBe("stay");
    expect(readActionsDisk(dir).refused).toBe(true);

    fs.writeFileSync(file, "not json");
    expect(() => writeActionsEnabled(dir, true)).toThrow(/left unchanged/);
    expect(fs.readFileSync(file, "utf8")).toBe("not json");
    expect(readActionsDisk(dir).refused).toBe(true);
  });

  it("saves an edited rule and keeps a step it does not understand", () => {
    const dir = tempDir("rascal-actions-file-");
    fs.writeFileSync(path.join(dir, "actions.json"), JSON.stringify({
      version: 1,
      enabled: true,
      rules: [{
        id: "thanks",
        name: "Thanks",
        enabled: true,
        kinds: ["follow"],
        steps: [
          { id: "say", type: "chat", text: "Hi", platforms: ["twitch"] },
          { id: "widget", type: "future-widget", secret: "keep-me" },
        ],
      }],
    }));
    const disk = readActionsDisk(dir);
    const rule = disk.rules[0];
    expect(rule).toBeTruthy();
    if (!rule) return;
    rule.name = "Welcome";
    const saved = writeActionsRules(dir, [rule]);
    expect(saved.rules[0]?.name).toBe("Welcome");
    const raw = JSON.parse(fs.readFileSync(path.join(dir, "actions.json"), "utf8"));
    expect(raw.rules[0].steps[1]).toEqual({ id: "widget", type: "future-widget", secret: "keep-me" });
    const created = emptyRule();
    created.name = "Second";
    created.kinds = ["cheer"];
    expect(writeActionsRules(dir, [rule, created]).rules.map((item) => item.name)).toEqual(["Welcome", "Second"]);
  });
});
