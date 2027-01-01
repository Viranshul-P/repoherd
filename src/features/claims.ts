import type { PlannedAction } from "../actions.js";
import { parseCommandHints, parseCommands } from "../commands.js";
import type { Config } from "../config.js";
import type { Event } from "../context.js";
import type { Reader } from "../github.js";
import { messages as m } from "../messages.js";

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** /help, /take and /release on issues, with a per-person claim limit. Maintainers can also /release @someone. */
export async function runClaims(event: Event, config: Config, reader: Reader): Promise<PlannedAction[]> {
  if (!config.claims.enabled || event.kind !== "issue_comment" || event.comment.authorIsBot) return [];

  const commands = parseCommands(event.comment.body);
  const command = commands[0];
  const user = event.comment.author;
  const n = event.issueNumber;
  const reply = (body: string): PlannedAction[] => [{ type: "comment", issue: n, body }];

  if (!command) {
    const [hint] = parseCommandHints(event.comment.body);
    if (!hint) return [];
    return reply(event.isPullRequest ? m.isPullRequest(user) : m.commandNotAlone(user, hint));
  }

  if (event.isPullRequest) return reply(m.isPullRequest(user));
  if (commands.some((c) => c.name === "help")) return reply(m.help());
  if (commands.length > 1) {
    return reply(commands.some((c) => c.name === "take") ? m.bothCommands(user) : m.severalReleases(user));
  }
  if (command.target && !event.comment.authorIsMaintainer) return reply(m.releaseOthersRefused(user));

  const issue = await reader.issue(n);
  const mine = issue.assignees.some((a) => same(a, user));

  if (command.target) {
    const { target } = command;
    const assignee = issue.assignees.find((a) => same(a, target));
    if (!assignee) return reply(m.targetNotAssigned(user, target));
    return [{ type: "unassign", issue: n, login: assignee }, ...reply(m.releasedByMaintainer(user, assignee))];
  }

  if (command.name === "release") {
    if (!mine) return reply(m.notAssigned(user));
    return [{ type: "unassign", issue: n, login: user }, ...reply(m.released(user))];
  }

  // /take
  if (issue.state === "closed") return reply(m.closed(user));
  if (mine) return reply(m.alreadyYours(user));
  if (issue.assignees.length > 0) return reply(m.takenBy(user, issue.assignees, event.owner, event.repo));

  const blocked = issue.labels.filter((l) => config.claims.blocked_labels.some((b) => same(b, l)));
  if (blocked.length > 0) return reply(m.blocked(user, blocked));

  const required = config.claims.required_labels;
  if (required.length > 0 && !issue.labels.some((label) => required.some((r) => same(r, label)))) {
    return reply(m.requiredLabels(user, required));
  }

  const held = (await reader.openIssuesAssignedTo(user)).filter((i) => i !== n);
  if (held.length >= config.claims.max_per_user) return reply(m.limit(user, config.claims.max_per_user, held));

  return [{ type: "assign", issue: n, login: user }, ...reply(m.assigned(user, config.claims.welcome_message))];
}
