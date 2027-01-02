import type { PlannedAction } from "../actions.js";
import type { Config } from "../config.js";
import type { Event } from "../context.js";
import type { Reader } from "../github.js";
import { messages as m } from "../messages.js";

export const NEEDS_INFO_LABEL = "needs-info";
const MARKER = "<!-- repoherd:needs-info -->";

/** Length of what the author wrote. HTML comments are issue template instructions, so they don't count. */
export function writtenLength(body: string): number {
  return body.replace(/<!--[\s\S]*?(-->|$)/g, "").trim().length;
}

/** Ask for details when a new issue is (nearly) empty, and drop the label once they are added. */
export async function runNeedsInfo(event: Event, config: Config, reader: Reader): Promise<PlannedAction[]> {
  if (!config.needs_info.enabled || event.kind !== "issue") return [];
  if (event.authorIsBot || event.authorIsMaintainer) return [];

  const { number } = event;
  const enough = writtenLength(event.body) >= config.needs_info.min_length;
  const labelled = (await reader.issue(number)).labels.includes(NEEDS_INFO_LABEL);

  if (enough) return labelled ? [{ type: "removeLabel", issue: number, label: NEEDS_INFO_LABEL }] : [];
  // Editing an older issue must not start flagging it.
  if (event.action !== "opened" || labelled) return [];

  const actions: PlannedAction[] = [{ type: "addLabel", issue: number, label: NEEDS_INFO_LABEL }];
  if ((await reader.findBotComment(number, MARKER)) === null) {
    actions.push({ type: "comment", issue: number, body: `${m.needsInfo()}\n\n${MARKER}` });
  }
  return actions;
}
