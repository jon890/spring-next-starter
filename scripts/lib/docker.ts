// 검사 스크립트가 Docker 를 부르는 공통 함수다.
import { type SpawnSyncReturns, spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/** 실패해도 던지지 않고 결과를 돌려준다. */
export function docker(...args: string[]): SpawnSyncReturns<string> {
  return spawnSync("docker", args, { cwd: ROOT, encoding: "utf8" });
}

/** 실패하면 무엇을 하다 실패했는지와 Docker 의 오류를 담아 던지고, 성공하면 출력을 돌려준다. */
export function must(result: SpawnSyncReturns<string>, what: string): string {
  if (result.status !== 0) throw new Error(`${what}\n${result.error?.message ?? result.stderr}`);
  return result.stdout.trim();
}

/** 준비될 때까지 1초마다 다시 본다. 넘기면 컨테이너의 마지막 로그를 담아 던진다. */
export function waitFor(name: string, seconds: number, ready: () => boolean): void {
  const deadline = Date.now() + seconds * 1000;
  while (!ready()) {
    if (Date.now() > deadline) {
      const logs = docker("logs", "--tail", "30", name);
      throw new Error(`${name} 이 ${seconds}초 안에 준비되지 않았다.\n${logs.stdout}${logs.stderr}`);
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
  }
}

// 이 컴퓨터에만 열리고 검사가 끝나면 사라지는 DB 의 값이다.
export const MYSQL = { database: "starter", username: "root", password: "disposable" };

/** 일회용 MySQL 을 띄우고 준비될 때까지 기다린다. 버전은 compose.yaml 의 mysql 서비스가 정한다. */
export function startMysql(name: string, options: string[], serverOptions: string[] = []): void {
  const image = must(docker("compose", "config", "--images", "mysql"), "compose.yaml 에서 mysql 이미지를 읽지 못했다.");
  console.log(`${image} 을 ${name} 으로 띄운다`);
  must(
    docker(
      ...["run", "--detach", "--name", name, ...options],
      ...["--env", `MYSQL_ROOT_PASSWORD=${MYSQL.password}`, "--env", `MYSQL_DATABASE=${MYSQL.database}`],
      // 지울 DB 라 데이터를 메모리에 두어 빨리 띄운다.
      ...["--tmpfs", "/var/lib/mysql"],
      image,
      ...serverOptions,
    ),
    "MySQL 컨테이너를 띄우지 못했다.",
  );
  // TCP 로 본다. 이미지는 초기화하는 동안 소켓으로만 답하는 임시 서버를 띄운다.
  const ping = ["exec", name, "mysqladmin", "ping", "--silent", "-h", "127.0.0.1", "-uroot", `-p${MYSQL.password}`];
  waitFor(name, 120, () => docker(...ping).status === 0);
}

/** 정리할 일을 끝날 때와 신호로 멈출 때 모두 한다. */
export function runWithCleanup(main: () => void, cleanup: () => void): void {
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
    process.on(signal, () => {
      cleanup();
      process.exit(1);
    });
  }
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    cleanup();
  }
}
