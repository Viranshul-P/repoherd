import { z } from "zod";
import { messages as m } from "../messages.js";
import { defineCheck } from "./types.js";

export function matchingPaths(files: string[], paths: string[]): string[] {
  return [
    ...new Set(
      files.filter((file) => paths.some((path) => (path.endsWith("/") ? file.startsWith(path) : file === path))),
    ),
  ];
}

export const blockedFiles = defineCheck({
  id: "blocked_files",
  title: "Blocked files",
  config: z.strictObject({
    enabled: z.boolean().default(false),
    paths: z.array(z.string().min(1)).default([]),
  }),
  async run(pr, config, reader) {
    const files = await reader.changedFiles(pr.number);
    const matches = matchingPaths(files, config.paths);
    return matches.length === 0
      ? { passed: true, message: m.blockedFilesOk() }
      : { passed: false, message: m.blockedFilesFound(matches) };
  },
});
