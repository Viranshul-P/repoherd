import { z } from "zod";
import { incompleteFileList } from "../github.js";
import { messages as m } from "../messages.js";
import { matchingPaths } from "./blocked-files.js";
import { defineCheck } from "./types.js";

export const restrictedPaths = defineCheck({
  id: "restricted_paths",
  title: "Restricted paths",
  config: z.strictObject({
    enabled: z.boolean().default(false),
    paths: z.array(z.string().min(1)).default([".github/", "dist/"]),
  }),
  async run(pr, config, reader) {
    if (!["FIRST_TIMER", "FIRST_TIME_CONTRIBUTOR", "NONE"].includes(pr.authorAssociation)) {
      return { passed: true, message: m.restrictedPathsExempt() };
    }
    if (!config.paths.length) return { passed: true, message: m.restrictedPathsOk() };
    if (pr.changedFileCount === null || pr.changedFileCount > 3000) {
      return { passed: false, message: m.incompletePaths() };
    }
    try {
      const files = await reader.changedFiles(pr.number, pr.changedFileCount);
      const matches = matchingPaths(files, config.paths);
      return matches.length
        ? { passed: false, message: m.restrictedPathsFound(matches) }
        : { passed: true, message: m.restrictedPathsOk() };
    } catch (error) {
      if (error !== incompleteFileList) throw error;
      return { passed: false, message: m.incompletePaths() };
    }
  },
});
