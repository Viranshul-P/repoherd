import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { describe, expect, it } from "vitest";

function prose(markdown: string) {
  let fence = "";
  return markdown.split(/\r?\n/).filter((line) => {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1];
    if (fence) {
      if (marker?.startsWith(fence) && line.trim() === marker) fence = "";
      return false;
    }
    if (marker) fence = marker;
    return !marker;
  });
}

function headings(lines: string[]) {
  const ids = new Set<string>();
  for (const line of lines) {
    const heading = line.match(/^ {0,3}#{1,6}\s+(.+)/)?.[1];
    if (!heading) continue;
    const base = heading
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}_ -]/gu, "")
      .replaceAll(" ", "-");
    let id = base;
    for (let suffix = 1; ids.has(id); suffix++) id = base + "-" + suffix;
    ids.add(id);
  }
  return ids;
}

const files = [
  ...readdirSync("."),
  ...readdirSync("docs", { recursive: true, encoding: "utf8" }).map((name) => join("docs", name)),
].filter((name) => name.endsWith(".md"));
const docs = new Map(files.map((file) => [file, prose(readFileSync(file, "utf8"))]));
const anchors = new Map([...docs].map(([file, lines]) => [file, headings(lines)]));

describe("documentation links", () => {
  it.each(files)("%s has no broken local links", (file) => {
    const broken: string[] = [];
    for (const line of docs.get(file)!) {
      for (const [, link] of line.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
        if (!link || /^(?:[a-z]+:|\/\/)/i.test(link)) continue;
        const [path, fragment] = link.split("#");
        const target = path ? normalize(join(dirname(file), decodeURIComponent(path))) : file;
        if (!existsSync(target) || (fragment && anchors.get(target)?.has(decodeURIComponent(fragment)) === false)) {
          broken.push(link);
        }
      }
    }
    expect(broken, file + " has broken links: " + broken.join(", ")).toEqual([]);
  });

  it("ignores example headings and numbers repeated headings", () => {
    const lines = prose("# Start!\n~~~sh\n# comment\n~~~\n## Start!");
    expect([...headings(lines)]).toEqual(["start", "start-1"]);
  });
});
