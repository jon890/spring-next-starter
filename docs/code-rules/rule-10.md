# rule-10: 코드 모양은 포매터와 lint 가 정하고, 저장소 전체를 검사한다

## 까닭

포매터를 나중에 넣으면 열려 있는 브랜치가 모두 충돌한다. 바뀐 파일만 검사하면 기능 변경에 포맷 변경이 섞인다.
코드가 적은 처음부터 전체를 검사하면 둘 다 생기지 않는다.

## 지키는 방법

- 고치는 명령은 `backend/` 의 `./gradlew spotlessApply` 와 `web/` 의 `pnpm format`, `pnpm lint --fix` 다. Checkstyle 위반은 직접 고친다.
- 들여쓰기와 줄 길이처럼 포매터가 정하는 것은 Checkstyle 과 oxlint 에 넣지 않는다. 둘이 다르게 정하면 고칠 수 없는 위반이 생긴다.
- 일부러 넘기는 예외는 변수 이름을 `ignored` 로 쓰거나 catch 본문에 까닭을 적는다.
- 포맷 설정을 바꿔 코드가 한꺼번에 바뀌면 그 변경만 따로 커밋하고, 커밋 해시를 `.git-blame-ignore-revs` 에 적는다.

## 예외

`scripts/` 의 TypeScript 는 검사하지 않는다. lint 와 포맷 도구가 `web` 의 의존성이라 `web/` 안만 본다.

## 검사

`./gradlew check` 가 Spotless 와 Checkstyle 을, `pnpm lint` 와 `pnpm format:check` 가 web 을 본다. 로컬 빠른 검사와 CI 에 모두 들어 있다.
