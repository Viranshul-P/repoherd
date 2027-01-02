import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { once } from "node:events";
import { build } from "esbuild";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Bundling and launching fresh Node processes can be slow on Windows CI.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const repository = "owner/repo";
const api = "/repos/" + repository;
const token = "repoherd-e2e-fake-token";
const sha = "a".repeat(40);
let temp: string;
let bundle: string;

beforeAll(async () => {
  temp = await mkdtemp(join(tmpdir(), "repoherd-e2e-"));
  bundle = join(temp, "index.cjs");
  // Match npm run build, without touching the checked-in dist directory.
  await build({
    entryPoints: [resolve("src/main.ts")],
    bundle: true,
    platform: "node",
    target: "node22",
    format: "cjs",
    outfile: bundle,
    legalComments: "none",
  });
});

afterAll(async () => {
  if (temp) await rm(temp, { recursive: true, force: true, maxRetries: 5 });
});

const takeEvent = {
  action: "created",
  repository: { full_name: repository, default_branch: "main" },
  issue: { number: 7 },
  comment: { body: "/take", user: { login: "learner", type: "User" }, author_association: "NONE" },
};

const prEvent = {
  action: "opened",
  repository: { full_name: repository, default_branch: "main" },
  pull_request: {
    number: 8,
    title: "Add a test",
    body: "No linked issue",
    draft: false,
    user: { login: "learner", type: "User" },
    author_association: "NONE",
    head: { sha, ref: "feat/test", repo: { full_name: "learner/repo" } },
    base: { ref: "main", repo: { full_name: repository } },
    additions: 10,
    deletions: 0,
  },
};

type Mutation = { method: string; path: string; body: unknown };

async function runAction(config: string, eventName: string, payload: object) {
  const directory = await mkdtemp(join(temp, "run-"));
  const eventPath = join(directory, "event.json");
  const summaryPath = join(directory, "summary.md");
  const mutations: Mutation[] = [];
  const reads: string[] = [];
  const unexpected: string[] = [];

  const server = createServer(async (req, res) => {
    const method = req.method ?? "";
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const path = decodeURIComponent(url.pathname);
    const route = method + " " + path;
    const json = (status: number, data: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(data));
    };
    try {
      let raw = "";
      for await (const chunk of req) raw += chunk.toString();
      const body = raw ? JSON.parse(raw) : undefined;
      // GraphQL reads are POSTs. Record all other non-GET requests as potential mutations.
      if (method !== "GET" && !(route === "POST /graphql" && /^\s*query\b/.test(body?.query ?? ""))) {
        mutations.push({ method, path, body });
      } else {
        reads.push(route);
      }

      if (
        !/^(token|bearer) /i.test(req.headers.authorization ?? "") ||
        req.headers.authorization?.split(" ")[1] !== token
      ) {
        throw new Error("Expected the fake token");
      }

      if (route === "GET " + api + "/contents/.github/repoherd.yml" && url.searchParams.get("ref") === "main") {
        return json(200, { type: "file", encoding: "base64", content: Buffer.from(config).toString("base64") });
      }
      if (eventName === "issue_comment") {
        if (route === "GET " + api + "/issues/7") {
          return json(200, { number: 7, state: "open", assignees: [], labels: [] });
        }
        if (
          route === "GET " + api + "/issues" &&
          url.searchParams.get("state") === "open" &&
          url.searchParams.get("assignee") === "learner"
        ) {
          return json(200, []);
        }
        if (route === "POST " + api + "/issues/7/assignees") {
          return json(201, { assignees: [{ login: "learner" }] });
        }
        if (route === "POST " + api + "/issues/7/comments") return json(201, { id: 1 });
      }
      if (eventName === "pull_request_target") {
        if (
          route === "POST /graphql" &&
          /^\s*query\b/.test(body?.query ?? "") &&
          body.query.includes("closingIssuesReferences") &&
          body.variables?.owner === "owner" &&
          body.variables?.repo === "repo" &&
          body.variables?.pr === 8
        ) {
          return json(200, { data: { repository: { pullRequest: { closingIssuesReferences: { nodes: [] } } } } });
        }
        if (route === "GET " + api + "/pulls/8/files") return json(200, []);
        if (route === "GET " + api + "/issues/8/comments") return json(200, []);
        if (route === "POST " + api + "/statuses/" + sha || route === "POST " + api + "/issues/8/comments") {
          return json(201, { id: 2 });
        }
      }
      throw new Error("Unexpected GitHub request");
    } catch (error) {
      const message = route + ": " + String(error);
      unexpected.push(message);
      json(400, { message });
    }
  });

  try {
    await writeFile(eventPath, JSON.stringify(payload));
    await writeFile(summaryPath, "");
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Expected a TCP address");
    const base = "http://127.0.0.1:" + address.port;
    // Never inherit GitHub credentials, proxy settings, NODE_OPTIONS or CI inputs.
    const env: NodeJS.ProcessEnv = {
      SystemRoot: process.env.SystemRoot, // Windows needs its system directory.
      TEMP: directory,
      TMP: directory,
      TMPDIR: directory,
      GITHUB_EVENT_PATH: eventPath,
      GITHUB_EVENT_NAME: eventName,
      GITHUB_REPOSITORY: repository,
      GITHUB_API_URL: base,
      GITHUB_GRAPHQL_URL: base + "/graphql",
      GITHUB_STEP_SUMMARY: summaryPath,
      "INPUT_GITHUB-TOKEN": token,
    };

    // execFile is asynchronous so the fake server can respond while the child runs.
    const result = await new Promise<{ code: number; stdout: string; stderr: string }>((resolve, reject) => {
      execFile(
        process.execPath,
        [bundle],
        { cwd: directory, env, timeout: 15_000, encoding: "utf8" },
        (error, stdout, stderr) => {
          if (error && typeof error.code !== "number") {
            reject(new Error("Action did not exit normally: " + error.message + "\n" + stdout + stderr));
          } else {
            resolve({ code: typeof error?.code === "number" ? error.code : 0, stdout, stderr });
          }
        },
      );
    });
    expect(unexpected).toEqual([]);
    return { ...result, reads, mutations, summary: await readFile(summaryPath, "utf8") };
  } finally {
    if (server.listening) {
      const closed = once(server, "close");
      server.close();
      server.closeAllConnections();
      await closed;
    }
    await rm(directory, { recursive: true, force: true, maxRetries: 5 });
  }
}

