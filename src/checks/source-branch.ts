import { z } from "zod";
import { messages as m } from "../messages.js";
import { defineCheck } from "./types.js";

/** Pull requests from a fork should use a feature branch rather than `main` or `master`. */
export const sourceBranch = defineCheck({
  id: "source_branch",
  title: "Source branch",
  config: z.strictObject({
    enabled: z.boolean().default(false),
    blocked: z.array(z.string()).default(["main", "master"]),
  }),
  async run(pr, config) {
    if (pr.fromFork && config.blocked.includes(pr.headBranch)) {
      return { passed: false, message: m.sourceBranchBlocked(pr.headBranch) };
    }
    return { passed: true, message: m.sourceBranchOk() };
  },
});
