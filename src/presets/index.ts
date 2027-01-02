import type { Config } from "../config.js";
import { swoc } from "./swoc.js";

type DeepPartial<T> = T extends readonly unknown[] ? T : T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T;

/** A contribution-program preset. Never allowed to set `mode` or `program` — maintainers control activation. */
export type Preset = Omit<DeepPartial<Omit<Config, "mode" | "program">>, "checks"> & {
  checks?: DeepPartial<Config["checks"]> & Record<string, Record<string, unknown>>;
};

export const PRESET_NAMES = ["swoc"] as const;
export type PresetName = (typeof PRESET_NAMES)[number];

export const PRESETS: Record<PresetName, Preset> = {
  swoc,
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Merge preset defaults with user values so user scalars, objects, and arrays always win. */
export function mergePreset(
  defaults: Record<string, unknown>,
  overrides: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...defaults };
  for (const [key, value] of Object.entries(overrides)) {
    const base = out[key];
    if (isPlainObject(base) && isPlainObject(value)) {
      out[key] = mergePreset(base, value);
    } else if (value !== undefined) {
      out[key] = value;
    }
  }
  return out;
}
