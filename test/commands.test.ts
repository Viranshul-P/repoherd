import { describe, expect, it } from "vitest";
import { parseCommandHints, parseCommands } from "../src/commands.js";

describe("parseCommands", () => {
  it("finds a command alone on its line, any case, any line", () => {
    expect(parseCommands("/take")).toEqual(["take"]);
    expect(parseCommands("Hi!\r\n  /TAKE  \nthanks")).toEqual(["take"]);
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
    expect(parseCommands("/HELP\n/help")).toEqual(["help"]);
    expect(parseCommands("/help\n/take")).toEqual(["help", "take"]);
    expect(parseCommands("please /help\n> /help\n    /help\n~~~\n/help\n~~~")).toEqual([]);
  });

  it("ignores unknown commands and returns each command once", () => {
    expect(parseCommands("/merge\n/take\n/take")).toEqual(["take"]);
    expect(parseCommands("/take\n/release")).toEqual(["take", "release"]);
  });

  it("ignores commands inside HTML comments", () => {
    expect(parseCommands("<!-- /take -->")).toEqual([]);
    expect(parseCommands("<!--\n/take\n-->")).toEqual([]);
    expect(parseCommands("<!--\n/take\n-->\n/take")).toEqual(["take"]);
    expect(parseCommands("<!-- /release -->\n/take")).toEqual(["take"]);
  });

  it("ignores HTML comment openers inside inline backtick code spans", () => {
    expect(parseCommands("Use `<!--` to hide text\n\n/take")).toEqual(["take"]);
    expect(parseCommands("Use `` `<!--` `` to hide text\n\n/take")).toEqual(["take"]);
    expect(parseCommands("stray ` <!-- /take -->")).toEqual([]);
    expect(parseCommands("stray ` <!--\n/take\n-->")).toEqual([]);
  });

  it("ignores commands inside nested code fences", () => {
    expect(parseCommands("~~~\n```\n/take\n~~~\n")).toEqual([]);
    expect(parseCommands("~~~\n```\n/take\n~~~\n/take")).toEqual(["take"]);
    expect(parseCommands("````\n```\n/take\n```\n````")).toEqual([]);
    expect(parseCommands("````\n```\n/take\n```\n````\n/take")).toEqual(["take"]);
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
