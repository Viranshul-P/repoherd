import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/config.js";
import { runReviewers } from "../src/features/reviewers.js";
import { fakeReader, prEvent } from "./fakes.js";

const on = parseConfig("reviewers:\n  - alice\n  - bob\n  - carol");
const reader = fakeReader();

describe("runReviewers", () => {
  it("picks reviewers in turn based on PR number", async () => {
    expect(await runReviewers(prEvent({ number: 0, author: "dan" }), on, reader)).toEqual([
      { type: "requestReview", issue: 0, login: "alice" },
    ]);
    expect(await runReviewers(prEvent({ number: 1, author: "dan" }), on, reader)).toEqual([
      { type: "requestReview", issue: 1, login: "bob" },
    ]);
    expect(await runReviewers(prEvent({ number: 2, author: "dan" }), on, reader)).toEqual([
      { type: "requestReview", issue: 2, login: "carol" },
    ]);
    expect(await runReviewers(prEvent({ number: 3, author: "dan" }), on, reader)).toEqual([
      { type: "requestReview", issue: 3, login: "alice" },
    ]);
  });

  it("runs on ready_for_review events", async () => {
    expect(
      await runReviewers(prEvent({ number: 1, author: "dan" }, { action: "ready_for_review" }), on, reader),
    ).toEqual([{ type: "requestReview", issue: 1, login: "bob" }]);
  });

  it("ignores other pull request actions", async () => {
    expect(await runReviewers(prEvent({ number: 1, author: "dan" }, { action: "synchronize" }), on, reader)).toEqual(
      [],
    );
    expect(await runReviewers(prEvent({ number: 1, author: "dan" }, { action: "edited" }), on, reader)).toEqual([]);
  });

  it("skips the PR author case-insensitively and wraps around", async () => {
    expect(await runReviewers(prEvent({ number: 1, author: "BOB" }), on, reader)).toEqual([
      { type: "requestReview", issue: 1, login: "carol" },
    ]);
    expect(await runReviewers(prEvent({ number: 2, author: "Carol" }), on, reader)).toEqual([
      { type: "requestReview", issue: 2, login: "alice" },
    ]);
  });

  it("returns nothing when the author is the only reviewer", async () => {
    const onlyAlice = parseConfig("reviewers:\n  - alice");
    expect(await runReviewers(prEvent({ number: 1, author: "Alice" }), onlyAlice, reader)).toEqual([]);
  });

  it("does nothing when a user or team review is already requested", async () => {
    expect(
      await runReviewers(prEvent({ number: 1, author: "dan" }, { requestedReviewers: ["eve"] }), on, reader),
    ).toEqual([]);
    expect(await runReviewers(prEvent({ number: 1, author: "dan" }, { requestedTeams: ["core"] }), on, reader)).toEqual(
      [],
    );
  });

  it("ignores draft PRs and bot PRs", async () => {
    expect(await runReviewers(prEvent({ number: 1, author: "dan" }, { isDraft: true }), on, reader)).toEqual([]);
    expect(await runReviewers(prEvent({ number: 1, author: "dan" }, { authorIsBot: true }), on, reader)).toEqual([]);
  });

  it("is off by default", async () => {
    expect(await runReviewers(prEvent({ number: 1, author: "dan" }), parseConfig(null), reader)).toEqual([]);
  });
});
