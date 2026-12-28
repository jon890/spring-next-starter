import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { changedProblems, versionProblems } from "./check-migrations.ts";

const MAIN = "backend/src/main/resources/db/migration";
const TEST = "backend/src/test/resources/db/test-migration";
const NOW = Date.parse("2026-06-01T00:00:00Z");
const MERGED = `${MAIN}/V20260501120000__a.sql`;

function temporary(t: TestContext): string {
  const root = mkdtempSync(join(tmpdir(), "starter-migrations-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function write(root: string, ...files: string[]): void {
  for (const directory of [MAIN, TEST]) mkdirSync(join(root, directory), { recursive: true });
  for (const file of files) writeFileSync(join(root, file), "SELECT 1;\n");
}

function git(root: string, ...args: string[]): string {
  const identity = ["-c", "user.name=test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false"];
  const result = spawnSync("git", [...identity, ...args], { cwd: root, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function commit(root: string): string {
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "변경");
  return git(root, "rev-parse", "HEAD");
}

/** 마이그레이션 하나를 main 에 머지한 원격과, 거기서 받은 clone 이다. */
function clone(t: TestContext): { origin: string; work: string } {
  const root = temporary(t);
  const origin = join(root, "origin");
  mkdirSync(origin);
  git(origin, "init", "-q", "-b", "main");
  write(origin, MERGED);
  commit(origin);
  git(root, "clone", "-q", origin, "work");
  return { origin, work: join(root, "work") };
}

test("UTC 작성 시각으로 이름을 지은 마이그레이션은 통과한다", (t) => {
  const root = temporary(t);
  write(root, `${MAIN}/V20260501120000__create_order.sql`, `${TEST}/V20260501120001__probe.sql`);
  assert.deepEqual(versionProblems(root, NOW), []);
});

for (const [name, reason] of [
  ["V2__create_order.sql", "차례 번호"],
  ["V20260230120000__create_order.sql", "달력에 없는 날"],
  ["V20260501120000_create_order.sql", "밑줄이 하나뿐인 이름"],
]) {
  test(`${reason}(${name})은 형식 오류로 잡힌다`, (t) => {
    const root = temporary(t);
    write(root, `${MAIN}/${name}`);
    const problems = versionProblems(root, NOW);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /V<YYYYMMDDHHMMSS>__<설명>\.sql/);
  });
}

test("버전이 지금보다 하루 넘게 뒤면 잡힌다", (t) => {
  const root = temporary(t);
  write(root, `${MAIN}/V20260603000000__later.sql`);
  assert.match(versionProblems(root, NOW).join("\n"), /하루 넘게 뒤다/);
});

test("두 파일의 버전이 같으면 테스트 전용 폴더의 파일이라도 잡힌다", (t) => {
  const root = temporary(t);
  write(root, MERGED, `${TEST}/V20260501120000__b.sql`);
  assert.match(versionProblems(root, NOW).join("\n"), /버전이 같다/);
});

test("main 에 머지한 파일은 주석 한 줄만 더해도 커밋하기 전부터 잡힌다", (t) => {
  const { work } = clone(t);
  assert.deepEqual(changedProblems(work), []);
  writeFileSync(join(work, MERGED), "-- 설명\nSELECT 1;\n");
  assert.match(changedProblems(work)!.join("\n"), /고쳤다.*새 마이그레이션으로 쓴다/);
  commit(work);
  assert.equal(changedProblems(work)!.length, 1);
});

test("main 에 머지한 파일의 이름을 바꾸거나 지우면 잡힌다", (t) => {
  const { work } = clone(t);
  renameSync(join(work, MERGED), join(work, MAIN, "V20260501120000__b.sql"));
  commit(work);
  assert.match(changedProblems(work)!.join("\n"), /V20260501120000__a\.sql.*지웠거나 이름을 바꿨다/);
});

test("파일 이름이 한글이어도 잡힌다", (t) => {
  const { origin, work } = clone(t);
  const korean = `${MAIN}/V20260502120000__주문.sql`;
  write(origin, korean);
  commit(origin);
  git(work, "pull", "-q");
  rmSync(join(work, korean));
  assert.match(changedProblems(work)!.join("\n"), /주문\.sql.*지웠거나/);
});

test("아직 머지하지 않은 파일은 커밋한 뒤에도 고칠 수 있다", (t) => {
  const { work } = clone(t);
  write(work, `${MAIN}/V20260502120000__new.sql`);
  commit(work);
  writeFileSync(join(work, MAIN, "V20260502120000__new.sql"), "SELECT 2;\n");
  assert.deepEqual(changedProblems(work), []);
});

test("브랜치가 갈라진 뒤 main 에 더해진 파일은 지운 것으로 보지 않는다", (t) => {
  const { origin, work } = clone(t);
  write(work, `${MAIN}/V20260502120000__mine.sql`);
  commit(work);
  write(origin, `${MAIN}/V20260502130000__other.sql`);
  commit(origin);
  git(work, "fetch", "-q", "origin");
  assert.deepEqual(changedProblems(work), []);
});

test("서로 합쳐 공통 조상이 여럿이어도 main 에 머지한 파일은 모두 지킨다", (t) => {
  const { origin, work } = clone(t);
  const [mine, other] = ["mine", "other"].map((name, index) => `${MAIN}/V2026050212000${index}__${name}.sql`);
  git(work, "checkout", "-q", "-b", "branch");
  write(work, mine);
  commit(work);
  git(work, "push", "-q", "origin", "branch");
  write(origin, other);
  commit(origin);
  git(work, "fetch", "-q", "origin");
  git(work, "merge", "-q", "-m", "main 을 합친다", "origin/main");
  git(origin, "merge", "-q", "-m", "branch 의 앞 커밋을 합친다", "branch");
  git(work, "fetch", "-q", "origin");
  assert.equal(git(work, "merge-base", "--all", "origin/main", "HEAD").split("\n").length, 2);

  assert.deepEqual(changedProblems(work), []);
  for (const file of [mine, other]) writeFileSync(join(work, file), "SELECT 2;\n");
  assert.equal(changedProblems(work)!.length, 2);
});

test("main 에 push 한 커밋이 여럿이어도 push 전의 커밋과 견준다", (t) => {
  const { origin } = clone(t);
  const before = git(origin, "rev-parse", "HEAD");
  writeFileSync(join(origin, MERGED), "SELECT 2;\n");
  commit(origin);
  write(origin, `${MAIN}/V20260502120000__new.sql`);
  commit(origin);
  assert.equal(changedProblems(origin, before)!.length, 1);
});

test("기준을 찾지 못하거나 얕은 clone 이면 통과시키지 않고 고칠 방법을 알린다", (t) => {
  const { origin, work } = clone(t);
  git(work, "update-ref", "-d", "refs/remotes/origin/main");
  assert.throws(() => changedProblems(work), /git fetch origin main/);
  assert.throws(() => changedProblems(origin, "1".repeat(40)), /공통 조상을 찾지 못했다/);

  write(origin, `${MAIN}/V20260502120000__new.sql`);
  commit(origin);
  git(work, "clone", "-q", "--depth", "1", `file://${origin}`, "shallow");
  assert.throws(() => changedProblems(join(work, "shallow")), /fetch-depth: 0/);
});

test("원격이 없는 저장소와 main 을 처음 만든 push 는 견줄 것이 없다", (t) => {
  const { origin } = clone(t);
  assert.equal(changedProblems(origin), null);
  assert.equal(changedProblems(origin, "0".repeat(40)), null);
});
