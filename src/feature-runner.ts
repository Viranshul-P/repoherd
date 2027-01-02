import { describe, executeAction, type PlannedAction, type Writer } from "./actions.js";
import type { Mode } from "./config.js";

export interface FeatureDefinition {
  name: string;
  plan: () => Promise<PlannedAction[]>;
}

export interface FeatureRunResult {
  lines: string[];
  errors: string[];
}

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function reportFeatureRun(
  result: FeatureRunResult,
  report: (lines: string[]) => Promise<void>,
  setFailed: (message: string) => void,
): Promise<void> {
  const lines = [...result.lines, ...result.errors.map((error) => `ERROR: ${error}`)];
  if (lines.length > 0) await report(lines);
  if (result.errors.length > 0) setFailed(result.errors.join("\n"));
}

export async function runFeatures(
  features: FeatureDefinition[],
  mode: Mode,
  writer: Writer,
): Promise<FeatureRunResult> {
  const result: FeatureRunResult = { lines: [], errors: [] };
  if (mode === "off") return result;

  for (const feature of features) {
    let actions: PlannedAction[];
    try {
      actions = await feature.plan();
    } catch (error) {
      result.errors.push(`${feature.name}: planning failed: ${errorMessage(error)}`);
      continue;
    }

    if (mode === "shadow") {
      result.lines.push(...actions.map((action) => `would ${describe(action)}`));
      continue;
    }

    for (const action of actions) {
      try {
        await executeAction(action, writer);
        result.lines.push(describe(action));
      } catch (error) {
        result.errors.push(`${feature.name}: ${describe(action)} failed: ${errorMessage(error)}`);
        break;
      }
    }
  }

  return result;
}
