import { describe, expect, it, vi } from "vitest";
import { parseConfig } from "../src/config.js";
import { runPrSize, sizeLabel } from "../src/features/pr-size.js";
import { fakeReader, prEvent } from "./fakes.js";

const on = parseConfig("pr_size:\n  enabled: true");
const withLabels = (...labels: string[]) =>
  fakeReader({ issue: async () => ({ state: "open", isPullRequest: true, assignees: [], labels }) });

describe("sizeLabel", () => {
  it("switches exactly after 50 and 250 changed lines", () => {
    expect([0, 50, 51, 250, 251].map((lines) => sizeLabel(lines, on.pr_size))).toEqual([
      "size: S",
      "size: S",
      "size: M",
      "size: M",
      "size: L",
    ]);
  });
});

describe("runPrSize", () => {
  it("labels a new pull request", async () => {
    expect(await runPrSize(prEvent({ changedLines: 10 }), on, withLabels("bug"))).toEqual([
      { type: "addLabel", issue: 42, label: "size: S" },
    ]);
  });

  it("replaces the old size label when the pull request grows", async () => {
    expect(await runPrSize(prEvent({ changedLines: 900 }), on, withLabels("size: S", "bug"))).toEqual([
      { type: "removeLabel", issue: 42, label: "size: S" },
      { type: "addLabel", issue: 42, label: "size: L" },
    ]);
  });

  it("does nothing when the label is already right", async () => {
    expect(await runPrSize(prEvent({ changedLines: 10 }), on, withLabels("size: S"))).toEqual([]);
  });

  it("is off by default and ignores bots", async () => {
    expect(await runPrSize(prEvent(), parseConfig(null), withLabels())).toEqual([]);
    expect(await runPrSize(prEvent({}, { authorIsBot: true }), on, withLabels())).toEqual([]);
  });
});

describe("custom PR size limits", () => {
  const custom = parseConfig("pr_size: { enabled: true, small_max: 20, medium_max: 100 }");

  it("respects custom boundaries", () => {
    expect([0, 20, 21, 100, 101].map((lines) => sizeLabel(lines, custom.pr_size))).toEqual([
      "size: S",
      "size: S",
      "size: M",
      "size: M",
      "size: L",
    ]);
  });

  it("uses configured limits when labeling pull requests", async () => {
    expect(await runPrSize(prEvent({ changedLines: 30 }), custom, withLabels("size: S"))).toEqual([
      { type: "removeLabel", issue: 42, label: "size: S" },
      { type: "addLabel", issue: 42, label: "size: M" },
    ]);
  });
});

describe("pr_size.ignore", () => {
  const config = parseConfig("pr_size: { enabled: true, ignore: [package-lock.json, dist/] }");
  const label = async (changedLines: number, files: { path: string; lines: number }[]) =>
    runPrSize(prEvent({ changedLines }), config, fakeReader({ fileChanges: async () => files }));
  const size = (name: string) => [{ type: "addLabel", issue: 42, label: name }];

  it("makes no extra request with an empty list", async () => {
    const fileChanges = vi.fn(async () => []);
    expect(await runPrSize(prEvent({ changedLines: 900 }), on, fakeReader({ fileChanges }))).toEqual(size("size: L"));
    expect(fileChanges).not.toHaveBeenCalled();
  });

  it("does not count an ignored file", async () => {
    const files = [
      { path: "src/a.ts", lines: 10 },
      { path: "package-lock.json", lines: 900 },
    ];
    expect(await label(910, files)).toEqual(size("size: S"));
  });

  it("does not count anything in an ignored folder", async () => {
    const files = [
      { path: "src/a.ts", lines: 60 },
      { path: "dist/deep/index.js", lines: 900 },
    ];
    expect(await label(960, files)).toEqual(size("size: M"));
  });

  it.each(["dist", "distribution/a.js", "src/dist/a.js", "web/package-lock.json", "package-lock.json.bak"])(
    "counts the similar name %s",
    async (path) => {
      expect(await label(900, [{ path, lines: 900 }])).toEqual(size("size: L"));
    },
  );

  it("labels a pull request where every file is ignored as small", async () => {
    const files = [
      { path: "package-lock.json", lines: 500 },
      { path: "dist/index.js", lines: 400 },
    ];
    expect(await label(900, files)).toEqual(size("size: S"));
  });

  it("still counts lines of files GitHub did not list", async () => {
    expect(await label(900, [{ path: "dist/index.js", lines: 100 }])).toEqual(size("size: L"));
  });
});
