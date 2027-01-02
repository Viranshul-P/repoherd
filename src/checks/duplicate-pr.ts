import { z } from "zod";
import { messages as m } from "../messages.js";
import { defineCheck } from "./types.js";

/** No other open PR may close the same issue, so two people don't unknowingly do the same work. */
export const duplicatePr = defineCheck({
  id: "duplicate_pr",
  title: "Duplicate pull request",
  config: z.strictObject({
    enabled: z.boolean().default(false),
  }),
  async run(pr, _config, reader) {
    const issues = await reader.linkedIssues(pr.number);
    const found = (await Promise.all(issues.map((n) => reader.openPullRequestsClosing(n)))).flat();
    // Keyed by number: one PR can close several of the same issues.
    const others = new Map(found.filter((o) => o.number !== pr.number).map((o) => [o.number, o]));
    return others.size === 0
      ? { passed: true, message: m.duplicatePrNone() }
      : { passed: false, message: m.duplicatePrFound([...others.values()]) };
  },
});
