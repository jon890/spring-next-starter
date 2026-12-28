// backend 를 부르는 한 곳이다. 시간 제한, 답 읽기, 실패 로그를 맡는다. 화면은 이 파일이 아니라 backend.ts 의 함수를 부른다.

const TIMEOUT_MS = 3000;

/** 실패는 던지지 않고 까닭과 함께 돌려준다. 부르는 쪽은 `ok` 를 보기 전에는 `data` 를 읽을 수 없다. */
export type BackendResult<T> =
  | { ok: true; data: T }
  | ({ ok: false } & BackendFailure);

export type BackendFailure =
  /** 접속하지 못했거나 답을 받다가 끊겼다 */
  | { reason: "unreachable" }
  /** 시간 안에 답이 오지 않았다 */
  | { reason: "timeout" }
  /** backend 가 오류로 답했다. code 는 contracts/common/error.yaml 의 ErrorCode 다 */
  | { reason: "rejected"; status: number; code: string; message: string }
  /** JSON 이 아니거나 모르는 모양의 오류다. backend 앞의 프록시가 HTML 오류 페이지로 답할 때가 그 예다 */
  | { reason: "unreadable"; status: number };

export type BackendRequest = {
  /** route 의 `{id}` 자리에 넣을 값이다 */
  params?: Record<string, string | number>;
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
};

/** 주소는 실행 환경에서 받는다. 값이 없거나 비었으면 로컬에서 띄운 backend 를 부른다. */
function backendUrl(): string {
  return process.env.BACKEND_URL || "http://localhost:8080";
}

/** route 는 `/api/orders/{id}` 처럼 값을 넣지 않은 경로다. 로그에는 이 틀만 남는다. */
export async function requestBackend<T>(
  method: string,
  route: string,
  { params = {}, query = {}, body }: BackendRequest = {},
): Promise<BackendResult<T>> {
  const path = route.replace(/\{(\w+)\}/g, (_, name: string) => {
    if (params[name] === undefined)
      throw new Error(`${route} 의 ${name} 값이 없다`);
    return encodeURIComponent(params[name]);
  });
  const url = new URL(backendUrl().replace(/\/$/, "") + path);
  for (const [name, value] of Object.entries(query))
    if (value !== undefined) url.searchParams.set(name, String(value));

  let status: number;
  let text: string;
  let requestId: string | undefined;
  try {
    const response = await fetch(url, {
      method,
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = response.status;
    requestId = readRequestId(response);
    text = await response.text();
  } catch (error) {
    const reason =
      error instanceof Error && error.name === "TimeoutError"
        ? "timeout"
        : "unreachable";
    return fail(
      method,
      route,
      { reason },
      { cause: errorCode(error), requestId },
    );
  }

  const succeeded = status >= 200 && status < 300;
  if (succeeded && text === "") return { ok: true, data: undefined as T };
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return fail(method, route, { reason: "unreadable", status }, { requestId });
  }
  if (succeeded) return { ok: true, data: payload as T };
  if (!isApiError(payload))
    return fail(method, route, { reason: "unreadable", status }, { requestId });
  const { code, message } = payload;
  return fail(
    method,
    route,
    { reason: "rejected", status, code, message },
    { requestId },
  );
}

/** 한 줄만 남긴다. 넣은 값, 본문, 오류 메시지에는 사용자가 보낸 값과 토큰이 있을 수 있어 남기지 않는다. */
function fail(
  method: string,
  route: string,
  failure: BackendFailure,
  { cause, requestId }: { cause?: string; requestId?: string },
): { ok: false } & BackendFailure {
  const parts = [`[backend] ${method} ${route} reason=${failure.reason}`];
  if ("status" in failure) parts.push(`status=${failure.status}`);
  if ("code" in failure) parts.push(`code=${failure.code}`);
  if (cause) parts.push(`cause=${cause}`);
  if (requestId) parts.push(`request_id=${requestId}`);
  console.error(parts.join(" "));
  return { ok: false, ...failure };
}

/** backend 로그의 request_id 와 같은 번호다. 앞의 프록시가 바꿨을 수도 있어 번호의 모양일 때만 로그에 넣는다. */
function readRequestId(response: Response): string | undefined {
  const value = response.headers.get("X-Request-Id") ?? "";
  return /^[0-9a-f-]{36}$/.test(value) ? value : undefined;
}

function isApiError(
  payload: unknown,
): payload is { code: string; message: string } {
  if (typeof payload !== "object" || payload === null) return false;
  const { code, message } = payload as Record<string, unknown>;
  // 로그에 남으므로 ErrorCode 의 모양만 받는다.
  return (
    typeof code === "string" &&
    /^[A-Z_]+$/.test(code) &&
    typeof message === "string"
  );
}

/** `ECONNREFUSED` 같은 원인이다. Node 의 fetch 는 이 값을 cause 에 둔다. */
function errorCode(error: unknown): string | undefined {
  const cause = (error as { cause?: { code?: unknown } } | null)?.cause;
  return typeof cause?.code === "string" ? cause.code : undefined;
}
