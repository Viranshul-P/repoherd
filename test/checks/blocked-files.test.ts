import { describe, expect, it } from "vitest";
import { blockedFiles } from "../../src/checks/blocked-files.js";
import { fakePr, fakeReader } from "../fakes.js";

const config = {
  enabled: true,
  paths: ["dist/", "package-lock.json"],
};

const run = (files: string[]) =>
  blockedFiles.run(
    fakePr(),
    config,
    fakeReader({
      changedFiles: async () => files,
    }),
  );

describe("blocked_files check", () => {
  it("rejects files inside a blocked folder", async () => {
    const result = await run(["dist/index.cjs"]);
    expect(result.passed).toBe(false);
    expect(result.message).toContain("dist/index.cjs");
    expect(result.message).toContain("git checkout <base branch> -- <file>");
  });

  it("rejects an exact blocked filename", async () => {
    const result = await run(["package-lock.json"]);
    expect(result.passed).toBe(false);
    expect(result.message).toContain("package-lock.json");
  });

  it("does not match unrelated paths", async () => {
    expect((await run(["distance.ts", "dist-old/index.js", "package-lock.json.bak"])).passed).toBe(true);
  });

  it("shows at most five matching paths", async () => {
    const files = Array.from({ length: 7 }, (_, i) => `dist/file${i + 1}.js`);
    const result = await run(files);

    expect(result.passed).toBe(false);
    expect(result.message).toContain("dist/file5.js");
    expect(result.message).not.toContain("dist/file6.js");
    expect(result.message).toContain("and 2 more");
  });

  it("rejects a blocked previous path of a renamed file", async () => {
    const result = await run(["src/index.js", "dist/index.js"]);
    expect(result.passed).toBe(false);
    expect(result.message).toContain("dist/index.js");
  });

  it("wraps filenames in backticks", async () => {
    const result = await run(["dist/@someone.js"]);
    expect(result.message).toContain("`dist/@someone.js`");
  });

  it("sanitizes backticks and mentions in filenames", async () => {
    const result = await run(["dist/`@octocat`.js"]);
    expect(result.message).toContain("`dist/ @octocat .js`");
    expect(result.message).not.toContain("`@octocat`");
  });

  it("sanitizes table separators in filenames", async () => {
    const result = await run(["dist/a|b.js"]);
    expect(result.message).toContain("`dist/a b.js`");
    expect(result.message).not.toContain("dist/a|b.js");
  });

  it("passes when no files are changed", async () => {
    expect((await run([])).passed).toBe(true);
  });
});
