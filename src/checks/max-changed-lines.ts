import { z } from "zod";
import { messages as m } from "../messages.js";
import { defineCheck } from "./types.js";

/** The PR must change at most `max` lines (added plus deleted, including lock and generated files). */
export const maxChangedLines = defineCheck({
  id: "max_changed_lines",
  title: "Max changed lines",
  config: z.strictObject({
    enabled: z.boolean().default(false),
    max: z.number().int().min(1).default(500),
  }),
  async run(pr, config) {
    return pr.changedLines <= config.max
      ? { passed: true, message: m.maxChangedLinesOk(pr.changedLines, config.max) }
      : { passed: false, message: m.maxChangedLinesTooMany(pr.changedLines, config.max) };
  },
});
