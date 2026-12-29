export type ChangeKind = "docs" | "tests" | "code" | "sensitive";

// Riskiest first: a pull request is only as safe as its riskiest file.
const KINDS: ChangeKind[] = ["sensitive", "code", "tests", "docs"];

const DEPENDENCY_FILES = new Set([
  "package.json",
  "package-lock.json",
  "npm-shrinkwrap.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "bun.lockb",
  "pyproject.toml",
  "setup.py",
  "setup.cfg",
  "pipfile",
  "go.mod",
  "go.sum",
  "cargo.toml",
  "gemfile",
  "composer.json",
  "pom.xml",
  "build.gradle",
  "build.gradle.kts",
]);

function isDependencyFile(name: string): boolean {
  return DEPENDENCY_FILES.has(name) || name.endsWith(".lock") || /^requirements.*\.txt$/.test(name);
}

function kindOf(file: string): ChangeKind {
  const folders = file.toLowerCase().split("/");
  const name = folders.pop() ?? "";
  // RepoHerd's own config lives in .github/ too.
  if (folders[0] === ".github" || isDependencyFile(name)) return "sensitive";
  if (folders.includes("test") || folders.includes("tests") || /\.(test|spec)\./.test(name)) return "tests";
  // Not .mdx, which can run code, or .txt, which build tools read (CMakeLists.txt).
  if (/\.(md|markdown|rst|adoc)$/.test(name)) return "docs";
  return "code";
}

export function classify(files: string[]): ChangeKind {
  const found = files.map(kindOf);
  return KINDS.find((kind) => found.includes(kind)) ?? "code";
}
