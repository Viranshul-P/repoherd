import { describe, expect, it } from "vitest";
import { parseCommands } from "../src/commands.js";

describe("parseCommands", () => {
  it("finds a command alone on its line, any case, any line", () => {
    expect(parseCommands("/take")).toEqual([{ name: "take" }]);
    expect(parseCommands("Hi!\r\n  /TAKE  \nthanks")).toEqual([{ name: "take" }]);
  });

  it("ignores commands inside sentences, quotes and code", () => {
    expect(parseCommands("please /take this")).toEqual([]);
    expect(parseCommands("> /take")).toEqual([]);
    expect(parseCommands("```\n/take\n```")).toEqual([]);
    expect(parseCommands("~~~\n/release\n~~~")).toEqual([]);
    expect(parseCommands("    /take")).toEqual([]);
    expect(parseCommands("\t/take")).toEqual([]);
  });

  it("ignores unknown commands and returns each command once", () => {
    expect(parseCommands("/merge\n/take\n/take")).toEqual([{ name: "take" }]);
    expect(parseCommands("/take\n/release")).toEqual([{ name: "take" }, { name: "release" }]);
  });

  it("reads the username in /release @user, any case", () => {
    expect(parseCommands("/release @alice")).toEqual([{ name: "release", target: "alice" }]);
    expect(parseCommands("  /RELEASE  @Al-1ce ")).toEqual([{ name: "release", target: "Al-1ce" }]);
    expect(parseCommands(`/release @${"a".repeat(39)}`)).toEqual([{ name: "release", target: "a".repeat(39) }]);
  });

  it.each([
    "/release alice",
    "/release @",
    "/release @-alice",
    "/release @alice-",
    "/release @al--ice",
    "/release @al_ice",
    "/release @alice.",
    "/release @alice please",
    "/release @alice @bob",
    "/release @org/team",
    `/release @${"a".repeat(40)}`,
    `/release @${"a-".repeat(20)}a`,
    "/release@alice",
    "/take @alice",
    "please /release @alice",
    "> /release @alice",
    "    /release @alice",
    "```\n/release @alice\n```",
  ])("ignores %j", (body) => {
    expect(parseCommands(body)).toEqual([]);
  });

  it("returns the same target once, and different targets separately", () => {
    expect(parseCommands("/release @alice\n/release @ALICE")).toHaveLength(1);
    expect(parseCommands("/release @alice\n/release @bob")).toHaveLength(2);
    expect(parseCommands("/release\n/release @bob")).toHaveLength(2);
  });
});
