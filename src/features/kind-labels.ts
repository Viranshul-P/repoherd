import type { PlannedAction } from "../actions.js";
import { type ChangeKind, classify } from "../classify.js";
import type { Config } from "../config.js";
import type { Event } from "../context.js";
import type { Reader } from "../github.js";

export const KIND_LABELS = ["kind: docs", "kind: tests", "kind: code", "kind: sensitive"] as const;

const LABEL_BY_KIND: Record<ChangeKind, (typeof KIND_LABELS)[number]> = {
  docs: "kind: docs",
  tests: "kind: tests",
  code: "kind: code",
  sensitive: "kind: sensitive",
};

/** Keep exactly one kind label on a pull request, so maintainers can spot quick reviews. */
export async function runKindLabels(event: Event, config: Config, reader: Reader): Promise<PlannedAction[]> {
  if (event.kind !== "pull_request" || !config.kind_labels.enabled || event.authorIsBot) return [];

  const { number } = event.pr;
  const files = await reader.changedFiles(number);
  const wanted = LABEL_BY_KIND[classify(files)];
  const current = (await reader.issue(number)).labels;

  const actions: PlannedAction[] = KIND_LABELS.filter((l) => l !== wanted && current.includes(l)).map((label) => ({
    type: "removeLabel",
    issue: number,
    label,
  }));
  if (!current.includes(wanted)) actions.push({ type: "addLabel", issue: number, label: wanted });
  return actions;
}
