import { z } from "zod";
import { messages as m } from "../messages.js";
import { defineCheck } from "./types.js";

/** The PR author must be assigned to every issue it closes. */
export const authorAssigned = defineCheck({
  id: "author_assigned",
  title: "Author assigned",
  config: z.strictObject({
    enabled: z.boolean().default(false),
  }),
  async run(pr, _config, reader) {
    const issues = await reader.linkedIssues(pr.number);
    if (issues.length === 0) return { passed: true, message: m.authorAssignedNoIssues() };

    const author = pr.author.toLowerCase();
    const missing: number[] = [];
    for (const number of issues) {
      const issue = await reader.issue(number);
      if (!issue.assignees.some((login) => login.toLowerCase() === author)) missing.push(number);
    }

    return missing.length === 0
      ? { passed: true, message: m.authorAssignedOk(issues) }
      : { passed: false, message: m.authorAssignedMissing(missing) };
  },
});
