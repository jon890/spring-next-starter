# rule-12: API 의 모양은 contracts/openapi.yaml 이 원본이다

## 까닭

웹이 응답 타입을 손으로 쓰면 backend 가 칸 이름을 바꿔도 양쪽 빌드가 모두 통과하고, 화면을 열었을 때에야 깨진다.
계약 파일 하나를 두고 backend 의 실제 응답과 웹의 타입을 모두 거기에 맞추면, 어긋난 쪽의 검사가 실패한다.

서버 코드에서 문서를 뽑지 않는다. 그러면 구현이 원본이 되어, 바꿀 모양을 먼저 정할 자리가 없다.

## API 를 하나 더하는 순서

1. `contracts/openapi.yaml` 에 경로와 응답의 모양을 적는다. 오류는 `default` 응답에서 `#/components/responses/Error` 를 가리킨다.
2. `web/` 에서 `pnpm contract` 를 돌려 TypeScript 타입을 만든다. 만든 파일도 커밋한다.
3. backend 에 컨트롤러와 `@IntegrationTest` 테스트를 쓴다. MockMvc 로 부른 응답은 모두 저절로 계약과 대조된다.
4. `web/src/lib/backend.ts` 에 그 API 를 부르는 함수를 더하고 화면에서 쓴다.

## 지키는 방법

- 늘 오는 칸은 `required` 에 적는다. 적지 않으면 그 칸이 빠져도 테스트가 알지 못하고, 웹의 타입에서는 없을 수 있는 칸이 된다.
- 비어 있을 수 있는 칸은 `type: [string, "null"]` 로 적는다.
- `ErrorCode` 에 값을 더하면 계약에도 더한다. 테스트가 두 목록을 맞춰 본다.
- 계약에 없는 칸이 응답에 있어도 실패한다. `allOf` 로 모양을 합치면 서로의 칸을 모르는 칸으로 보므로, 칸을 한 모양에 모두 적거나 `additionalProperties: true` 를 적는다.

## 예외

actuator, `/error`, 테스트 전용 경로 `/test/` 는 계약에 적지 않는다. 다만 어디서 났든 오류 응답은 `ApiErrorResponse` 와 대조한다.
통합 테스트가 부르지 않은 API 의 응답은 대조되지 않는다. backend 의 요청 타입이 계약과 같은지도 보지 않는다. 웹이 보내는 값은 타입 검사가 계약과 맞춘다.

## 검사

- `ApiContractTest`: 컨트롤러의 경로와 메서드, 오류 코드가 계약과 같은지 본다.
- `ApiContractConfig`: 통합 테스트가 MockMvc 로 받은 응답을 계약과 대조한다. `IntegrationTest` 에 들어 있다.
- `web/src/lib/backend.ts` 의 `call`: 경로, 메서드, 경로 변수, 쿼리, 본문, 응답의 타입을 계약에서 가져와 `pnpm typecheck` 가 본다.
- `pnpm contract:check`: 만들어 둔 타입이 계약과 같은지 본다. 로컬 빠른 검사와 CI 에 들어 있다.
