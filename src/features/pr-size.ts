import type { PlannedAction } from "../actions.js";
import type { Config } from "../config.js";
import type { Event } from "../context.js";
import type { Reader } from "../github.js";

export const SIZE_LABELS = ["size: S", "size: M", "size: L"] as const;

export function sizeLabel(
  changedLines: number,
  limits: Pick<Config["pr_size"], "small_max" | "medium_max">,
): (typeof SIZE_LABELS)[number] {
  if (changedLines <= limits.small_max) return "size: S";
  if (changedLines <= limits.medium_max) return "size: M";
  return "size: L";
}

/** The pull request's changed lines, without those in `pr_size.ignore`. */
async function countedLines(pr: number, total: number, ignore: string[], reader: Reader): Promise<number> {
  if (ignore.length === 0) return total;
  const ignored = (await reader.fileChanges(pr)).filter(({ path }) =>
    ignore.some((entry) => (entry.endsWith("/") ? path.startsWith(entry) : path === entry)),
  );
  // Subtract from the total: GitHub lists only the first 3,000 files, and the rest must still count.
  return ignored.reduce((left, file) => left - file.lines, total);
}

/** Keep exactly one size label on a pull request, so maintainers can spot quick reviews. */
export async function runPrSize(event: Event, config: Config, reader: Reader): Promise<PlannedAction[]> {
  if (event.kind !== "pull_request" || !config.pr_size.enabled || event.authorIsBot) return [];

  const { number, changedLines } = event.pr;
  const wanted = sizeLabel(await countedLines(number, changedLines, config.pr_size.ignore, reader), config.pr_size);
  const current = (await reader.issue(number)).labels;

  const actions: PlannedAction[] = SIZE_LABELS.filter((l) => l !== wanted && current.includes(l)).map((label) => ({
    type: "removeLabel",
    issue: number,
    label,
  }));
  if (!current.includes(wanted)) actions.push({ type: "addLabel", issue: number, label: wanted });
  return actions;
}
