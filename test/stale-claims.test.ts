import { describe, expect, it, vi } from "vitest";
import { parseConfig } from "../src/config.js";
import { runStaleClaims, staleReminderMarker } from "../src/features/stale-claims.js";
import type { TimelineEvent } from "../src/github.js";
import { fakeReader, prEvent } from "./fakes.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const schedule = { kind: "schedule", owner: "o", repo: "r" } as const;
const enabled = parseConfig(
  "claims:\n  stale:\n    enabled: true\n    remind_after_days: 7\n    release_after_days: 14",
);
const daysAgo = (now: number, days: number) => new Date(now - days * DAY_MS).toISOString();

describe("runStaleClaims", () => {
  const now = Date.parse("2027-01-20T12:00:00Z");

  it("does nothing when disabled, on non-schedule events, or when claims are off", async () => {
    const openAssignedIssues = vi.fn(async () => [{ number: 12, assignees: ["alice"] }]);
    const reader = fakeReader({ openAssignedIssues });
    expect(await runStaleClaims(schedule, parseConfig(null), reader, now)).toEqual([]);
    expect(await runStaleClaims(prEvent(), enabled, reader, now)).toEqual([]);
    expect(
      await runStaleClaims(
        schedule,
        parseConfig("claims:\n  enabled: false\n  stale:\n    enabled: true"),
        reader,
        now,
      ),
    ).toEqual([]);
    expect(openAssignedIssues).not.toHaveBeenCalled();
  });

  it("ignores issues whose latest assigned event for the user was by a human", async () => {
    const openPullRequestsClosing = vi.fn(async () => []);
    const timeline: TimelineEvent[] = [
      { kind: "assigned", assignee: "alice", actorIsBot: true, createdAt: daysAgo(now, 30) },
      { kind: "assigned", assignee: "alice", actorIsBot: false, createdAt: daysAgo(now, 20) },
    ];
    const actions = await runStaleClaims(
      schedule,
      enabled,
      fakeReader({
        openAssignedIssues: async () => [{ number: 12, assignees: ["alice"] }],
        issueTimeline: async () => timeline,
        openPullRequestsClosing,
      }),
      now,
    );
    expect(actions).toEqual([]);
    expect(openPullRequestsClosing).not.toHaveBeenCalled();
  });

  it("reminds once after remind_after_days and never releases without a prior reminder", async () => {
    const timeline: TimelineEvent[] = [
      { kind: "assigned", assignee: "alice", actorIsBot: true, createdAt: daysAgo(now, 40) },
    ];
    const actions = await runStaleClaims(
      schedule,
      enabled,
      fakeReader({
        openAssignedIssues: async () => [{ number: 12, assignees: ["alice"] }],
        issueTimeline: async () => timeline,
      }),
      now,
    );
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({ type: "comment", issue: 12 });
    if (actions[0]?.type !== "comment") throw new Error("Expected reminder comment");
    expect(actions[0].body).toContain(staleReminderMarker("alice"));
    expect(actions[0].body).toContain("7 days");
  });

  it("does not post a duplicate reminder before the release grace period passes", async () => {
    const timeline: TimelineEvent[] = [
      { kind: "assigned", assignee: "alice", actorIsBot: true, createdAt: daysAgo(now, 20) },
      {
        kind: "commented",
        author: "github-actions[bot]",
        authorIsBot: true,
        body: `Checking in\n\n${staleReminderMarker("alice")}`,
        createdAt: daysAgo(now, 6),
      },
    ];
    const actions = await runStaleClaims(
      schedule,
      enabled,
      fakeReader({
        openAssignedIssues: async () => [{ number: 12, assignees: ["alice"] }],
        issueTimeline: async () => timeline,
      }),
      now,
    );
    expect(actions).toEqual([]);
  });

  it("releases only after a bot reminder and release_after_days - remind_after_days days since it", async () => {
    const timeline: TimelineEvent[] = [
      { kind: "assigned", assignee: "alice", actorIsBot: true, createdAt: daysAgo(now, 20) },
      {
        kind: "commented",
        author: "github-actions[bot]",
        authorIsBot: true,
        body: `Checking in\n\n${staleReminderMarker("alice")}`,
        createdAt: daysAgo(now, 7),
      },
    ];
    const actions = await runStaleClaims(
      schedule,
      enabled,
      fakeReader({
        openAssignedIssues: async () => [{ number: 12, assignees: ["alice"] }],
        issueTimeline: async () => timeline,
      }),
      now,
    );
    expect(actions).toEqual([
      { type: "unassign", issue: 12, login: "alice" },
      { type: "comment", issue: 12, body: expect.stringContaining("@alice") },
    ]);
  });

  it("resets the clock on assignee comments and ignores reminders older than the comment", async () => {
    const recentTimeline: TimelineEvent[] = [
      { kind: "assigned", assignee: "alice", actorIsBot: true, createdAt: daysAgo(now, 30) },
      {
        kind: "commented",
        author: "github-actions[bot]",
        authorIsBot: true,
        body: staleReminderMarker("alice"),
        createdAt: daysAgo(now, 20),
      },
      { kind: "commented", author: "alice", authorIsBot: false, body: "Working on it!", createdAt: daysAgo(now, 3) },
    ];
    expect(
      await runStaleClaims(
        schedule,
        enabled,
        fakeReader({
          openAssignedIssues: async () => [{ number: 12, assignees: ["alice"] }],
          issueTimeline: async () => recentTimeline,
        }),
        now,
      ),
    ).toEqual([]);

    const staleAgainTimeline: TimelineEvent[] = [
      ...recentTimeline.slice(0, 2),
      { kind: "commented", author: "alice", authorIsBot: false, body: "Still on it", createdAt: daysAgo(now, 8) },
    ];
    const actions = await runStaleClaims(
      schedule,
      enabled,
      fakeReader({
        openAssignedIssues: async () => [{ number: 12, assignees: ["alice"] }],
        issueTimeline: async () => staleAgainTimeline,
      }),
      now,
    );
    expect(actions).toHaveLength(1);
    expect(actions[0]?.type).toBe("comment");
  });

  it("skips issues with an open closing PR (including drafts)", async () => {
    const timeline: TimelineEvent[] = [
      { kind: "assigned", assignee: "alice", actorIsBot: true, createdAt: daysAgo(now, 30) },
    ];
    const actions = await runStaleClaims(
      schedule,
      enabled,
      fakeReader({
        openAssignedIssues: async () => [{ number: 12, assignees: ["alice"] }],
        issueTimeline: async () => timeline,
        openPullRequestsClosing: async () => [{ number: 99, author: "alice" }],
      }),
      now,
    );
    expect(actions).toEqual([]);
  });

  it("never releases when release_after_days is 0", async () => {
    const remindOnly = parseConfig(
      "claims:\n  stale:\n    enabled: true\n    remind_after_days: 7\n    release_after_days: 0",
    );
    const timeline: TimelineEvent[] = [
      { kind: "assigned", assignee: "alice", actorIsBot: true, createdAt: daysAgo(now, 60) },
      {
        kind: "commented",
        author: "github-actions[bot]",
        authorIsBot: true,
        body: staleReminderMarker("alice"),
        createdAt: daysAgo(now, 50),
      },
    ];
    const actions = await runStaleClaims(
      schedule,
      remindOnly,
      fakeReader({
        openAssignedIssues: async () => [{ number: 12, assignees: ["alice"] }],
        issueTimeline: async () => timeline,
      }),
      now,
    );
    expect(actions).toEqual([]);
  });

  it("ignores reminder markers posted by non-bot users", async () => {
    const timeline: TimelineEvent[] = [
      { kind: "assigned", assignee: "alice", actorIsBot: true, createdAt: daysAgo(now, 20) },
      {
        kind: "commented",
        author: "mallory",
        authorIsBot: false,
        body: staleReminderMarker("alice"),
        createdAt: daysAgo(now, 10),
      },
    ];
    const actions = await runStaleClaims(
      schedule,
      enabled,
      fakeReader({
        openAssignedIssues: async () => [{ number: 12, assignees: ["alice"] }],
        issueTimeline: async () => timeline,
      }),
      now,
    );
    expect(actions).toHaveLength(1);
    expect(actions[0]?.type).toBe("comment");
  });
});
