# rule-12: API 의 모양은 contracts/ 의 계약이 원본이다

## 까닭

웹이 응답 타입을 손으로 쓰면 backend 가 칸 이름을 바꿔도 양쪽 빌드가 모두 통과하고, 화면을 열었을 때에야 깨진다.
계약을 따로 두고 backend 의 실제 응답과 웹의 타입을 모두 거기에 맞추면, 어긋난 쪽의 검사가 실패한다.

서버 코드에서 문서를 뽑지 않는다. 그러면 구현이 원본이 되어, 바꿀 모양을 먼저 정할 자리가 없다.

기능마다 파일을 나누는 까닭은 고칠 자리를 바로 찾고, 서로 다른 기능의 PR 이 한 파일에서 부딪히지 않게 하려는 것이다.

## 지키는 방법

파일을 고르는 순서, API 를 바꾸는 순서, 적는 법은 [`contracts/README.md`](../../contracts/README.md) 가 갖는다.

## 예외

actuator 와 상태 확인(`/livez`, `/readyz`), `/error`, 테스트 전용 경로 `/test/` 는 계약에 적지 않는다. 다만 어디서 났든 오류 응답은 `ApiErrorResponse` 와 대조한다.
backend 의 요청 타입이 계약과 같은지도 보지 않는다. 웹이 보내는 값은 타입 검사가 계약과 맞춘다.

## 검사

- `check-contracts.ts`: 파일의 자리와 이름, 서로 가리키는 방향, 진입 파일에 잇지 않은 경로와 파일, 겹친 스키마 이름을 본다.
- `ApiContractTest`: 컨트롤러의 경로와 메서드, 오류 코드가 계약과 같은지 본다.
- `ApiContractConfig`: 통합 테스트가 MockMvc 로 받은 응답을 계약과 대조한다. 계약에 없는 칸이 있어도 실패한다. `IntegrationTest` 에 들어 있다.
- `ApiContractCoverageTest`: 계약의 API 마다 통합 테스트가 성공하는 응답을 한 번은 받았는지 본다. 다른 테스트 뒤에 돌며, 전체 테스트를 돌릴 때만 맞다.
- `web/src/lib/backend.ts` 의 `call`: 경로, 메서드, 경로 변수, 쿼리, 본문, 응답의 타입을 계약에서 가져와 `pnpm typecheck` 가 본다.
- `pnpm contract:check`: 만들어 둔 타입이 계약과 같은지 본다. 로컬 빠른 검사와 CI 에 들어 있다.
