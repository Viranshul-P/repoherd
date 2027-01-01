import type { PlannedAction } from "../actions.js";
import type { Config } from "../config.js";
import type { Event } from "../context.js";
import type { Reader } from "../github.js";

export async function runPathLabels(event: Event, config: Config, reader: Reader): Promise<PlannedAction[]> {
  if (event.kind !== "pull_request" || event.authorIsBot) return [];

  const rules = Object.entries(config.path_labels);
  if (rules.length === 0) return [];

  const { number } = event.pr;
  const files = await reader.changedFiles(number);
  const current = (await reader.issue(number)).labels;

  const actions: PlannedAction[] = [];

  for (const [label, prefixes] of rules) {
    if (current.includes(label)) continue;

    if (files.some((file) => prefixes.some((prefix) => file.startsWith(prefix)))) {
      actions.push({ type: "addLabel", issue: number, label });
    }
  }

  return actions;
}
