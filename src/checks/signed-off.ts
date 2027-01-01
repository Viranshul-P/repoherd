import { z } from "zod";
import { messages as m } from "../messages.js";
import { defineCheck } from "./types.js";

// Require the name and email on the same line as the trailer.
const signOff = /^Signed-off-by:[ \t]+[^\s<>]+(?:[ \t]+[^\s<>]+)*[ \t]+<[^<>\s@]+@[^<>\s@]+>[ \t]*$/im;

export const signedOff = defineCheck({
  id: "signed_off",
  title: "Commit sign-off",
  config: z.strictObject({
    enabled: z.boolean().default(false),
  }),
  async run(pr, _config, reader) {
    const commits = await reader.pullRequestCommits(pr.number);
    const missing = commits.filter((c) => !c.isMerge && !signOff.test(c.message)).map((c) => c.sha.slice(0, 7));
    return missing.length === 0
      ? { passed: true, message: m.allSignedOff() }
      : { passed: false, message: m.missingSignOff(missing) };
  },
});
