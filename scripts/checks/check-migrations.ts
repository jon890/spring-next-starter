#!/usr/bin/env node
// 마이그레이션 파일의 버전과, 운영에 적용한 파일이 그대로인지 본다. 까닭과 예외는 docs/code-rules/rule-7.md 가 갖는다(rule-7).
//
// 사용법: node scripts/checks/check-migrations.ts          검사한다
//         node scripts/checks/check-migrations.ts --lock   잠그지 않은 파일의 SHA-256 을 잠금 목록에 더한다
//
// 순서: 1) 새 파일을 머지한다  2) 운영에 배포한다  3) 배포한 커밋에서 --lock 을 돌려 잠금 목록을 커밋한다
// 배포하기 전에는 잠그지 않는다. 아직 적용하지 않은 파일은 고쳐도 된다.
//
// 종료 코드: 0 맞다, 1 어긋난 곳이 있다, 2 인자가 틀렸다
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";

const MIGRATIONS = "backend/src/main/resources/db/migration";
// 테스트는 두 폴더를 함께 적용하므로 버전이 서로 겹쳐도 안 된다. 운영에는 가지 않아 잠그지 않는다.
const TEST_MIGRATIONS = "backend/src/test/resources/db/test-migration";
const LOCK = "scripts/checks/migration-lock.json";
const DAY = 24 * 60 * 60 * 1000;

function sqlFiles(root: string, directory: string): string[] {
  if (!existsSync(join(root, directory))) return [];
  return readdirSync(join(root, directory), { recursive: true })
    .map((name) => String(name).replaceAll("\\", "/"))
    .filter((name) => name.endsWith(".sql"))
    .sort();
}

// 줄바꿈은 .gitattributes 가 LF 로 맞춘다. Flyway 의 체크섬도 줄바꿈의 종류는 보지 않는다.
function sha256(file: string): string {
  return createHash("sha256").update(readFileSync(file, "utf8").replaceAll("\r\n", "\n")).digest("hex");
}

/** 14자리 버전을 UTC 시각으로 읽는다. 13월이나 2월 30일처럼 없는 시각이면 null 이다. */
function parseVersion(version: string): number | null {
  const iso = version.replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, "$1-$2-$3T$4:$5:$6.000Z");
  const time = Date.parse(iso);
  return !Number.isNaN(time) && new Date(time).toISOString() === iso ? time : null;
}

function versionProblems(files: string[], now: number): string[] {
  const problems: string[] = [];
  const seen = new Map<string, string>();
  for (const file of files) {
    const version = /^V(\d{14})__.+\.sql$/.exec(basename(file))?.[1];
    const time = version ? parseVersion(version) : null;
    if (!version || time === null) {
      problems.push(`${file}: 이름은 V<YYYYMMDDHHMMSS>__<설명>.sql 이어야 한다. 버전은 UTC 작성 시각이다(date -u +%Y%m%d%H%M%S)`);
      continue;
    }
    if (time > now + DAY) problems.push(`${file}: 버전이 지금보다 하루 넘게 뒤다. UTC 작성 시각으로 바꾼다`);
    const other = seen.get(version);
    if (other) problems.push(`${file}: ${other} 와 버전이 같다. 아직 적용하지 않은 쪽의 시각을 다시 정한다`);
    seen.set(version, file);
  }
  return problems;
}

function lockProblems(root: string, locked: Record<string, string>): string[] {
  return Object.entries(locked).flatMap(([name, hash]) => {
    const file = join(root, MIGRATIONS, name);
    if (existsSync(file) && sha256(file) === hash) return [];
    return [
      `${MIGRATIONS}/${name}: 운영에 적용한 파일을 ${existsSync(file) ? "고쳤다" : "지웠거나 이름을 바꿨다"}. ` +
        "주석만 달라도 운영 기동이 멈추므로 되돌리고, 바꿀 내용은 새 마이그레이션으로 쓴다. " +
        `${LOCK} 의 값을 고쳐 통과시키지 않는다`,
    ];
  });
}

export function check(root: string, now = Date.now()) {
  const migrations = sqlFiles(root, MIGRATIONS);
  const locked: Record<string, string> = JSON.parse(readFileSync(join(root, LOCK), "utf8"));
  const all = [
    ...migrations.map((name) => `${MIGRATIONS}/${name}`),
    ...sqlFiles(root, TEST_MIGRATIONS).map((name) => `${TEST_MIGRATIONS}/${name}`),
  ];
  return {
    problems: [...versionProblems(all, now), ...lockProblems(root, locked)],
    unlocked: migrations.filter((name) => !Object.hasOwn(locked, name)),
  };
}

/** 이미 잠근 값은 바꾸지 않고, 잠그지 않은 파일만 더한다. */
export function lock(root: string, names: string[]): void {
  const file = join(root, LOCK);
  const locked: Record<string, string> = JSON.parse(readFileSync(file, "utf8"));
  for (const name of names) locked[name] ??= sha256(join(root, MIGRATIONS, name));
  const sorted = Object.fromEntries(Object.entries(locked).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(file, `${JSON.stringify(sorted, null, 2)}\n`);
}

function main(args: string[]): number {
  if (args.some((arg) => arg !== "--lock")) {
    console.error("사용법: node scripts/checks/check-migrations.ts [--lock]");
    return 2;
  }
  const { problems, unlocked } = check(".");
  if (problems.length > 0) {
    for (const problem of problems) console.log(problem);
    return 1;
  }
  if (args.includes("--lock")) {
    lock(".", unlocked);
    console.log(unlocked.length > 0 ? `잠금 목록에 더했다: ${unlocked.join(", ")}` : "더할 파일이 없다");
    return 0;
  }
  console.log("통과: 마이그레이션의 버전이 맞고, 잠근 파일이 그대로다");
  if (unlocked.length > 0) {
    console.log(`알림: 잠그지 않은 마이그레이션이 있다(${unlocked.join(", ")}). 운영에 배포한 뒤 --lock 으로 더한다`);
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
