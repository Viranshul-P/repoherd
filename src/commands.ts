export const COMMANDS = ["take", "release"] as const;
export type Command = (typeof COMMANDS)[number];

/**
 * Find /commands in a comment. A command must be alone on its line, outside code blocks,
 * block quotes and indented code, so quoting someone's "/take" never triggers anything.
 */
export function parseCommands(body: string): Command[] {
  const found = new Set<Command>();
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
    let rest = line;
    while (rest.length > 0) {
      if (inHtmlComment) {
        const end = rest.indexOf("-->");
        if (end === -1) {
          rest = "";
          break;
        }
        inHtmlComment = false;
        rest = rest.slice(end + 3);
      } else {
        const start = rest.indexOf("<!--");
        if (start === -1) {
          cleaned += rest;
          rest = "";
        } else {
          cleaned += rest.slice(0, start);
          inHtmlComment = true;
          rest = rest.slice(start + 4);
        }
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
    const match = /^\/([a-z]+)$/i.exec(trimmed);
    const name = match?.[1]?.toLowerCase();
    if (name && (COMMANDS as readonly string[]).includes(name)) found.add(name as Command);
  }
  return [...found];
}
