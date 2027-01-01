export const COMMANDS = ["take", "release"] as const;
export type Command = (typeof COMMANDS)[number];

/**
 * Find /commands in a comment. A command must be alone on its line, outside code blocks,
 * block quotes and indented code, so quoting someone's "/take" never triggers anything.
 */
export function parseCommands(body: string): Command[] {
  if (!body) return [];
  const found = new Set<Command>();
  let fenceChar = "";
  let fenceLen = 0;
  for (const line of body.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (fenceChar) {
      const marker = /^(```+|~~~+)\s*$/.exec(trimmed)?.[1];
      if (marker && marker.startsWith(fenceChar) && marker.length >= fenceLen) {
        fenceChar = "";
        fenceLen = 0;
      }
      continue;
    }
    const openMatch = /^(`{3,}|~{3,})(.*)$/.exec(trimmed);
    const openMarker = openMatch?.[1];
    const openInfo = openMatch?.[2] ?? "";
    if (openMarker && (!openMarker.startsWith("`") || !openInfo.includes("`"))) {
      fenceChar = openMarker.slice(0, 1);
      fenceLen = openMarker.length;
      continue;
    }
    if (/^( {4}|\t)/.test(line) || trimmed.startsWith(">")) continue;
    const match = /^\/([a-z]+)$/i.exec(trimmed);
    const name = match?.[1]?.toLowerCase();
    if (name && (COMMANDS as readonly string[]).includes(name)) found.add(name as Command);
  }
  return [...found];
}
