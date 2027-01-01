import { z } from "zod";
import { messages as m } from "../messages.js";
import { defineCheck } from "./types.js";

export const maxOpenPrs = defineCheck({
  id: "max_open_prs",
  title: "Open pull requests",
  config: z.strictObject({
    enabled: z.boolean().default(false),
    max: z.number().int().min(1).max(50).default(3),
  }),
  async run(pr, { max }, reader) {
    const open = await reader.openPullRequestsBy(pr.author);
    // A newly opened PR may not appear in the listing yet.
    const numbers = open.includes(pr.number) ? open : [...open, pr.number];
    return numbers.length <= max
      ? { passed: true, message: m.openPrCount(numbers.length, max) }
      : { passed: false, message: m.tooManyOpenPrs(numbers, max) };
  },
});
