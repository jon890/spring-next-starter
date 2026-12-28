#!/usr/bin/env node
// 마이그레이션 파일의 버전과, main 에 머지한 파일이 그대로인지 본다. 까닭과 예외는 docs/code-rules/rule-7.md 가 갖는다(rule-7).
//
// 사용법: node scripts/checks/check-migrations.ts [--base <커밋>]
//   --base  견줄 main 의 커밋이나 ref. 기본은 origin/main 이다. CI 는 main 에 push 했을 때 push 전의 커밋을 준다
//
// 기준 커밋과 HEAD 의 공통 조상에 있던 파일이 작업 폴더에서 바뀌거나 없어졌는지 git 으로 본다.
// 공통 조상을 쓰는 까닭은 내 브랜치가 갈라진 뒤 main 에 더해진 파일을 지운 것으로 보지 않으려는 것이다.
// 기준을 찾지 못하면 통과시키지 않는다. 이력이 잘린 얕은 clone 도 옛 커밋을 기준으로 잡을 수 있어 받지 않는다.
//
// 종료 코드: 0 맞다, 1 어긋난 곳이 있다, 2 검사를 돌리지 못했다
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, realpathSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const MIGRATIONS = "backend/src/main/resources/db/migration";
// 테스트는 두 폴더를 함께 적용하므로 버전이 서로 겹쳐도 안 된다. 운영에는 가지 않아 고쳐도 된다.
const TEST_MIGRATIONS = "backend/src/test/resources/db/test-migration";
const DAY = 24 * 60 * 60 * 1000;
// GitHub 이 브랜치를 처음 만든 push 의 앞 커밋으로 주는 값이다. 견줄 main 이 아직 없었다는 뜻이다.
const NO_COMMIT = /^0{40,}$/;

function sqlFiles(root: string, directory: string): string[] {
  if (!existsSync(join(root, directory))) return [];
  return readdirSync(join(root, directory), { recursive: true })
    .map((name) => `${directory}/${String(name).replaceAll("\\", "/")}`)
    .filter((name) => name.endsWith(".sql"))
    .sort();
}

/** 14자리 버전을 UTC 시각으로 읽는다. 13월이나 2월 30일처럼 없는 시각이면 null 이다. */
function parseVersion(version: string): number | null {
  const iso = version.replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, "$1-$2-$3T$4:$5:$6.000Z");
  const time = Date.parse(iso);
  return !Number.isNaN(time) && new Date(time).toISOString() === iso ? time : null;
}

export function versionProblems(root: string, now = Date.now()): string[] {
  const problems: string[] = [];
  const seen = new Map<string, string>();
  for (const file of [...sqlFiles(root, MIGRATIONS), ...sqlFiles(root, TEST_MIGRATIONS)]) {
    const version = /^V(\d{14})__.+\.sql$/.exec(basename(file))?.[1];
    const time = version ? parseVersion(version) : null;
    if (!version || time === null) {
      problems.push(`${file}: 이름은 V<YYYYMMDDHHMMSS>__<설명>.sql 이어야 한다. 버전은 UTC 작성 시각이다(date -u +%Y%m%d%H%M%S)`);
      continue;
    }
    if (time > now + DAY) problems.push(`${file}: 버전이 지금보다 하루 넘게 뒤다. UTC 작성 시각으로 바꾼다`);
    const other = seen.get(version);
    if (other) problems.push(`${file}: ${other} 와 버전이 같다. 아직 머지하지 않은 쪽의 시각을 다시 정한다`);
    seen.set(version, file);
  }
  return problems;
}

/** 기준을 찾지 못하면 던진다. 견줄 main 이 아직 없으면 null 이다. */
export function changedProblems(root: string, base = "origin/main"): string[] | null {
  const git = (...args: string[]) => {
    const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
    return { ok: result.status === 0, out: (result.stdout ?? "").trim(), error: (result.stderr ?? "").trim() };
  };
  if (NO_COMMIT.test(base)) return null;
  const remotes = git("remote");
  if (!remotes.ok) throw new Error(`git 저장소가 아니다: ${remotes.error}`);
  // 아직 어디에도 올리지 않은 저장소다.
  if (base === "origin/main" && remotes.out === "") return null;
  if (git("rev-parse", "--is-shallow-repository").out === "true") {
    throw new Error("이력이 잘린 얕은 clone 이다. git fetch --unshallow 를 돌린다. CI 는 checkout 에 fetch-depth: 0 을 준다");
  }
  // 브랜치와 main 을 서로 합쳤으면 공통 조상이 여럿이다. 하나만 보면 다른 쪽에만 있는 파일을 놓친다.
  const ancestors = git("merge-base", "--all", base, "HEAD");
  if (!ancestors.ok) throw new Error(`${base} 와의 공통 조상을 찾지 못했다. git fetch origin main 을 돌리거나 --base 로 커밋을 준다`);
  const problems = ancestors.out.split("\n").flatMap((ancestor) => {
    // 더한 파일(A)만 뺀다. 이름을 바꾼 것은 지운 것으로 나온다. quotePath 를 끄지 않으면 한글 이름이 따옴표로 감싸여 나온다.
    const diff = git("-c", "core.quotePath=false", "diff", "--name-status", "--no-renames", "--diff-filter=a", ancestor, "--", MIGRATIONS);
    if (!diff.ok) throw new Error(`git diff 가 실패했다: ${diff.error}`);
    return diff.out
      .split("\n")
      .filter((line) => line.endsWith(".sql"))
      .map((line) => {
        const [status, file] = line.split("\t");
        return (
          `${file}: main 에 머지한 파일을 ${status === "D" ? "지웠거나 이름을 바꿨다" : "고쳤다"}. ` +
          "주석만 달라도 이미 적용한 DB 에서 기동이 멈추므로 되돌리고, 바꿀 내용은 새 마이그레이션으로 쓴다"
        );
      });
  });
  return [...new Set(problems)];
}

function main(args: string[]): number {
  if (args.length !== 0 && !(args.length === 2 && args[0] === "--base" && args[1])) {
    console.error("사용법: node scripts/checks/check-migrations.ts [--base <커밋>]");
    return 2;
  }
  let changed: string[] | null;
  try {
    changed = changedProblems(ROOT, args[1]);
  } catch (error) {
    console.error(`마이그레이션을 견줄 기준을 찾지 못했다. ${(error as Error).message}`);
    return 2;
  }
  const problems = [...versionProblems(ROOT), ...(changed ?? [])];
  if (problems.length > 0) {
    for (const problem of problems) console.log(problem);
    return 1;
  }
  if (changed === null) console.log("알림: 견줄 main 이 아직 없다. 머지한 파일이 바뀌었는지는 보지 않았다.\n통과: 마이그레이션의 버전이 맞다");
  else console.log("통과: 마이그레이션의 버전이 맞고, main 에 머지한 파일이 그대로다");
  return 0;
}

// 링크를 거친 경로로 불러도 돌게 실제 경로로 견준다. 다르면 아무것도 하지 않고 0 으로 끝난다.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
