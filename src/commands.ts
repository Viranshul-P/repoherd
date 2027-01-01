export const COMMANDS = ["take", "release", "help"] as const;
export type Command = (typeof COMMANDS)[number];

/**
 * Words people know from other bots, mapped to ours so nothing else has to change.
 */
const ALIASES: Record<string, Command> = {
  assign: "take",
  claim: "take",
  unassign: "release",
  unclaim: "release",
};

export interface ParsedCommand {
  name: Command;
  /** The login in `/release @login` (or an alias of it), without the @. No other command takes an argument. */
  target?: string;
}

/** Exactly GitHub's login rules, so nothing but a username can ever reach a feature. */
const RELEASE_USER = /^\/(?:release|unassign|unclaim)[ \t]+@((?=.{1,39}$)[a-z\d]+(?:-[a-z\d]+)*)$/i;

function findClosingBackticks(line: string, start: number, count: number): number {
  let i = start;
  while (i < line.length) {
    if (line[i] === "`") {
      let end = i;
      while (end < line.length && line[end] === "`") end++;
      if (end - i === count) return i;
      i = end;
    } else {
      i++;
    }
  }
  return -1;
}

/** Trimmed lines of a comment outside code blocks, HTML comments, block quotes and indented code. */
function commandLines(body: string): string[] {
  const lines: string[] = [];
  let fenceChar: "`" | "~" | null = null;
  let fenceLen = 0;
  let inHtmlComment = false;

  for (const line of body.split(/\r?\n/)) {
    if (fenceChar !== null) {
      const trimmed = line.trim();
      if (trimmed.length >= fenceLen && [...trimmed].every((ch) => ch === fenceChar)) {
        fenceChar = null;
        fenceLen = 0;
      }
      continue;
    }

    let cleaned = "";
    let i = 0;
    while (i < line.length) {
      if (inHtmlComment) {
        const end = line.indexOf("-->", i);
        if (end === -1) {
          i = line.length;
        } else {
          inHtmlComment = false;
          i = end + 3;
        }
      } else if (line[i] === "`") {
        let tickEnd = i;
        while (tickEnd < line.length && line[tickEnd] === "`") tickEnd++;
        const tickCount = tickEnd - i;
        const closeIdx = findClosingBackticks(line, tickEnd, tickCount);
        if (closeIdx !== -1) {
          cleaned += line.slice(i, closeIdx + tickCount);
          i = closeIdx + tickCount;
        } else {
          cleaned += line.slice(i, tickEnd);
          i = tickEnd;
        }
      } else if (line.startsWith("<!--", i)) {
        inHtmlComment = true;
        i += 4;
      } else {
        const nextTick = line.indexOf("`", i);
        const nextComment = line.indexOf("<!--", i);
        let next = line.length;
        if (nextTick !== -1 && nextTick < next) next = nextTick;
        if (nextComment !== -1 && nextComment < next) next = nextComment;
        cleaned += line.slice(i, next);
        i = next;
      }
    }

    const trimmed = cleaned.trim();
    if (!trimmed) continue;

    const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
    const fence = fenceMatch?.[1];
    if (fence) {
      fenceChar = fence[0] as "`" | "~";
      fenceLen = fence.length;
      continue;
    }
    if (/^( {4}|\t)/.test(cleaned) || trimmed.startsWith(">")) continue;
    lines.push(trimmed);
  }
  return lines;
}

function toCommand(word: string | undefined): Command | undefined {
  const name = word?.toLowerCase() ?? "";
  return COMMANDS.find((c) => c === (ALIASES[name] ?? name));
}

/**
 * Find /commands in a comment. A command must be alone on its line, outside code blocks,
 * block quotes and indented code, so quoting someone's "/take" never triggers anything.
 */
export function parseCommands(body: string): ParsedCommand[] {
  const found = new Map<string, ParsedCommand>();
  for (const line of commandLines(body)) {
    const target = RELEASE_USER.exec(line)?.[1];
    if (target) {
      found.set(`release @${target.toLowerCase()}`, { name: "release", target });
      continue;
    }
    const name = toCommand(/^\/([a-z]+)$/i.exec(line)?.[1]);
    if (name) found.set(name, { name });
  }
  return [...found.values()];
}

/**
 * Find lines that start with a known /command followed by extra text (e.g. "/take please" or "/take."),
 * ignoring longer words like "/takeover", quotes, and code blocks.
 */
export function parseCommandHints(body: string): Command[] {
  const found = new Set<Command>();
  for (const line of commandLines(body)) {
    const name = toCommand(/^\/([a-z]+)(?![\w/-]).+$/i.exec(line)?.[1]);
    if (name) found.add(name);
  }
  return [...found];
}
