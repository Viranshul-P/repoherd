import { describe, expect, it, vi } from "vitest";
import { parseConfig } from "../src/config.js";
import { runPathLabels } from "../src/features/path-labels.js";
import { fakeReader, prEvent } from "./fakes.js";

const config = parseConfig(`
path_labels:
  docs: [docs/, README.md]
  frontend: [frontend/]
`);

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

describe("runPathLabels", () => {
  it("adds a matching label", async () => {
    expect(await runPathLabels(prEvent(), config, reader(["README.md"]))).toEqual([
      { type: "addLabel", issue: 42, label: "docs" },
    ]);
  });

  it("adds several matching labels only once", async () => {
    expect(await runPathLabels(prEvent(), config, reader(["docs/setup.md", "README.md", "frontend/app.ts"]))).toEqual([
      { type: "addLabel", issue: 42, label: "docs" },
      { type: "addLabel", issue: 42, label: "frontend" },
    ]);
  });

  it("does not add an existing label", async () => {
    expect(await runPathLabels(prEvent(), config, reader(["README.md"], ["docs"]))).toEqual([]);
  });

  it("does not remove existing labels when no paths match", async () => {
    expect(await runPathLabels(prEvent(), config, reader(["backend/app.ts"], ["docs"]))).toEqual([]);
  });

  it("is off by default", async () => {
    const changedFiles = vi.fn(async () => ["README.md"]);
    expect(await runPathLabels(prEvent(), parseConfig(null), fakeReader({ changedFiles }))).toEqual([]);
    expect(changedFiles).not.toHaveBeenCalled();
  });

  it("ignores bots", async () => {
    const changedFiles = vi.fn(async () => ["README.md"]);
    expect(await runPathLabels(prEvent({}, { authorIsBot: true }), config, fakeReader({ changedFiles }))).toEqual([]);
    expect(changedFiles).not.toHaveBeenCalled();
  });
});
