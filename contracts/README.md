# API 계약

backend 와 web 이 지키는 API 의 모양이다. 이 폴더가 원본이고 코드가 다르면 코드를 고친다. 까닭과 검사는 [rule-12](../docs/code-rules/rule-12.md) 가 갖는다.

## 파일을 고르는 순서

| 파일 | 담는 것 |
| --- | --- |
| `openapi.yaml` | 진입 파일. 버전, 공통 응답, 기능 파일의 경로를 `$ref` 로 묶기만 한다 |
| `<기능>.yaml` | 그 기능의 경로와 그 기능만 쓰는 스키마. 이름은 backend 의 `<기능>` 패키지와 같다 |
| `common/<이름>.yaml` | 둘 이상의 기능이 쓰는 스키마. 오류 응답과 오류 코드는 `common/error.yaml` 에 있다 |

1. 경로는 그 경로를 처리하는 컨트롤러가 있는 기능의 파일에 적는다. 없으면 파일을 새로 만든다.
2. 스키마는 쓰는 경로와 같은 파일에 둔다.
3. 다른 기능도 쓰게 되면 그 스키마와, 그것이 가리키는 스키마를 함께 `common/` 으로 옮긴다. 기능 파일은 자기 파일과 `common/` 만 가리킨다.

기능이 많아지면 `<영역>/<기능>.yaml` 처럼 영역 폴더를 한 단계 더 둔다. 그때 검사의 파일 자리도 함께 고친다.

## API 를 바꾸는 순서

1. 기능 파일의 경로와 응답을 고친다. 새 경로면 `openapi.yaml` 의 `paths` 에 한 줄로 잇는다. `/` 는 `~1` 로 적는다.

   ```yaml
   /api/orders/{id}:
     $ref: "./order.yaml#/paths/~1api~1orders~1{id}"
   ```

2. `web/` 에서 `pnpm contract` 를 돌려 TypeScript 타입을 다시 만들고 커밋한다.
3. backend 의 컨트롤러와 `@IntegrationTest` 테스트를 고친다. MockMvc 로 부른 응답은 모두 저절로 계약과 대조된다.
4. `web/src/lib/backend.ts` 의 함수를 고치고 화면에서 쓴다.

## 적는 법

- 오류는 경로마다 `default` 응답에서 `./common/error.yaml#/components/responses/Error` 를 가리킨다.
- 늘 오는 칸은 `required` 에 적는다. 적지 않으면 그 칸이 빠져도 테스트가 알지 못하고, 웹의 타입에서는 없을 수 있는 칸이 된다.
- 비어 있을 수 있는 칸은 `type: [string, "null"]` 로 적는다.
- backend 의 `ErrorCode` 에 값을 더하면 `common/error.yaml` 에도 더한다.
- 스키마 이름은 웹 타입의 이름이 되므로 파일이 달라도 겹치지 않게 짓는다.
- `allOf` 로 모양을 합치지 않는다. 테스트가 서로의 칸을 모르는 칸으로 본다. 칸을 한 스키마에 모두 적는다.
