#!/usr/bin/env node
// backend 와 web 의 이미지를 만들어 함께 띄워 본다. 로컬과 CI 가 이 스크립트를 함께 쓴다. Docker 가 있어야 한다.
//
// 관리자 권한으로 돌면 앱의 구멍이 컨테이너의 관리자 권한까지 넘어간다. 셸을 거쳐 앱을 띄우면 종료 신호가 앱에 가지 않아
// 처리하던 요청이 끊긴 채 강제로 끝난다. 지표에는 경로와 내부 상태가 드러나 앱과 같은 포트로 내지 않는다.
// web 의 상태 확인(/healthz)은 backend 를 부르지 않는다. backend 가 꺼졌다고 web 까지 다시 띄우지 않게 하려는 것이다.
// 기본 이미지의 버전이 .tool-versions 와 같은지는 check-tool-versions.ts 가 본다.
//
// 사용법: node scripts/checks/check-images.ts
//
// - 두 이미지의 상태 확인(HEALTHCHECK)이 통과하고 web 의 첫 화면이 backend 에 연결된다
// - 관리자(root)로 돌지 않는다
// - 지표는 관리 포트에서만 나온다
// - backend 의 로그는 모두 JSON 한 줄이고, 거절한 요청의 로그에 응답 헤더와 같은 요청 번호가 있다
// - 종료 신호를 받으면 강제로 끊기 전에 스스로 끝난다
//
// 컨테이너와 네트워크는 끝나면 지운다. 이미지는 다음 빌드가 빠르도록 남긴다.
// 종료 코드: 0 통과, 1 실패
import { docker, must, MYSQL, runWithCleanup, startMysql, waitFor } from "../lib/docker.ts";

const PREFIX = `starter-images-check-${process.pid}`;
const [MYSQL_NAME, BACKEND, WEB] = ["mysql", "backend", "web"].map((name) => `${PREFIX}-${name}`);
// 함께 쓰는 컴퓨터에 부담을 주지 않게 셋을 더해 CPU 둘까지만 쓴다.
const CPUS = { [MYSQL_NAME]: "0.5", [BACKEND]: "1", [WEB]: "0.5" };
const STOP_SECONDS = 30;

function expect(ok: boolean, message: string): void {
  if (!ok) throw new Error(`실패: 기대와 다르다. "${message}"`);
  console.log(`확인: ${message}`);
}

function run(name: string, image: string, env: Record<string, string>): void {
  const variables = Object.entries(env).flatMap(([key, value]) => ["--env", `${key}=${value}`]);
  must(docker("run", "--detach", "--name", name, "--network", PREFIX, "--cpus", CPUS[name], ...variables, image), `${name} 을 띄우지 못했다.`);
}

function waitHealthy(name: string): void {
  waitFor(name, 120, () => {
    const [status, running] = must(
      docker("inspect", "--format", "{{.State.Health.Status}} {{.State.Running}}", name),
      `${name} 의 상태를 읽지 못했다.`,
    ).split(" ");
    if (running !== "true") throw new Error(`${name} 이 스스로 끝났다.\n${docker("logs", "--tail", "30", name).stdout}`);
    return status === "healthy";
  });
  expect(true, `${name} 의 상태 확인이 통과한다`);
  expect(must(docker("exec", name, "id", "-u"), "사용자를 읽지 못했다.") !== "0", `${name} 이 관리자 권한 없이 돈다`);
}

/** 바깥에 포트를 열지 않고 web 컨테이너 안의 Node 로 부른다. */
function request(url: string, method = "GET"): { status: number; requestId: string | null; body: string } {
  const script = `
    const response = await fetch(process.argv[1], { method: process.argv[2] });
    const requestId = response.headers.get("X-Request-Id");
    console.log(JSON.stringify({ status: response.status, requestId, body: await response.text() }));`;
  const output = docker("exec", WEB, "node", "--input-type=module", "--eval", script, url, method);
  return JSON.parse(must(output, `${url} 을 부르지 못했다.`));
}

function checkMetrics(): void {
  expect(request(`http://${BACKEND}:8081/actuator/prometheus`).body.includes("jvm_memory_used_bytes"), "관리 포트가 지표를 낸다");
  expect(request(`http://${BACKEND}:8080/actuator/prometheus`).status === 404, "앱 포트는 지표를 내지 않는다");
}

function checkLogs(): void {
  // 받지 않는 메서드로 불러 INFO 로그를 남긴다.
  const { requestId } = request(`http://${BACKEND}:8080/api/system/info`, "POST");
  expect(requestId !== null, "응답 헤더에 요청 번호가 있다");
  const logs = docker("logs", BACKEND);
  const lines = `${logs.stdout}${logs.stderr}`.trim().split("\n");
  const entries = lines.map((line) => {
    try {
      return JSON.parse(line) as { message: string; request_id?: string };
    } catch {
      throw new Error(`backend 의 로그가 JSON 한 줄이 아니다: ${line}`);
    }
  });
  expect(entries.length > 0, "backend 의 로그가 모두 JSON 한 줄이다");
  expect(
    entries.some((entry) => entry.request_id === requestId && entry.message.startsWith("request rejected")),
    "거절한 요청의 로그에 응답 헤더와 같은 요청 번호가 있다",
  );
}

function checkStop(name: string): void {
  must(docker("stop", "--time", String(STOP_SECONDS), name), `${name} 을 멈추지 못했다.`);
  const code = must(docker("inspect", "--format", "{{.State.ExitCode}}", name), "종료 코드를 읽지 못했다.");
  // 137 은 시간이 지나 강제로 끊은 것이다. 143 은 종료 신호를 받고 스스로 끝난 것이다.
  expect(code === "0" || code === "143", `${name} 이 종료 신호를 받고 스스로 끝난다(종료 코드 ${code})`);
}

runWithCleanup(
  () => {
    for (const part of ["backend", "web"]) {
      console.log(`starter-${part} 이미지를 만든다`);
      must(docker("build", "--load", "--tag", `starter-${part}`, part), `starter-${part} 이미지를 만들지 못했다.`);
    }
    must(docker("network", "create", PREFIX), "네트워크를 만들지 못했다.");
    startMysql(MYSQL_NAME, ["--network", PREFIX, "--cpus", CPUS[MYSQL_NAME]]);
    run(BACKEND, "starter-backend", {
      DB_URL: `jdbc:mysql://${MYSQL_NAME}:3306/${MYSQL.database}`,
      DB_USERNAME: MYSQL.username,
      DB_PASSWORD: MYSQL.password,
    });
    run(WEB, "starter-web", { BACKEND_URL: `http://${BACKEND}:8080` });
    waitHealthy(BACKEND);
    waitHealthy(WEB);
    expect(request("http://127.0.0.1:3000/").body.includes("Connected to"), "web 의 첫 화면이 backend 에 연결된다");
    checkMetrics();
    checkLogs();
    checkStop(WEB);
    checkStop(BACKEND);
    console.log("통과: 두 이미지가 뜨고 스스로 끝난다");
  },
  () => {
    docker("rm", "--force", "--volumes", MYSQL_NAME, BACKEND, WEB);
    docker("network", "rm", PREFIX);
  },
);
