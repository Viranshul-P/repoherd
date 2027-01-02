import { describe, expect, it, vi } from "vitest";
import { loadConfig, parseConfig } from "../src/config.js";
import { fakeReader, prEvent } from "./fakes.js";

describe("parseConfig", () => {
  it("accepts a skip label and rejects non-string values", () => {
    expect(parseConfig('checks:\n  skip_label: "checks: skip"').checks.skip_label).toBe("checks: skip");
    expect(() => parseConfig("checks:\n  skip_label: true")).toThrow(/skip_label/);
  });

  it("uses safe defaults when there is no config file", () => {
    expect(parseConfig(null)).toEqual({
      mode: "shadow",
      claims: {
        enabled: true,
        max_per_user: 2,
        blocked_labels: [],
        required_labels: [],
        stale: {
          enabled: false,
          remind_after_days: 7,
          release_after_days: 14,
        },
      },
      checks: {
        enabled: true,
        skip_maintainers: true,
        skip_label: "",
        linked_issue: {
          enabled: true,
        },
        signed_off: {
          enabled: false,
        },
        max_open_prs: {
          enabled: false,
          max: 3,
        },
        source_branch: {
          enabled: false,
          blocked: ["main", "master"],
        },
        duplicate_pr: {
          enabled: false,
        },
        author_assigned: {
          enabled: false,
        },
        template_filled: {
          enabled: false,
          required_sections: [],
        },
        max_changed_lines: {
          enabled: false,
          max: 500,
        },
        target_branch: {
          enabled: false,
          allowed: ["main"],
        },
        restricted_paths: { enabled: false, paths: [".github/", "dist/"] },
        blocked_files: {
          enabled: false,
          paths: [],
        },
        title_length: {
          enabled: false,
          min_length: 10,
        },
        work_in_progress: {
          enabled: false,
        },
        conventional_title: {
          enabled: false,
          types: ["feat", "fix", "docs", "test", "refactor", "perf", "build", "ci", "chore", "style", "revert"],
        },
        config_valid: {
          enabled: true,
        },
      },
      pr_size: {
        enabled: false,
        small_max: 50,
        medium_max: 250,
        ignore: [],
      },
      needs_info: {
        enabled: false,
        min_length: 30,
      },
      thank_first_merge: {
        enabled: false,
      },
      kind_labels: {
        enabled: false,
      },
      reviewers: [],
      path_labels: {},
      conflicts: {
        enabled: false,
      },
    });
    expect(parseConfig("")).toEqual(parseConfig(null));
  });

  it.each(["[]", "[123]", '[""]'])("rejects invalid conventional title types %s", (types) => {
    expect(() => parseConfig("checks:\n  conventional_title:\n    types: " + types)).toThrow(
      /conventional_title.types/,
    );
  });

  it("rejects a welcome message over 500 characters", () => {
    const yaml = `claims:\n  welcome_message: ${"a".repeat(501)}`;
    expect(() => parseConfig(yaml)).toThrow("welcome_message");
  });

  it("fills defaults inside a partial block", () => {
    const c = parseConfig("mode: active\nclaims:\n  max_per_user: 3");
    expect(c.mode).toBe("active");
    expect(c.claims).toEqual({
      enabled: true,
      max_per_user: 3,
      blocked_labels: [],
      required_labels: [],
      stale: {
        enabled: false,
        remind_after_days: 7,
        release_after_days: 14,
      },
    });
  });

  it("accepts required claim labels and rejects non-string entries", () => {
    const c = parseConfig("claims:\n  required_labels: [SWoC27, help-wanted]");
    expect(c.claims.required_labels).toEqual(["SWoC27", "help-wanted"]);
    expect(() => parseConfig("claims:\n  required_labels: [123]")).toThrow(/claims\.required_labels/);
  });

  it.each([0, 1.5])("rejects a title minimum of %s", (min) => {
    expect(() => parseConfig(`checks:\n  title_length:\n    min_length: ${min}`)).toThrow(/title_length\.min_length/);
  });

  it("accepts path label mappings", () => {
    const c = parseConfig("path_labels:\n  docs: [docs/, README.md]");
    expect(c.path_labels).toEqual({ docs: ["docs/", "README.md"] });
  });

  it("rejects invalid path label mappings", () => {
    expect(() => parseConfig("path_labels:\n  docs: true")).toThrow(/path_labels/);
    expect(() => parseConfig("path_labels:\n  docs: [123]")).toThrow(/path_labels/);
    expect(() => parseConfig('path_labels:\n  docs: [""]')).toThrow(/path_labels/);
    expect(() => parseConfig('path_labels:\n  "": [docs/]')).toThrow(/path_labels/);
  });

  it("accepts blocked file configuration", () => {
    const c = parseConfig("checks:\n  blocked_files:\n    enabled: true\n    paths: [dist/, package-lock.json]");
    expect(c.checks).toMatchObject({
      blocked_files: {
        enabled: true,
        paths: ["dist/", "package-lock.json"],
      },
    });
  });

  it("rejects empty blocked paths", () => {
    expect(() => parseConfig('checks:\n  blocked_files:\n    paths: [""]')).toThrow(/blocked_files/);
  });

  it("accepts a configured template check and validates section names", () => {
    expect(
      parseConfig(
        "checks:\n  template_filled:\n    enabled: true\n    required_sections: [What changed, How I tested it]",
      ),
    ).toMatchObject({
      checks: { template_filled: { enabled: true, required_sections: ["What changed", "How I tested it"] } },
    });
    expect(() => parseConfig("checks:\n  template_filled:\n    required_sections: [42]")).toThrow(/required_sections/);
    expect(() => parseConfig("checks:\n  template_filled:\n    required_sections: ['  ']")).toThrow(
      /required_sections/,
    );
  });

  it("allows enabling kind_labels explicitly and rejects invalid values", () => {
    const c = parseConfig("kind_labels:\n  enabled: true");
    expect(c.kind_labels).toEqual({ enabled: true });
    expect(() => parseConfig("kind_labels:\n  enabled: yes")).toThrow(/kind_labels\.enabled/);
    expect(() => parseConfig("kind_labels:\n  enabld: true")).toThrow(/kind_labels/);
  });

  it("allows enabling author_assigned explicitly", () => {
    const c = parseConfig("checks:\n  author_assigned:\n    enabled: true");
    expect(c.checks).toMatchObject({ author_assigned: { enabled: true } });
    expect(() => parseConfig("checks:\n  author_assigned:\n    enabled: yes")).toThrow(/author_assigned/);
  });

  it("accepts valid stale claim configs and rejects invalid ordering or unknown caps", () => {
    expect(
      parseConfig("claims:\n  stale:\n    enabled: true\n    remind_after_days: 5\n    release_after_days: 0").claims
        .stale,
    ).toEqual({
      enabled: true,
      remind_after_days: 5,
      release_after_days: 0,
    });
    expect(() => parseConfig("claims:\n  stale:\n    remind_after_days: 7\n    release_after_days: 7")).toThrow(
      /release_after_days must be 0 or greater than remind_after_days/,
    );
    expect(() => parseConfig("claims:\n  stale:\n    remind_after_days: 7\n    release_after_days: 5")).toThrow(
      /release_after_days must be 0 or greater than remind_after_days/,
    );
    expect(() => parseConfig("claims:\n  stale:\n    max_issues_per_run: 50")).toThrow(/claims\.stale/);
  });

  it.each([0, 51, 1.5])("rejects invalid open PR limit %s", (max) => {
    expect(() => parseConfig(`checks:\n  max_open_prs:\n    max: ${max}`)).toThrow(/max_open_prs/);
  });

  it("requires a boolean for signed_off.enabled", () => {
    expect(() => parseConfig("checks:\n  signed_off:\n    enabled: 1")).toThrow(/signed_off/);
  });

  it("rejects typos and bad values with a readable message", () => {
    expect(() => parseConfig("mod: active")).toThrow(/Invalid repoherd config/);
    expect(() => parseConfig("mode: yolo")).toThrow(/mode/);
    expect(() => parseConfig("conflicts:\n  enabled: sometimes")).toThrow(/conflicts\.enabled/);
    expect(() => parseConfig("conflicts:\n  enabld: true")).toThrow(/conflicts/);
    expect(() => parseConfig("claims:\n  max_per_user: 0")).toThrow(/claims\.max_per_user/);
    expect(() => parseConfig("checks:\n  no_such_check: {}")).toThrow(/checks/);
    expect(() => parseConfig("checks:\n  linked_issue:\n    enabld: true")).toThrow(/linked_issue/);
    expect(() => parseConfig("checks:\n  max_changed_lines:\n    max: 0")).toThrow(/max_changed_lines\.max/);
    expect(() => parseConfig("checks:\n  max_changed_lines:\n    max: 1.5")).toThrow(/max_changed_lines\.max/);
    expect(() => parseConfig("checks:\n  max_changed_lines:\n    max: -10")).toThrow(/max_changed_lines\.max/);
    expect(() => parseConfig("checks:\n  target_branch:\n    allowed: []")).toThrow(/target_branch\.allowed/);
  });
});

