import { z } from "zod";
import { messages as m } from "../messages.js";
import { defineCheck } from "./types.js";

const normalize = (text: string) => text.trim().toLowerCase();

/** Find populated ATX heading sections, ignoring comments and headings in fenced code. */
function filledSections(body: string): Set<string> {
  const filled = new Set<string>();
  let section: string | undefined;
  let fence: string | undefined;

  // Match backtick code first so literal comment markers do not hide later headings.
  // Keep line breaks so a comment cannot accidentally join two Markdown lines.
  const visible = body.replace(/(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)|<!--[\s\S]*?(?:-->|$)/g, (match) =>
    match.startsWith("`") ? match : match.replace(/[^\r\n]/g, ""),
  );
  for (const line of visible.split(/\r?\n/)) {
    const marker = /^ {0,3}(`{3,}(?=[^`]*$)|~{3,})(.*)$/.exec(line);
    const delimiter = marker?.[1];
    if (fence) {
      if (delimiter && delimiter[0] === fence[0] && delimiter.length >= fence.length && !marker?.[2]?.trim()) {
        fence = undefined;
      }
    } else if (delimiter) {
      fence = delimiter;
    } else {
      const heading = /^ {0,3}#{1,6}(?:[ \t]+|$)(.*)$/.exec(line);
      if (heading) {
        section = normalize((heading[1] ?? "").replace(/(?:^|[ \t]+)#+[ \t]*$/, ""));
        continue;
      }
    }
    if (section !== undefined && line.trim()) filled.add(section);
  }
  return filled;
}

export const templateFilled = defineCheck({
  id: "template_filled",
  title: "Template filled",
  config: z.strictObject({
    enabled: z.boolean().default(false),
    required_sections: z.array(z.string().trim().min(1)).default([]),
  }),
  async run(pr, config) {
    const filled = filledSections(pr.body);
    const missing = config.required_sections.filter((section) => !filled.has(normalize(section)));
    return missing.length === 0
      ? { passed: true, message: m.templateFilledOk() }
      : { passed: false, message: m.templateSectionsMissing(missing) };
  },
});