describe("built RepoHerd action", () => {
  it("assigns a free issue before posting the confirmation in active mode", async () => {
    const result = await runAction("mode: active", "issue_comment", takeEvent);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.reads).toEqual([
      "GET " + api + "/contents/.github/repoherd.yml",
      "GET " + api + "/issues/7",
      "GET " + api + "/issues",
    ]);
    expect(result.mutations).toEqual([
      { method: "POST", path: api + "/issues/7/assignees", body: { assignees: ["learner"] } },
      {
        method: "POST",
        path: api + "/issues/7/comments",
        body: { body: expect.stringContaining("@learner, this issue is now assigned to you") },
      },
    ]);
  });

  it("reports the same claim in shadow mode without changing GitHub", async () => {
    const result = await runAction("mode: shadow", "issue_comment", takeEvent);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.reads).toEqual([
      "GET " + api + "/contents/.github/repoherd.yml",
      "GET " + api + "/issues/7",
      "GET " + api + "/issues",
    ]);
    expect(result.mutations).toEqual([]);
    expect(result.summary).toContain("would assign @learner to #7");
    expect(result.summary).toContain("would comment on #7");
  });

  it("sets a failure status and posts one summary for a PR without a linked issue", async () => {
    const result = await runAction("mode: active", "pull_request_target", prEvent);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.reads).toEqual([
      "GET " + api + "/contents/.github/repoherd.yml",
      "POST /graphql",
      "GET " + api + "/pulls/8/files",
      "GET " + api + "/issues/8/comments",
    ]);
    expect(result.mutations).toEqual([
      {
        method: "POST",
        path: api + "/statuses/" + sha,
        body: { state: "failure", context: "repoherd/checks", description: expect.stringContaining("Linked issue") },
      },
      {
        method: "POST",
        path: api + "/issues/8/comments",
        body: { body: expect.stringContaining("<!-- repoherd:checks -->") },
      },
    ]);
    expect(result.mutations[1]?.body).toEqual({ body: expect.stringContaining("❌ | Linked issue") });
  });

  it("fails on invalid configuration without changing GitHub", async () => {
    const result = await runAction("mode: invalid", "issue_comment", takeEvent);
    expect(result.code).toBe(1);
    expect(result.stdout + result.stderr).toContain("Invalid repoherd config");
    expect(result.reads).toEqual(["GET " + api + "/contents/.github/repoherd.yml"]);
    expect(result.mutations).toEqual([]);
  });
});
