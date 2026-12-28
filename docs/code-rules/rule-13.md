# rule-13: 웹은 서버에서 lib/backend.ts 의 함수로만 backend 를 부른다

## 까닭

브라우저가 backend 를 바로 부르면 CORS 를 열어야 하고, 로그인을 넣을 때 토큰을 브라우저에 두게 된다.
화면마다 `fetch` 를 쓰면 시간 제한과 오류 처리가 빠진다. backend 앞의 프록시가 HTML 오류 페이지로 답하면 JSON 으로 읽다가 화면 전체가 깨진다.

## 지키는 방법

- `web/src/lib/backend.ts` 에 API 마다 함수를 하나씩 두고, 서버 컴포넌트나 Server Action 에서 부른다. 이 파일은 `server-only` 라 브라우저 코드가 import 하면 빌드가 실패한다. `backend-request.ts` 에서는 타입만 가져온다.
- 결과의 `ok` 를 보고 실패를 다룬다. 실패는 던지지 않고 까닭(`unreachable`, `timeout`, `rejected`, `unreadable`)과 함께 돌아온다.
- 경로에 넣을 값은 `/api/orders/{id}` 의 틀과 `params` 로 나눠 준다. 로그에는 틀만 남는다.
- 실패 로그는 `backend-request.ts` 가 한 줄 남긴다. 넣은 값, 본문, 오류 메시지, 토큰을 더하지 않는다.

## 예외

backend 가 아닌 곳을 부르거나 브라우저가 Next.js 의 라우트를 불러야 하면, 그 호출을 `src/lib/` 의 파일 하나에 모으고 `web/oxlint.config.mts` 의 예외에 까닭과 함께 더한다.

## 검사

- oxlint 의 `no-restricted-globals` 가 `web/src` 의 `fetch` 를 막는다. `window.fetch` 와 `globalThis.fetch` 도 잡는다. `XMLHttpRequest` 나 다른 라이브러리로 부르는 것은 잡지 못한다.
- oxlint 의 `no-restricted-imports` 가 `backend.ts` 밖에서 `backend-request.ts` 의 함수를 가져오는 것을 막는다.
- `web/test/backend-request.test.ts` 가 실패마다 돌려주는 까닭과 로그를 본다.
