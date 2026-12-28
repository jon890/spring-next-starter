// backend API 마다 함수를 하나씩 둔다. 서버 전용이라 브라우저 코드가 import 하면 빌드가 실패한다.
import "server-only";
import {
  requestBackend,
  type BackendRequest,
  type BackendResult,
} from "@/lib/backend-request";
import type { paths, SystemInfoResponse } from "@/lib/contract.generated";

export function fetchSystemInfo(): Promise<BackendResult<SystemInfoResponse>> {
  return call("GET", "/api/system/info");
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** 계약에서 그 경로가 받는 메서드다. */
type MethodOf<Route extends keyof paths> = {
  [M in Method]: paths[Route][Lowercase<M>] extends { responses: unknown }
    ? M
    : never;
}[Method];

/** 계약에 적은 성공 응답의 본문이다. 본문이 없는 API 는 undefined 다. */
type DataOf<Operation> = Operation extends {
  responses: { 200: { content: { "application/json": infer Body } } };
}
  ? Body
  : Operation extends {
        responses: { 201: { content: { "application/json": infer Body } } };
      }
    ? Body
    : undefined;

/** 계약에 없는 경로나 메서드를 부르면 타입 검사가 실패한다. 돌려주는 타입도 계약이 정한다. */
// oxlint-disable-next-line no-unused-vars -- 예시 API 를 지운 뒤 첫 API 를 더하기 전에는 부르는 곳이 없다
function call<Route extends keyof paths, M extends MethodOf<Route>>(
  method: M,
  route: Route,
  request?: BackendRequest,
): Promise<BackendResult<DataOf<paths[Route][Lowercase<M>]>>> {
  return requestBackend(method, route, request);
}
