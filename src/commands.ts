export const COMMANDS = ["take", "release"] as const;
export type Command = (typeof COMMANDS)[number];

function nonCodeLines(body: string): string[] {
  const lines: string[] = [];
  let inFence = false;
  for (const line of body.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (/^(```|~~~)/.test(trimmed)) {
      inFence = !inFence;
      continue;
    }
    if (inFence || /^( {4}|\t)/.test(line) || trimmed.startsWith(">")) continue;
    lines.push(trimmed);
  }
  return lines;
}

function matchCommand(pattern: RegExp, body: string): Command[] {
  const found = new Set<Command>();
  for (const line of nonCodeLines(body)) {
    const match = pattern.exec(line);
    const name = match?.[1]?.toLowerCase();
    if (name && (COMMANDS as readonly string[]).includes(name)) found.add(name as Command);
  }
  return [...found];
}

/**
 * Find /commands in a comment. A command must be alone on its line, outside code blocks,
 * block quotes and indented code, so quoting someone's "/take" never triggers anything.
 */
export function parseCommands(body: string): Command[] {
  return matchCommand(/^\/([a-z]+)$/i, body);
}

/**
 * Find lines that start with a known /command followed by extra text (e.g. "/take please" or "/take."),
 * ignoring longer words like "/takeover", quotes, and code blocks.
 */
export function parseCommandHints(body: string): Command[] {
  return matchCommand(/^\/([a-z]+)(?![\w/-]).+$/i, body);
}
