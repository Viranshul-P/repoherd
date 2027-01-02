import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

// The script reads files next to itself, so run it on a copy of the repository's text.
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "repoherd-site-"));
  for (const path of ["README.md", "CONTRIBUTING.md", "docs", "website/build-pages.mjs"]) {
    cpSync(path, join(dir, path), { recursive: true });
  }
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

const build = () => execFileSync(process.execPath, [join(dir, "website/build-pages.mjs")], { stdio: "pipe" });
const page = (name: string) => readFileSync(join(dir, "website/pages", name), "utf8");

describe("website pages", () => {
  it("makes every page and points links at the site or at GitHub", () => {
    writeFileSync(
      join(dir, "docs/faq.md"),
      "# FAQ\n\n[setup](setup.md#app) [licence](../LICENSE) [web](https://example.com) [here](#top)\n",
    );

    build();

    for (const name of ["index", "install", "configuration", "checks", "faq", "contributing"]) {
      expect(existsSync(join(dir, "website/pages", `${name}.md`))).toBe(true);
    }
    expect(page("faq.md")).toContain(
      "[setup](/install#app) [licence](https://github.com/Viranshul-P/repoherd/blob/main/LICENSE) [web](https://example.com) [here](#top)",
    );
  });

  it("loads pictures from the repository", () => {
    writeFileSync(join(dir, "docs/faq.md"), '# FAQ\n\n<img src="images/claim.png" alt="claim">\n');

    build();

    expect(page("faq.md")).toContain('src="https://github.com/Viranshul-P/repoherd/raw/main/docs/images/claim.png"');
  });

  it("fails with a clear message when a section it needs is renamed", () => {
    const readme = readFileSync(join(dir, "README.md"), "utf8");
    writeFileSync(join(dir, "README.md"), readme.replace("\n## Install", "\n## Setting up"));

    expect(build).toThrow(/README\.md has no "## Install" section/);
  });

  it("fails when a source file is missing", () => {
    rmSync(join(dir, "docs/faq.md"));

    expect(build).toThrow(/faq\.md/);
  });
});
