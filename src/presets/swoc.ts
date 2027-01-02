import type { Preset } from "./index.js";

// Social Winter of Code (Season 7, 2027)
// Official source: https://blog.praveen.science/i-launched-a-portal-at-3-am-and-cloudflare-served-a-ghost
// (checked 2027-01-01 — specifies base label `SWoC27` plus `Easy` / `Medium` / `Hard`)
// Only program-wide defaults belong here; leave project-specific rules (such as templates or stale schedules) to the maintainer.
export const swoc: Preset = {
  claims: {
    required_labels: ["SWoC27"],
  },
  checks: {
    author_assigned: { enabled: true },
    duplicate_pr: { enabled: true },
  },
};
