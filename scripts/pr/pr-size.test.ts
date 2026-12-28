import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";

const SCRIPT = join(import.meta.dirname, "pr-size.ts");

/** 기준 커밋 뒤에 파일들을 더한 임시 저장소에서 스크립트를 돌린다. */
function run(t: TestContext, files: Record<string, number>, env: Record<string, string> = {}) {
  const root = mkdtempSync(join(tmpdir(), "starter-pr-size-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args: string[]) =>
    execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: root });
  git("init", "--quiet", "--initial-branch=main");
  git("commit", "--quiet", "--allow-empty", "--message", "기준");
  git("tag", "base");
  for (const [name, lines] of Object.entries(files)) writeFileSync(join(root, name), "줄\n".repeat(lines));
  git("add", "--all");
  git("commit", "--quiet", "--message", "변경");
  // GITHUB_OUTPUT 과 GITHUB_STEP_SUMMARY 는 비워 CI 의 파일에 쓰지 않게 한다.
  const clean = { ...process.env, GITHUB_ACTIONS: "", GITHUB_OUTPUT: "", GITHUB_STEP_SUMMARY: "", ...env };
  return spawnSync(process.execPath, [SCRIPT, "base"], { cwd: root, encoding: "utf8", env: clean });
}

test("운영 코드가 1500줄을 넘어도 실패하지 않고 나누라고 경고한다", (t) => {
  const result = run(t, { "app.ts": 1501 });
  assert.equal(result.status, 0);
  assert.match(result.stderr, /경고: .*1500줄을 넘었다/);
});

test("GitHub Actions 에서는 PR 화면에 보이는 경고 형식으로 낸다", (t) => {
  assert.match(run(t, { "app.ts": 1501 }, { GITHUB_ACTIONS: "true" }).stderr, /^::warning::/);
});

test("테스트, 문서, lockfile 이 아무리 커도 경고하지 않는다", (t) => {
  const result = run(t, { "app.ts": 1500, "app.test.ts": 2000, "guide.md": 2000, "pnpm-lock.yaml": 2000 });
  assert.equal(result.status, 0);
  assert.equal(result.stderr, "");
  assert.match(result.stdout, /운영 코드 1500줄, 테스트 2000줄, 문서 2000줄/);
});
