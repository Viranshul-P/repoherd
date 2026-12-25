import { z } from "zod";
import { messages as m } from "../messages.js";
import { defineCheck } from "./types.js";

const defaultTypes = ["feat", "fix", "docs", "test", "refactor", "perf", "build", "ci", "chore", "style", "revert"];
const typeName = z.string().regex(/^[^\s():!]+$/);

export const conventionalTitle = defineCheck({
  id: "conventional_title",
  title: "Conventional title",
  config: z.strictObject({
    enabled: z.boolean().default(false),
    types: z.array(typeName).min(1).default(defaultTypes),
  }),
  async run(pr, { types }) {
    // Parse the prefix separately so a missing space doesn't lose the scope or breaking marker.
    const colon = pr.title.indexOf(":");
    const prefix = colon < 0 ? "" : pr.title.slice(0, colon);
    const [, type, scope] = /^([^\s():!]+)(?:\(([^()]+)\))?!?$/.exec(prefix) ?? [];
    const validPrefix = type && types.includes(type) && scope?.trim() !== "";

    const subject = (type ? pr.title.slice(colon + 1) : pr.title).trim();
    if (validPrefix && pr.title[colon + 1] === " " && subject) {
      return { passed: true, message: m.conventionalTitleOk() };
    }

    const examplePrefix = validPrefix ? prefix : types[0]!;
    return { passed: false, message: m.conventionalTitleInvalid(examplePrefix, subject) };
  },
});
