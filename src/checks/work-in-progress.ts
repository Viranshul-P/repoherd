import { z } from "zod";
import { messages } from "../messages.js";
import { defineCheck } from "./types.js";

/** Fail when the title says the work is not ready to merge yet. */
export const workInProgress = defineCheck({
  id: "work_in_progress",
  title: "Work in progress",
  config: z.strictObject({ enabled: z.boolean().default(false) }),
  async run(pr) {
    const marked = /(?<![\w-])(wip|do not merge)(?![\w-])/i.test(pr.title);
    return marked
      ? { passed: false, message: messages.workInProgress }
      : { passed: true, message: "Title does not say work in progress." };
  },
});
