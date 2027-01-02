import { conventionalTitle } from "./conventional-title.js";
import { duplicatePr } from "./duplicate-pr.js";
import { authorAssigned } from "./author-assigned.js";
import { restrictedPaths } from "./restricted-paths.js";
import { blockedFiles } from "./blocked-files.js";
import { linkedIssue } from "./linked-issue.js";
import { signedOff } from "./signed-off.js";
import { maxOpenPrs } from "./max-open-prs.js";
import { sourceBranch } from "./source-branch.js";
import { templateFilled } from "./template-filled.js";
import { maxChangedLines } from "./max-changed-lines.js";
import { targetBranch } from "./target-branch.js";
import { titleLength } from "./title-length.js";
import { workInProgress } from "./work-in-progress.js";
import { configValid } from "./config-valid.js";
import type { Check } from "./types.js";

/**
 * Every pull request check, in the order they appear in the summary comment.
 * To add one: create src/checks/<name>.ts with defineCheck(), then add it here.
 */
export const CHECKS: Check<any>[] = [
  linkedIssue,
  conventionalTitle,
  signedOff,
  maxOpenPrs,
  sourceBranch,
  duplicatePr,
  authorAssigned,
  templateFilled,
  maxChangedLines,
  targetBranch,
  blockedFiles,
  restrictedPaths,
  titleLength,
  workInProgress,
  configValid,
];
