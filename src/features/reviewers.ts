import type { PlannedAction } from "../actions.js";
import type { Config } from "../config.js";
import type { Event } from "../context.js";
import type { Reader } from "../github.js";

/** Request one reviewer per pull request in turn, skipping the author. */
export async function runReviewers(event: Event, config: Config, _reader: Reader): Promise<PlannedAction[]> {
  if (config.reviewers.length === 0 || event.kind !== "pull_request") return [];
  if (event.action !== "opened" && event.action !== "ready_for_review") return [];
  if (event.isDraft || event.authorIsBot) return [];
  if (event.requestedReviewers.length > 0 || event.requestedTeams.length > 0) return [];

  const { number, author } = event.pr;
  const list = config.reviewers;
  const authorLower = author.toLowerCase();
  const start = number % list.length;

  for (let i = 0; i < list.length; i++) {
    const candidate = list[(start + i) % list.length]!;
    if (candidate.toLowerCase() !== authorLower) {
      return [{ type: "requestReview", issue: number, login: candidate }];
    }
  }
  return [];
}
