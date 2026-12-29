export const COMMANDS = ["take", "release"] as const;
export type Command = (typeof COMMANDS)[number];

export interface ParsedCommand {
  name: Command;
  /** The login in `/release @login`, without the @. No other command takes an argument. */
  target?: string;
}

/** Exactly GitHub's login rules, so nothing but a username can ever reach a feature. */
const RELEASE_USER = /^\/release[ \t]+@((?=.{1,39}$)[a-z\d]+(?:-[a-z\d]+)*)$/i;

/**
 * Find /commands in a comment. A command must be alone on its line, outside code blocks,
 * block quotes and indented code, so quoting someone's "/take" never triggers anything.
 */
export function parseCommands(body: string): ParsedCommand[] {
  const found = new Map<string, ParsedCommand>();
  let inFence = false;
  for (const line of body.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (/^(```|~~~)/.test(trimmed)) {
      inFence = !inFence;
      continue;
    }
    if (inFence || /^( {4}|\t)/.test(line) || trimmed.startsWith(">")) continue;
    const target = RELEASE_USER.exec(trimmed)?.[1];
    if (target) {
      found.set(`release @${target.toLowerCase()}`, { name: "release", target });
      continue;
    }
    const match = /^\/([a-z]+)$/i.exec(trimmed);
    const name = match?.[1]?.toLowerCase();
    if (name && (COMMANDS as readonly string[]).includes(name)) found.set(name, { name: name as Command });
  }
  return [...found.values()];
}
