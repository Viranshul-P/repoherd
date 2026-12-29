import { describe, expect, it } from "vitest";
import { signedOff } from "../../src/checks/signed-off.js";
import { fakePr, fakeReader } from "../fakes.js";

const signed = {
  sha: "123456789",
  message: "Change text\n\nSigned-off-by: Alice Smith <alice@example.com>\n",
  isMerge: false,
};
const unsigned = { sha: "abcdef012", message: "Update docs", isMerge: false };

function check(...commits: (typeof signed)[]) {
  const reader = fakeReader({
    pullRequestCommits: async (number) => {
      expect(number).toBe(42);
      return commits;
    },
  });
  return signedOff.run(fakePr(), { enabled: true }, reader);
}

describe("signed_off check", () => {
  it("passes signed commits", async () => {
    expect(
      (await check(signed, { ...signed, sha: "7654321", message: signed.message.replaceAll("\n", "\r\n") })).passed,
    ).toBe(true);
  });
  it("ignores merge commits", async () => {
    expect((await check(signed, { ...unsigned, isMerge: true })).passed).toBe(true);
  });
  it("names the missing commit and suggests a fix", async () => {
    const result = await check(signed, unsigned);
    expect(result.passed).toBe(false);
    expect(result.message).toContain("abcdef0");
    expect(result.message).not.toContain(unsigned.sha);
    expect(result.message).not.toContain("1234567");
    expect(result.message).toContain("git rebase --signoff");
  });
  it("lists every missing sign-off", async () => {
    const result = await check(unsigned, signed, { ...unsigned, sha: "555555555" });
    expect(result.passed).toBe(false);
    expect(result.message).toContain("abcdef0, 5555555");
  });
  it.each([
    "Signed-off-by: <a@b>",
    "Signed-off-by: Alice",
    "Signed-off-by:\nAlice <a@b>",
    "Example Signed-off-by: Alice <a@b>",
  ])("rejects malformed sign-off %s", async (message) => {
    expect((await check({ ...unsigned, message })).passed).toBe(false);
  });
});
