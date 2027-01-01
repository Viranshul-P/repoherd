import { describe, expect, it, vi } from "vitest";
import { parseConfig } from "../src/config.js";
import { runKindLabels } from "../src/features/kind-labels.js";
import { fakeReader, prEvent } from "./fakes.js";

const on = parseConfig("kind_labels:\n  enabled: true");

const reader = (files: string[], labels: string[] = []) =>
  fakeReader({
    changedFiles: async () => files,
    issue: async () => ({
      state: "open",
      isPullRequest: true,
      assignees: [],
      labels,
    }),
  });

describe("runKindLabels", () => {
  it.each([
    [["README.md"], "kind: docs"],
    [["README.md", "test/app.test.ts"], "kind: tests"],
    [["README.md", "src/main.ts"], "kind: code"],
    [["src/main.ts", "package.json"], "kind: sensitive"],
  ])("adds the right label (%j -> %s)", async (files, expected) => {
    expect(await runKindLabels(prEvent(), on, reader(files, ["bug"]))).toEqual([
      { type: "addLabel", issue: 42, label: expected },
    ]);
  });

  it("switches kind labels when changed files change risk level", async () => {
    expect(await runKindLabels(prEvent(), on, reader([".github/workflows/ci.yml"], ["kind: docs", "SWoC27"]))).toEqual([
      { type: "removeLabel", issue: 42, label: "kind: docs" },
      { type: "addLabel", issue: 42, label: "kind: sensitive" },
    ]);
  });

  it("does nothing when the label is already right", async () => {
    expect(await runKindLabels(prEvent(), on, reader(["docs/setup.md"], ["kind: docs"]))).toEqual([]);
  });

  it("labels an empty pull request as code", async () => {
    expect(await runKindLabels(prEvent(), on, reader([]))).toEqual([
      { type: "addLabel", issue: 42, label: "kind: code" },
    ]);
  });

  it("ignores bots without reading files or labels", async () => {
    const changedFiles = vi.fn(async () => ["README.md"]);
    const issue = vi.fn(async () => ({ state: "open" as const, isPullRequest: true, assignees: [], labels: [] }));
    expect(await runKindLabels(prEvent({}, { authorIsBot: true }), on, fakeReader({ changedFiles, issue }))).toEqual(
      [],
    );
    expect(changedFiles).not.toHaveBeenCalled();
    expect(issue).not.toHaveBeenCalled();
  });

  it("is off by default without reading files or labels", async () => {
    const changedFiles = vi.fn(async () => ["README.md"]);
    const issue = vi.fn(async () => ({ state: "open" as const, isPullRequest: true, assignees: [], labels: [] }));
    expect(await runKindLabels(prEvent(), parseConfig(null), fakeReader({ changedFiles, issue }))).toEqual([]);
    expect(changedFiles).not.toHaveBeenCalled();
    expect(issue).not.toHaveBeenCalled();
  });
});
