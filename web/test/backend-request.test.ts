// rule-13: 실패마다 돌려주는 까닭과 로그를 확인한다.
import assert from "node:assert/strict";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import test, { type TestContext } from "node:test";
import { requestBackend } from "../src/lib/backend-request.ts";

/** 답을 정한 가짜 backend 를 띄우고, 테스트가 남긴 로그를 모은다. */
async function backend(t: TestContext, listener: RequestListener) {
  const server = createServer(listener);
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  t.after(() => {
    server.closeAllConnections();
    server.close();
    delete process.env.BACKEND_URL;
  });
  process.env.BACKEND_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const log = t.mock.method(console, "error", () => {});
  return {
    server,
    logs: () => log.mock.calls.map((call) => String(call.arguments[0])),
  };
}

test("성공한 답은 본문을 돌려주고 로그를 남기지 않는다", async (t) => {
  const { logs } = await backend(t, (_, response) => {
    response.end('{"application":"starter"}');
  });
  assert.deepEqual(await requestBackend("GET", "/api/system/info"), {
    ok: true,
    data: { application: "starter" },
  });
  assert.deepEqual(logs(), []);
});

test("본문이 없는 성공(204)은 data 가 undefined 인 성공이다", async (t) => {
  await backend(t, (_, response) => {
    response.writeHead(204).end();
  });
  assert.deepEqual(await requestBackend("DELETE", "/api/orders/1"), {
    ok: true,
    data: undefined,
  });
});

test("경로 변수와 질의는 인코딩해 보내고 값이 없는 질의는 빼며, 본문은 JSON 으로 보낸다", async (t) => {
  await backend(t, async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    const type = request.headers["content-type"];
    response.end(
      JSON.stringify({ url: request.url, method: request.method, type, body }),
    );
  });
  const result = await requestBackend("POST", "/api/orders/{id}", {
    params: { id: "a/b" },
    query: { q: "가&나", page: undefined },
    body: { count: 1 },
  });
  assert.deepEqual(result, {
    ok: true,
    data: {
      url: "/api/orders/a%2Fb?q=%EA%B0%80%26%EB%82%98",
      method: "POST",
      type: "application/json",
      body: '{"count":1}',
    },
  });
});

test("backend 의 오류는 상태와 코드, 메시지를 돌려주고, 로그에는 보낸 값과 메시지를 남기지 않는다", async (t) => {
  const { logs } = await backend(t, (_, response) => {
    response
      .writeHead(404)
      .end('{"code":"NOT_FOUND","message":"order secret-id not found"}');
  });
  const result = await requestBackend("GET", "/api/orders/{id}", {
    params: { id: "secret-id" },
    query: { token: "secret-token" },
  });
  assert.deepEqual(result, {
    ok: false,
    reason: "rejected",
    status: 404,
    code: "NOT_FOUND",
    message: "order secret-id not found",
  });
  assert.deepEqual(logs(), [
    "[backend] GET /api/orders/{id} reason=rejected status=404 code=NOT_FOUND",
  ]);
});

for (const [name, status, body] of [
  ["프록시의 HTML 오류 페이지", 502, "<html>Bad Gateway</html>"],
  ["성공 상태로 온 HTML", 200, "<html>login</html>"],
  ["모르는 모양의 JSON 오류", 500, '{"error":"secret"}'],
] as const) {
  test(`${name}(${status})는 읽을 수 없는 답으로 돌려주고 본문을 로그에 남기지 않는다`, async (t) => {
    const { logs } = await backend(t, (_, response) => {
      response.writeHead(status).end(body);
    });
    assert.deepEqual(await requestBackend("GET", "/api/system/info"), {
      ok: false,
      reason: "unreadable",
      status,
    });
    assert.deepEqual(logs(), [
      `[backend] GET /api/system/info reason=unreadable status=${status}`,
    ]);
  });
}

test("backend 가 꺼져 있으면 접속 실패로 돌려주고 원인을 남긴다", async (t) => {
  const { server, logs } = await backend(t, () => {});
  await new Promise((resolve) => server.close(resolve));
  assert.deepEqual(await requestBackend("GET", "/api/system/info"), {
    ok: false,
    reason: "unreachable",
  });
  assert.deepEqual(logs(), [
    "[backend] GET /api/system/info reason=unreachable cause=ECONNREFUSED",
  ]);
});

test("답을 끝까지 보내지 않으면 시간 제한에 끊고 시간 초과로 돌려준다", async (t) => {
  const { logs } = await backend(t, (_, response) => {
    response.write('{"application":');
  });
  assert.deepEqual(await requestBackend("GET", "/api/system/info"), {
    ok: false,
    reason: "timeout",
  });
  assert.deepEqual(logs(), ["[backend] GET /api/system/info reason=timeout"]);
});

test("backend 가 준 요청 번호를 실패 로그에 남기고, 번호의 모양이 아니면 남기지 않는다", async (t) => {
  const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
  let header = id;
  const { logs } = await backend(t, (_, response) => {
    response
      .writeHead(500, { "X-Request-Id": header })
      .end('{"code":"INTERNAL_ERROR","message":"internal error"}');
  });
  await requestBackend("GET", "/api/system/info");
  header = "secret value code=FAKE";
  await requestBackend("GET", "/api/system/info");
  const line =
    "[backend] GET /api/system/info reason=rejected status=500 code=INTERNAL_ERROR";
  assert.deepEqual(logs(), [`${line} request_id=${id}`, line]);
});

test("경로 변수의 값을 빠뜨리면 요청을 보내지 않고 바로 알린다", async () => {
  await assert.rejects(
    requestBackend("GET", "/api/orders/{id}"),
    /\{id\} 의 id 값이 없다/,
  );
});
