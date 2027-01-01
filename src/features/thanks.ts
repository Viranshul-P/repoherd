import type { PlannedAction } from "../actions.js";
import type { Config } from "../config.js";
import type { Event } from "../context.js";
import type { Reader } from "../github.js";
import { messages as m } from "../messages.js";

const MARKER = "<!-- repoherd:thank-first-merge -->";

/** A kind word after someone's first merged pull request. */
export async function runThanks(event: Event, config: Config, reader: Reader): Promise<PlannedAction[]> {
  if (!config.thank_first_merge.enabled) return [];
  if (event.kind !== "pull_request_closed" || !event.merged || event.authorIsBot) return [];

  // Search may or may not include the pull request that was just merged, so leave it out.
  const earlier = (await reader.mergedPullRequestsBy(event.author)).filter((n) => n !== event.number);
  if (earlier.length > 0) return [];
  // Re-running the workflow must not thank twice.
  if ((await reader.findBotComment(event.number, MARKER)) !== null) return [];

  return [{ type: "comment", issue: event.number, body: `${m.thanksFirstMerge(event.author)}\n\n${MARKER}` }];
}
