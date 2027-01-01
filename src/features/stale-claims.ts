import type { PlannedAction } from "../actions.js";
import type { Config } from "../config.js";
import type { Event } from "../context.js";
import type { Reader, TimelineEvent } from "../github.js";
import { messages } from "../messages.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export const staleReminderMarker = (login: string) => `<!-- repoherd:stale-reminder:${login.toLowerCase()} -->`;

function latestBotAssignmentMs(events: TimelineEvent[], login: string): number | null {
  const target = login.toLowerCase();
  let latest: { ms: number; actorIsBot: boolean } | null = null;
  for (const event of events) {
    if (event.kind !== "assigned" || event.assignee.toLowerCase() !== target) continue;
    const ms = Date.parse(event.createdAt);
    if (!Number.isFinite(ms)) continue;
    if (!latest || ms >= latest.ms) {
      latest = { ms, actorIsBot: event.actorIsBot };
    }
  }
  return latest && latest.actorIsBot ? latest.ms : null;
}

function lastActivityMs(events: TimelineEvent[], login: string, assignedAtMs: number): number {
  const target = login.toLowerCase();
  let last = assignedAtMs;
  for (const event of events) {
    if (event.kind !== "commented" || event.author.toLowerCase() !== target) continue;
    const ms = Date.parse(event.createdAt);
    if (Number.isFinite(ms) && ms > last) last = ms;
  }
  return last;
}

function latestReminderAfterMs(events: TimelineEvent[], login: string, afterMs: number): number | null {
  const marker = staleReminderMarker(login);
  let latest: number | null = null;
  for (const event of events) {
    if (event.kind !== "commented" || !event.authorIsBot || !event.body.includes(marker)) continue;
    const ms = Date.parse(event.createdAt);
    if (!Number.isFinite(ms) || ms <= afterMs) continue;
    if (latest === null || ms > latest) latest = ms;
  }
  return latest;
}

export async function runStaleClaims(
  event: Event,
  config: Config,
  reader: Reader,
  now = Date.now(),
): Promise<PlannedAction[]> {
  const stale = config.claims.stale;
  if (event.kind !== "schedule" || !config.claims.enabled || !stale.enabled) return [];

  const remindMs = stale.remind_after_days * DAY_MS;
  const graceMs = stale.release_after_days > 0 ? (stale.release_after_days - stale.remind_after_days) * DAY_MS : null;
  const actions: PlannedAction[] = [];

  for (const item of await reader.openAssignedIssues()) {
    const timeline = await reader.issueTimeline(item.number);
    const botAssigned: Array<{ login: string; assignedAtMs: number }> = [];
    for (const login of item.assignees) {
      const assignedAtMs = latestBotAssignmentMs(timeline, login);
      if (assignedAtMs !== null) botAssigned.push({ login, assignedAtMs });
    }
    if (botAssigned.length === 0) continue;

    // Draft PRs are included by openPullRequestsClosing and count as active work.
    if ((await reader.openPullRequestsClosing(item.number)).length > 0) continue;

    for (const { login, assignedAtMs } of botAssigned) {
      const activityMs = lastActivityMs(timeline, login, assignedAtMs);
      const reminderMs = latestReminderAfterMs(timeline, login, activityMs);

      if (reminderMs === null) {
        if (now - activityMs >= remindMs) {
          actions.push({
            type: "comment",
            issue: item.number,
            body: `${messages.staleReminder(login, stale.remind_after_days, stale.release_after_days)}\n\n${staleReminderMarker(login)}`,
          });
        }
      } else if (graceMs !== null && now - reminderMs >= graceMs) {
        actions.push({ type: "unassign", issue: item.number, login });
        actions.push({
          type: "comment",
          issue: item.number,
          body: messages.staleReleased(login, stale.release_after_days),
        });
      }
    }
  }
  return actions;
}
