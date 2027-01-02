import { z } from "zod";
import { messages as m } from "../messages.js";
import { defineCheck } from "./types.js";

/** Validates changes to RepoHerd's own config file at the PR's head commit. */
export const configValid = defineCheck({
  id: "config_valid",
  title: "Config valid",
  config: z.strictObject({
    enabled: z.boolean().default(true),
  }),
  async run(pr, _config, reader, configPath = ".github/repoherd.yml") {
    const files = await reader.changedFiles(pr.number);
    if (!files.includes(configPath)) {
      return { passed: true, message: m.configNotChanged() };
    }

    // Safety: the head version is only parsed to report errors. It must never be used to decide anything.
    const content = await reader.readFile(configPath, pr.headSha);
    if (content === null) {
      return { passed: true, message: m.configNotChanged() };
    }

    // Dynamic import avoids a circular dependency because config.ts imports CHECKS from checks/index.ts.
    const { parseConfig } = await import("../config.js");
    try {
      parseConfig(content);
      return { passed: true, message: m.configValid() };
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      return { passed: false, message: m.configInvalid(reason) };
    }
  },
});
