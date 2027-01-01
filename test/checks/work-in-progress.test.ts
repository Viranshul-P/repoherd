import { describe, expect, it } from "vitest";
import { workInProgress } from "../../src/checks/work-in-progress.js";
import { fakePr, fakeReader } from "../fakes.js";

const check = (title: string) => workInProgress.run(fakePr({ title }), { enabled: true }, fakeReader());

describe("work_in_progress check", () => {
  it.each(["WIP: fix login", "[wip] fix login", "wip fix login", "Fix login (do not merge)"])(
    "fails %j",
    async (title) => {
      const result = await check(title);
      expect(result.passed).toBe(false);
      expect(result.message).toContain("work in progress");
    },
  );

  it.each(["Fix login", "Wipe cache", "Fix swipe gesture", "Add wip-tool docs"])("passes %j", async (title) => {
    expect((await check(title)).passed).toBe(true);
  });
});
