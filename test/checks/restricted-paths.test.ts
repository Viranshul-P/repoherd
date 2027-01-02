import { describe, expect, it, vi } from "vitest";
import { restrictedPaths } from "../../src/checks/restricted-paths.js";
import { incompleteFileList } from "../../src/github.js";
import { fakePr, fakeReader } from "../fakes.js";

const config = restrictedPaths.config.parse({ enabled: true });

describe("restricted_paths", () => {
  it.each(["FIRST_TIME_CONTRIBUTOR", "FIRST_TIMER", "NONE"])(
    "checks %s including renamed files",
    async (authorAssociation) => {
      const reader = fakeReader({ changedFiles: async () => ["src/file", "dist/file"] });
      const result = await restrictedPaths.run(fakePr({ authorAssociation }), config, reader);
      expect(result.passed).toBe(false);
      expect(result.message).toContain("dist/file");
      expect(result.message).toContain("maintainer");
    },
  );
  it.each(["MEMBER", "OWNER", "COLLABORATOR", "CONTRIBUTOR"])(
    "skips %s without reading files",
    async (authorAssociation) => {
      const changedFiles = vi.fn(async () => [".github/file"]);
      expect(
        (await restrictedPaths.run(fakePr({ authorAssociation }), config, fakeReader({ changedFiles }))).passed,
      ).toBe(true);
      expect(changedFiles).not.toHaveBeenCalled();
    },
  );
  it("matches exact files and folder prefixes only", async () => {
    const reader = fakeReader({ changedFiles: async () => ["distX/file", "README.md.bak", "DIST/file"] });
    expect(
      (await restrictedPaths.run(fakePr({ changedFileCount: 3 }), { ...config, paths: ["dist/", "README.md"] }, reader))
        .passed,
    ).toBe(true);
    const result = await restrictedPaths.run(
      fakePr(),
      { ...config, paths: ["README.md"] },
      fakeReader({ changedFiles: async () => ["README.md"] }),
    );
    expect(result.passed).toBe(false);
  });
  it.each([null, 3001])("requires review when the count is %s", async (changedFileCount) => {
    const result = await restrictedPaths.run(fakePr({ changedFileCount }), config, fakeReader());
    expect(result.passed).toBe(false);
    expect(result.message).toContain("maintainer");
  });
  it("checks the exact API limit and rejects a partial result", async () => {
    const changedFiles = vi.fn().mockRejectedValue(incompleteFileList);
    const pr = fakePr({ changedFileCount: 3000 });
    expect((await restrictedPaths.run(pr, config, fakeReader({ changedFiles }))).passed).toBe(false);
    expect(changedFiles).toHaveBeenCalledWith(pr.number, 3000);
  });
  it("propagates other API errors", async () => {
    const changedFiles = vi.fn().mockRejectedValue(new Error("unavailable"));
    await expect(restrictedPaths.run(fakePr(), config, fakeReader({ changedFiles }))).rejects.toThrow("unavailable");
  });
});
