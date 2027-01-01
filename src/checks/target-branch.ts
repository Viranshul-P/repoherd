import { z } from "zod";
import { messages as m } from "../messages.js";
import { defineCheck } from "./types.js";

/** The PR must target one of the `allowed` base branches (exact match). */
export const targetBranch = defineCheck({
  id: "target_branch",
  title: "Target branch",
  config: z.strictObject({
    enabled: z.boolean().default(false),
    allowed: z.array(z.string().min(1)).min(1).default(["main"]),
  }),
  async run(pr, config) {
    return config.allowed.includes(pr.baseBranch)
      ? { passed: true, message: m.targetBranchOk(pr.baseBranch) }
      : { passed: false, message: m.targetBranchWrong(config.allowed) };
  },
});
