import { z } from "zod";
import { messages as m } from "../messages.js";
import { defineCheck } from "./types.js";

/** The PR title must have at least `min_length` characters. */
export const titleLength = defineCheck({
  id: "title_length",
  title: "Title length",
  config: z.strictObject({
    enabled: z.boolean().default(false),
    min_length: z.number().int().min(1).default(10),
  }),
  async run(pr, config) {
    return pr.title.trim().length >= config.min_length
      ? { passed: true, message: m.titleLengthOk() }
      : { passed: false, message: m.titleTooShort(config.min_length) };
  },
});