describe("PR size configuration", () => {
  it("accepts custom size limits", () => {
    const config = parseConfig("pr_size: { small_max: 20, medium_max: 100 }");
    expect(config.pr_size.small_max).toBe(20);
    expect(config.pr_size.medium_max).toBe(100);
  });

  it.each([
    [50, 50],
    [100, 50],
  ])("rejects invalid limit ordering", (small, medium) => {
    expect(() => parseConfig(`pr_size: { small_max: ${small}, medium_max: ${medium} }`)).toThrow(
      /small_max must be less than medium_max/,
    );
  });

  it.each(["small_max", "medium_max"])("rejects invalid %s values", (key) => {
    for (const value of [0, -1, 1.5]) {
      expect(() => parseConfig(`pr_size: { ${key}: ${value} }`)).toThrow(/Invalid repoherd config/);
    }
  });
});

describe("loadConfig", () => {
  const schedule = { kind: "schedule", owner: "o", repo: "r" } as const;

  it("looks up the actual default branch for schedules only", async () => {
    const defaultBranch = vi.fn(async () => "master");
    const readFile = vi.fn(async () => "conflicts:\n  enabled: true");
    const reader = fakeReader({ defaultBranch, readFile });
    expect((await loadConfig(schedule, "custom.yml", reader)).conflicts.enabled).toBe(true);
    expect(readFile).toHaveBeenCalledWith("custom.yml", "master");
    await loadConfig(prEvent(), "custom.yml", reader);
    expect(readFile).toHaveBeenLastCalledWith("custom.yml", "main");
    expect(defaultBranch).toHaveBeenCalledTimes(1);
  });

  it("does not fall back to main if the lookup fails", async () => {
    const readFile = vi.fn();
    const reader = fakeReader({
      readFile,
      defaultBranch: async () => {
        throw new Error("no access");
      },
    });
    await expect(loadConfig(schedule, "custom.yml", reader)).rejects.toThrow("no access");
    expect(readFile).not.toHaveBeenCalled();
  });
});

describe("pr_size.ignore", () => {
  it("accepts files and folders", () => {
    const config = parseConfig("pr_size: { ignore: [package-lock.json, dist/] }");
    expect(config.pr_size.ignore).toEqual(["package-lock.json", "dist/"]);
  });

  it.each(["dist/", "[1]", '[""]'])("rejects %s", (value) => {
    expect(() => parseConfig(`pr_size: { ignore: ${value} }`)).toThrow(/pr_size\.ignore/);
  });
});

it("rejects empty restricted paths", () => {
  expect(() => parseConfig('checks:\n  restricted_paths:\n    paths: [""]')).toThrow(/restricted_paths/);
});
