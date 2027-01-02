import { describe, expect, it, vi } from "vitest";
import { configValid } from "../../src/checks/config-valid.js";
import { parseConfig } from "../../src/config.js";
import { runChecks } from "../../src/features/checks.js";
import { fakePr, fakeReader, prEvent } from "../fakes.js";

const config = { enabled: true };

describe("config_valid check", () => {
  it("passes without reading when the config file is not changed", async () => {
    const readFile = vi.fn(async () => "mode: active");
    const result = await configValid.run(
      fakePr(),
      config,
      fakeReader({ changedFiles: async () => ["src/index.ts"], readFile }),
    );
    expect(result).toEqual({ passed: true, message: "Config not changed." });
    expect(readFile).not.toHaveBeenCalled();
  });

  it("passes when the config file is deleted", async () => {
    const result = await configValid.run(
      fakePr(),
      config,
      fakeReader({
        changedFiles: async () => [".github/repoherd.yml"],
        readFile: async () => null,
      }),
    );
    expect(result).toEqual({ passed: true, message: "Config not changed." });
  });

  it("passes when the changed config at headSha is valid", async () => {
    const readFile = vi.fn(async () => "mode: active\nclaims:\n  max_per_user: 3\n");
    const result = await configValid.run(
      fakePr({ headSha: "deadbeef" }),
      config,
      fakeReader({
        changedFiles: async () => [".github/repoherd.yml"],
        readFile,
      }),
    );
    expect(readFile).toHaveBeenCalledWith(".github/repoherd.yml", "deadbeef");
    expect(result).toEqual({ passed: true, message: "New config is valid." });
  });

  it("fails with the parse error when the changed config is invalid", async () => {
    const result = await configValid.run(
      fakePr(),
      config,
      fakeReader({
        changedFiles: async () => [".github/repoherd.yml"],
        readFile: async () => "mod: active\n",
      }),
    );
    expect(result.passed).toBe(false);
    expect(result.message).toContain("Invalid config:");
    expect(result.message).toContain("Unrecognized key");
  });

  it("checks a custom config path when provided", async () => {
    const readFile = vi.fn(async () => "mode: active\n");
    const reader = fakeReader({
      changedFiles: async () => [".github/custom-repoherd.yml"],
      readFile,
    });

    const result = await configValid.run(
      fakePr({ headSha: "cafebabe" }),
      config,
      reader,
      ".github/custom-repoherd.yml",
    );
    expect(readFile).toHaveBeenCalledWith(".github/custom-repoherd.yml", "cafebabe");
    expect(result).toEqual({ passed: true, message: "New config is valid." });

    const actions = await runChecks(
      prEvent(),
      parseConfig("checks:\n  linked_issue:\n    enabled: false"),
      fakeReader({
        changedFiles: async () => [".github/custom-repoherd.yml"],
        readFile: async () => "mod: active\n",
      }),
      ".github/custom-repoherd.yml",
    );
    expect(actions[0]).toMatchObject({ type: "status", state: "failure", description: "Failing: Config valid" });
  });

  it("sanitizes line breaks and pipe characters in error messages", async () => {
    const result = await configValid.run(
      fakePr(),
      config,
      fakeReader({
        changedFiles: async () => [".github/repoherd.yml"],
        readFile: async () => "claims:\n  unknown|key: |\n    line1\n    line2\n  bad: [unclosed",
      }),
    );
    expect(result.passed).toBe(false);
    expect(result.message).not.toContain("\n");
    expect(result.message).not.toContain("|");
    expect(result.message).toContain("`");
  });
});
