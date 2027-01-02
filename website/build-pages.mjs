// Builds the site's pages from the README and docs/, so there is one copy of the text to keep up to date.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { posix } from "node:path";

const root = new URL("..", import.meta.url);
const out = new URL("pages/", import.meta.url);
const repo = "https://github.com/Viranshul-P/repoherd";

const read = (file) => readFileSync(new URL(file, root), "utf8").replace(/\r\n/g, "\n");

/** The text from `## heading` up to the next `## `. */
function section(file, heading) {
  const text = read(file);
  const start = text.indexOf(`\n## ${heading}`);
  if (start === -1) throw new Error(`${file} has no "## ${heading}" section. Update website/build-pages.mjs.`);
  const end = text.indexOf("\n## ", start + 4);
  return text.slice(start + 1, end === -1 ? undefined : end).trim();
}

/** Files that have a page on the site. Links to anything else go to GitHub. */
const PAGES = {
  "README.md": "/",
  "docs/setup.md": "/install",
  "docs/configuration.md": "/configuration",
  "docs/adding-a-check.md": "/checks",
  "docs/faq.md": "/faq",
  "CONTRIBUTING.md": "/contributing",
};

/** Rewrites the relative links and images of `source` so they work on the site. */
function links(markdown, source) {
  // Pictures stay in the repository, so the site loads them from GitHub.
  const pictured = markdown.replace(
    /src="(?!https?:)([^"]+)"/g,
    (_, target) => `src="${repo}/raw/main/${posix.join(posix.dirname(source), target)}"`,
  );
  return pictured.replace(/\]\((?!https?:|mailto:|#)([^)\s]+)\)/g, (_, target) => {
    const [path, anchor] = target.split("#");
    const file = posix.join(posix.dirname(source), path);
    const hash = anchor ? `#${anchor}` : "";
    if (file === "README.md" && anchor === "install") return "](/install)";
    if (file === "README.md" && anchor) return `](${repo}${hash})`;
    return PAGES[file] ? `](${PAGES[file]}${hash})` : `](${repo}/blob/main/${file}${hash})`;
  });
}

const readme = read("README.md");
const intro = readme.slice(readme.indexOf("</div>") + "</div>".length, readme.indexOf("\n## Install")).trim();
const demote = (markdown) => markdown.replace(/^# /, "## ");

const pages = {
  "index.md": `# RepoHerd\n\n${links(intro, "README.md")}\n\n[Install it](/install)`,
  "install.md": `# Install\n\n${links(section("README.md", "Install").replace(/^## Install\n/, ""), "README.md")}\n\n${demote(links(read("docs/setup.md"), "docs/setup.md"))}`,
  "configuration.md": links(read("docs/configuration.md"), "docs/configuration.md"),
  "checks.md": `# Checks\n\n${links(section("docs/configuration.md", "Pull request checks").replace(/^## .*\n/, ""), "docs/configuration.md")}\n\n${demote(links(read("docs/adding-a-check.md"), "docs/adding-a-check.md"))}`,
  "faq.md": links(read("docs/faq.md"), "docs/faq.md"),
  "contributing.md": links(read("CONTRIBUTING.md"), "CONTRIBUTING.md"),
};

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const [name, markdown] of Object.entries(pages)) writeFileSync(new URL(name, out), `${markdown}\n`);
