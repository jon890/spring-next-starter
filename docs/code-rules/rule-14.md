# rule-14: 운영 로그는 JSON 한 줄이고, 요청마다 서버가 만든 번호가 붙는다

## 까닭

글로 낸 로그에서는 예외 하나가 여러 줄로 나뉘어 수집되고, 동시에 온 요청의 로그가 섞여 어느 줄이 한 요청의 것인지 알 수 없다.

## 지키는 방법

- JSON 은 `application-prod.yml` 이 켠다. 로컬 실행과 테스트에서는 읽기 쉬운 글로 나온다.
- `RequestIdFilter` 가 요청마다 번호를 만들어 로그의 `request_id` 와 응답 헤더 `X-Request-Id` 에 붙인다. 사용자가 알려 준 번호로 backend 로그를 찾을 수 있다.
- 클라이언트가 보낸 `X-Request-Id` 는 쓰지 않는다. 그대로 쓰면 로그에 아무 글이나 넣을 수 있다.
- web 의 실패 로그도 backend 가 준 번호를 `request_id` 로 남긴다. 번호의 모양이 아니면 남기지 않는다.
- 로그에 사용자가 보낸 값, 토큰, 메일 주소를 넣지 않는다.

## 예외

다른 스레드로 넘긴 일의 로그에는 번호가 붙지 않는다.
web 의 로그는 JSON 이 아니라 `[backend] GET /api/...` 모양의 글 한 줄이다.

## 검사

`RequestIdFilterTest` 와 `web/test/backend-request.test.ts` 가 번호를 본다. 운영 이미지의 로그가 모두 JSON 한 줄인지는 `scripts/checks/check-images.ts` 가 본다.
