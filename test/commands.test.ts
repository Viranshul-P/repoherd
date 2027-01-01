import { describe, expect, it } from "vitest";
import { parseCommandHints, parseCommands } from "../src/commands.js";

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

  it("recognises /help only on its own line outside quotes and code", () => {
    expect(parseCommands("/HELP\n/help")).toEqual([{ name: "help" }]);
    expect(parseCommands("/help\n/take")).toEqual([{ name: "help" }, { name: "take" }]);
    expect(parseCommands("please /help\n> /help\n    /help\n~~~\n/help\n~~~")).toEqual([]);
  });

  it("ignores unknown commands and returns each command once", () => {
    expect(parseCommands("/merge\n/take\n/take")).toEqual([{ name: "take" }]);
    expect(parseCommands("/take\n/release")).toEqual([{ name: "take" }, { name: "release" }]);
    expect(parseCommands("/take\n/assign")).toEqual([{ name: "take" }]);
    expect(parseCommands("/assign\n/release")).toEqual([{ name: "take" }, { name: "release" }]);
  });

  it("resolves aliases", () => {
    expect(parseCommands("/assign")).toEqual([{ name: "take" }]);
    expect(parseCommands("/claim")).toEqual([{ name: "take" }]);
    expect(parseCommands("/unassign")).toEqual([{ name: "release" }]);
    expect(parseCommands("/unclaim")).toEqual([{ name: "release" }]);
    expect(parseCommands("/unassign @alice")).toEqual([{ name: "release", target: "alice" }]);
    expect(parseCommandHints("/assign please")).toEqual(["take"]);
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

  it("ignores commands inside HTML comments", () => {
    expect(parseCommands("<!-- /take -->")).toEqual([]);
    expect(parseCommands("<!--\n/take\n-->")).toEqual([]);
    expect(parseCommands("<!--\n/take\n-->\n/take")).toEqual([{ name: "take" }]);
    expect(parseCommands("<!-- /release -->\n/take")).toEqual([{ name: "take" }]);
  });

  it("ignores HTML comment openers inside inline backtick code spans", () => {
    expect(parseCommands("Use `<!--` to hide text\n\n/take")).toEqual([{ name: "take" }]);
    expect(parseCommands("Use `` `<!--` `` to hide text\n\n/take")).toEqual([{ name: "take" }]);
    expect(parseCommands("stray ` <!-- /take -->")).toEqual([]);
    expect(parseCommands("stray ` <!--\n/take\n-->")).toEqual([]);
  });

  it("ignores commands inside nested code fences", () => {
    expect(parseCommands("~~~\n```\n/take\n~~~\n")).toEqual([]);
    expect(parseCommands("~~~\n```\n/take\n~~~\n/take")).toEqual([{ name: "take" }]);
    expect(parseCommands("````\n```\n/take\n```\n````")).toEqual([]);
    expect(parseCommands("````\n```\n/take\n```\n````\n/take")).toEqual([{ name: "take" }]);
  });
});

describe("parseCommandHints", () => {
  it("detects /take or /release followed by extra text", () => {
    expect(parseCommandHints("/take please")).toEqual(["take"]);
    expect(parseCommandHints("/take.")).toEqual(["take"]);
    expect(parseCommandHints("/take, thanks")).toEqual(["take"]);
    expect(parseCommandHints("/RELEASE @bob")).toEqual(["release"]);
  });

  it("ignores longer words, hyphen/slash/digit suffixes, exact commands, quotes, and code blocks", () => {
    expect(parseCommandHints("/takeover")).toEqual([]);
    expect(parseCommandHints("/release-notes are ready")).toEqual([]);
    expect(parseCommandHints("/release/v1 is the branch")).toEqual([]);
    expect(parseCommandHints("/take2")).toEqual([]);
    expect(parseCommandHints("/take")).toEqual([]);
    expect(parseCommandHints("> /take please")).toEqual([]);
    expect(parseCommandHints("```\n/take please\n```")).toEqual([]);
    expect(parseCommandHints("    /take please")).toEqual([]);
  });
});
