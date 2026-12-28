import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test, { type TestContext } from "node:test";
import { check } from "./check-contracts.ts";

const ENTRY = `openapi: 3.1.0
paths:
  /api/orders/{id}:
    $ref: "./order.yaml#/paths/~1api~1orders~1{id}"
components:
  responses:
    Error:
      $ref: "./common/error.yaml#/components/responses/Error"
`;
const ORDER = `paths:
  /api/orders/{id}:
    get:
      responses:
        "200": { $ref: "#/components/responses/Order" }
        default:
          $ref: ./common/error.yaml#/components/responses/Error
components:
  responses:
    Order:
      description: 주문
`;
const ERROR = `components:
  responses:
    Error:
      description: 오류
`;

/** order 기능 하나를 가진 맞는 계약에서 파일을 바꾸거나 더해 검사한다. */
function problems(t: TestContext, changes: Record<string, string> = {}): string {
  const root = mkdtempSync(join(tmpdir(), "starter-contracts-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const name of ["order", "member"]) mkdirSync(join(root, "backend/src/main/java/com/example/app", name), { recursive: true });
  const files = { "openapi.yaml": ENTRY, "order.yaml": ORDER, "common/error.yaml": ERROR, ...changes };
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, "contracts", name)), { recursive: true });
    writeFileSync(join(root, "contracts", name), text);
  }
  return check(root).join("\n");
}

test("진입 파일이 기능 파일을 잇고, 기능 파일이 common 만 가리키면 통과한다", (t) => {
  assert.equal(problems(t), "");
});

test("기능 파일의 경로를 진입 파일이 잇지 않으면 더할 줄을 알려 준다", (t) => {
  const added = ORDER.replace("components:", "  /api/orders:\n    get: {}\ncomponents:");
  assert.match(problems(t, { "order.yaml": added }), /\/api\/orders 를 진입 파일이 잇지 않는다.*order\.yaml#\/paths\/~1api~1orders"/);
});

test("진입 파일에서 경로를 다른 이름으로 이으면 잡힌다", (t) => {
  assert.match(problems(t, { "openapi.yaml": ENTRY.replace("  /api/orders/{id}:", "  /api/order/{id}:") }), /다른 이름으로 이었다/);
});

test("기능 파일이 다른 기능 파일을 가리키면 common 으로 옮기라고 알린다", (t) => {
  const result = problems(t, {
    "openapi.yaml": ENTRY.replace("components:", '  /api/members:\n    $ref: "./member.yaml#/paths/~1api~1members"\ncomponents:'),
    "member.yaml": 'paths:\n  /api/members:\n    get: { $ref: "./order.yaml#/components/responses/Order" }\n',
  });
  assert.match(result, /member\.yaml: order\.yaml 를 직접 가리킨다.*common/);
});

test("common 이 기능 파일을 가리키면 잡힌다", (t) => {
  assert.match(problems(t, { "common/error.yaml": `${ERROR}      x: { $ref: "../order.yaml#/a" }\n` }), /common\/error\.yaml: order\.yaml 를 직접 가리킨다/);
});

test("아무도 가리키지 않는 파일은 잡힌다", (t) => {
  assert.match(problems(t, { "common/page.yaml": "components:\n  schemas:\n    Page: {}\n" }), /common\/page\.yaml: 아무도 가리키지 않는다/);
});

test("backend 에 같은 이름의 패키지가 없는 기능 파일은 잡힌다", (t) => {
  assert.match(problems(t, { "payment.yaml": ORDER }), /payment\.yaml: 이름이 같은 backend 패키지가 없다/);
});

test("정한 자리가 아닌 폴더의 파일은 잡힌다", (t) => {
  assert.match(problems(t, { "shop/order.yaml": ORDER }), /shop\/order\.yaml: 계약은 <기능>\.yaml/);
});

test("진입 파일에 경로의 모양을 직접 적으면 잡힌다", (t) => {
  const inline = ENTRY.replace("components:", "  /api/ping:\n    get: {}\ncomponents:");
  assert.match(problems(t, { "openapi.yaml": inline }), /진입 파일은 가리키기만 한다/);
});

test("두 파일의 스키마 이름이 같으면 잡힌다", (t) => {
  assert.match(problems(t, { "common/error.yaml": `${ERROR}    Order:\n      description: 다른 주문\n` }), /Order 은 .* 에도 있다/);
});
