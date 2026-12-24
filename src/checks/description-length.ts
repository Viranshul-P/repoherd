import { z } from "zod";
import { messages as m } from "../messages.js";
import { defineCheck } from "./types.js";

/** The PR description must have at least `min_length` real characters (excluding HTML comments). */
export const descriptionLength = defineCheck({
  id: "description_length",
  title: "Description length",
  config: z.strictObject({
    enabled: z.boolean().default(false),
    min_length: z.number().int().min(1).default(30),
  }),
  async run(pr, config) {
    const cleaned = pr.body.replace(/<!--[\s\S]*?-->/g, "").trim();
    return cleaned.length >= config.min_length
      ? { passed: true, message: m.descriptionLengthOk() }
      : { passed: false, message: m.descriptionTooShort(config.min_length) };
  },
});
