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
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { docker, must, MYSQL, ROOT, runWithCleanup, startMysql } from "../lib/docker.ts";

const NAME = `starter-mysql-check-${process.pid}`;

runWithCleanup(
  () => {
    // 서버 기본값을 일부러 규칙과 다르게 둔다. 정렬 규칙을 적지 않은 테이블이 이 값을 따라가 테스트에 걸린다.
    startMysql(NAME, ["--publish", "127.0.0.1::3306"], ["--collation-server=utf8mb4_unicode_ci"]);
    const address = must(docker("port", NAME, "3306/tcp"), "MySQL 포트를 읽지 못했다.").split("\n")[0];
    const windows = process.platform === "win32";
    const gradle = spawnSync(windows ? "gradlew.bat" : "./gradlew", ["mysqlTest"], {
      cwd: join(ROOT, "backend"),
      stdio: "inherit",
      shell: windows,
      env: {
        ...process.env,
        SPRING_DATASOURCE_URL: `jdbc:mysql://${address}/${MYSQL.database}`,
        SPRING_DATASOURCE_USERNAME: MYSQL.username,
        SPRING_DATASOURCE_PASSWORD: MYSQL.password,
      },
    });
    process.exitCode = gradle.status === 0 ? 0 : 1;
  },
  () => docker("rm", "--force", "--volumes", NAME),
);
