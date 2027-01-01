import type { PlannedAction } from "../actions.js";
import type { Config } from "../config.js";
import type { Event } from "../context.js";
import type { Reader } from "../github.js";
import { messages } from "../messages.js";

const label = "needs-rebase";
const marker = "<!-- repoherd:conflicts -->";

export async function runConflicts(event: Event, config: Config, reader: Reader): Promise<PlannedAction[]> {
  if (event.kind !== "schedule" || !config.conflicts.enabled) return [];

  const actions: PlannedAction[] = [];
  for (const pr of await reader.openPullRequests()) {
    if (pr.isDraft || pr.authorIsBot) continue;
    const issue = pr.number;
    const labeled = pr.labels.some((name) => name.toLowerCase() === label);
    // GitHub computes mergeability asynchronously. Leave unknown states alone until the next run.
    if (pr.mergeable === "MERGEABLE" && labeled) actions.push({ type: "removeLabel", issue, label });
    if (pr.mergeable !== "CONFLICTING") continue;

    if (!labeled) actions.push({ type: "addLabel", issue, label });
    // The label can disappear and come back. The original comment is our durable reminder.
    if ((await reader.findBotComment(issue, marker)) === null) {
      actions.push({
        type: "comment",
        issue,
        body: `${messages.conflict(pr.repositoryUrl, pr.baseRefName)}\n\n${marker}`,
      });
    }
  }
  return actions;
}
