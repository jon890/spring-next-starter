// 이 파일도 공개 정보 검사를 받으므로, 걸려야 하는 값은 조각을 이어 만든다.
import assert from "node:assert/strict";
import test from "node:test";
import { scanText } from "./check-public-safe.ts";

const reasons = (file: string, text: string) => scanText(file, text).map((hit) => hit.reason);
const PLAIN = "값을 바로 적은 비밀번호나 키";

for (const line of [
  "password: hunter2",
  '    password: "hunter2" # 운영',
  "  MYSQL_ROOT_PASSWORD: hunter2",
  "      - DB_PASSWORD=hunter2",
  "spring.datasource.password=hunter2",
  "jwt.secret-key: hunter2",
  "password: ${DB_PASSWORD:hunter2}",
  "password: ${DB_PASSWORD:-hunter2}",
  "db: { user: app, password: hunter2 }",
]) {
  test(`설정 파일에 값을 바로 적은 비밀은 잡힌다: ${line.trim()}`, () => {
    assert.deepEqual(reasons("backend/src/main/resources/application.yml", line), [PLAIN]);
  });
}

for (const line of [
  "password: ${DB_PASSWORD}",
  "password: ${DB_PASSWORD:}",
  "MYSQL_PASSWORD: ${MYSQL_PASSWORD:?필요하다}",
  "password:",
  'password: ""',
  "password: hunter2 # public-safe: 로컬 전용 DB",
  "# password: 이렇게 적지 않는다",
  "api_key: ${{ secrets.API_KEY }}",
  "id-token: write",
  "password: { type: string }",
  "private-key: classpath:keys/public.pem",
  "max-tokens: 100",
]) {
  test(`비밀을 바로 적지 않은 설정은 통과한다: ${line}`, () => {
    assert.deepEqual(reasons("compose.yaml", line), []);
  });
}

test("설정 파일이 아니면 비밀번호라는 이름만으로 잡지 않는다", () => {
  assert.deepEqual(reasons("web/src/app/login/page.tsx", 'password: "입력하세요"'), []);
});

test("환경 변수 예시 파일의 값도 본다", () => {
  assert.deepEqual(reasons("web/.env.example", "API_KEY=hunter2"), [PLAIN]);
  assert.deepEqual(reasons("web/.env.example", "API_KEY="), []);
});

test("화면 배율을 적은 이미지 이름은 메일 주소가 아니다", () => {
  assert.deepEqual(reasons("web/src/app/page.tsx", '<img src="/logo@2x.png" alt="" />'), []);
  assert.deepEqual(reasons("a.md", ["me", "corp.io"].join("@")), ["메일 주소"]);
});

test("주소 안의 계정은 내 컴퓨터의 DB 일 때만 통과한다", () => {
  const url = (host: string) => ["mysql://app:pw", `${host}/shop`].join("@");
  assert.deepEqual(reasons("README.md", url("localhost:3306")), []);
  assert.deepEqual(reasons("README.md", url("127.0.0.1:3306")), []);
  for (const host of ["db.example.com", "localhost.example.com"]) {
    assert.ok(reasons("README.md", url(host)).includes("주소 안의 계정과 비밀번호"), host);
  }
});

test("로컬 전용 표시가 있어도 토큰 모양과 값 목록은 그대로 잡는다", () => {
  const line = `token: ghp_${"a".repeat(36)} # public-safe: 로컬`;
  assert.deepEqual(reasons("compose.yaml", line), ["GitHub 토큰"]);
  assert.deepEqual(scanText("compose.yaml", "password: x # public-safe: 로컬", [/password/]).length, 1);
});
