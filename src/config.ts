import { parse } from "yaml";
import { z } from "zod";
import { CHECKS } from "./checks/index.js";
import type { Event } from "./context.js";
import type { Reader } from "./github.js";
import { PRESET_NAMES, PRESETS, mergePreset } from "./presets/index.js";

const StaleClaimsSchema = z
  .strictObject({
    enabled: z.boolean().default(false),
    remind_after_days: z.number().int().min(1).default(7),
    release_after_days: z.number().int().min(0).default(14),
  })
  .refine((stale) => stale.release_after_days === 0 || stale.release_after_days > stale.remind_after_days, {
    message: "release_after_days must be 0 or greater than remind_after_days",
    path: ["release_after_days"],
  });

// Strict objects: a typo in the config is an error, not a silently ignored key.
const ClaimsSchema = z.strictObject({
  enabled: z.boolean().default(true),
  max_per_user: z.number().int().min(1).max(50).default(2),
  blocked_labels: z.array(z.string()).default([]),
  welcome_message: z.string().max(500).optional(),
  required_labels: z.array(z.string()).default([]),
  stale: StaleClaimsSchema.prefault({}),
});

// Each check brings its own schema, so adding a check never means editing this file.
const ChecksSchema = z.strictObject({
  enabled: z.boolean().default(true),
  // Maintainers' own PRs are not gated by default.
  skip_maintainers: z.boolean().default(true),
  skip_label: z.string().default(""),
  ...Object.fromEntries(CHECKS.map((c) => [c.id, c.config.prefault({})])),
});

const PrSizeSchema = z
  .strictObject({
    enabled: z.boolean().default(false),
    small_max: z.number().int().min(1).default(50),
    medium_max: z.number().int().min(1).default(250),
    // Files or folders (ending with "/") whose lines don't count.
    ignore: z.array(z.string().min(1)).default([]),
  })
  .refine((config) => config.small_max < config.medium_max, {
    message: "small_max must be less than medium_max",
    path: ["small_max"],
  });

const ConflictsSchema = z.strictObject({
  enabled: z.boolean().default(false),
});

const ThankFirstMergeSchema = z.strictObject({
  enabled: z.boolean().default(false),
});

const NeedsInfoSchema = z.strictObject({
  enabled: z.boolean().default(false),
  min_length: z.int().positive().default(30),
});

const KindLabelsSchema = z.strictObject({
  enabled: z.boolean().default(false),
});

export const ConfigSchema = z.strictObject({
  // shadow = only report what would happen. The safe default until a maintainer opts in.
  mode: z.enum(["off", "shadow", "active"]).default("shadow"),
  program: z.enum(PRESET_NAMES).optional(),
  claims: ClaimsSchema.prefault({}),
  checks: ChecksSchema.prefault({}),
  pr_size: PrSizeSchema.prefault({}),
  needs_info: NeedsInfoSchema.prefault({}),
  thank_first_merge: ThankFirstMergeSchema.prefault({}),
  kind_labels: KindLabelsSchema.prefault({}),
  reviewers: z.array(z.string()).default([]),
  path_labels: z.record(z.string().min(1), z.array(z.string().min(1))).default({}),
  conflicts: ConflictsSchema.prefault({}),
});

export type Config = z.infer<typeof ConfigSchema>;
export type Mode = Config["mode"];

/** Scheduled runs lack repository metadata. Never read the rules from a PR's head branch. */
export async function loadConfig(event: Event, path: string, reader: Reader): Promise<Config> {
  const ref = event.kind === "schedule" ? await reader.defaultBranch() : event.defaultBranch;
  return parseConfig(await reader.readFile(path, ref));
}

/** Parse the YAML text of the config file. `null` (no file) gives the defaults. */
export function parseConfig(text: string | null): Config {
  const raw = text === null ? {} : (parse(text) ?? {});
  let candidate: unknown = raw;
  if (typeof raw === "object" && raw !== null && !Array.isArray(raw) && "program" in raw && raw.program !== undefined) {
    const program = (raw as Record<string, unknown>).program;
    if (typeof program !== "string" || !(program in PRESETS)) {
      throw new Error(
        `Invalid repoherd config: program: unknown preset ${JSON.stringify(program)} (expected one of: ${PRESET_NAMES.join(", ")})`,
      );
    }
    candidate = mergePreset(
      PRESETS[program as keyof typeof PRESETS] as Record<string, unknown>,
      raw as Record<string, unknown>,
    );
  }
  const result = ConfigSchema.safeParse(candidate);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");
    throw new Error(`Invalid repoherd config: ${problems}`);
  }
  return result.data;
}
