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

/** 값이 없는 자리는 계약에서 만든 타입이 `never` 나 빠진 칸으로 둔다. */
type Given<T, Key extends string> = Key extends keyof T
  ? NonNullable<T[Key]>
  : never;

type JsonOf<Content> = Content extends {
  content: { "application/json": infer Body };
}
  ? Body
  : never;

/** 받는 값이 없으면 칸을 줄 수 없고, 반드시 줄 값이 있으면 칸을 빼먹을 수 없다. */
type Field<Name extends string, Value> = [Value] extends [never]
  ? { [N in Name]?: never }
  : Record<string, never> extends Value
    ? { [N in Name]?: Value }
    : { [N in Name]: Value };

/** 계약에 적은 경로 변수, 쿼리, 본문이다. */
type RequestOf<Operation> = Field<
  "params",
  Given<Given<Operation, "parameters">, "path">
> &
  Field<"query", Given<Given<Operation, "parameters">, "query">> &
  Field<"body", JsonOf<Given<Operation, "requestBody">>>;

/** 계약에 없는 경로, 메서드, 보내는 칸을 쓰면 타입 검사가 실패한다. 돌려주는 타입도 계약이 정한다. */
// oxlint-disable-next-line no-unused-vars -- 예시 API 를 지운 뒤 첫 API 를 더하기 전에는 부르는 곳이 없다
function call<Route extends keyof paths, M extends MethodOf<Route>>(
  method: M,
  route: Route,
  ...[request]: Record<string, never> extends RequestOf<
    paths[Route][Lowercase<M>]
  >
    ? [request?: RequestOf<paths[Route][Lowercase<M>]>]
    : [request: RequestOf<paths[Route][Lowercase<M>]>]
): Promise<BackendResult<DataOf<paths[Route][Lowercase<M>]>>> {
  return requestBackend(method, route, request as BackendRequest | undefined);
}
