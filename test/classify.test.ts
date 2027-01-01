import { describe, expect, it } from "vitest";
import { classify } from "../src/classify.js";

describe("classify", () => {
  it.each(["README.md", "docs/setup.md", "docs/guide/intro.rst", "CHANGELOG.MD"])("%s is docs", (file) => {
    expect(classify([file])).toBe("docs");
  });

  it.each([
    "test/config.test.ts",
    "tests/helpers/server.py",
    "packages/app/test/setup.js",
    "src/button.spec.tsx",
    "src/button.test.tsx",
    "test/README.md",
  ])("%s is tests", (file) => {
    expect(classify([file])).toBe("tests");
  });

  it.each([
    "src/main.ts",
    "docs/build.js",
    "docs/demo.mdx",
    "docs/logo.svg",
    "CMakeLists.txt",
    "Dockerfile",
    "LICENSE",
    "src/latest/index.ts",
    "src/test.ts",
    "fixtures.test.d/run.sh",
    "src/readme.md.ts",
  ])("%s is code", (file) => {
    expect(classify([file])).toBe("code");
  });

  it.each([
    ".github/workflows/ci.yml",
    ".github/repoherd.yml",
    ".github/CONTRIBUTING.md",
    "package.json",
    "packages/app/package.json",
    "test/fixtures/package-lock.json",
    "docs/yarn.lock",
    "api/requirements.txt",
    "requirements-dev.txt",
    "Cargo.toml",
  ])("%s is sensitive", (file) => {
    expect(classify([file])).toBe("sensitive");
  });

  it("takes the riskiest file, whatever the order", () => {
    expect(classify(["README.md", "test/a.test.ts"])).toBe("tests");
    expect(classify(["src/a.ts", "README.md", "test/a.test.ts"])).toBe("code");
    expect(classify(["README.md", "package.json", "src/a.ts"])).toBe("sensitive");
  });

  it("treats an empty list as code", () => {
    expect(classify([])).toBe("code");
  });
});
