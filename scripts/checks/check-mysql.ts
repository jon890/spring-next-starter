#!/usr/bin/env node
// 마이그레이션과 엔티티를 실제 MySQL 에서 검사한다. 로컬과 CI 가 이 스크립트를 함께 쓴다. Docker 가 있어야 한다.
// 까닭은 docs/code-rules/rule-8.md 가 갖는다(rule-8).
//
// 사용법: node scripts/checks/check-mysql.ts
//
// 일회용 MySQL 을 띄워 backend 의 mysqlTest(@Tag("mysql") 테스트)를 돌리고 컨테이너를 지운다.
// MySQL 버전은 compose.yaml 의 mysql 서비스가 정한다. 로컬 개발용 컨테이너와 데이터는 건드리지 않는다.
//
// 종료 코드: 0 통과, 1 실패
import { type SpawnSyncReturns, spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const NAME = `starter-mysql-check-${process.pid}`;
// 이 컴퓨터에만 열리고 검사가 끝나면 사라지는 DB 의 값이다.
const DATABASE = "starter";
const PASSWORD = "disposable";
const READY_TIMEOUT_SECONDS = 120;

function docker(...args: string[]): SpawnSyncReturns<string> {
  return spawnSync("docker", args, { cwd: ROOT, encoding: "utf8" });
}

function must(result: SpawnSyncReturns<string>, what: string): string {
  if (result.status !== 0) throw new Error(`${what}\n${result.error?.message ?? result.stderr}`);
  return result.stdout.trim();
}

function start(): string {
  const image = must(docker("compose", "config", "--images", "mysql"), "compose.yaml 에서 mysql 이미지를 읽지 못했다.");
  console.log(`${image} 을 ${NAME} 으로 띄운다`);
  must(
    docker(
      ...["run", "--detach", "--name", NAME, "--publish", "127.0.0.1::3306"],
      ...["--env", `MYSQL_ROOT_PASSWORD=${PASSWORD}`, "--env", `MYSQL_DATABASE=${DATABASE}`],
      // 지울 DB 라 데이터를 메모리에 두어 빨리 띄운다.
      ...["--tmpfs", "/var/lib/mysql"],
      image,
      // 서버 기본값을 일부러 규칙과 다르게 둔다. 정렬 규칙을 적지 않은 테이블이 이 값을 따라가 테스트에 걸린다.
      "--collation-server=utf8mb4_unicode_ci",
    ),
    "MySQL 컨테이너를 띄우지 못했다.",
  );
  // TCP 로 본다. 이미지는 초기화하는 동안 소켓으로만 답하는 임시 서버를 띄운다.
  const ping = ["exec", NAME, "mysqladmin", "ping", "--silent", "-h", "127.0.0.1", "-uroot", `-p${PASSWORD}`];
  const deadline = Date.now() + READY_TIMEOUT_SECONDS * 1000;
  while (docker(...ping).status !== 0) {
    if (Date.now() > deadline) {
      throw new Error(`MySQL 이 ${READY_TIMEOUT_SECONDS}초 안에 준비되지 않았다.\n${docker("logs", "--tail", "20", NAME).stderr}`);
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
  }
  return must(docker("port", NAME, "3306/tcp"), "MySQL 포트를 읽지 못했다.").split("\n")[0];
}

function cleanup(): void {
  docker("rm", "--force", "--volumes", NAME);
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
  process.on(signal, () => {
    cleanup();
    process.exit(1);
  });
}

try {
  const address = start();
  const windows = process.platform === "win32";
  const gradle = spawnSync(windows ? "gradlew.bat" : "./gradlew", ["mysqlTest"], {
    cwd: join(ROOT, "backend"),
    stdio: "inherit",
    shell: windows,
    env: {
      ...process.env,
      SPRING_DATASOURCE_URL: `jdbc:mysql://${address}/${DATABASE}`,
      SPRING_DATASOURCE_USERNAME: "root",
      SPRING_DATASOURCE_PASSWORD: PASSWORD,
    },
  });
  process.exitCode = gradle.status === 0 ? 0 : 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  cleanup();
}
