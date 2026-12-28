import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { check, lock } from "./check-migrations.ts";

const MAIN = "backend/src/main/resources/db/migration";
const TEST = "backend/src/test/resources/db/test-migration";
const NOW = Date.parse("2026-06-01T00:00:00Z");

/** 마이그레이션 파일만 둔 임시 저장소다. 잠금 목록은 비어 있다. */
function repository(t: TestContext, files: string[]): string {
  const root = mkdtempSync(join(tmpdir(), "starter-migrations-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const directory of [MAIN, TEST, "scripts/checks"]) mkdirSync(join(root, directory), { recursive: true });
  for (const file of files) writeFileSync(join(root, file), "SELECT 1;\n");
  writeFileSync(join(root, "scripts/checks/migration-lock.json"), "{}\n");
  return root;
}

test("UTC 작성 시각으로 이름을 지은 마이그레이션은 통과한다", (t) => {
  const root = repository(t, [`${MAIN}/V20260501120000__create_order.sql`, `${TEST}/V20260501120001__probe.sql`]);
  assert.deepEqual(check(root, NOW).problems, []);
});

for (const [name, reason] of [
  ["V2__create_order.sql", "차례 번호"],
  ["V20260230120000__create_order.sql", "달력에 없는 날"],
  ["V20260501120000_create_order.sql", "밑줄이 하나뿐인 이름"],
]) {
  test(`${reason}(${name})은 형식 오류로 잡힌다`, (t) => {
    const { problems } = check(repository(t, [`${MAIN}/${name}`]), NOW);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /V<YYYYMMDDHHMMSS>__<설명>\.sql/);
  });
}

test("버전이 지금보다 하루 넘게 뒤면 잡힌다", (t) => {
  const { problems } = check(repository(t, [`${MAIN}/V20260603000000__later.sql`]), NOW);
  assert.match(problems.join("\n"), /하루 넘게 뒤다/);
});

test("두 파일의 버전이 같으면 테스트 전용 폴더의 파일이라도 잡힌다", (t) => {
  const root = repository(t, [`${MAIN}/V20260501120000__a.sql`, `${TEST}/V20260501120000__b.sql`]);
  assert.match(check(root, NOW).problems.join("\n"), /버전이 같다/);
});

test("잠그지 않은 파일은 고쳐도 되고, 배포 뒤 잠글 파일로 알린다", (t) => {
  const root = repository(t, [`${MAIN}/V20260501120000__a.sql`]);
  assert.deepEqual(check(root, NOW), { problems: [], unlocked: ["V20260501120000__a.sql"] });
});

test("잠근 파일은 주석 한 줄만 더해도 잡히고, 다시 잠가도 통과하지 않는다", (t) => {
  const root = repository(t, [`${MAIN}/V20260501120000__a.sql`]);
  lock(root, check(root, NOW).unlocked);
  assert.deepEqual(check(root, NOW), { problems: [], unlocked: [] });

  writeFileSync(join(root, MAIN, "V20260501120000__a.sql"), "-- 설명\nSELECT 1;\n");
  assert.match(check(root, NOW).problems.join("\n"), /고쳤다.*새 마이그레이션으로 쓴다/);
  lock(root, ["V20260501120000__a.sql"]);
  assert.equal(check(root, NOW).problems.length, 1);
});

test("잠근 파일의 이름을 바꾸거나 지우면 잡힌다", (t) => {
  const root = repository(t, [`${MAIN}/V20260501120000__a.sql`]);
  lock(root, check(root, NOW).unlocked);
  renameSync(join(root, MAIN, "V20260501120000__a.sql"), join(root, MAIN, "V20260501120000__b.sql"));
  assert.match(check(root, NOW).problems.join("\n"), /지웠거나 이름을 바꿨다/);
});
